// 집고양이 놀이 자동 점검: 상태(move·stop·turn…)마다 ① 디딘 발 미끄러짐(cm/s, 최대·95%) ② 뼈 점이 가구·바닥을 뚫은 깊이
// ③ 착지 순간 앞발 높이 오차(앞발끝이 윗면에서 얼마나 떠/박혀 있나). 뼈 점만 보므로(살 두께 제외) 사진으로 한 번 더 본다.
import * as THREE from 'three';
import { RULES } from '../../shared/rules';
import { HouseWorld, surfaceAt, inside } from '../../shared/houseWorld';

const U = RULES.house.unit;
const TIPS = ['toe_L', 'toe_R', 'ftoe_L', 'ftoe_R'];
const BODY = ['hips', 'spine1', 'spine2', 'chest', 'neck', 'head', 'shin_L', 'shin_R', 'foot_L', 'foot_R', 'forearm_L', 'forearm_R',
  'paw_L', 'paw_R', 'tail1', 'tail2', 'tail3', 'tail4', 'tail5', ...TIPS];
interface Row { n: number; slides: number[]; pen: number; penAt: string }

export function createMeter(bones: Map<string, THREE.Bone>, world: HouseWorld) {
  const rows = new Map<string, Row>();
  const prev = new Map<string, THREE.Vector3>();
  const lands: { drop: number; front: number[]; err: number }[] = [];
  const p = new THREE.Vector3();
  const row = (k: string) => { let r = rows.get(k); if (!r) rows.set(k, r = { n: 0, slides: [], pen: 0, penAt: '' }); return r; };
  return {
    reset() { rows.clear(); prev.clear(); lands.length = 0; },
    /** 매 계산 걸음 뒤(자세가 다 정해진 다음) */
    check(mode: string, dt: number, skipPaw = false) {
      const r = row(mode); r.n++;
      for (const n of BODY) {
        const b = bones.get(n); if (!b) continue;
        b.getWorldPosition(p);
        // 뚫음: 바닥 아래, 또는 상자 안(윗면에서 잰 깊이·옆면에서 잰 깊이 중 작은 것)
        let depth = p.y < -0.004 ? -p.y : 0;
        for (const s of world.solids) {
          if (!inside(s, p.x, p.z) || p.y >= s.y1 - 0.004 || p.y <= s.y0) continue;
          const side = Math.min(p.x - s.x0, s.x1 - p.x, p.z - s.z0, s.z1 - p.z);
          depth = Math.max(depth, Math.min(s.y1 - p.y, side));
        }
        if (depth > r.pen) { r.pen = depth; r.penAt = n; }
        if (!TIPS.includes(n) || dt <= 0) continue;
        if (skipPaw && n === 'ftoe_L') { prev.delete(n); continue; }
        const old = prev.get(n);
        const ground = surfaceAt(world, p.x, p.z, p.y + 0.02);
        const rest = (n[0] === 'f' ? 0.019 : 0.039) * U + 0.005; // 발가락 뼈의 서 있을 때 높이 + 5mm
        if (old && p.y - ground < rest && old.y - ground < rest && Math.abs(p.y - old.y) / dt < 0.06) {
          r.slides.push(Math.hypot(p.x - old.x, p.z - old.z) / dt);
        }
        prev.set(n, (old ?? new THREE.Vector3()).copy(p));
      }
    },
    /** 착지 순간: 앞발 끝이 착지 면에서 얼마나 떠 있나(+ 뜸, - 박힘) */
    land(drop: number, y1: number, planErr: number) {
      const front = ['ftoe_L', 'ftoe_R'].map((n) => { bones.get(n)!.getWorldPosition(p); return p.y - y1 - 0.019 * U; });
      lands.push({ drop, front, err: planErr });
    },
    report() {
      const out: Record<string, string> = {};
      for (const [k, r] of rows) {
        const s = [...r.slides].sort((a, b) => a - b);
        const max = s.length ? s[s.length - 1] : 0, p95 = s.length ? s[Math.floor(s.length * 0.95)] : 0;
        out[k] = `미끄러짐 최대 ${(max * 100).toFixed(1)} · 95% ${(p95 * 100).toFixed(1)} cm/s · 뚫음 ${(r.pen * 100).toFixed(1)}cm${r.penAt ? '(' + r.penAt + ')' : ''} · ${r.n}걸음`;
      }
      out['착지'] = lands.map((l) => `낙차 ${l.drop.toFixed(2)}m 앞발 ${l.front.map((v) => (v * 100).toFixed(1)).join('/')}cm 자리오차 ${(l.err * 100).toFixed(1)}cm`).join(' | ');
      return out;
    },
    raw() {
      const out: Record<string, { max: number; p95: number; pen: number; penAt: string }> = {};
      for (const [k, r] of rows) {
        const s = [...r.slides].sort((a, b) => a - b);
        out[k] = { max: s.length ? s[s.length - 1] : 0, p95: s.length ? s[Math.floor(s.length * 0.95)] : 0, pen: r.pen, penAt: r.penAt };
      }
      return { modes: out, lands };
    },
  };
}
