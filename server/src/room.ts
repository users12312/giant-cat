// 방 서버(방마다 하나, 최대 50명). 마을과 광산이 한 방 안의 두 구역이다(같은 방 사람은 굴 안에서도 보임).
// 하는 일: 접속 받기 · 위치 묶어서 중계 · 캐기/사기/조공/털 줍기/곡괭이 처리(전부 서버 계산) ·
//         3초마다 고양이 서버에 츄르 합계 보내고 최신 고양이를 받아 방에 뿌리기 · 지갑을 D1 에 저장.
// 웹소켓 "잠자기(Hibernation)" 방식을 쓴다: 아무도 안 움직이면 서버가 잠들어 요금(시간)이 덜 나온다.
// 잠들면 메모리는 사라지고, 소켓마다 붙여 둔 광부 정보(attachment)만 남는다 → 깨어날 때 그걸로 다시 만든다.
import { DurableObject } from 'cloudflare:workers';
import type { Env } from './env';
import { catStub } from './env';
import type { FeederRow, RoomReport } from './cat';
import { BotCrowd } from './roomBots';
import { info, furView, toSave } from './roomMap';
import { loadPlayer, savePlayers, type PlayerSave } from './db';
import { RULES, pickaxeSpec, pickaxeUpgradeCost } from '../../shared/rules';
import { MAP_POINTS, zoneOf } from '../../shared/mapPoints';
import { gameDayKst } from '../../shared/coat';
import {
  CLOSE, PROTOCOL_VERSION,
  type Anim, type CatView, type ClientMsg, type FurView, type MinerInfo, type Nick, type NoReason,
  type OreView, type OutfitId, type PosRow, type ServerMsg, type Wallet, type ZoneId,
} from '../../shared/protocol';
import {
  parseClientMsg, parseNick, parseColor, takeToken, tooManyStrikes, moveOk, nearOre, nearSpot, nearCatFace, nearWardrobe,
  furSpot, dist, q10, yaw8, type Bucket,
} from './roomCheck';

const T = RULES.town;
const N = RULES.net;

/** 소켓마다 붙여 두는 광부 정보. 잠들어도 남는다(2KB 이하로 작게) */
interface Att extends PlayerSave, Bucket {
  n: number; // 방 안 번호
  x: number; z: number; yaw: number; a: Anim;
  zone: ZoneId;
  outfit: OutfitId; // 입은 옷(조공은 정장만). 저장 안 함: 새로 들어오면 광부복
  mt: number; // 마지막으로 인정한 이동 시각
  hitAt: number; tribAt: number; emoteAt: number;
  furMin: number; furCnt: number; // 털 줍기 1분 창(시작 시각, 개수)
  saveAt: number; dirty: boolean; // D1 저장이 필요한가
  fedDirty: boolean; // 고양이 서버에 아직 안 알린 조공이 있나
}

interface Ore { hp: number; back: number }
interface Fur { id: number; x: number; z: number; born: number }

