// 기차: 선로 모양 · 시간표 · 막힘 판정(순수 계산, 화면 없음). 위치는 '시계'만으로 계산한다(서버 시각을 맞춘 시계 → 모두에게 같은 기차, 추가 메시지 0개).
// 선로 = 마을 둘레 고리(둥근 네모). 남쪽 변 서쪽 끝(산 속 터널)에서 나와 동 → 북 → 서로 한 바퀴 돌고, 서쪽 변 남쪽 끝에서 산으로 들어가 다음 차례까지 쉰다.
// 막힘 = 선로는 늘 벽(띠), 건널목 2곳(남쪽 큰길·광산 입구 앞)만 뚫림. 건널목은 머리가 닿기 warnSec 전 ~ 꼬리가 지나고 clearSec 뒤까지 닫힌다.
//   기차 몸이 걷는 땅에 닿는 곳은 건널목뿐이고 닫힌 시간이 몸이 지나는 시간을 다 덮으므로, 움직이는 몸통 충돌은 따로 없다.
// 쓰는 곳: 폰 그리기·밀어내기(lab/mapTrain.ts) · 서버 이동 검사(server/src/roomCheck.ts → trainMoveOk) · AI 기다리기(shared/aiBrain.ts, lab/mapNpc.ts). 숫자는 rules.train.
// rules.train.on = false(한 맵 대결): trainMoveOk → 늘 true, trainWait·trainBotPush·trainPush → 늘 false, trackNear → 늘 null. 선로 모양·시간표 계산은 그대로 남는다.
import { RULES } from './rules';

const R = RULES.train;
export interface XZ { x: number; z: number }

// ───────── 선로 모양: 곧은 길(L)·둥근 길(A)을 이어 붙인다. s = 남쪽 터널 입구(산 밑단)에서부터 잰 거리(m)
// 둥근 길의 점 = (cx + r cos a, cz + r sin a), a 는 a0 에서 a0 + da 까지
type Prim =
  | { k: 'L'; s0: number; len: number; ax: number; az: number; bx: number; bz: number }
  | { k: 'A'; s0: number; len: number; cx: number; cz: number; r: number; a0: number; da: number };

const prims: Prim[] = [];
let acc = 0;
const line = (ax: number, az: number, bx: number, bz: number) => { const len = Math.hypot(bx - ax, bz - az); prims.push({ k: 'L', s0: acc, len, ax, az, bx, bz }); acc += len; };
const arc = (cx: number, cz: number, r: number, a0: number, da: number) => { const len = Math.abs(da) * r; prims.push({ k: 'A', s0: acc, len, cx, cz, r, a0, da }); acc += len; };

const { west: W, east: E, north: N, south: S, cornerR: CR, ridgeX: RX, intoZ: IZ } = R;
const H = Math.PI / 2;
line(RX, S, E - CR, S); // 남쪽 변(동쪽으로, 남쪽 큰길 건널목)
arc(E - CR, S - CR, CR, H, -H); // 남동 모서리
line(E, S - CR, E, N + CR); // 동쪽 변(북쪽으로)
arc(E - CR, N + CR, CR, 0, -H); // 북동
line(E - CR, N, W + CR, N); // 북쪽 변(서쪽으로, 냥님 뒤)
arc(W + CR, N + CR, CR, -H, -H); // 북서
line(W, N + CR, W, IZ); // 서쪽 변(남쪽으로, 광산 입구 앞 건널목)
const PHI = Math.acos((RX - W + CR) / CR); // 산 밑단(x = ridgeX)에 닿을 때까지 휘는 각
arc(W - CR, IZ, CR, 0, PHI); // 산으로 들어가며 휨
/** 보이는 선로 길이(m). 여기까지가 산 밖 */
export const VISIBLE = acc;
export const VISIBLE_PRIMS = prims.length;
/** 산으로 들어가는 터널 입구(서쪽 변 끝)와 그곳에서 기차가 가는 방향 */
export const PORTAL_IN = { x: W - CR + CR * Math.cos(PHI), z: IZ + CR * Math.sin(PHI), hx: -Math.sin(PHI), hz: Math.cos(PHI) };
/** 산에서 나오는 터널 입구(남쪽 변 서쪽 끝). 기차는 +x(동쪽)로 나온다 */
export const PORTAL_OUT = { x: RX, z: S, hx: 1, hz: 0 };
{ // 산 속 숨은 길(그리지 않음): 들어간 뒤 곧게 → 이어서 → 나오기 전 곧게
  const p = PORTAL_IN, [h0, h1] = R.hiddenM;
  const x1 = p.x + p.hx * h0, z1 = p.z + p.hz * h0;
  line(p.x, p.z, x1, z1); line(x1, z1, RX - h1, S); line(RX - h1, S, RX, S);
}
/** 고리 한 바퀴 길이(숨은 길 포함, m) */
export const LOOP = acc;
export const PRIMS: readonly Prim[] = prims;

