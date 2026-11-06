// 방 안의 AI 플레이어 무리(shared/aiBrain.ts 두뇌를 서버 방에서 돌린다). 폰에는 진짜 사람과 똑같이 보인다.
// 원칙: ① 들어오는 웹소켓 메시지 0개(방 안에서 혼자 계산) ② 진짜 사람의 움직임이 activeSec 넘게 없으면 모두 나가고 멈춤
//       ③ 진짜 사람과 같은 규칙 검사(가게·옷장·냥님 앞·광석 거리) ④ 명예의 전당·'전국 N명'에는 안 들어간다(여기 목록은 방의 players 와 따로)
import { RULES, pickaxeSpec } from '../../shared/rules';
import { MAP_POINTS, zoneOf } from '../../shared/mapPoints';
import type { CatView, MinerInfo, OutfitId, PosRow, ServerMsg, ZoneId } from '../../shared/protocol';
import { Brain, makeRng, type BotAct, type Pt } from '../../shared/aiBrain';
import { catFace, nearCatFace, nearOre, nearSpot, nearWardrobe, q10, yaw8 } from './roomCheck';

const A = RULES.ai, T = RULES.town;
export interface OreState { hp: number; back: number }

/** 방이 AI 무리에게 빌려 주는 것 */
export interface CrowdApi {
  broadcast(m: ServerMsg): void;
  ores: OreState[];
  cat(): CatView | null;
  addChuru(n: number): void; // 냥님 성장에 반영할 츄르(방이 고양이 서버에 보고)
  usedNumbers(): Set<number>;
  usedColors(): Set<number>;
  humans(): Pt[];
  schedulePos(): void; // 위치 중계 예약
}

interface Bot {
  n: number; nick: [number, number]; color: number; outfit: OutfitId; zone: ZoneId;
  x: number; z: number; yaw: number; a: 0 | 1 | 2 | 3 | 4;
  w: { ore: number; churu: number; fur: number; pick: number };
  brain: Brain; on: boolean; until: number; // on 이면 접속 중, until = 접속 끝(또는 다음 접속) 시각
  hitAt: number; tribAt: number; moved: boolean;
}

const BASE_N = 900;

export class BotCrowd {
  private bots: Bot[] = [];
  private timer: ReturnType<typeof setTimeout> | null = null;
  private lastHuman = 0;
  private last = 0;
  constructor(private api: CrowdApi, private seed = 1) {}

  get running(): boolean { return this.timer !== null; }

  /** 접속해 있는 AI 정보(새로 들어온 사람의 welcome 에 섞는다) */
  infos(): MinerInfo[] { return this.bots.filter((b) => b.on).map(info); }

  /** 잠에서 깬 방: 폰에 남아 있을 수 있는 옛 AI 를 모두 지운다(새로 들어오면 다시 나타남) */
  clearGhosts() {
    for (let i = 0; i < A.perRoom; i++) this.api.broadcast({ t: 'leave', n: BASE_N + i });
  }

  /** 진짜 사람이 움직였다/들어왔다: 멈춰 있었으면 깨운다 */
  touch(now: number) {
    if (!A.enabled) return;
    this.lastHuman = now;
    if (this.timer === null) this.start(now);
  }

  /** 이번 중계 때 보낼 AI 위치(바뀐 사람만) */
  takeRows(): { zone: ZoneId; row: PosRow }[] {
    const out: { zone: ZoneId; row: PosRow }[] = [];
    for (const b of this.bots) if (b.on && b.moved) { b.moved = false; out.push({ zone: b.zone, row: [b.n, q10(b.x), q10(b.z), yaw8(b.yaw), b.a] }); }
    return out;
  }

  private start(now: number) {
    if (this.bots.length === 0) this.make(now);
    // 처음엔 한꺼번에 나타나지 않게: 앞 3명은 곧, 나머지는 천천히
    this.bots.forEach((b, i) => { if (!b.on) b.until = now + (i < 3 ? 2 + i * 5 : 25 + i * 20) * 1000 * (0.7 + makeRng(this.seed + i)() * 0.6); });
    this.last = now;
    this.timer = setTimeout(() => this.loop(), 1000 / A.tickHz);
  }

  private make(now: number) {
    const rnd = makeRng(this.seed * 7919 + now % 1000);
    for (let i = 0; i < Math.min(A.perRoom, A.types.length); i++) {
      const t = A.types[i];
      this.bots.push({
        n: BASE_N + i, nick: [t.nick[0], t.nick[1]], color: t.color, outfit: 'miner', zone: 'village',
        x: 0, z: 0, yaw: 0, a: 0, w: { ore: 0, churu: 0, fur: 0, pick: 1 },
        brain: new Brain(t, Math.floor(rnd() * 1e9), MAP_POINTS.spawn), on: false, until: 0, hitAt: 0, tribAt: 0, moved: false,
      });
    }
  }

  /** 모두 내보내고 멈춘다(사람이 없을 때). 지갑 등은 버린다 — 다음에 들어올 땐 새 손님처럼 */
  stop() {
    if (this.timer !== null) { clearTimeout(this.timer); this.timer = null; }
    for (const b of this.bots) if (b.on) this.leave(b);
  }