export class RoomDO extends DurableObject<Env> {
  private players = new Map<WebSocket, Att>();
  private name: string | null = null;
  private day = gameDayKst(new Date());
  private cat: CatView | null = null;
  private ores: Ore[] = MAP_POINTS.ores.map((t) => ({ hp: T.ore.hp[t], back: 0 }));
  private furs = new Map<number, Fur>();
  private furSeq = 1;
  private pendingChuru = 0; // 아직 고양이 서버에 안 보낸 츄르
  private leftFeeders: FeederRow[] = []; // 보고 전에 나간 사람의 조공 기록
  private unsaved: PlayerSave[] = []; // 나갈 때 저장에 실패한 지갑(다음 알람에 다시)
  private dirtyPos = new Set<WebSocket>();
  private flushTimer: ReturnType<typeof setTimeout> | null = null;
  private botChuru = 0; // AI 가 바친 츄르 중 아직 정수가 안 된 몫
  private bots: BotCrowd;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    // 잠에서 깼으면 소켓에 붙여 둔 정보로 사람 목록을 다시 만든다
    for (const ws of ctx.getWebSockets()) {
      const a = ws.deserializeAttachment() as Att | null;
      if (a) this.players.set(ws, a);
    }
    // 'p' → 'q' 는 서버를 깨우지 않고 자동 답장(살아 있나 확인용)
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('p', 'q'));
    // AI 플레이어(roomBots.ts): 방 안에서만 돌고 메시지를 받지 않는다. 잠에서 깬 거라면 폰에 남은 옛 AI 를 먼저 지운다
    this.bots = new BotCrowd({
      broadcast: (m) => this.broadcast(m), ores: this.ores, cat: () => this.cat,
      addChuru: (n) => { this.botChuru += n; this.pendingChuru += Math.floor(this.botChuru); this.botChuru -= Math.floor(this.botChuru); },
      usedNumbers: () => new Set([...this.players.values()].map((a) => a.n)),
      usedColors: () => new Set([...this.players.values()].map((a) => a.color)),
      humans: () => [...this.players.values()].map((a) => ({ x: a.x, z: a.z })),
      schedulePos: () => this.schedulePos(),
    });
    if (this.players.size > 0) this.bots.clearGhosts();
  }

  // ───────── 접속(입구 Worker 가 X-Player·X-Room 을 붙여서 넘겨준다. 폰이 직접 이 서버에 올 수는 없다)
  async fetch(req: Request): Promise<Response> {
    if (req.headers.get('Upgrade') !== 'websocket') return new Response('웹소켓만 받음', { status: 426 });
    const pid = req.headers.get('X-Player');
    const room = req.headers.get('X-Room');
    if (!pid || !room) return new Response('잘못된 요청', { status: 400 });
    const url = new URL(req.url);
    if (Number(url.searchParams.get('v')) !== PROTOCOL_VERSION) return new Response('새로고침 필요', { status: 409 });
    await this.ensureName(room);

    // 같은 아이디가 이미 이 방에 있으면 옛 연결을 닫고 그 지갑을 이어받는다(D1 을 다시 읽지 않음)
    let carry: Att | null = null;
    for (const [ws, a] of this.players) {
      if (a.id === pid) { carry = a; this.drop(ws, a, false); try { ws.close(CLOSE.duplicate, 'dup'); } catch { /* 이미 닫힘 */ } }
    }
    if (this.players.size >= RULES.room.capacity) return new Response('방이 꽉 참', { status: 503 });

    const now = Date.now();
    const saved: PlayerSave | null = carry ?? (await loadPlayer(this.env.DB, pid));
    // 닉은 이번 접속에서 고른 것(목록 안 번호만 받음). 안 보냈으면 저장된 것
    // 색은 원하는 색(폰이 보낸 c, 없으면 저장된 것)을 방 안에서 안 겹치게 서버가 정한다(같은 폰의 창 두 개도 색이 다름)
    const q = url.searchParams;
    const n = this.nextNumber();
    const nick: Nick = q.has('nick') ? parseNick(q.get('nick')) : (saved?.nick ?? [0, 0]);
    const color = this.pickColor(q.has('c') ? parseColor(q.get('c')) : (saved?.color ?? 0), n);
    const isNew = !saved;
    const base: PlayerSave = saved ?? {
      id: pid, nick, color, w: { ore: 0, churu: 0, fur: 0, pick: 1 }, day: this.day, fed: 0, total: 0,
    };
    const sp = MAP_POINTS.spawn;
    const a: Att = {
      id: pid, nick, color, w: { ...base.w },
      day: this.day, fed: base.day === this.day ? base.fed : 0, total: base.total,
      tok: N.msgBurst, tokAt: now, strikes: 0,
      n,
      x: carry ? carry.x : sp.x, z: carry ? carry.z : sp.z, yaw: 0, a: 0,
      zone: carry ? carry.zone : 'village', outfit: carry?.outfit ?? 'miner', mt: now,
      hitAt: 0, tribAt: 0, emoteAt: 0, furMin: now, furCnt: 0,
      saveAt: now,
      dirty: (carry?.dirty ?? false) || isNew || nick[0] !== base.nick[0] || nick[1] !== base.nick[1] || color !== base.color,
      fedDirty: false,
    };

    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair) as [WebSocket, WebSocket];
    this.ctx.acceptWebSocket(server);
    this.keep(server, a);

    this.send(server, {
      t: 'welcome', v: PROTOCOL_VERSION, me: a.n, room,
      wallet: a.w, todayFed: a.fed,
      miners: [...this.players.values()].map(info).concat(this.bots.infos()),
      ores: this.oreViews(now), furs: [...this.furs.values()].map(furView),
      cat: this.cat,
    });
    this.broadcast({ t: 'join', m: info(a) }, server);
    this.bots.touch(now);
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
    if (typeof msg !== 'string') return; // 글자만 받는다
    const m = parseClientMsg(msg);
    if (!m) return;
    this.bots.touch(now); // 진짜 사람이 움직이는 동안만 AI 가 돈다
    switch (m.t) {
      case 'move': this.onMove(ws, a, m, now); break;
      case 'hit': this.onHit(ws, a, m.i, now); break;
      case 'buy': this.onBuy(ws, a, m.n); break;
      case 'tribute': this.onTribute(ws, a, m.n, now); break;
      case 'pick': this.onPick(ws, a, m.id, now); break;
      case 'upgrade': this.onUpgrade(ws, a); break;
      case 'outfit': this.onOutfit(ws, a, m.o); break;
      case 'emote':
        if (now - a.emoteAt < N.emoteSec * 1000) return;
        a.emoteAt = now;
        this.broadcast({ t: 'emote', n: a.n, e: m.e });
        break;
    }
    this.keep(ws, a);
  }

  async webSocketClose(ws: WebSocket, code: number): Promise<void> {
    const a = this.players.get(ws);
    if (a) this.drop(ws, a, true);
    try { ws.close(1000, `bye ${code}`); } catch { /* 이미 닫힘 */ }
  }

  async webSocketError(ws: WebSocket): Promise<void> {
    const a = this.players.get(ws);
    if (a) this.drop(ws, a, true);
  }

  // ───────── 알람(3초마다, 사람이 있을 때만): 고양이 서버와 맞추기, 저장, 털
  async alarm(): Promise<void> {
    const now = Date.now();
    await this.syncCat(now);
    await this.saveDue(now, false);
    this.tickFurs(now);
    if (this.players.size > 0 || this.unsaved.length > 0 || this.pendingChuru > 0) {
      await this.ctx.storage.setAlarm(now + N.catSyncSec * 1000);
    }
  }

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
    const ore = this.ores[i];
    if (!ore) return;
    // 휘두르기 간격: rules.pickaxe 표(단계별 swingSec). 이보다 빠른 치기는 조용히 무시
    const pk = pickaxeSpec(a.w.pick);
    const gap = pk.swingSec * N.cooldownSlack * 1000;
    if (now - a.hitAt < gap) return;
    if (ore.back > now) return this.no(ws, 'gone', 'hit');
    if (ore.back !== 0) { ore.back = 0; ore.hp = T.ore.hp[MAP_POINTS.ores[i]]; } // 다시 생김
    if (!nearOre(a.x, a.z, i)) return this.no(ws, 'far', 'hit');
    a.hitAt = now;
    ore.hp -= pk.power;
    if (ore.hp > 0) { this.send(ws, { t: 'hp', i, hp: ore.hp }); return; }
    const got = T.ore.value[MAP_POINTS.ores[i]] * pk.power;
    a.w.ore = Math.min(T.walletMax.ore, a.w.ore + got);
    a.dirty = true;
    ore.hp = 0;
    ore.back = now + T.ore.respawnSec * 1000;
    this.send(ws, { t: 'mined', i, got });
    this.sendWallet(ws, a);
    this.broadcast({ t: 'ore', i, hp: 0, back: ore.back });
  }

  private onBuy(ws: WebSocket, a: Att, want: number) {
    if (!nearSpot(a.x, a.z, MAP_POINTS.snackShop)) return this.no(ws, 'far', 'buy');
    const afford = Math.floor(a.w.ore / T.churuPrice);
    const room = T.walletMax.churu - a.w.churu;
    const n = Math.min(want === 0 ? afford : want, afford, room);
    if (n <= 0) return this.no(ws, room <= 0 ? 'max' : 'poor', 'buy');
    a.w.ore -= n * T.churuPrice;
    a.w.churu += n;
    a.dirty = true;
    this.sendWallet(ws, a);
  }

  private onTribute(ws: WebSocket, a: Att, want: number, now: number) {
    // 고양이 크기를 아직 모르면(방이 막 깨어남, 3초 안) 잠깐 기다리게 한다
    if (!this.cat || now - a.tribAt < T.tributeSec * 1000) return this.no(ws, 'wait', 'tribute');
    if (!nearCatFace(a.x, a.z, this.cat.size)) return this.no(ws, 'far', 'tribute'); // 얼굴 앞에서만
    if (a.outfit !== 'butler') return this.no(ws, 'suit', 'tribute'); // 집사 정장만
    const n = Math.min(want, a.w.churu);
    if (n <= 0) return this.no(ws, 'poor', 'tribute');
    a.tribAt = now;
    a.w.churu -= n;
    a.fed += n;
    a.total += n;
    a.dirty = true;
    a.fedDirty = true;
    this.pendingChuru += n;
    this.sendWallet(ws, a);
    this.broadcast({ t: 'fed', n: a.n, count: n });
    // 먹을 때 가끔 털이 떨어진다
    let drop = 0;
    for (let k = 0; k < n; k++) if (Math.random() < T.fur.chancePerChuru) drop++;
    if (drop > 0) this.dropFur(drop, now);
  }

  private onPick(ws: WebSocket, a: Att, id: number, now: number) {
    const f = this.furs.get(id);
    if (!f) return this.no(ws, 'gone', 'pick'); // 먼저 주운 사람이 있음
    if (dist(a.x, a.z, f.x, f.z) > T.fur.pickReach + N.reachSlack) return this.no(ws, 'far', 'pick');
    if (now - a.furMin > 60_000) { a.furMin = now; a.furCnt = 0; }
    if (a.furCnt >= T.fur.maxPicksPerMin || a.w.fur >= T.walletMax.fur) return this.no(ws, 'max', 'pick');
    a.furCnt++;
    this.furs.delete(id);
    a.w.fur++;
    a.dirty = true;
    this.sendWallet(ws, a);
    this.broadcast({ t: 'furGone', id, by: a.n });
  }

  private onUpgrade(ws: WebSocket, a: Att) {
    if (!nearSpot(a.x, a.z, MAP_POINTS.pickaxeShop)) return this.no(ws, 'far', 'upgrade');
    const cost = pickaxeUpgradeCost(a.w.pick); // rules.pickaxe 표. 최대 단계면 null
    if (!cost) return this.no(ws, 'max', 'upgrade');
    if (a.w.fur < cost.fur || a.w.ore < cost.ore) return this.no(ws, 'poor', 'upgrade');
    a.w.fur -= cost.fur;
    a.w.ore -= cost.ore;
    a.w.pick = pickaxeSpec(a.w.pick).level + 1;
    a.dirty = true;
    this.sendWallet(ws, a);
  }

  /** 옷 바꾸기: 광부복은 어디서나, 정장은 마을의 옷장 앞에서만. 안 되면 본인에게 지금 옷을 다시 알려 줌 */
  private onOutfit(ws: WebSocket, a: Att, o: OutfitId) {
    if (o === a.outfit) return;
    if (o === 'butler' && !nearWardrobe(a.x, a.z)) { this.no(ws, 'far', 'outfit'); this.send(ws, { t: 'outfit', n: a.n, o: a.outfit }); return; }
    this.setOutfit(a, o);
  }

  private setOutfit(a: Att, o: OutfitId) {
    a.outfit = o;
    this.broadcast({ t: 'outfit', n: a.n, o });
  }

  // ───────── 위치 중계: 바뀐 사람만 모아서, 같은 구역(마을/광산) 사람에게만
  private flushPos() {
    this.flushTimer = null;
    const botRows = this.bots.takeRows();
    if (this.dirtyPos.size === 0 && botRows.length === 0) return;
    const rows: Record<ZoneId, PosRow[]> = { village: [], mine: [] };
    for (const ws of this.dirtyPos) {
      const a = this.players.get(ws);
      if (a) rows[a.zone].push([a.n, q10(a.x), q10(a.z), yaw8(a.yaw), a.a]);
    }
    for (const r of botRows) rows[r.zone].push(r.row);
    this.dirtyPos.clear();
    // 구역을 막 넘은 사람은 새 구역 목록에 들어간다. 옛 구역 사람에게는 onZoneChange 의 'zone' 메시지가 이미 갔다
    const text = {
      village: rows.village.length ? JSON.stringify({ t: 'pos', p: rows.village } satisfies ServerMsg) : null,
      mine: rows.mine.length ? JSON.stringify({ t: 'pos', p: rows.mine } satisfies ServerMsg) : null,
    };
    for (const [ws, a] of this.players) {
      const s = text[a.zone];
      if (s) this.sendText(ws, s);
    }
  }

  /**
   * 사람이 마을↔광산을 넘음. 위치는 같은 구역 사람에게만 가서, 그냥 두면 옛 구역 사람 화면에는 입구에 멈춘 채 남는다.
   * → 방 전체에 '마지막 위치 + 새 구역'을 한 번 보내고(옛 구역은 숨기고 새 구역은 보임),
   *   넘어온 본인에게는 새 구역 사람들의 지금 위치를 한 번 준다(가만히 서 있는 사람은 위치가 다시 안 오므로).
   */
  private onZoneChange(ws: WebSocket, a: Att) {
    this.broadcast({ t: 'zone', n: a.n, zone: a.zone, x: Math.round(a.x * 10) / 10, z: Math.round(a.z * 10) / 10 });
    const rows: PosRow[] = [];
    for (const [other, o] of this.players) {
      if (other !== ws && o.zone === a.zone) rows.push([o.n, q10(o.x), q10(o.z), yaw8(o.yaw), o.a]);
    }
    if (rows.length) this.send(ws, { t: 'pos', p: rows });
  }

  // ───────── 고양이 서버와 맞추기
  private async syncCat(now: number) {
    const name = await this.getName();
    if (!name) return;
    const feeders: FeederRow[] = this.leftFeeders;
    const marked: Att[] = [];
    for (const a of this.players.values()) {
      if (a.fedDirty) { feeders.push([a.id, a.nick[0], a.nick[1], a.fed]); a.fedDirty = false; marked.push(a); }
    }
    this.leftFeeders = [];
    const sent = this.pendingChuru;
    const report: RoomReport = { room: name, seq: now, day: this.day, count: this.players.size, churu: sent, feeders };
    try {
      const c = (await catStub(this.env).sync(report)) as CatView;
      this.pendingChuru -= sent; // 기다리는 사이 들어온 츄르는 남긴다
      this.cat = c;
      if (c.day !== this.day) this.newDay(c.day);
      this.broadcast({ t: 'cat', c });
    } catch (e) {
      // 실패: 다음 알람에 다시 보낸다(츄르는 pendingChuru 에 그대로 남아 있음)
      console.error('고양이 서버 연결 실패', e);
      for (const a of marked) a.fedDirty = true;
      this.leftFeeders.push(...feeders.filter((f) => !marked.some((a) => a.id === f[0])));
    }
  }

  /** 새벽 초기화: 새 고양이. 개인 지갑·곡괭이는 그대로, "오늘 바친 츄르"만 0 */
  private newDay(day: string) {
    this.day = day;
    this.furs.clear();
    this.leftFeeders = [];
    for (const [ws, a] of this.players) {
      a.day = day; a.fed = 0; a.fedDirty = false; a.dirty = true;
      this.keep(ws, a);
    }
    this.broadcast({ t: 'reset', day });
  }

  // ───────── 털
  private tickFurs(now: number) {
    for (const [id, f] of this.furs) if (now - f.born > T.fur.lifeSec * 1000) this.furs.delete(id);
    // 조공과 상관없이 가끔 몸을 털어 털을 흘린다(1분에 평균 shedPerMin 번)
    if (this.players.size > 0 && Math.random() < (N.catSyncSec / 60) * T.fur.shedPerMin) {
      this.dropFur(3 + Math.floor(Math.random() * 3), now);
    }
  }

  private dropFur(n: number, now: number) {
    const size = this.cat?.size ?? 1;
    const list: FurView[] = [];
    for (let k = 0; k < n && this.furs.size < T.fur.maxOnGround; k++) {
      const p = furSpot(size, Math.random);
      const f: Fur = { id: this.furSeq++, x: Math.round(p.x * 10) / 10, z: Math.round(p.z * 10) / 10, born: now };
      this.furs.set(f.id, f);
      list.push(furView(f));
    }
    if (list.length) this.broadcast({ t: 'fur', f: list });
  }

  // ───────── 저장
  /** 저장할 때가 된 사람(또는 all 이면 바뀐 사람 전부)을 D1 에 한 번에 저장 */
  private async saveDue(now: number, all: boolean, extra: PlayerSave[] = []) {
    const list: Att[] = [];
    for (const a of this.players.values()) if (a.dirty && (all || now - a.saveAt > N.saveSec * 1000)) list.push(a);
    const gone = [...this.unsaved.splice(0), ...extra]; // 이미 나간 사람 것
    const rows = [...list.map(toSave), ...gone];
    if (rows.length === 0) return;
    try {
      await savePlayers(this.env.DB, rows);
      for (const a of list) { a.dirty = false; a.saveAt = now; }
    } catch (e) {
      // 실패: 남아 있는 사람은 dirty 그대로라 다음에 다시, 나간 사람 것은 따로 모아 두었다가 다시
      // (그사이 방이 잠들면 메모리라 사라질 수 있음 → 설계서 '불확실한 곳')
      console.error('지갑 저장 실패, 다음에 다시', e);
      this.unsaved.push(...gone);
    }
  }

  // ───────── 나가기
  /** 사람 빼기. save 면 바로 D1 에 저장(나갈 때) */
  private drop(ws: WebSocket, a: Att, save: boolean) {
    if (!this.players.delete(ws)) return;
    if (this.players.size === 0) this.bots.stop(); // 사람이 다 나가면 AI 도 나가고 멈춤
    this.dirtyPos.delete(ws);
    if (a.fedDirty) this.leftFeeders.push([a.id, a.nick[0], a.nick[1], a.fed]);
    this.broadcast({ t: 'leave', n: a.n });
    if (save && a.dirty) this.ctx.waitUntil(this.saveDue(Date.now(), false, [toSave(a)]));
  }

  // ───────── 작은 도구들
  private keep(ws: WebSocket, a: Att) {
    this.players.set(ws, a);
    ws.serializeAttachment(a);
  }

  private nextNumber(): number {
    const used = new Set([...this.players.values()].map((a) => a.n));
    for (let n = 1; n < 1000; n++) if (!used.has(n)) return n;
    return 1000 + Math.floor(Math.random() * 1000);
  }

  /** 안전모 색: 원하는 색이 방에서 안 쓰이면 그대로, 쓰이면 비어 있는 첫 색, 다 찼으면 방 안 번호로 돌려 씀 */
  private pickColor(want: number, n: number): number {
    const used = new Set<number>();
    for (const a of this.players.values()) used.add(a.color);
    if (!used.has(want)) return want;
    for (let c = 0; c < N.colors; c++) if (!used.has(c)) return c;
    return n % N.colors;
  }

  private oreViews(now: number): OreView[] {
    return this.ores.map((o, i) => ({
      i,
      hp: o.back !== 0 && o.back <= now ? T.ore.hp[MAP_POINTS.ores[i]] : o.hp,
      back: o.back > now ? o.back : 0,
    }));
  }

  private async ensureName(room: string) {
    if (this.name) return;
    this.name = (await this.ctx.storage.get<string>('name')) ?? null;
    if (!this.name) { this.name = room; await this.ctx.storage.put('name', room); }
  }

  private async getName(): Promise<string | null> {
    if (!this.name) this.name = (await this.ctx.storage.get<string>('name')) ?? null;
    return this.name;
  }

  private async ensureAlarm() {
    if ((await this.ctx.storage.getAlarm()) === null) await this.ctx.storage.setAlarm(Date.now() + 500);
  }

  private no(ws: WebSocket, why: NoReason, what: ClientMsg['t']) {
    this.send(ws, { t: 'no', why, what });
  }

  private sendWallet(ws: WebSocket, a: Att) {
    this.send(ws, { t: 'wallet', w: a.w, todayFed: a.fed });
  }

  private send(ws: WebSocket, m: ServerMsg) {
    this.sendText(ws, JSON.stringify(m));
  }

  private sendText(ws: WebSocket, s: string) {
    try { ws.send(s); } catch { /* 닫히는 중 */ }
  }

  /** 방 전체에 보내기(except 는 빼고) */
  private broadcast(m: ServerMsg, except?: WebSocket) {
    const s = JSON.stringify(m);
    for (const ws of this.players.keys()) if (ws !== except) this.sendText(ws, s);
  }
}