const wrap = (s: number) => ((s % LOOP) + LOOP) % LOOP;

/** 거리 s → 자리(x, z)와 가는 방향(hx, hz, 길이 1). out 을 고쳐서 돌려준다 */
export function pathAt(s: number, out: XZ & { hx: number; hz: number } = { x: 0, z: 0, hx: 1, hz: 0 }) {
  s = wrap(s);
  let p = prims[prims.length - 1];
  for (const q of prims) if (s < q.s0 + q.len) { p = q; break; }
  const u = Math.min(1, Math.max(0, (s - p.s0) / p.len));
  if (p.k === 'L') {
    out.x = p.ax + (p.bx - p.ax) * u; out.z = p.az + (p.bz - p.az) * u;
    out.hx = (p.bx - p.ax) / p.len; out.hz = (p.bz - p.az) / p.len;
  } else {
    const a = p.a0 + p.da * u, sg = Math.sign(p.da);
    out.x = p.cx + p.r * Math.cos(a); out.z = p.cz + p.r * Math.sin(a);
    out.hx = -Math.sin(a) * sg; out.hz = Math.cos(a) * sg;
  }
  return out;
}

// ───────── 판정용 꺾은선(보이는 선로, 약 1m 간격) + 닫는 선(산 밑단을 따라 들어가는 입구 → 나오는 입구)
const PX: number[] = [], PZ: number[] = [], PS: number[] = [];
{
  const o = { x: 0, z: 0, hx: 0, hz: 0 };
  for (let i = 0; i < VISIBLE_PRIMS; i++) {
    const p = prims[i], n = p.k === 'L' ? 1 : Math.max(2, Math.ceil(p.len / 1.0));
    for (let k = 0; k < n; k++) { pathAt(p.s0 + (p.len * k) / n, o); PX.push(o.x); PZ.push(o.z); PS.push(p.s0 + (p.len * k) / n); }
  }
  PX.push(PORTAL_IN.x); PZ.push(PORTAL_IN.z); PS.push(VISIBLE);
}
const NSEG = PX.length - 1; // 선로 조각 수(닫는 선은 따로)

/** 가장 가까운 선로 점: s(거리), d(가운데에서 떨어진 거리, 고리 안쪽 +), 그 점(px, pz), 안쪽 방향(nx, nz). 고리 안쪽 깊숙하면 null */
export interface Near { s: number; d: number; px: number; pz: number; nx: number; nz: number }
const _near: Near = { s: 0, d: 0, px: 0, pz: 0, nx: 0, nz: 0 };
/** 기차가 꺼져 있으면(rules.train.on = false) 늘 null = "선로 근처 아님". 선로 그리기(건널목 자리 계산)는 nearTrack 을 바로 쓴다 */
export function trackNear(x: number, z: number, out: Near = _near): Near | null {
  return R.on ? nearTrack(x, z, out) : null;
}
function nearTrack(x: number, z: number, out: Near): Near | null {
  if (x > W + 6 && x < E - 6 && z > N + 6 && z < S - 6) return null;
  let best = Infinity;
  for (let i = 0; i < NSEG; i++) {
    const ax = PX[i], az = PZ[i], ex = PX[i + 1] - ax, ez = PZ[i + 1] - az, l2 = ex * ex + ez * ez;
    const u = Math.min(1, Math.max(0, ((x - ax) * ex + (z - az) * ez) / l2));
    const qx = ax + ex * u, qz = az + ez * u, dd = (x - qx) * (x - qx) + (z - qz) * (z - qz);
    if (dd < best) {
      best = dd;
      const l = Math.sqrt(l2), nx = ez / l, nz = -ex / l; // 가는 방향의 오른쪽 = 고리 안쪽
      out.s = PS[i] + u * l; out.px = qx; out.pz = qz; out.nx = nx; out.nz = nz;
      out.d = (x - qx) * nx + (z - qz) * nz;
    }
  }
  return out;
}

// ───────── 시간표: 주기 시작에 머리가 산 속(나오는 입구 1.5m 앞)에서 출발 → 한 바퀴 → 같은 자리에서 쉼
const S_PARK = -1.5;
/** 한 바퀴 도는 데 걸리는 초 */
export const RUN_SEC = LOOP / R.speed;
const tHead = (s: number) => (s - S_PARK) / R.speed; // 머리가 s 에 닿는 주기 안 초