  private join(b: Bot, now: number) {
    const sp = MAP_POINTS.spawn, r = makeRng(b.n * 31 + (now % 9973));
    b.on = true; b.zone = 'village'; b.outfit = 'miner'; b.a = 0;
    b.x = sp.x + (r() - 0.5) * 8; b.z = sp.z + (r() - 0.5) * 4; b.yaw = Math.PI * r(); // 사람처럼 처음 자리 근처에 나타남
    const free = [...Array(RULES.net.colors).keys()].filter((c) => !this.api.usedColors().has(c));
    b.color = this.api.usedColors().has(b.color) && free.length ? free[b.n % free.length] : b.color;
    b.until = now + (A.sessionMin[0] + r() * (A.sessionMin[1] - A.sessionMin[0])) * 60_000;
    b.brain = new Brain(b.brain.type, Math.floor(r() * 1e9), { x: b.x, z: b.z });
    b.moved = true;
    this.api.broadcast({ t: 'join', m: info(b) });
    this.api.schedulePos();
  }

  private leave(b: Bot) {
    b.on = false;
    this.api.broadcast({ t: 'leave', n: b.n });
  }

  private loop() {
    const now = Date.now(), dt = Math.min(0.5, (now - this.last) / 1000);
    this.last = now;
    if (now - this.lastHuman > A.activeSec * 1000) { this.stop(); return; }
    const taken = this.api.usedNumbers();
    for (const b of this.bots) {
      if (!b.on) {
        if (now >= b.until && !taken.has(b.n)) this.join(b, now);
        continue;
      }
      if (now >= b.until) { this.leave(b); b.until = now + (A.awaySec[0] + Math.random() * (A.awaySec[1] - A.awaySec[0])) * 1000; continue; }
      this.step(b, now, dt);
    }
    this.timer = setTimeout(() => this.loop(), 1000 / A.tickHz);
  }

  private step(b: Bot, now: number, dt: number) {
    const cat = this.api.cat(), face = cat ? catFace(cat.size) : null;
    const out = b.brain.tick({
      now, dt, x: b.x, z: b.z, zone: b.zone, outfit: b.outfit, ore: b.w.ore, churu: b.w.churu,
      catFace: face && zoneOf(face.x, face.z) === 'village' ? face : null,
      oreUp: (i) => { const o = this.api.ores[i]; return !!o && !(o.back > now); },
      humans: this.api.humans(),
    });
    if (out.x !== b.x || out.z !== b.z || out.yaw !== b.yaw || out.a !== b.a) b.moved = true;
    b.x = out.x; b.z = out.z; b.yaw = out.yaw; b.a = out.a;
    const zone = zoneOf(b.x, b.z) ?? b.zone;
    if (zone !== b.zone) { b.zone = zone; this.api.broadcast({ t: 'zone', n: b.n, zone, x: Math.round(b.x * 10) / 10, z: Math.round(b.z * 10) / 10 }); }
    if (b.zone === 'mine' && b.outfit !== 'miner') this.setOutfit(b, 'miner'); // 광산에 들어가면 광부복(사람과 같은 규칙)
    if (out.act) this.act(b, out.act, now, cat);
    if (b.moved) this.api.schedulePos();
  }

  private setOutfit(b: Bot, o: OutfitId) { b.outfit = o; this.api.broadcast({ t: 'outfit', n: b.n, o }); }

  /** 진짜 사람과 같은 검사를 거쳐 행동을 처리한다(안 되면 조용히 무시) */
  private act(b: Bot, a: BotAct, now: number, cat: CatView | null) {
    switch (a.t) {
      case 'emote': this.api.broadcast({ t: 'emote', n: b.n, e: a.e }); break;
      case 'outfit':
        if (a.o === 'butler' && !nearWardrobe(b.x, b.z)) return;
        if (a.o !== b.outfit) this.setOutfit(b, a.o);
        break;
      case 'buy': {
        if (!nearSpot(b.x, b.z, MAP_POINTS.snackShop)) return;
        const n = Math.min(Math.floor(b.w.ore / T.churuPrice), T.walletMax.churu - b.w.churu);
        if (n > 0) { b.w.ore -= n * T.churuPrice; b.w.churu += n; }
        break;
      }
      case 'tribute': {
        if (!cat || now - b.tribAt < T.tributeSec * 1000 || b.outfit !== 'butler' || !nearCatFace(b.x, b.z, cat.size)) return;
        const n = Math.min(a.n, b.w.churu);
        if (n <= 0) return;
        b.tribAt = now; b.w.churu -= n;
        this.api.addChuru(n * A.feedsShare); // 사람의 50%만 성장에 반영(명예의 전당·집사 순위에는 안 들어감)
        this.api.broadcast({ t: 'fed', n: b.n, count: n });
        break;
      }
      case 'hit': {
        const o = this.api.ores[a.i];
        if (!o || o.back > now || !nearOre(b.x, b.z, a.i)) return;
        const pk = pickaxeSpec(b.w.pick);
        if (now - b.hitAt < pk.swingSec * RULES.net.cooldownSlack * 1000) return;
        if (o.back !== 0) { o.back = 0; o.hp = T.ore.hp[MAP_POINTS.ores[a.i]]; } // 다시 생김
        b.hitAt = now; o.hp -= pk.power;
        if (o.hp > 0) return;
        b.w.ore = Math.min(T.walletMax.ore, b.w.ore + T.ore.value[MAP_POINTS.ores[a.i]] * pk.power);
        o.hp = 0; o.back = now + T.ore.respawnSec * 1000;
        this.api.broadcast({ t: 'ore', i: a.i, hp: 0, back: o.back });
        break;
      }
    }
  }
}

export function info(b: Bot): MinerInfo {
  return { n: b.n, nick: b.nick, color: b.color, zone: b.zone, outfit: b.outfit, x: b.x, z: b.z, yaw: b.yaw, a: b.a };
}
