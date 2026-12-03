// 집사 길 찾기·눈 가림(순수 계산에 가까움): 거실 바닥을 10 cm 칸으로 나눠 가구 칸을 막고(몸 반지름만큼 부풀림) A* 로 길을 찾은 뒤
// 칸이 보이는 만큼 곧게 펴서(줄 당기기) 꺾임을 줄인다. 소파 밑은 막힘(집사는 못 들어감 → 쭈그려 들여다봄).
// 가구 자리 = tools/blender/house_room.py 의 숫자(블렌더 y → three -z). 눈 가림은 같은 상자로 선분 검사(shared/houseWorld.segHit).
// 11-23 LDK: 방이 식탁·주방까지(x 7.3) 넓어짐 — 새 가구는 고양이 상자표(catHouseWorld kitchen·more)를 그대로 씀(같은 숫자를 두 번 적지 않게).
import { segHit, inside, type Solid } from '../../shared/houseWorld';
import { HOUSE_HUMAN } from '../../shared/rules/house';
import { kitchen, more, hideProps } from './catHouseWorld';
import { roomSolids, ROOMS_BOUNDS } from './kidsWorld';

/** 집 크기(three 좌표, m): 거실 + 식탁 + 주방 + 11-27 복도·아이방(kidsWorld — 벽·안 지은 곳은 상자로 막힘) */
export const ROOM = { x0: ROOMS_BOUNDS.x0, x1: ROOMS_BOUNDS.x1, z0: ROOMS_BOUNDS.z0, z1: ROOMS_BOUNDS.z1 };
const ROOM0 = ROOM;

const S = (name: string, x0: number, x1: number, z0: number, z1: number, y0: number, y1: number, round = false): Solid =>
  ({ name, x0, x1, z0, z1, y0, y1, round });
const R = (name: string, cx: number, cz: number, r: number, y0: number, y1: number) => S(name, cx - r, cx + r, cz - r, cz + r, y0, y1, true);

/** 가구(길 막음 + 눈 가림). 소파는 앉는 부분·등받이·팔걸이로 나눠 높이를 맞춤 */
export const SOLIDS: Solid[] = [
  S('sofa', -0.85, 1.55, 1.43, 2.33, 0.08, 0.42),
  S('sofaBack', -0.65, 1.35, 2.13, 2.33, 0.08, 0.85),
  S('sofaArm', -0.85, -0.65, 1.43, 2.33, 0.08, 0.63),
  S('sofaArm', 1.35, 1.55, 1.43, 2.33, 0.08, 0.63),
  R('table', -1.2, 1.95, 0.23, 0.48, 0.505),
  R('tableFoot', -1.2, 1.95, 0.17, 0, 0.48),
  S('tvStand', -0.95, 1.35, -2.385, -1.985, 0, 0.40),
  S('aircon', 2.12, 2.48, -2.35, -2.05, 0, 1.79),
  R('pot', -2.2, -2.05, 0.21, 0, 0.38),
  R('leaves', -2.2, -2.05, 0.42, 0.5, 1.3),
  S('curtain', -2.70, -2.55, -1.93, -0.55, 0, 2.35),
  S('curtain', -2.70, -2.55, 1.20, 1.98, 0, 2.35),
  ...kitchen(), ...more(), ...hideProps(), ...roomSolids(),
];

export interface V2 { x: number; z: number }