/** 건널목: s(가운데), w(뚫린 폭), 자리·방향, 주기 안 시각표(경보 from~to, 벽 wallFrom~wallTo) */
export interface Crossing { s: number; w: number; x: number; z: number; hx: number; hz: number; from: number; to: number; wallFrom: number; wallTo: number }
function makeCrossing(x: number, z: number, w: number): Crossing {
  const s = nearTrack(x, z, { s: 0, d: 0, px: 0, pz: 0, nx: 0, nz: 0 })!.s, p = pathAt(s);
  const from = tHead(s - w / 2) - R.warnSec, to = tHead(s + w / 2 + R.len) + R.clearSec;
  const k = R.armSec * R.shutAt;
  return { s, w, x: p.x, z: p.z, hx: p.hx, hz: p.hz, from, to, wallFrom: from + k, wallTo: to - k };
}
/** [0] 남쪽 큰길 · [1] 광산 입구 앞 */
export const CROSSINGS: readonly Crossing[] = [makeCrossing(0, S, R.roadHalfW * 2), makeCrossing(W, R.mineZ, R.mineCrossW)];

/** 시계(ms) → 주기 안 초 */
export const periodT = (nowMs: number) => { const P = R.periodSec; return (((nowMs / 1000) % P) + P) % P; };

export interface TrainState { t: number; running: boolean; head: number }
/** 시계(ms) → 기차 상태. head = 머리의 s(쉬는 동안은 산 속) */
export function trainAt(nowMs: number): TrainState {
  const t = periodT(nowMs);
  return { t, running: t < RUN_SEC, head: S_PARK + R.speed * Math.min(t, RUN_SEC) };
}

/** 건널목 c 의 경보 중 여부와 차단기 내림 정도(0~1). t = 주기 안 초 */
export function crossingAt(t: number, c: Crossing) {
  const alarm = t >= c.from && t < c.to;
  return { alarm, barrier: alarm ? Math.max(0, Math.min(1, (t - c.from) / R.armSec, (c.to - t) / R.armSec)) : 0 };
}
const inWin = (t: number, a: number, b: number) => (t >= a && t <= b) || (t - R.periodSec >= a && t - R.periodSec <= b);
/** 폰·AI 가 보는 '닫힘'(차단기가 shutAt 넘게 내려옴) */
const wallOn = (t: number, c: Crossing) => inWin(t, c.wallFrom, c.wallTo);
/** 서버가 보는 닫힘: 앞뒤로 serverSlackSec 씩 줄임(시계 오차·전송 지연 때문에 정상 폰이 거절당하지 않게) */
const serverShut = (t: number, c: Crossing) => inWin(t, c.wallFrom + R.serverSlackSec, c.wallTo - R.serverSlackSec);
/** AI 가 들어가지 않는 때: 경보 botLookSec 전부터 벽이 풀릴 때까지 */
const botShut = (t: number, c: Crossing) => inWin(t, c.from - R.botLookSec, c.wallTo);

/** s 가 건널목 뚫린 자리(가운데에서 w/2 + extra 안)면 그 번호, 아니면 -1 */
function crossIndex(s: number, extra: number) {
  for (let i = 0; i < CROSSINGS.length; i++) if (Math.abs(s - CROSSINGS[i].s) <= CROSSINGS[i].w / 2 + extra) return i;
  return -1;
}

/**
 * 폰(내 광부)의 막힘: 선로 띠(halfD + margin)는 늘 벽, 닫힌 건널목은 차단기 사이(barrierDz + margin)가 벽.
 * 벽 안이면 지금 있는 쪽(선로 가운데를 넘기지 않음)으로 밀어낸다 → 닫힐 때 건널목 위에 있던 사람도 가까운 쪽으로 빠져나온다.
 * 선로 바깥쪽 땅은 건널목 앞(뚫린 폭)에서만 걷는다(광산 입구·굴 안·산 밑은 빼고). 바뀌었으면 true
 */
export function trainPush(nowMs: number, p: XZ, margin: number = R.marginClient): boolean {
  const n = trackNear(p.x, p.z);
  if (!n) return false;
  const ci = crossIndex(n.s, 0);
  const half = ci >= 0 ? (wallOn(periodT(nowMs), CROSSINGS[ci]) ? R.barrierDz + margin : -1) : R.halfD + margin;
  if (half > 0 && Math.abs(n.d) < half) {
    const k = (n.d >= 0 ? half : -half) - n.d;
    p.x += n.nx * k; p.z += n.nz * k;
    return true;
  }
  if (n.d < 0 && ci < 0 && p.x > RX + 0.6) { // 선로 너머 좁은 땅: 가까운 건널목 앞까지 선로를 따라 되돌림
    let best = CROSSINGS[0];
    for (const c of CROSSINGS) if (Math.abs(n.s - c.s) < Math.abs(n.s - best.s)) best = c;
    const s = n.s < best.s ? best.s - best.w / 2 : best.s + best.w / 2, d = n.d, q = pathAt(s);
    p.x = q.x + q.hz * d; p.z = q.z - q.hx * d;
    return true;
  }
  return false;
}

