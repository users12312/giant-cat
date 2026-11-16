// 방 서버(방마다 하나, 최대 16명). 한 맵 대결: 두 팀이 같은 마을·광산에서 서로 보이며 각자 냥님을 키워 8분 안에 더 크게(목표 12배) 키운 팀이 이긴다. 판은 반복된다.
// 대기실(lobby)에서 준비한 사람이 생기면 카운트다운 → 판 → 결과 → 다음 판(준비한 사람은 자동 참가). 설계: docs/팀대결-설계.md · docs/한맵-계획.md
// 대기실 = 자유 시간: 누구나 캐고 바쳐 냥님을 키운다(목표 크기에서 멈춤, 승패·AI·광맥 없음). 판이 시작되면(count) 냥님·지갑은 처음부터, 판에서 대기실로 돌아오면 냥님 1배부터.
// 서버 시간 아끼기: 판 단계는 알람 한 번으로 넘기고, 준비한 사람이 없으면 대기실로 돌아가 잠든다(웹소켓 Hibernation). 자리 비운 사람은 쉬기 → 오래면 연결 끊기.
// 파일 나눔: 행동 처리 roomPlay(이 클래스의 부모) · 판 시계 roomRound · 팀(냥님·털·AI)·공용 광석 roomTeam · 사람 정보 roomAtt · 지갑 계산 roomActs · 위치 중계 roomPos · 고양이 서버 보고 roomLink
// 받는 사람: 방 전체 = join·leave·zone·outfit·ore·fed·emote·vein·round, 자기 팀 = fur·furGone·cat (shared/protocol.ts 주석)
import { RoomPlay } from './roomPlay';
import type { Env } from './env';
import { info, toSave } from './roomMap';
import { loadPlayer, type PlayerSave } from './db';
import { makeAtt, saveRows, freeNumber, resetForRound, toSpawn, queueSave, type Att } from './roomAtt';
import { PosRelay } from './roomPos';
import { pickMvp, makeRoundMsg, makeSnap, saveSnap, loadSnap, dropSnap, chooseTeam, type RoundResult } from './roomRound';
import { TeamState, oreViews, resetOres, loadOres } from './roomTeam';
import { forgetCuts } from './roomClaim';
import { RULES } from '../../shared/rules';
import { botsNeeded, feedFactor, rebalance, reached, winner, type Phase, type TeamId } from '../../shared/round';
import { CLOSE, PROTOCOL_VERSION, type CatView, type Nick, type RoundMsg, type ServerMsg } from '../../shared/protocol';
import { parseClientMsg, parseNick, parseColor, takeToken, tooManyStrikes } from './roomCheck';

const T = RULES.town;
const N = RULES.net;
const R = RULES.round;
const RECENT_MS = 60_000; // 끊긴 사람을 이만큼 기억했다가, 같은 판으로 돌아오면 팀·지갑을 이어 준다

