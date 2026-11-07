// 방 서버(방마다 하나, 최대 16명). 팀 대결: 방 안에서 두 팀이 같은 마을·광산의 '복사본'을 각자 쓰고(서로 안 보임),
// 각자 냥님을 키워 8분 안에 더 크게 키운 팀이 이긴다. 판은 계속 반복된다(설계: docs/팀대결-설계.md).
// 하는 일: 접속 받기 · 팀 나누기 · 판 진행(roomRound.ts) · 위치 묶어서 중계(같은 팀·같은 구역만) · 캐기/사기/조공/털/곡괭이 처리(전부 서버 계산) ·
//         냥님 성장은 방 안에서 계산(roomTeam.ts) · 고양이 서버에는 방 배정·오늘 순위용 합계만 가끔 보고 · 지갑을 D1 에 저장.
// 웹소켓 "잠자기(Hibernation)": 소켓마다 붙여 둔 광부 정보(attachment)만 남고, 판 상태는 storage 에 가끔 저장해 깨어날 때 이어간다.
import { DurableObject } from 'cloudflare:workers';
import type { Env } from './env';
import { catStub } from './env';
import type { FeederRow } from './cat';
import { info, toSave } from './roomMap';
import { loadPlayer, type PlayerSave } from './db';
import { makeAtt, makeReport, saveRows, freeNumber, freeColor, STARTER, type Att } from './roomAtt';
import { RoundCtl, makeRoundMsg, saveSnap, loadSnap, chooseTeam, type RoundResult } from './roomRound';
import { TeamState } from './roomTeam';
import { buyChuru, upgradePick, mineHit, pickFur } from './roomActs';
import { RULES, pickaxeSpec } from '../../shared/rules';
import { MAP_POINTS, zoneOf } from '../../shared/mapPoints';
import { gameDayKst } from '../../shared/coat';
import { botsNeeded, feedFactor, rebalance, reached, winner, type Phase, type TeamId } from '../../shared/round';
import {
  CLOSE, PROTOCOL_VERSION,
  type Anim, type CatView, type ClientMsg, type Nick, type NoReason, type OutfitId, type PosRow, type RoundMsg,
  type ServerMsg, type ZoneId,
} from '../../shared/protocol';
import {
  parseClientMsg, parseNick, parseColor, takeToken, tooManyStrikes, moveOk, nearOre, nearCatFace, nearWardrobe,
  dist, q10, yaw8, type Bucket,
} from './roomCheck';

const T = RULES.town;
const N = RULES.net;
const R = RULES.round;