/** AI 의 막힘: 닫힌 건널목 위에 서 있으면 가까운 쪽으로 빼낸다(선로 띠 벽은 AI 에게 쓰지 않는다 — 길 그래프가 건널목으로만 지나감). 바뀌었으면 true */
export function trainBotPush(nowMs: number, p: XZ): boolean {
  if (!R.on) return false; // 기차 꺼짐
  const n = trackNear(p.x, p.z);
  if (!n) return false;
  const ci = crossIndex(n.s, 0);
  if (ci < 0 || !wallOn(periodT(nowMs), CROSSINGS[ci])) return false;
  const half = R.barrierDz + R.marginClient;
  if (Math.abs(n.d) >= half) return false;
  const k = (n.d >= 0 ? half : -half) - n.d;
  p.x += n.nx * k; p.z += n.nz * k;
  return true;
}

const _a: Near = { s: 0, d: 0, px: 0, pz: 0, nx: 0, nz: 0 }, _b: Near = { s: 0, d: 0, px: 0, pz: 0, nx: 0, nz: 0 };
/**
 * AI(서버 AI·혼자 모드 NPC)가 (x,z) → (nx,nz) 로 한 걸음 가려 할 때 건널목 앞에서 기다려야 하나.
 * 건널목 자리(차단기 사이)에 들어가거나 선로를 넘는 걸음이고, 건널목이 닫혔거나 botLookSec 안에 경보가 시작되면 true.
 * 이미 건널목 위에 있으면 false(그대로 빠져나감). face 를 주면 기다릴 때 볼 선로 점을 넣어 준다
 */
export function trainWait(nowMs: number, x: number, z: number, nx: number, nz: number, face?: XZ): boolean {
  if (!R.on) return false; // 기차 꺼짐
  const b = trackNear(nx, nz, _b);
  if (!b) return false;
  const ci = crossIndex(b.s, 1.5);
  if (ci < 0) return false;
  const c = CROSSINGS[ci], zone = R.barrierDz + 0.6, a = trackNear(x, z, _a);
  if (a && Math.abs(a.d) < zone && Math.abs(a.s - c.s) < c.w / 2 + 1.5) return false;
  const entering = Math.abs(b.d) < zone || (a !== null && a.d >= 0 !== b.d >= 0);
  if (!entering || !botShut(periodT(nowMs), c)) return false;
  if (face) { face.x = c.x; face.z = c.z; }
  return true;
}

/**
 * 서버 이동 검사: (px,pz) → (x,z) 선분이 고리 경계(보이는 선로 + 산 밑단 닫는 선)와 만나는 점은 모두 '열린 건널목'이어야 한다.
 * 끝점이 아니라 선분을 보므로 빨리 달리거나 몰아 보내도 선로를 뚫지 못한다. 선 위(d = 0)는 안쪽으로 친다
 */
export function trainMoveOk(px: number, pz: number, x: number, z: number, nowMs: number): boolean {
  if (!R.on) return true; // 기차 꺼짐: 선로 벽 없음
  if (px === x && pz === z) return true;
  const deep = (a: number, b: number) => a > W + 3 && a < E - 3 && b > N + 3 && b < S - 3;
  if (deep(px, pz) && deep(x, z)) return true; // 고리는 볼록해서 둘 다 깊은 안쪽이면 선분도 안쪽
  const t = periodT(nowMs);
  for (let i = 0; i <= NSEG; i++) {
    const closing = i === NSEG; // 마지막은 닫는 선(들어가는 입구 → 나오는 입구, 산 밑단)
    const ax = PX[i], az = PZ[i], bx = closing ? PORTAL_OUT.x : PX[i + 1], bz = closing ? PORTAL_OUT.z : PZ[i + 1];
    const ex = bx - ax, ez = bz - az;
    const dA = (px - ax) * ez - (pz - az) * ex, dB = (x - ax) * ez - (z - az) * ex; // 고리 안쪽 +
    if (dA >= 0 === dB >= 0) continue;
    const lam = dA / (dA - dB), cx = px + (x - px) * lam, cz = pz + (z - pz) * lam;
    const l2 = ex * ex + ez * ez, u = ((cx - ax) * ex + (cz - az) * ez) / l2;
    if (u < 0 || u > 1) continue;
    if (closing) return false;
    const ci = crossIndex(PS[i] + u * Math.sqrt(l2), 0.3);
    if (ci < 0 || serverShut(t, CROSSINGS[ci])) return false;
  }
  return true;
}