/** area = 바닥 범위·칸·몸 반지름(시장 lab/market/merchants.ts). 없으면 거실(ROOM · HOUSE_HUMAN.nav) */
export function createNav(solids: Solid[] = SOLIDS, area?: { x0: number; x1: number; z0: number; z1: number; cell: number; radius: number }) {
  const ROOM = area ?? ROOM0;
  const C = area?.cell ?? HOUSE_HUMAN.nav.cell, rad = area?.radius ?? HOUSE_HUMAN.nav.radius;
  const nx = Math.round((ROOM.x1 - ROOM.x0) / C), nz = Math.round((ROOM.z1 - ROOM.z0) / C);
  const block = new Uint8Array(nx * nz);
  const cx = (i: number) => ROOM.x0 + (i + 0.5) * C, cz = (j: number) => ROOM.z0 + (j + 0.5) * C;
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const x = cx(i), z = cz(j);
    let b = x < ROOM.x0 + rad || x > ROOM.x1 - rad || z < ROOM.z0 + rad || z > ROOM.z1 - rad;
    for (const s of solids) {
      if (b) break;
      if (s.y0 > 1.6 || s.name === 'leaves') continue; // 머리 위 판·잎은 걸음을 막지 않음
      if (s.round) b = Math.hypot(x - (s.x0 + s.x1) / 2, z - (s.z0 + s.z1) / 2) < (s.x1 - s.x0) / 2 + rad;
      else b = x > s.x0 - rad && x < s.x1 + rad && z > s.z0 - rad && z < s.z1 + rad;
    }
    block[j * nx + i] = b ? 1 : 0;
  }
  const idx = (p: V2) => {
    const i = Math.min(nx - 1, Math.max(0, Math.floor((p.x - ROOM.x0) / C)));
    const j = Math.min(nz - 1, Math.max(0, Math.floor((p.z - ROOM.z0) / C)));
    return j * nx + i;
  };
  const free = (k: number) => block[k] === 0;
  /** 막힌 칸이면 가장 가까운 빈 칸 */
  function nearestFree(k: number) {
    if (free(k)) return k;
    const i0 = k % nx, j0 = (k / nx) | 0;
    for (let r = 1; r < 30; r++) {
      let best = -1, bd = 1e9;
      for (let j = j0 - r; j <= j0 + r; j++) for (let i = i0 - r; i <= i0 + r; i++) {
        if (i < 0 || j < 0 || i >= nx || j >= nz || (Math.abs(i - i0) !== r && Math.abs(j - j0) !== r)) continue;
        const q = j * nx + i, d = (i - i0) ** 2 + (j - j0) ** 2;
        if (free(q) && d < bd) { bd = d; best = q; }
      }
      if (best >= 0) return best;
    }
    return k;
  }
  /** 두 칸 사이가 곧게 이어지나(막힌 칸을 안 지나나) */
  function clear(a: V2, b: V2) {
    const d = Math.hypot(b.x - a.x, b.z - a.z), n = Math.ceil(d / (C * 0.4));
    for (let s = 1; s < n; s++) {
      const t = s / n;
      if (!free(idx({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t }))) return false;
    }
    return true;
  }
  const g = new Float32Array(nx * nz), from = new Int32Array(nx * nz), seen = new Uint8Array(nx * nz);
  /** A*(8방향). 반환: 곧게 편 점 목록(첫 점 = 출발 다음), 못 가면 null */
  function path(a: V2, b: V2): V2[] | null {
    const s = nearestFree(idx(a)), t = nearestFree(idx(b));
    g.fill(1e9); from.fill(-1); seen.fill(0);
    const ti = t % nx, tj = (t / nx) | 0;
    const h = (k: number) => { const di = Math.abs(k % nx - ti), dj = Math.abs(((k / nx) | 0) - tj); return (di + dj + (Math.SQRT2 - 2) * Math.min(di, dj)) * C; };
    const open: number[] = [s], f = new Map<number, number>([[s, h(s)]]);
    g[s] = 0;
    const heap = nx * nz > 4000; // 큰 바닥(시장 약 1만 칸): 열린 목록을 힙으로(거실은 예전 그대로 — 같은 길이 나오게)
    const hp: [number, number][] = [[h(s), s]];
    const pushH = (fv: number, k: number) => { hp.push([fv, k]); let i = hp.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (hp[p][0] <= hp[i][0]) break; [hp[p], hp[i]] = [hp[i], hp[p]]; i = p; } };
    const popH = () => { const top = hp[0], last = hp.pop()!; if (hp.length) { hp[0] = last; let i = 0; for (;;) { const l = i * 2 + 1, r = l + 1; let b = i; if (l < hp.length && hp[l][0] < hp[b][0]) b = l; if (r < hp.length && hp[r][0] < hp[b][0]) b = r; if (b === i) break; [hp[b], hp[i]] = [hp[i], hp[b]]; i = b; } } return top[1]; };
    while (heap ? hp.length : open.length) {
      let k: number;
      if (heap) k = popH();
      else {
        let bi = 0;
        for (let q = 1; q < open.length; q++) if (f.get(open[q])! < f.get(open[bi])!) bi = q;
        k = open[bi]; open[bi] = open[open.length - 1]; open.pop();
      }
      if (k === t) break;
      if (seen[k]) continue;
      seen[k] = 1;
      const i = k % nx, j = (k / nx) | 0;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue;
        const ii = i + di, jj = j + dj;
        if (ii < 0 || jj < 0 || ii >= nx || jj >= nz) continue;
        const q = jj * nx + ii;
        if (!free(q) || (di && dj && (!free(j * nx + ii) || !free(jj * nx + i)))) continue; // 모서리 비껴가기 금지
        const ng = g[k] + (di && dj ? Math.SQRT2 : 1) * C;
        if (ng < g[q]) { g[q] = ng; from[q] = k; if (heap) pushH(ng + h(q), q); else { f.set(q, ng + h(q)); open.push(q); } }
      }
    }
    if (from[t] < 0 && s !== t) return null;
    const cells: V2[] = [];
    for (let k = t; k !== s && k >= 0; k = from[k]) cells.push({ x: cx(k % nx), z: cz((k / nx) | 0) });
    cells.reverse();
    if (cells.length) cells[cells.length - 1] = free(idx(b)) ? { x: b.x, z: b.z } : cells[cells.length - 1];
    else cells.push(free(idx(b)) ? { x: b.x, z: b.z } : { x: cx(t % nx), z: cz((t / nx) | 0) });
    // 줄 당기기: 보이는 가장 먼 점으로 건너뜀
    const out: V2[] = [];
    let cur: V2 = a;
    for (let q = 0; q < cells.length;) {
      let far = q;
      for (let r = cells.length - 1; r > q; r--) if (clear(cur, cells[r])) { far = r; break; }
      out.push(cells[far]); cur = cells[far]; q = far + 1;
    }
    return out;
  }
  return { path, clear, free: (p: V2) => free(idx(p)), nx, nz, block, cell: C, area: ROOM };
}
export type Nav = ReturnType<typeof createNav>;

