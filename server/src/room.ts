// 방 서버(방마다 하나, 최대 16명). 팀 대결: 한 방에 두 팀이 같은 마을·광산을 각자 복사본처럼 쓰고(서로 안 보임) 각자 냥님을 키워 8분 안에 더 크게 키운 팀이 이긴다. 판은 반복된다.
// 대기실(lobby)에서 준비한 사람이 생기면 카운트다운 → 판 → 결과 → 다음 판(준비한 사람은 자동 참가). 설계: docs/팀대결-설계.md
// 서버 시간 아끼기: 판 단계는 알람 한 번으로 넘기고, 준비한 사람이 없으면 대기실로 돌아가 잠든다(웹소켓 Hibernation). 자리 비운 사람은 쉬기 → 오래면 연결 끊기.
// 파일 나눔: 판 시계 roomRound · 팀(냥님·광석·털·AI) roomTeam · 사람 정보 roomAtt · 행동 계산 roomActs · 위치 중계 roomPos · 고양이 서버 보고 roomLink
import { RoomBase } from './roomBase';
import type { Env } from './env';
import { info, toSave } from './roomMap';
import { loadPlayer, type PlayerSave } from './db';
import { makeAtt, saveRows, freeNumber, freeColor, resetForRound, type Att } from './roomAtt';
import { PosRelay, zoneRows } from './roomPos';
import { CatLink } from './roomLink';
import { RoundCtl, pickMvp, makeRoundMsg, makeSnap, saveSnap, loadSnap, dropSnap, chooseTeam, type RoundResult } from './roomRound';
import { RoomVein } from './roomVein';
import { TeamState } from './roomTeam';
import { buyChuru, upgradePick, mineHit, pickFur } from './roomActs';
import { RULES } from '../../shared/rules';
import { zoneOf } from '../../shared/mapPoints';
import { botsNeeded, feedFactor, rebalance, reached, winner, type Phase, type TeamId } from '../../shared/round';
import { CLOSE, PROTOCOL_VERSION, type CatView, type ClientMsg, type Nick, type OutfitId, type RoundMsg, type ServerMsg } from '../../shared/protocol';
import { parseClientMsg, parseNick, parseColor, takeToken, tooManyStrikes, moveOk, nearCatFace, nearWardrobe } from './roomCheck';

const T = RULES.town;
const N = RULES.net;
const R = RULES.round;
const RECENT_MS = 60_000; // 끊긴 사람을 이만큼 기억했다가, 같은 판으로 돌아오면 팀·지갑을 이어 준다