export class RoomDO extends RoomPlay {
  private name: string | null = null;
  private last: RoundResult = { win: -1, byTarget: false, mvp: null };
  private resultRound = -1; // 결과를 이미 낸 판 번호
  private recent = new Map<string, { att: Att; round: number; until: number }>();
  private unsaved: PlayerSave[] = []; // D1 에 못 쓴, 이미 나간 사람 것(다음 알람에 다시)
  private snapDirty = true; // 판 상태가 바뀌어 storage 에 다시 써야 하나
  private snapSoonAt = 0; // 자유 시간에 조공·깨짐이 있어 곧 저장할 시각(0 = 없음, net.snapSec)
  private flushAt = 0; // 나간 사람 저장(unsaved)을 마지막으로 D1 에 쓴 시각(net.saveGapSec)
  private shedAt = 0; // 마지막으로 털 빠짐을 굴린 시각
  private catTimer: ReturnType<typeof setTimeout> | null = null;
  private scale = 1; // 시험용 시간 배율(env.ROUND_SCALE, 없으면 1)

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    for (const ws of ctx.getWebSockets()) {
      const a = ws.deserializeAttachment() as Att | null;
      if (!a) continue;
      if (a.fish) { // 다시 켜짐: 무는 타이머는 사라졌으니 이 낚시는 끝난 것으로(남겨 두면 다음 던지기가 'wait' 로 막힘)
        a.fish = null; a.fishAt = Date.now(); ws.serializeAttachment(a);
        try { ws.send(JSON.stringify({ t: 'fish', miss: 'late' } satisfies ServerMsg)); } catch { /* 닫히는 중 */ }
      }
      this.players.set(ws, a);
    }
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('p', 'q')); // 'p' → 'q' 는 서버를 깨우지 않고 자동 답장
    const everyone = () => [...this.players.values()];
    const api = (t: TeamId) => ({
      broadcast: (m: ServerMsg) => this.bcastAll(m), // AI 알림(join·leave·zone·outfit·ore·fed·emote)은 모두 방 전체
      catSize: () => this.teams[t].size,
      playing: () => this.ctl.live(Date.now()),
      addChuru: (n: number) => this.feedAi(t, n),
      oreBroke: (i: number, n: number, now: number) => this.oreBroke(i, n, now), // AI 가 깬 광석도 사람과 같은 정산(roomPlay)
      usedNumbers: () => new Set(everyone().map((a) => a.n)),
      humans: () => everyone().map((a) => ({ x: a.x, z: a.z })), // 양 팀 사람 모두에게 비켜 준다
      schedulePos: () => this.pos.schedule(),
      remainSec: () => this.ctl.remainSec(Date.now()), lead: () => this.teams[t].size / this.teams[t === 0 ? 1 : 0].size, vein: () => this.vein.current(Date.now()),
    });
    this.teams = [new TeamState(0, api(0), this.ores), new TeamState(1, api(1), this.ores)];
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
    const row = this.carryOf(pid, Date.now()) ? null : (this.unsaved.find((r) => r.id === pid) ?? await loadPlayer(this.env.DB, pid).catch(() => null)); // 아직 못 쓴 나간 줄이 D1 보다 최신 // 저장소가 막혀도 접속은 된다(새 지갑으로)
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
    const color = q.has('c') ? parseColor(q.get('c')) : (saved?.color ?? 0); // 고른 색은 저장만. 보이는 안전모는 팀 색(roomMap.info)
    const carry = c && c.att.team === team ? c.att : null; // 원래 팀이 꽉 차 다른 팀으로 가면 지갑·자리는 처음부터
    const a = makeAtt({ pid, team, n, nick, color, day: this.link.day, saved, carry, now });
    if (this.ctl.idle) { this.ctl.open(); resetOres(this.ores); for (const t of this.teams) t.reset(); this.snapDirty = true; } // 빈 방에 첫 사람: 대기실부터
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

  /** 입구가 부름(RPC): 이 신분증이 다른 방에 새로 접속했다 → 여기 남은 옛 접속을 끊는다(신분증 하나 = 방 하나, 새 접속이 이김) */
  async kick(pid: string): Promise<boolean> {
    for (const [ws, a] of this.players) {
      if (a.id !== pid) continue;
      this.drop(ws, a, true);
      try { ws.close(CLOSE.duplicate, 'dup'); } catch { /* 이미 닫힘 */ }
      this.flushAt = 0; await this.saveDue(Date.now(), false); // 새 방이 D1 에서 최신 지갑·조공을 읽도록 먼저 쓴다
      return true;
    }
    return false;
  }

  /** 이어받을 정보: 같은 아이디가 아직 접속해 있거나(ws 있음), 이번 판에서 방금 끊긴 사람 */
  private carryOf(pid: string, now: number): { att: Att; ws: WebSocket | null } | null {
    for (const [ws, a] of this.players) if (a.id === pid) return { att: a, ws };
    const b = this.recent.get(pid);
    return b && b.until > now && b.round === this.ctl.round ? { att: b.att, ws: null } : null;
  }

  /**
   * 본인에게 세상을 통째로 보낸다: 방 안 모든 사람 + 두 팀 AI(team 으로 구분) · 공용 광석 · 우리 팀 털 · 우리 냥님 · 판 상태.
   * 방 전체에는 'join'(팀이 바뀐 사람이면 바뀐 MinerInfo 로 다시 — 폰은 같은 n 을 갈아 끼운다)
   */
  private welcome(ws: WebSocket, a: Att, now: number) {
    this.send(ws, {
      t: 'welcome', v: PROTOCOL_VERSION, me: a.n, room: this.name ?? '',
      wallet: a.w, todayFed: a.fed,
      miners: [...this.players.values()].map(info).concat(this.teams[0].bots.infos(), this.teams[1].bots.infos()),
      ores: oreViews(this.ores, now), furs: this.teams[a.team].furViews(),
      cat: this.catView(a.team, now), team: a.team, round: this.roundMsg(a, now), vein: this.vein.view(now),
    });
    this.bcastAll({ t: 'join', m: info(a) }, ws);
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
    const m = parseClientMsg(msg); // 256자 넘거나 모양이 이상하면 null
    if (!m) return;
    a.actAt = now; // 자리 비움 시계는 모양이 맞는 메시지만 늦춘다
    if (a.ready) this.touchBots(now); // 준비한 진짜 사람이 움직이는 동안만 AI 가 돈다
    if (m.t === 'ready') this.onReady(ws, a, m.v, now);
    else this.act(ws, a, m, now); // 행동 처리는 roomPlay.ts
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
    const at = Math.min(this.ctl.endsAt || Infinity, this.link.nextAt(now, this.syncEvery()), this.snapSoonAt || Infinity);
    return this.ctx.storage.setAlarm(Math.max(now + 200, at));
  }

  /** 한참 아무것도 안 한 사람 정리: 준비한 사람은 쉬기로(판이 끝없이 도는 것 방지), 쉬는 사람은 더 오래면 연결을 끊는다(화면을 누르면 다시 접속) */
  private restIdle(now: number) {
    let changed = false;
    for (const [ws, a] of [...this.players]) {
      const quiet = now - (a.actAt ?? a.tokAt); // 마지막으로 제대로 된 메시지를 보낸 뒤 지난 시간('p' 살아 있음 확인·틀린 메시지는 세지 않음)
      if (a.ready && quiet > R.afkSec * 1000 * this.scale) { a.ready = false; this.keep(ws, a); this.no(ws, 'afk', 'ready'); changed = true; }
      else if (!a.ready && quiet > R.idleKickSec * 1000 * this.scale) { this.drop(ws, a, true, true); try { ws.close(CLOSE.idle, 'idle'); } catch { /* */ } changed = true; }
    }
    if (changed) this.settle(now);
  }

  /** 오래된 털 치우기 + 판 중에는 가끔 털이 빠진다(지난 시간에 비례한 확률, 팀마다 따로) */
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

  /** 새 판 준비: 공용 광석·팀 냥님·털·지갑·옷·자리를 처음으로. 이어지는 판(shuffle)이면 팀을 다시 섞는다 */
  private startCount(now: number, shuffle: boolean) {
    const moves = shuffle ? this.shufflePlan() : new Map<string, TeamId>(); // 지난 판 조공 수로 정하므로 지갑을 지우기 전에
    for (const m of resetOres(this.ores)) this.bcastAll(m); // 지난 판 광석을 화면에서도 되살림
    for (const t of this.teams) { for (const m of t.reset()) this.bcast(t.id, m); t.bots.newRound(now); } // 지난 판 털을 화면에서도 지움
    const all = [...this.players], butlers = new Set<Att>();
    for (const [, a] of all) { if (a.outfit !== 'miner') butlers.add(a); resetForRound(a, now); a.outfit = 'miner'; }
    for (const [ws, a] of all) { const to = moves.get(a.id); if (to !== undefined && to !== a.team) this.moveTeam(ws, a, to, now); }
    for (const [ws, a] of all) {
      if (butlers.has(a)) this.bcastAll({ t: 'outfit', n: a.n, o: 'miner' });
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

  /** 팀 옮기기: 연결은 그대로, 새 팀 시작 자리로 옮기고 본인에게 세상을 다시 보낸다(방 전체에는 welcome 이 바뀐 MinerInfo 로 'join' 을 다시 보냄) */
  private moveTeam(ws: WebSocket, a: Att, to: TeamId, now: number) {
    a.team = to;
    toSpawn(a, now);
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
    if (a.ready === v) return;
    if (now - (a.readyAt ?? 0) < N.readyGapSec * 1000) { this.no(ws, 'wait', 'ready'); return; } // 켰다 껐다 도배 막기(화면은 '조금 뒤에 다시')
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

  /** 단계를 지금 바꾼다(알람을 새 시각에 맞추고 바로 저장). 기다림(wait)은 저장 안 함: 잠깐이고, 깨어나면 준비한 사람을 보고 settle 이 다시 연다 */
  private go(p: Phase, now: number) {
    this.ctl.set(p, now);
    void this.plan(now);
    if (p !== 'wait') void this.persist();
  }

  /**
   * 준비한 사람이 없다(AI 만 남음): 대기실(자유 시간)로. 판을 거쳐 왔으면 냥님·광석·털을 처음으로(새 자유 시간은 1배부터).
   * 판이 시작되기 전(wait)에 준비를 모두 거뒀으면 자유 시간에 키운 냥님·광석은 그대로 둔다
   */
  private toLobby(now: number) {
    const fresh = this.ctl.phase !== 'wait';
    this.ctl.toLobby();
    if (fresh) this.snapDirty = true; // 기다림 → 대기실은 저장할 것이 바뀌지 않음(준비 켰다 끄기로 저장 남발 막기)
    if (fresh) for (const m of resetOres(this.ores)) this.bcastAll(m);
    for (const t of this.teams) { t.bots.stop(); if (fresh) for (const m of t.reset()) this.bcast(t.id, m); }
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

  // ───────── 냥님 먹이기
  /** AI 가 바친 츄르(방 안에서만 계산, 사람과 같은 배율 × aiShare). 판 끝 시각이 지났으면 안 받음 */
  private feedAi(team: TeamId, n: number) {
    const now = Date.now();
    if (this.ctl.live(now)) this.feedTeam(team, n, R.aiShare, now);
  }

  /** 한 팀 냥님에게 츄르 n 개 반영. 판 중: 목표 크기에 닿으면 판 끝 · 자유 시간: 목표 크기에서 멈추고 승패 없음(마지막 1분 배율도 없음) */
  protected feedTeam(team: TeamId, n: number, share: number, now: number) {
    const mine = this.teams[team], rival = this.teams[team === 0 ? 1 : 0], free = this.ctl.free;
    mine.feed(n * share, feedFactor(this.members(team), mine.cat, rival.cat, free ? Infinity : this.ctl.remainSec(now)), free ? R.targetSize : Infinity);
    this.markSnap(now);
    this.markCat();
    if (!free && reached(this.teams[0].cat, this.teams[1].cat) !== null) { this.finish(now, true); this.bcastRound(now); }
  }

  /** 방 상태(냥님·광석)가 바뀜. 판 중에는 알람(15초 안)이 저장하고, 자유 시간에는 알람이 뜸해 그 사이 방이 잠들 수 있으므로 net.snapSec 안에 모아서 저장 */
  protected markSnap(now: number) {
    this.snapDirty = true;
    if (!this.ctl.free || this.snapSoonAt) return;
    this.snapSoonAt = now + N.snapSec * 1000;
    void this.plan(now);
  }

  // ───────── 냥님 상태·판 상태 알리기
  private catView(team: TeamId, now: number): CatView {
    return this.teams[team].view(this.link.base, this.teams[team === 0 ? 1 : 0], now, this.link.day);
  }

  /** 냥님이 바뀌었다: 팀마다 최신 상태를 모아서 msgSec 에 한 번만 보낸다 */
  private markCat() {
    if (!this.catTimer) this.catTimer = setTimeout(() => { this.catTimer = null; this.sendCats(Date.now()); }, R.msgSec * 1000);
  }

  /** 'cat' 은 자기 팀에게만(우리 냥님 + 상대 크기 rivalSize) */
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
      this.bcastAll({ t: 'reset', day: r.day });
    }
    if (r.ok) this.sendCats(now);
  }

  // ───────── 저장
  /** 저장할 때가 된 사람 + 나간 사람 모음(unsaved: saveGapSec 에 한 번, 방이 비면 바로)을 D1 에 */
  private async saveDue(now: number, all: boolean) {
    const flush = all || this.players.size === 0 || now - this.flushAt >= N.saveGapSec * 1000;
    const gone = flush ? this.unsaved.splice(0) : [];
    if (gone.length) { this.flushAt = now; this.snapDirty = true; }
    const failed = await saveRows(this.env.DB, this.players.values(), gone, now, all);
    for (const r of failed) if (!this.unsaved.some((u) => u.id === r.id)) this.unsaved.push(r); // 기다리는 동안 새로 나간 것이 더 최신
    if (this.unsaved.length > 200) this.unsaved.splice(0, this.unsaved.length - 200); // 저장소가 오래 막혀도 끝없이 쌓이지 않게
  }

  /** 판 상태 저장(잠들었다 깨도 이어가게): 판 시계·냥님 몸무게·마지막 결과·아직 안 보낸 합계·광석·나간 사람 것 */
  private async persist() {
    if (this.players.size === 0) return;
    this.snapDirty = false; this.snapSoonAt = 0;
    const snap = makeSnap(this.ctl, [this.teams[0].growth, this.teams[1].growth], this.link, this.last, this.resultRound, this.ores, this.unsaved);
    await saveSnap(this.ctx.storage, snap);
  }

  private async restore() {
    this.name = (await this.ctx.storage.get<string>('name')) ?? null; // 잠에서 깬 방은 이름부터 다시 읽는다
    const s = await loadSnap(this.ctx.storage);
    if (!s) { this.ctl.open(); return; }
    Object.assign(this.ctl, s.ctl);
    this.teams[0].growth = s.g[0]; this.teams[1].growth = s.g[1];
    this.link.day = s.day; this.last = s.last; this.resultRound = s.resultRound;
    this.link.pending = s.pend ?? 0; this.link.best = s.best ?? 0;
    loadOres(this.ores, s.ores); // 옛 저장본에는 없음 → 처음 광석 그대로
    this.link.left = Array.isArray(s.left) ? s.left : [];
    if (Array.isArray(s.uns)) for (const r of s.uns) queueSave(this.unsaved, r);
  }

  // ───────── 나가기
  /** 사람 빼기. save 면 바로 D1 에 저장. quiet 면 판 시계를 건드리지 않는다(곧 이어받을 사람이거나, 부른 쪽이 settle 을 따로 부름) */
  private drop(ws: WebSocket, a: Att, save: boolean, quiet = false) {
    if (!this.players.delete(ws)) return;
    const now = Date.now();
    this.pos.forget(ws);
    forgetCuts(this.ores, a.n); // 같은 번호를 새로 받은 사람이 깎은 몫을 이어받지 못하게
    if (a.fedDirty) { this.link.left.push([a.id, a.nick[0], a.nick[1], a.fed]); this.snapDirty = true; }
    this.link.urgent = true;
    this.bcastAll({ t: 'leave', n: a.n });
    this.recent.set(a.id, { att: a, round: this.ctl.round, until: now + RECENT_MS });
    if (this.recent.size > 40) for (const [k, v] of this.recent) if (v.until < now) this.recent.delete(k);
    if (save && a.dirty) { // 방금 저장한 사람(나갔다 들어오기 반복)은 모아 둔다(같은 사람은 한 줄, saveGapSec 에 한 번). 닉네임·색만 바뀐 것(soft)은 나갈 때 쓰지 않음
      const soon = this.players.size === 0 || now - a.saveAt >= N.saveGapSec * 1000; // 방이 비었거나(곧 잠듦) 한동안 저장 안 한 사람(보통 나가기)은 바로
      queueSave(this.unsaved, toSave(a)); a.dirty = false; a.soft = false; a.saveAt = now; this.snapDirty = true;
      if (soon) { this.flushAt = 0; this.ctx.waitUntil(this.saveDue(now, false)); }
    }
    if (!quiet) { this.settle(now); void this.plan(now); }
  }

  private async ensureName(room: string) {
    if (this.name) return;
    this.name = (await this.ctx.storage.get<string>('name')) ?? null;
    if (!this.name) { this.name = room; await this.ctx.storage.put('name', room); }
  }
}