/** 허리 숙여 주울 자리(11-28 서재 의자 뚫던 흠): 물건 둘레 reach m 에서 길 칸이 비고, 숙인 몸(물건 쪽 앞 · 엉덩이 뒤 0.25 m, 높이 0.45~0.95)이
 *  가구에 안 닿는 곳. dir = 물건 → 아빠 쪽 각(먼저 봄), 없으면 길 칸만 빈 곳, 그것도 없으면 null */
export function standSpot(nav: Nav, p: V2, dir: number, reach: number, solids: Solid[] = SOLIDS): V2 | null {
  let loose: V2 | null = null;
  for (const k of [0, 1, -1, 2, -2, 3, -3, 4]) {
    const a = dir + k * Math.PI / 4, sx = Math.sin(a), sz = Math.cos(a), st = { x: p.x + sx * reach, z: p.z + sz * reach };
    if (!nav.free(st)) continue;
    loose ??= st;
    const hit = [-0.25, 0.3, 0.6, 0.85].some((t) => solids.some((s) => s.y0 < 0.95 && s.y1 > 0.45 && s.name !== 'human' && inside(s, st.x - sx * reach * t, st.z - sz * reach * t, 0.06)));
    if (!hit) return st;
  }
  return loose;
}

/** 눈(ex,ey,ez) → 점(px,py,pz) 사이를 가구가 가리나 */
export function blocked(ex: number, ey: number, ez: number, px: number, py: number, pz: number, solids: Solid[] = SOLIDS) {
  for (const s of solids) {
    const t = segHit(s, ex, ey, ez, px, py, pz, -0.01);
    if (t !== null && t < 0.985) return true;
  }
  return false;
}