export class RoomDO extends DurableObject<Env> {
  private players = new Map<WebSocket, Att>();
  private name: string | null = null;
  private day = gameDayKst(new Date());
  private base: CatView | null = null; // 고양이 서버가 준 날짜·순위·접속자(냥님 크기는 쓰지 않음)
  private ctl = new RoundCtl();
  private teams: [TeamState, TeamState];
  private last: RoundResult = { win: -1, byTarget: false, mvp: null };
  private resultRound = -1; // 결과를 이미 낸 판 번호
  private recent = new Map<string, { att: Att; round: number; until: number }>(); // 최근 나간 사람(1분 안에 같은 판으로 돌아오면 이어받음)
  private forceTeam = new Map<string, { team: TeamId; until: number }>(); // 판 사이 팀 옮기기 예약
  private pendingChuru = 0; // 아직 고양이 서버에 안 보낸 사람 조공
  private leftFeeders: FeederRow[] = [];
  private unsaved: PlayerSave[] = [];
  private lastSync = 0;
  private bestSize = 0; // 아직 고양이 서버에 안 알린, 끝난 판의 가장 큰 냥님
  private dirtyPos = new Set<WebSocket>();
  private flushTimer: ReturnType<typeof setTimeout> | null = null;
  private catTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    for (const ws of ctx.getWebSockets()) {
      const a = ws.deserializeAttachment() as Att | null;
      if (a) this.players.set(ws, a);
    }
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('p', 'q')); // 'p' → 'q' 는 서버를 깨우지 않고 자동 답장
    const api = (t: TeamId) => ({
      broadcast: (m: ServerMsg) => this.bcast(t, m),
      catSize: () => this.teams[t].size,
      playing: () => this.ctl.playing,
      addChuru: (n: number) => this.feedAi(t, n),
      usedNumbers: () => new Set(this.humans(t).map((a) => a.n)),
      usedColors: () => new Set(this.humans(t).map((a) => a.color)),
      humans: () => this.humans(t).map((a) => ({ x: a.x, z: a.z })),
      schedulePos: () => this.schedulePos(),
    });
    this.teams = [new TeamState(0, api(0)), new TeamState(1, api(1))];
    if (this.players.size > 0) {
      for (const t of this.teams) t.bots.clearGhosts();
      ctx.blockConcurrencyWhile(async () => this.restore());
    }
  }

  // ───────── 접속(입구 Worker 가 X-Player·X-Room 을 붙여서 넘겨준다)
  async fetch(req: Request): Promise<Response> {
    if (req.headers.get('Upgrade') !== 'websocket') return new Response('웹소켓만 받음', { status: 426 });
    const pid = req.headers.get('X-Player');
    const room = req.headers.get('X-Room');
    if (!pid || !room) return new Response('잘못된 요청', { status: 400 });
    const url = new URL(req.url);
    if (Number(url.searchParams.get('v')) !== PROTOCOL_VERSION) return new Response('새로고침 필요', { status: 409 });
    await this.ensureName(room);

    // 같은 아이디가 이미 이 방에 있으면 옛 연결을 닫고 이어받는다
    let carry: Att | null = null;
    for (const [ws, a] of this.players) {
      if (a.id === pid) { carry = a; this.drop(ws, a, false); try { ws.close(CLOSE.duplicate, 'dup'); } catch { /* 이미 닫힘 */ } }
    }
    if (this.players.size >= RULES.room.capacity) return new Response('방이 꽉 참', { status: 503 });
    const now = Date.now(), back = this.recent.get(pid);
    if (!carry && back && back.until > now && back.round === this.ctl.round) carry = back.att; // 판 중에 잠깐 끊겼다 돌아옴: 지갑·팀 그대로
    const f = this.forceTeam.get(pid);
    const team = chooseTeam([this.humans(0).length, this.humans(1).length], [this.teams[0].growth.mass, this.teams[1].growth.mass], carry?.team ?? null, f && f.until > now ? f.team : null);
    if (team === null) return new Response('방이 꽉 참', { status: 503 });
    const saved: PlayerSave | null = carry ?? (await loadPlayer(this.env.DB, pid));
    const q = url.searchParams;
    const n = freeNumber(this.players.values());
    const nick: Nick = q.has('nick') ? parseNick(q.get('nick')) : (saved?.nick ?? [0, 0]);
    const color = freeColor(this.humans(team), q.has('c') ? parseColor(q.get('c')) : (saved?.color ?? 0), n);
    const a = makeAtt({ pid, team, n, nick, color, day: this.day, saved, carry, now });

    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair) as [WebSocket, WebSocket];
    this.ctx.acceptWebSocket(server);
    this.keep(server, a);
    if (this.ctl.idle) { this.ctl.open(now); for (const t of this.teams) t.reset(); }

    const t = this.teams[team];
    this.send(server, {
      t: 'welcome', v: PROTOCOL_VERSION, me: a.n, room,
      wallet: a.w, todayFed: a.fed,
      miners: this.humans(team).map(info).concat(t.bots.infos()),
      ores: t.oreViews(now), furs: t.furViews(),
      cat: this.catView(team, now), team, round: this.roundMsg(a, now),
    });
    this.bcast(team, { t: 'join', m: info(a) }, server);
    this.fillBots();
    this.touchBots(now);
    this.bcastRound(now); // 인원이 바뀌었으니 팀 인원 표시 갱신
    await this.ensureAlarm();
    return new Response(null, { status: 101, webSocket: client });
  }

  // ───────── 메시지
  async webSocketMessage(ws: WebSocket, msg: string | ArrayBuffer): Promise<void> {
    const a = this.players.get(ws);
    if (!a) { try { ws.close(CLOSE.auth, 'unknown'); } catch { /* */ } return; }
    const now = Date.now();
    if (!takeToken(a, now)) {
      if (tooManyStrikes(a)) { this.drop(ws, a, true); try { ws.close(CLOSE.flood, 'flood'); } catch { /* */ } }
      return;
    }
    if (typeof msg !== 'string') return;
    const m = parseClientMsg(msg);
    if (!m) return;
    this.touchBots(now); // 진짜 사람이 움직이는 동안만 AI 가 돈다
    if (this.ctl.phase !== 'play' && (m.t === 'hit' || m.t === 'buy' || m.t === 'tribute' || m.t === 'pick' || m.t === 'upgrade')) {
      this.no(ws, 'round', m.t); // 판이 진행 중일 때만 캐고·사고·바친다
      return;
    }
    switch (m.t) {
      case 'move': this.onMove(ws, a, m, now); break;
      case 'hit': this.onHit(ws, a, m.i, now); break;
      case 'buy': { const r = buyChuru(a, m.n); if (r) this.no(ws, r, 'buy'); else this.sendWallet(ws, a); break; }
      case 'tribute': this.onTribute(ws, a, m.n, now); break;
      case 'pick': this.onPick(ws, a, m.id, now); break;
      case 'upgrade': { const r = upgradePick(a); if (r) this.no(ws, r, 'upgrade'); else this.sendWallet(ws, a); break; }
      case 'outfit': this.onOutfit(ws, a, m.o); break;
      case 'emote':
        if (now - a.emoteAt < N.emoteSec * 1000) return;
        a.emoteAt = now;
        this.bcast(a.team, { t: 'emote', n: a.n, e: m.e });
        break;
    }
    this.keep(ws, a);
  }

  async webSocketClose(ws: WebSocket, code: number): Promise<void> {
    const a = this.players.get(ws);
    if (a) this.drop(ws, a, true);
    try { ws.close(1000, `bye ${code}`); } catch { /* 이미 닫힘 */ }
  }

  async webSocketError(ws: WebSocket): Promise<void> { const a = this.players.get(ws); if (a) this.drop(ws, a, true); }

  // ───────── 알람: 단계가 끝나는 시각(또는 catSyncSec 마다) — 판 진행, 고양이 서버에 합계 보내기, 저장, 털
  async alarm(): Promise<void> {
    const now = Date.now();
    this.advance(now);
    if (now - this.lastSync >= N.catSyncSec * 1000) await this.syncCat(now);
    await this.saveDue(now, false);
    for (const t of this.teams) {
      t.expireFurs(now);
      if (this.ctl.playing && Math.random() < (N.catSyncSec / 60) * T.fur.shedPerMin) this.fur(t, 3 + Math.floor(Math.random() * 3), now);
    }
    await this.persist();
    if (this.players.size > 0 || this.unsaved.length > 0 || this.pendingChuru > 0) {
      const next = this.ctl.idle ? Infinity : this.ctl.endsAt;
      await this.ctx.storage.setAlarm(Math.max(now + 200, Math.min(next, now + N.catSyncSec * 1000)));
    }
  }

  // ───────── 판 진행
  /** 단계 시간이 지났으면 다음 단계로(밀려 있으면 여러 번) */
  private advance(now: number) {
    for (let guard = 0; guard < 6; guard++) {
      const p = this.ctl.due(now);
      if (!p) return;
      this.onPhase(p, now);
    }
  }

  private onPhase(p: Phase, now: number) {
    if (p === 'count') this.startCount(now);
    else if (p === 'result' && this.resultRound !== this.ctl.round) this.finish(now, false);
    else if (p === 'next') this.planShuffle();
    this.bcastRound(now);
  }

  /** 새 판 준비: 팀 냥님·광석·지갑·옷을 처음으로, 팀 옮기기 예약된 사람은 다시 접속시킴 */
  private startCount(now: number) {
    for (const [ws, a] of [...this.players]) {
      const f = this.forceTeam.get(a.id);
      if (f && f.team !== a.team && f.until > now) { this.drop(ws, a, true); this.recent.delete(a.id); try { ws.close(CLOSE.team, 'team'); } catch { /* */ } }
    }
    for (const t of this.teams) { t.reset(); t.bots.newRound(now); }
    for (const [ws, a] of this.players) {
      a.w = STARTER(); a.rfed = 0; a.hitAt = 0; a.tribAt = 0; a.furCnt = 0;
      const sp = MAP_POINTS.spawn;
      a.x = sp.x + (Math.random() - 0.5) * 6; a.z = sp.z; a.zone = 'village'; a.mt = now;
      if (a.outfit !== 'miner') this.setOutfit(a, 'miner');
      this.send(ws, { t: 'fix', x: a.x, z: a.z });
      this.sendWallet(ws, a);
      this.keep(ws, a);
    }
    this.fillBots();
    this.sendCats(now);
  }

  /** 판이 끝남(시간 다 됨 또는 목표 크기). 이긴 팀·MVP 를 정하고 결과 단계로 */
  private finish(now: number, byTarget: boolean) {
    const [a, b] = [this.teams[0].cat, this.teams[1].cat];
    const win = byTarget ? (reached(a, b) ?? winner(a, b)) : winner(a, b);
    let mvp: Nick | null = null, best = 0;
    if (win !== -1) for (const p of this.players.values()) if (p.team === win && p.rfed > best) { best = p.rfed; mvp = p.nick; }
    this.last = { win, byTarget, mvp };
    this.resultRound = this.ctl.round;
    this.bestSize = Math.max(this.bestSize, a.size, b.size);
    if (byTarget) { this.ctl.set('result', now); void this.ctx.storage.setAlarm(this.ctl.endsAt); } // 일찍 끝났으니 알람을 결과 끝으로
    this.sendCats(now);
  }

  /** 다음 판 사이에 팀 다시 섞기 예약: 사람 수 차이 1 이하, 지난 판 조공 1·2등은 다른 팀 */
  private planShuffle() {
    const list = [...this.players.values()].map((a) => ({ id: a.id, fed: a.rfed, team: a.team }));
    if (list.length < 2) return;
    const until = Date.now() + (R.nextSec + 5) * 1000;
    for (const [id, team] of rebalance(list)) this.forceTeam.set(id, { team, until });
  }

  /** 팀마다 AI 를 몇 명 채울지 알려 준다 */
  private fillBots() {
    const need = this.players.size === 0 ? [0, 0] : botsNeeded([this.humans(0).length, this.humans(1).length]);
    this.teams[0].bots.setTarget(need[0]);
    this.teams[1].bots.setTarget(need[1]);
  }

  private touchBots(now: number) { for (const t of this.teams) t.bots.touch(now); }

  private members(t: TeamId): number { return this.humans(t).length + this.teams[t].bots.targetCount; } // 사람 + 채워질 AI

  // ───────── 행동 처리
  private onMove(ws: WebSocket, a: Att, m: Extract<ClientMsg, { t: 'move' }>, now: number) {
    if (!moveOk(a.x, a.z, a.mt, m.x, m.z, now)) {
      this.send(ws, { t: 'fix', x: a.x, z: a.z }); // 너무 빠르거나 맵 밖 → 원래 자리로
      return;
    }
    a.x = m.x; a.z = m.z; a.yaw = m.yaw; a.a = m.a; a.mt = now;
    const zone = zoneOf(m.x, m.z) ?? a.zone;
    if (zone !== a.zone) { a.zone = zone; this.onZoneChange(ws, a); }
    if (a.zone === 'mine' && a.outfit !== 'miner') this.setOutfit(a, 'miner'); // 광산에 들어가면 광부복
    this.dirtyPos.add(ws);
    this.schedulePos();
  }

  private schedulePos() {
    if (!this.flushTimer) this.flushTimer = setTimeout(() => this.flushPos(), 1000 / N.posHz);
  }

  private onHit(ws: WebSocket, a: Att, i: number, now: number) {
    const r = mineHit(this.teams[a.team].ores, a, i, now);
    if (r.no) return this.no(ws, r.no, 'hit');
    if (r.hp !== undefined) this.send(ws, { t: 'hp', i, hp: r.hp });
    if (r.got === undefined) return;
    this.send(ws, { t: 'mined', i, got: r.got });
    this.sendWallet(ws, a);
    this.bcast(a.team, { t: 'ore', i, hp: 0, back: r.back ?? 0 });
  }

  private onTribute(ws: WebSocket, a: Att, want: number, now: number) {
    const t = this.teams[a.team];
    if (now - a.tribAt < T.tributeSec * 1000) return this.no(ws, 'wait', 'tribute');
    if (!nearCatFace(a.x, a.z, t.size)) return this.no(ws, 'far', 'tribute'); // 얼굴 앞에서만
    if (a.outfit !== 'butler') return this.no(ws, 'suit', 'tribute'); // 집사 정장만
    const n = Math.min(want, a.w.churu);
    if (n <= 0) return this.no(ws, 'poor', 'tribute');
    a.tribAt = now;
    a.w.churu -= n; a.fed += n; a.total += n; a.rfed += n;
    a.dirty = true; a.fedDirty = true;
    this.pendingChuru += n;
    this.sendWallet(ws, a);
    this.bcast(a.team, { t: 'fed', n: a.n, count: n });
    this.feedTeam(a.team, n, 1, now);
    let drop = 0;
    for (let k = 0; k < n; k++) if (Math.random() < T.fur.chancePerChuru) drop++; // 먹을 때 가끔 털이 떨어진다
    if (drop > 0) this.fur(t, drop, now);
  }

  /** AI 가 바친 츄르(방 안에서만 계산, 사람과 같은 배율 × aiShare) */
  private feedAi(team: TeamId, n: number) {
    if (this.ctl.playing) this.feedTeam(team, n, R.aiShare, Date.now());
  }

  /** 한 팀 냥님에게 츄르 n 개 반영. 목표 크기에 닿으면 판 끝 */
  private feedTeam(team: TeamId, n: number, share: number, now: number) {
    const mine = this.teams[team], rival = this.teams[team === 0 ? 1 : 0];
    mine.feed(n * share, feedFactor(this.members(team), mine.cat, rival.cat, this.ctl.remainSec(now)));
    this.markCat();
    if (reached(this.teams[0].cat, this.teams[1].cat) !== null) { this.finish(now, true); this.bcastRound(now); }
  }

  private onPick(ws: WebSocket, a: Att, id: number, now: number) {
    const why = pickFur(this.teams[a.team].furs, a, id, now);
    if (why) return this.no(ws, why, 'pick');
    this.sendWallet(ws, a);
    this.bcast(a.team, { t: 'furGone', id, by: a.n });
  }

  /** 옷 바꾸기: 광부복은 어디서나, 정장은 마을의 옷장 앞에서만. 안 되면 본인에게 지금 옷을 다시 알려 줌 */
  private onOutfit(ws: WebSocket, a: Att, o: OutfitId) {
    if (o === a.outfit) return;
    if (o === 'butler' && !nearWardrobe(a.x, a.z)) { this.no(ws, 'far', 'outfit'); this.send(ws, { t: 'outfit', n: a.n, o: a.outfit }); return; }
    this.setOutfit(a, o);
  }

  private setOutfit(a: Att, o: OutfitId) {
    a.outfit = o;
    this.bcast(a.team, { t: 'outfit', n: a.n, o });
  }

  private fur(t: TeamState, n: number, now: number) {
    const list = t.dropFur(n, now);
    if (list.length) this.bcast(t.id, { t: 'fur', f: list });
  }

  // ───────── 위치 중계: 바뀐 사람만 모아서, 같은 팀·같은 구역 사람에게만
  private flushPos() {
    this.flushTimer = null;
    const rows: Record<ZoneId, PosRow[]>[] = [{ village: [], mine: [] }, { village: [], mine: [] }];
    let any = false;
    for (const ws of this.dirtyPos) {
      const a = this.players.get(ws);
      if (a) { rows[a.team][a.zone].push([a.n, q10(a.x), q10(a.z), yaw8(a.yaw), a.a]); any = true; }
    }
    for (const t of this.teams) for (const r of t.bots.takeRows()) { rows[t.id][r.zone].push(r.row); any = true; }
    this.dirtyPos.clear();
    if (!any) return;
    const text = rows.map((r) => ({
      village: r.village.length ? JSON.stringify({ t: 'pos', p: r.village } satisfies ServerMsg) : null,
      mine: r.mine.length ? JSON.stringify({ t: 'pos', p: r.mine } satisfies ServerMsg) : null,
    }));
    for (const [ws, a] of this.players) {
      const s = text[a.team][a.zone];
      if (s) this.sendText(ws, s);
    }
  }

  /** 사람이 마을↔광산을 넘음: 같은 팀 전체에 '마지막 위치 + 새 구역'을 한 번, 넘어온 본인에게는 새 구역 사람들 위치를 한 번 */
  private onZoneChange(ws: WebSocket, a: Att) {
    this.bcast(a.team, { t: 'zone', n: a.n, zone: a.zone, x: Math.round(a.x * 10) / 10, z: Math.round(a.z * 10) / 10 });
    const rows: PosRow[] = [];
    for (const [other, o] of this.players) {
      if (other !== ws && o.team === a.team && o.zone === a.zone) rows.push([o.n, q10(o.x), q10(o.z), yaw8(o.yaw), o.a]);
    }
    if (rows.length) this.send(ws, { t: 'pos', p: rows });
  }

  // ───────── 냥님 상태·판 상태 알리기
  private catView(team: TeamId, now: number): CatView {
    return this.teams[team].view(this.base, this.teams[team === 0 ? 1 : 0], now, this.day);
  }

  /** 냥님이 바뀌었다: 팀마다 최신 상태를 모아서 msgSec 에 한 번만 보낸다 */
  private markCat() {
    if (!this.catTimer) this.catTimer = setTimeout(() => { this.catTimer = null; this.sendCats(Date.now()); }, R.msgSec * 1000);
  }

  private sendCats(now: number) {
    for (const t of this.teams) this.bcast(t.id, { t: 'cat', c: this.catView(t.id, now) });
  }

  private roundMsg(a: Att, now: number): RoundMsg {
    return makeRoundMsg(this.ctl, this.teams, [this.members(0), this.members(1)], this.last, a.team, now);
  }

  private bcastRound(now: number) {
    for (const [ws, a] of this.players) this.send(ws, { t: 'round', r: this.roundMsg(a, now) });
  }

  // ───────── 고양이 서버와 맞추기(방 배정·오늘 순위용. 냥님 성장은 여기서 하지 않음)
  private async syncCat(now: number) {
    this.lastSync = now;
    const name = this.name;
    if (!name) return;
    const sent = this.pendingChuru, left = this.leftFeeders;
    const { report, marked } = makeReport(this.players.values(), left, { room: name, now, day: this.day, count: this.players.size, churu: sent, bestSize: this.bestSize });
    const sentBest = this.bestSize;
    this.leftFeeders = [];
    try {
      const c = (await catStub(this.env).sync(report)) as CatView;
      this.pendingChuru -= sent;
      if (this.bestSize === sentBest) this.bestSize = 0;
      this.base = c;
      if (c.day !== this.day) this.newDay(c.day);
      this.sendCats(now);
    } catch (e) {
      console.error('고양이 서버 연결 실패', e);
      for (const a of marked) a.fedDirty = true;
      this.leftFeeders.push(...report.feeders.filter((f) => !marked.some((a) => a.id === f[0])));
    }
  }

  /** 새벽 초기화: 개인 "오늘 바친 츄르"만 0 (판은 계속) */
  private newDay(day: string) {
    this.day = day;
    this.leftFeeders = [];
    for (const [ws, a] of this.players) { a.day = day; a.fed = 0; a.fedDirty = false; a.dirty = true; this.keep(ws, a); }
    for (const t of this.teams) this.bcast(t.id, { t: 'reset', day });
  }

  // ───────── 저장
  private async saveDue(now: number, all: boolean, extra: PlayerSave[] = []) {
    const gone = [...this.unsaved.splice(0), ...extra];
    this.unsaved.push(...(await saveRows(this.env.DB, this.players.values(), gone, now, all)));
  }

  /** 판 상태 저장(잠들었다 깨도 이어가게). 냥님 몸무게·판 시계만 */
  private async persist() {
    if (this.players.size === 0) return;
    const c = this.ctl;
    await saveSnap(this.ctx.storage, { ctl: { phase: c.phase, round: c.round, startedAt: c.startedAt, endsAt: c.endsAt }, g: [this.teams[0].growth, this.teams[1].growth], day: this.day, last: this.last, resultRound: this.resultRound });
  }

  private async restore() {
    this.name = (await this.ctx.storage.get<string>('name')) ?? null; // 잠에서 깬 방은 이름부터 다시 읽는다
    const s = await loadSnap(this.ctx.storage);
    if (!s) { this.ctl.open(Date.now()); return; }
    Object.assign(this.ctl, s.ctl);
    this.teams[0].growth = s.g[0]; this.teams[1].growth = s.g[1];
    this.day = s.day; this.last = s.last; this.resultRound = s.resultRound;
  }

  // ───────── 나가기
  /** 사람 빼기. save 면 바로 D1 에 저장(나갈 때) */
  private drop(ws: WebSocket, a: Att, save: boolean) {
    if (!this.players.delete(ws)) return;
    this.dirtyPos.delete(ws);
    if (a.fedDirty) this.leftFeeders.push([a.id, a.nick[0], a.nick[1], a.fed]);
    this.bcast(a.team, { t: 'leave', n: a.n });
    this.recent.set(a.id, { att: a, round: this.ctl.round, until: Date.now() + 60_000 });
    if (this.recent.size > 40) for (const [k, v] of this.recent) if (v.until < Date.now()) this.recent.delete(k);
    if (this.players.size === 0) { // 사람이 다 나가면 AI 도 나가고, 판도 멈춤
      for (const t of this.teams) t.bots.stop();
      this.ctl.close();
    } else { this.fillBots(); this.bcastRound(Date.now()); }
    if (save && a.dirty) this.ctx.waitUntil(this.saveDue(Date.now(), false, [toSave(a)]));
  }

  // ───────── 작은 도구들
  private humans(t: TeamId): Att[] {
    const out: Att[] = [];
    for (const a of this.players.values()) if (a.team === t) out.push(a);
    return out;
  }

  private keep(ws: WebSocket, a: Att) {
    this.players.set(ws, a);
    ws.serializeAttachment(a);
  }

  private async ensureName(room: string) {
    if (this.name) return;
    this.name = (await this.ctx.storage.get<string>('name')) ?? null;
    if (!this.name) { this.name = room; await this.ctx.storage.put('name', room); }
  }

  private async ensureAlarm() {
    if ((await this.ctx.storage.getAlarm()) === null) await this.ctx.storage.setAlarm(Date.now() + 500);
  }

  private no(ws: WebSocket, why: NoReason, what: ClientMsg['t']) { this.send(ws, { t: 'no', why, what }); }
  private sendWallet(ws: WebSocket, a: Att) { this.send(ws, { t: 'wallet', w: a.w, todayFed: a.fed }); }
  private send(ws: WebSocket, m: ServerMsg) { this.sendText(ws, JSON.stringify(m)); }
  private sendText(ws: WebSocket, s: string) { try { ws.send(s); } catch { /* 닫히는 중 */ } }

  /** 한 팀에게만 보내기(except 는 빼고) */
  private bcast(team: TeamId, m: ServerMsg, except?: WebSocket) {
    const s = JSON.stringify(m);
    for (const [ws, a] of this.players) if (a.team === team && ws !== except) this.sendText(ws, s);
  }
}