export class RoomDO extends RoomBase {
  private name: string | null = null;
  private ctl = new RoundCtl();
  private vein = new RoomVein(this.ctl, (m) => this.bcastAll(m)); // 반짝 광맥(두 팀 같은 광석, roomVein.ts)
  private teams: [TeamState, TeamState];
  private last: RoundResult = { win: -1, byTarget: false, mvp: null };
  private resultRound = -1; // 결과를 이미 낸 판 번호
  private recent = new Map<string, { att: Att; round: number; until: number }>();
  private link = new CatLink(); // 고양이 서버에 보낼 합계·받은 날짜와 순위
  private pos: PosRelay;
  private unsaved: PlayerSave[] = []; // D1 에 못 쓴, 이미 나간 사람 것(다음 알람에 다시)
  private snapDirty = true; // 판 상태가 바뀌어 storage 에 다시 써야 하나
  private shedAt = 0; // 마지막으로 털 빠짐을 굴린 시각
  private catTimer: ReturnType<typeof setTimeout> | null = null;
  private scale = 1; // 시험용 시간 배율(env.ROUND_SCALE, 없으면 1)

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    for (const ws of ctx.getWebSockets()) { const a = ws.deserializeAttachment() as Att | null; if (a) this.players.set(ws, a); }
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('p', 'q')); // 'p' → 'q' 는 서버를 깨우지 않고 자동 답장
    const api = (t: TeamId) => ({
      broadcast: (m: ServerMsg) => this.bcast(t, m),
      catSize: () => this.teams[t].size,
      playing: () => this.ctl.playing,
      addChuru: (n: number) => this.feedAi(t, n),
      usedNumbers: () => new Set(this.humans(t).map((a) => a.n)),
      usedColors: () => new Set(this.humans(t).map((a) => a.color)),
      humans: () => this.humans(t).map((a) => ({ x: a.x, z: a.z })),
      schedulePos: () => this.pos.schedule(),
      remainSec: () => this.ctl.remainSec(Date.now()), lead: () => this.teams[t].size / this.teams[t === 0 ? 1 : 0].size, vein: () => this.vein.current(Date.now()),
    });
    this.teams = [new TeamState(0, api(0)), new TeamState(1, api(1))];
    this.pos = new PosRelay(this.players, this.teams, (ws, s) => this.sendText(ws, s));
    this.scale = this.ctl.scale = Math.min(1, Math.max(0.01, Number(env.ROUND_SCALE) || 1));
    if (this.players.size > 0) { // 잠들었다 깸: 판 상태를 다시 읽고 인원에 맞춘다
      for (const t of this.teams) t.bots.clearGhosts();
      ctx.blockConcurrencyWhile(async () => { await this.restore(); this.settle(Date.now()); });
    }
  }

  // ───────── 접속(입구 Worker 가 X-Player·X-Room 을 붙여서 넘겨준다)
  async fetch(req: Request): Promise<Response> {
    if (req.headers.get('Upgrade') !== 'websocket') return new Response('웹소켓만 받음', { status: 426 });
    const pid = req.headers.get('X-Player');
    const room = req.headers.get('X-Room');
    if (!pid || !room) return new Response('잘못된 요청', { status: 400 });
    const q = new URL(req.url).searchParams;
    if (Number(q.get('v')) !== PROTOCOL_VERSION) return new Response('새로고침 필요', { status: 409 });
    await this.ensureName(room);
    // 처음 온 사람만 저장된 닉네임·누적 조공을 읽는다. 이 줄 뒤로는 기다림(await) 없이 한 번에 끝낸다 — 동시에 온 두 사람이 같은 팀·같은 번호를 집지 않게
    const row = this.carryOf(pid, Date.now()) ? null : await loadPlayer(this.env.DB, pid).catch(() => null); // 저장소가 막혀도 접속은 된다(새 지갑으로)
    const now = Date.now(), c = this.carryOf(pid, now);
    if (c?.ws) { // 같은 아이디가 아직 접속해 있다(새로고침 등): 옛 연결을 닫고 이어받는다. 잠깐 0명이 돼도 판은 그대로
      this.drop(c.ws, c.att, false, true);
      try { c.ws.close(CLOSE.duplicate, 'dup'); } catch { /* 이미 닫힘 */ }
    }
    const team = this.players.size >= RULES.room.capacity ? null
      : chooseTeam([this.humans(0).length, this.humans(1).length], [this.teams[0].growth.mass, this.teams[1].growth.mass], c?.att.team ?? null);
    if (team === null) { this.settle(now); return new Response('방이 꽉 참', { status: 503 }); }
    const n = freeNumber(this.players.values());
    const saved: PlayerSave | null = c?.att ?? row;
    const nick: Nick = q.has('nick') ? parseNick(q.get('nick')) : (saved?.nick ?? [0, 0]);
    const color = freeColor(this.humans(team), q.has('c') ? parseColor(q.get('c')) : (saved?.color ?? 0), n);
    const carry = c && c.att.team === team ? c.att : null; // 원래 팀이 꽉 차 다른 팀으로 가면 지갑·자리는 처음부터
    const a = makeAtt({ pid, team, n, nick, color, day: this.link.day, saved, carry, now });
    if (this.ctl.idle) { this.ctl.open(); for (const t of this.teams) t.reset(); this.snapDirty = true; } // 빈 방에 첫 사람: 대기실부터
    a.ready = c ? c.att.ready : this.ctl.phase === 'play'; // 이어받으면 그대로 · 새로 온 사람은 판 중간이면 바로 참여, 그 밖에는 준비를 눌러야 함

    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair) as [WebSocket, WebSocket];
    this.ctx.acceptWebSocket(server);
    this.keep(server, a);
    this.welcome(server, a, now);
    if (a.ready) this.touchBots(now); // 준비한 사람이 왔을 때만 AI 를 깨운다
    this.link.urgent = true;
    this.settle(now);
    await this.plan(now);
    return new Response(null, { status: 101, webSocket: client });
  }

  /** 이어받을 정보: 같은 아이디가 아직 접속해 있거나(ws 있음), 이번 판에서 방금 끊긴 사람 */
  private carryOf(pid: string, now: number): { att: Att; ws: WebSocket | null } | null {
    for (const [ws, a] of this.players) if (a.id === pid) return { att: a, ws };
    const b = this.recent.get(pid);
    return b && b.until > now && b.round === this.ctl.round ? { att: b.att, ws: null } : null;
  }

  /** 본인에게 자기 팀의 세상(사람·AI·광석·털·냥님·판 상태)을 통째로 보내고, 팀원들에게 들어왔다고 알린다 */
  private welcome(ws: WebSocket, a: Att, now: number) {
    const t = this.teams[a.team];
    this.send(ws, {
      t: 'welcome', v: PROTOCOL_VERSION, me: a.n, room: this.name ?? '',
      wallet: a.w, todayFed: a.fed,
      miners: this.humans(a.team).map(info).concat(t.bots.infos()),
      ores: t.oreViews(now), furs: t.furViews(),
      cat: this.catView(a.team, now), team: a.team, round: this.roundMsg(a, now), vein: this.vein.view(now),
    });
    this.bcast(a.team, { t: 'join', m: info(a) }, ws);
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
    if (a.ready) this.touchBots(now); // 준비한 진짜 사람이 움직이는 동안만 AI 가 돈다
    if (m.t === 'hit' || m.t === 'buy' || m.t === 'tribute' || m.t === 'pick' || m.t === 'upgrade') {
      if (this.ctl.phase !== 'play' || !a.ready) { this.no(ws, this.ctl.phase === 'play' ? 'notready' : 'round', m.t); return; } // 판 중이고 준비한 사람만 캐고·사고·바친다
    }
    switch (m.t) {
      case 'move': this.onMove(ws, a, m, now); break;
      case 'hit': this.onHit(ws, a, m.i, now); break;
      case 'buy': { const r = buyChuru(a, m.n); if (r) this.no(ws, r, 'buy'); else this.sendWallet(ws, a); break; }
      case 'tribute': this.onTribute(ws, a, m.n, now); break;
      case 'pick': this.onPick(ws, a, m.id, now); break;
      case 'upgrade': { const r = upgradePick(a); if (r) this.no(ws, r, 'upgrade'); else this.sendWallet(ws, a); break; }
      case 'outfit': this.onOutfit(ws, a, m.o); break;
      case 'ready': this.onReady(ws, a, m.v, now); break;
      case 'emote':
        if (now - a.emoteAt < N.emoteSec * 1000) return;
        a.emoteAt = now;
        this.bcast(a.team, { t: 'emote', n: a.n, e: m.e }); this.teams[a.team].bots.hear(a.x, a.z, m.e);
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

  // ───────── 알람: 단계가 끝나는 시각 또는 다음 보고 시각 — 판 진행, 자리 비움 정리, 고양이 서버 보고, 저장, 털
  async alarm(): Promise<void> {
    const now = Date.now();
    this.advance(now);
    this.restIdle(now);
    if (this.link.due(now, this.syncEvery())) await this.syncCat(now);
    await this.saveDue(now, false);
    this.shed(now);
    if (this.snapDirty) await this.persist();
    await this.plan(now);
  }

  /** 고양이 서버에 보고하는 간격: 판이 도는 동안은 자주, 대기실은 뜸하게(그 사이 방이 잠든다) */
  private syncEvery(): number {
    return (this.players.size > 0 && this.ctl.phase === 'lobby' ? N.lobbySyncSec : N.catSyncSec) * 1000;
  }

  /** 다음에 깨어날 시각 = 단계가 끝날 때와 다음 보고 때 중 이른 쪽. 빈 방이고 남은 일이 없으면 더 깨어나지 않는다 */
  private plan(now: number): Promise<void> | void {
    if (this.players.size === 0 && this.unsaved.length === 0 && this.link.pending <= 0 && !this.link.urgent) return;
    const at = Math.min(this.ctl.endsAt || Infinity, this.link.nextAt(now, this.syncEvery()));
    return this.ctx.storage.setAlarm(Math.max(now + 200, at));
  }

  /** 한참 아무것도 안 한 사람 정리: 준비한 사람은 쉬기로(판이 끝없이 도는 것 방지), 쉬는 사람은 더 오래면 연결을 끊는다(화면을 누르면 다시 접속) */
  private restIdle(now: number) {
    let changed = false;
    for (const [ws, a] of [...this.players]) {
      const quiet = now - a.tokAt; // 마지막으로 무언가 보낸 뒤 지난 시간('p' 살아 있음 확인은 세지 않음)
      if (a.ready && quiet > R.afkSec * 1000 * this.scale) { a.ready = false; this.keep(ws, a); this.no(ws, 'afk', 'ready'); changed = true; }
      else if (!a.ready && quiet > R.idleKickSec * 1000 * this.scale) { this.drop(ws, a, true, true); try { ws.close(CLOSE.idle, 'idle'); } catch { /* */ } changed = true; }
    }
    if (changed) this.settle(now);
  }

  /** 오래된 털 치우기 + 판 중에는 가끔 털이 빠진다(지난 시간에 비례한 확률) */
  private shed(now: number) {
    const dt = this.shedAt ? Math.min(N.catSyncSec, (now - this.shedAt) / 1000) : 0;
    this.shedAt = now;
    for (const t of this.teams) {
      t.expireFurs(now);
      if (this.ctl.playing && Math.random() < (dt / 60) * T.fur.shedPerMin) this.fur(t, 3 + Math.floor(Math.random() * 3), now);
    }
  }

  // ───────── 판 진행
  /** 단계 시간이 지났으면 다음 단계로(밀려 있으면 여러 번) */
  private advance(now: number) {
    for (let guard = 0; guard < 6; guard++) {
      const prev = this.ctl.phase, p = this.ctl.due(now);
      if (!p) return;
      this.onPhase(p, prev, now);
    }
  }

  private onPhase(p: Phase, prev: Phase, now: number) {
    this.snapDirty = true;
    if ((p === 'count' || p === 'play') && this.readyCount() === 0) { this.toLobby(now); return; } // 안전망: 준비한 사람 없이 판을 열지 않는다
    if (p === 'count') this.startCount(now, prev === 'next');
    else if (p === 'result' && this.resultRound !== this.ctl.round) this.finish(now, false);
    this.bcastRound(now);
  }

  /** 새 판 준비: 팀 냥님·광석·지갑·옷·자리를 처음으로. 이어지는 판(shuffle)이면 팀을 다시 섞는다 */
  private startCount(now: number, shuffle: boolean) {
    const moves = shuffle ? this.shufflePlan() : new Map<string, TeamId>(); // 지난 판 조공 수로 정하므로 지갑을 지우기 전에
    for (const t of this.teams) { for (const m of t.reset()) this.bcast(t.id, m); t.bots.newRound(now); } // 지난 판 광석·털을 화면에서도 지움
    const all = [...this.players], butlers = new Set<Att>();
    for (const [, a] of all) { if (a.outfit !== 'miner') butlers.add(a); resetForRound(a, now); a.outfit = 'miner'; }
    for (const [ws, a] of all) { const to = moves.get(a.id); if (to !== undefined && to !== a.team) this.moveTeam(ws, a, to, now); }
    for (const [ws, a] of all) {
      if (butlers.has(a)) this.bcast(a.team, { t: 'outfit', n: a.n, o: 'miner' });
      this.send(ws, { t: 'fix', x: a.x, z: a.z });
      this.sendWallet(ws, a);
      this.keep(ws, a);
    }
    this.fillBots();
    this.sendCats(now);
  }

  /** 다음 판 팀 다시 섞기(준비한 사람이 둘 이상일 때): 사람 수 차이 1 이하, 지난 판 조공 1·2등은 다른 팀 */
  private shufflePlan(): Map<string, TeamId> {
    const list = this.readyHumans().map((a) => ({ id: a.id, fed: a.rfed, team: a.team }));
    return list.length < 2 ? new Map() : rebalance(list);
  }

  /** 팀 옮기기: 연결은 그대로 두고, 옛 팀에는 나갔다고 알리고 본인에게 새 팀의 세상을 통째로 다시 보낸다 */
  private moveTeam(ws: WebSocket, a: Att, to: TeamId, now: number) {
    this.bcast(a.team, { t: 'leave', n: a.n }, ws);
    a.team = to;
    a.color = freeColor(this.humans(to).filter((o) => o !== a), a.color, a.n);
    this.welcome(ws, a, now);
  }

  /** 판이 끝남(시간 다 됨 또는 목표 크기). 이긴 팀·MVP 를 정하고 결과 단계로 */
  private finish(now: number, byTarget: boolean) {
    const [a, b] = [this.teams[0].cat, this.teams[1].cat];
    const win = byTarget ? (reached(a, b) ?? winner(a, b)) : winner(a, b);
    this.last = { win, byTarget, mvp: win === -1 ? null : pickMvp(this.readyHumans(win)) };
    this.resultRound = this.ctl.round;
    this.link.best = Math.max(this.link.best, a.size, b.size);
    if (byTarget) this.go('result', now); // 일찍 끝났으니 시계를 결과 단계로
    this.sendCats(now);
  }

  // ───────── 준비 · 대기실
  /** 준비 누르기/쉬기. 판 시계는 settle 이 맞춘다 */
  private onReady(ws: WebSocket, a: Att, v: boolean, now: number) {
    if (a.ready === v || now - (a.readyAt ?? 0) < 1000) return; // 1초에 한 번만(켰다 껐다 도배 막기)
    a.ready = v; a.readyAt = now;
    if (v) this.touchBots(now);
    this.keep(ws, a);
    this.settle(now);
  }

  /**
   * 사람 수·준비 수가 바뀔 때마다 부르는 한 곳(접속·나감·준비·쉬기·잠에서 깸). 판 시계와 AI 수를 지금 인원에 맞춘다:
   * 아무도 없으면 멈춤 · 준비한 사람이 없으면 대기실 · 대기실인데 준비한 사람이 있으면 카운트다운 시작.
   */
  private settle(now: number) {
    if (this.players.size === 0) {
      for (const t of this.teams) t.bots.stop();
      this.ctl.close();
      void dropSnap(this.ctx.storage);
      return;
    }
    const ready = this.readyCount();
    if (ready === 0 && this.ctl.phase !== 'lobby') { this.toLobby(now); return; }
    if (ready > 0 && this.ctl.phase === 'lobby') this.go('wait', now);
    this.fillBots();
    this.bcastRound(now);
  }

  /** 단계를 지금 바꾼다(알람을 새 시각에 맞추고 바로 저장) */
  private go(p: Phase, now: number) {
    this.ctl.set(p, now);
    void this.plan(now);
    void this.persist();
  }

  /** 준비한 사람이 없다(AI 만 남음): 대기실로 바로 초기화 — 냥님·광석·AI 모두 처음으로 */
  private toLobby(now: number) {
    this.ctl.toLobby();
    this.snapDirty = true;
    for (const t of this.teams) { t.bots.stop(); for (const m of t.reset()) this.bcast(t.id, m); }
    this.fillBots();
    this.sendCats(now);
    this.bcastRound(now);
  }

  /** 준비한 진짜 사람(팀별 또는 전체) */
  private readyHumans(t?: TeamId): Att[] {
    return [...this.players.values()].filter((a) => a.ready && (t === undefined || a.team === t));
  }

  private readyCount(): number { return this.readyHumans().length; }

  /** 팀마다 AI 를 몇 명 채울지 알려 준다 */
  private fillBots() {
    const need = this.readyCount() === 0 ? [0, 0] : botsNeeded([this.readyHumans(0).length, this.readyHumans(1).length]);
    this.teams[0].bots.setTarget(need[0]);
    this.teams[1].bots.setTarget(need[1]);
  }

  private touchBots(now: number) { for (const t of this.teams) t.bots.touch(now); }

  private members(t: TeamId): number { return this.readyHumans(t).length + this.teams[t].bots.targetCount; } // 사람 + 채워질 AI

  // ───────── 행동 처리
  private onMove(ws: WebSocket, a: Att, m: Extract<ClientMsg, { t: 'move' }>, now: number) {
    if (!moveOk(a.x, a.z, a.mt, m.x, m.z, now)) {
      this.send(ws, { t: 'fix', x: a.x, z: a.z }); // 너무 빠르거나 맵 밖 → 원래 자리로
      return;
    }
    a.x = m.x; a.z = m.z; a.yaw = m.yaw; a.a = m.a; a.mt = now;
    const zone = zoneOf(m.x, m.z) ?? a.zone;
    if (zone !== a.zone) { // 마을↔광산을 넘음: 팀 전체에 '마지막 위치 + 새 구역'을 한 번, 본인에게는 새 구역 사람들 위치를 한 번
      a.zone = zone;
      this.bcast(a.team, { t: 'zone', n: a.n, zone, x: Math.round(a.x * 10) / 10, z: Math.round(a.z * 10) / 10 });
      const rows = zoneRows(this.players, ws, a, this.teams[a.team]);
      if (rows.length) this.send(ws, { t: 'pos', p: rows });
    }
    if (a.zone === 'mine' && a.outfit !== 'miner') this.setOutfit(a, 'miner'); // 광산에 들어가면 광부복
    this.pos.mark(ws);
  }

  private onHit(ws: WebSocket, a: Att, i: number, now: number) {
    const r = mineHit(this.teams[a.team].ores, a, i, now, this.vein.on(i, now)); // 값·신바람은 서버가 계산(roomActs)
    if (r.no) return this.no(ws, r.no, 'hit');
    if (r.hp !== undefined) this.send(ws, { t: 'hp', i, hp: r.hp, ...r.fv });
    if (r.got === undefined) return;
    this.send(ws, { t: 'mined', i, got: r.got, ...r.fv });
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
    this.link.pending += n;
    this.sendWallet(ws, a);
    this.bcast(a.team, { t: 'fed', n: a.n, count: n });
    this.feedTeam(a.team, n, 1, now);
    const drop = t.furRoll(n); // 먹을 때 가끔 털이 떨어진다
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
    this.snapDirty = true;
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

  // ───────── 냥님 상태·판 상태 알리기
  private catView(team: TeamId, now: number): CatView {
    return this.teams[team].view(this.link.base, this.teams[team === 0 ? 1 : 0], now, this.link.day);
  }

  /** 냥님이 바뀌었다: 팀마다 최신 상태를 모아서 msgSec 에 한 번만 보낸다 */
  private markCat() {
    if (!this.catTimer) this.catTimer = setTimeout(() => { this.catTimer = null; this.sendCats(Date.now()); }, R.msgSec * 1000);
  }

  private sendCats(now: number) {
    for (const t of this.teams) this.bcast(t.id, { t: 'cat', c: this.catView(t.id, now) });
  }

  private roundMsg(a: Att, now: number): RoundMsg {
    return makeRoundMsg(this.ctl, this.teams, [this.members(0), this.members(1)], this.last, a.team, now, { me: a.ready, n: this.readyCount() });
  }

  private bcastRound(now: number) {
    for (const [ws, a] of this.players) this.send(ws, { t: 'round', r: this.roundMsg(a, now) });
  }

  // ───────── 고양이 서버 보고(방 배정·오늘 순위·전국 냥님용. 팀 냥님 성장은 방 안에서 계산)
  private async syncCat(now: number) {
    if (!this.name) { this.link.urgent = false; return; }
    const r = await this.link.sync(this.env, this.name, this.players.values(), this.players.size, now);
    if (r.day) { // 새벽 초기화: 개인 "오늘 바친 츄르"만 0 (판은 계속)
      for (const [ws, a] of this.players) { a.day = r.day; a.fed = 0; a.fedDirty = false; a.dirty = true; this.keep(ws, a); }
      for (const t of this.teams) this.bcast(t.id, { t: 'reset', day: r.day });
    }
    if (r.ok) this.sendCats(now);
  }

  // ───────── 저장
  private async saveDue(now: number, all: boolean, extra: PlayerSave[] = []) {
    const gone = [...this.unsaved.splice(0), ...extra];
    this.unsaved.push(...(await saveRows(this.env.DB, this.players.values(), gone, now, all)).slice(-200)); // 저장소가 오래 막혀도 끝없이 쌓이지 않게
  }

  /** 판 상태 저장(잠들었다 깨도 이어가게): 판 시계·냥님 몸무게·마지막 결과·아직 안 보낸 합계 */
  private async persist() {
    if (this.players.size === 0) return;
    this.snapDirty = false;
    await saveSnap(this.ctx.storage, makeSnap(this.ctl, [this.teams[0].growth, this.teams[1].growth], this.link, this.last, this.resultRound));
  }

  private async restore() {
    this.name = (await this.ctx.storage.get<string>('name')) ?? null; // 잠에서 깬 방은 이름부터 다시 읽는다
    const s = await loadSnap(this.ctx.storage);
    if (!s) { this.ctl.open(); return; }
    Object.assign(this.ctl, s.ctl);
    this.teams[0].growth = s.g[0]; this.teams[1].growth = s.g[1];
    this.link.day = s.day; this.last = s.last; this.resultRound = s.resultRound;
    this.link.pending = s.pend ?? 0; this.link.best = s.best ?? 0;
  }

  // ───────── 나가기
  /** 사람 빼기. save 면 바로 D1 에 저장. quiet 면 판 시계를 건드리지 않는다(곧 이어받을 사람이거나, 부른 쪽이 settle 을 따로 부름) */
  private drop(ws: WebSocket, a: Att, save: boolean, quiet = false) {
    if (!this.players.delete(ws)) return;
    const now = Date.now();
    this.pos.forget(ws);
    if (a.fedDirty) this.link.left.push([a.id, a.nick[0], a.nick[1], a.fed]);
    this.link.urgent = true;
    this.bcast(a.team, { t: 'leave', n: a.n });
    this.recent.set(a.id, { att: a, round: this.ctl.round, until: now + RECENT_MS });
    if (this.recent.size > 40) for (const [k, v] of this.recent) if (v.until < now) this.recent.delete(k);
    if (save && a.dirty) this.ctx.waitUntil(this.saveDue(now, false, [toSave(a)]));
    if (!quiet) { this.settle(now); void this.plan(now); }
  }

  private async ensureName(room: string) {
    if (this.name) return;
    this.name = (await this.ctx.storage.get<string>('name')) ?? null;
    if (!this.name) { this.name = room; await this.ctx.storage.put('name', room); }
  }
}
