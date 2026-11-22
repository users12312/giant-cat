// 집고양이 놀이 자동 점검: 상태(move·stop·turn…)마다 ① 디딘 발 미끄러짐(cm/s, 최대·95%) ② 뼈 점이 가구·바닥을 뚫은 깊이
// ③ 착지 순간 앞발 높이 오차(앞발끝이 윗면에서 얼마나 떠/박혀 있나). 뼈 점만 보므로(살 두께 제외) 사진으로 한 번 더 본다.
import * as THREE from 'three';
import { HR } from '../../shared/houseScale';
import { HouseWorld, surfaceAt, inside } from '../../shared/houseWorld';

// 모델 단위 길이는 HR.unit(판 도중 커지면 바뀜) — 그때그때 읽음
const TIPS = ['toe_L', 'toe_R', 'ftoe_L', 'ftoe_R'];
const BODY = ['hips', 'spine1', 'spine2', 'chest', 'neck', 'head', 'shin_L', 'shin_R', 'foot_L', 'foot_R', 'forearm_L', 'forearm_R',
  'paw_L', 'paw_R', 'tail1', 'tail2', 'tail3', 'tail4', 'tail5', ...TIPS];
interface Row { n: number; slides: number[]; pen: number; penAt: string; jerks: number; jerkAt: string }
// 튐: 몸통·머리·꼬리 뿌리 뼈의 회전 빠르기가 한 프레임에만 확 바뀜 = 동작이 툭 바뀌는 이음매.
//   회전 빠르기 변화(2차 차분)가 JERK 라디안을 넘고 앞뒤 프레임보다 SPIKE 배 넘게 클 때만 셈(빠른 걸음의 규칙적인 흔들림은 안 셈)
const SMOOTH = ['hips', 'spine1', 'spine2', 'chest', 'neck', 'head', 'tail1'];
const JERK = 0.06, SPIKE = 2.5;

export function createMeter(bones: Map<string, THREE.Bone>, world: HouseWorld) {
  const rows = new Map<string, Row>();
  const prev = new Map<string, THREE.Vector3>();
  const lands: { drop: number; front: number[]; err: number }[] = [];
  const p = new THREE.Vector3();
  const row = (k: string) => { let r = rows.get(k); if (!r) rows.set(k, r = { n: 0, slides: [], pen: 0, penAt: '', jerks: 0, jerkAt: '' }); return r; };
  const qPrev = new Map<string, THREE.Quaternion>(), wPrev = new Map<string, THREE.Vector3>(), jHist = new Map<string, [number, number, string]>();
  const qd = new THREE.Quaternion(), wv = new THREE.Vector3();
  let modeNow = '';
  const byBone: Record<string, number> = {};
  /** 뼈 회전 빠르기(프레임당 회전 벡터)의 급변 */
  function jerk(r: Row) {
    for (const n of SMOOTH) {
      const b = bones.get(n); if (!b) continue;
      const q0 = qPrev.get(n);
      if (q0) {
        qd.copy(q0).invert().multiply(b.quaternion);
        if (qd.w < 0) { qd.x = -qd.x; qd.y = -qd.y; qd.z = -qd.z; qd.w = -qd.w; }
        const ang = 2 * Math.acos(Math.min(1, qd.w)), s = Math.sqrt(Math.max(1e-12, 1 - qd.w * qd.w));
        wv.set(qd.x / s * ang, qd.y / s * ang, qd.z / s * ang);
        const w0 = wPrev.get(n);
        if (w0) {
          const j = w0.distanceTo(wv), hst = jHist.get(n);
          // 한 프레임 늦게 판정: 바로 앞 프레임의 변화가 그 앞·지금보다 확 컸나
          if (hst && hst[1] > JERK && hst[1] > SPIKE * Math.max(hst[0], j)) { const rr = rows.get(hst[2]); if (rr) { rr.jerks++; rr.jerkAt = n; byBone[n] = (byBone[n] ?? 0) + 1; } }
          jHist.set(n, [hst ? hst[1] : j, j, r === rows.get(modeNow) ? modeNow : modeNow]);
        }
        wPrev.set(n, (w0 ?? new THREE.Vector3()).copy(wv));
      }
      qPrev.set(n, (q0 ?? new THREE.Quaternion()).copy(b.quaternion));
    }
  }
  return {
    reset() { rows.clear(); prev.clear(); lands.length = 0; qPrev.clear(); wPrev.clear(); jHist.clear(); for (const k in byBone) delete byBone[k]; },
    /** 순간이동(다시 놓기) 뒤: 직전 값을 버림(튐·미끄러짐으로 안 셈) */
    forget() { prev.clear(); qPrev.clear(); wPrev.clear(); jHist.clear(); },
    /** 매 계산 걸음 뒤(자세가 다 정해진 다음) */
    check(mode: string, dt: number, skipPaw = false) {
      const r = row(mode); r.n++;
      modeNow = mode;
      jerk(r);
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
        const rest = (n[0] === 'f' ? 0.019 : 0.039) * HR.unit + 0.005; // 발가락 뼈의 서 있을 때 높이 + 5mm
        if (old && p.y - ground < rest && old.y - ground < rest && Math.abs(p.y - old.y) / dt < 0.06) {
          r.slides.push(Math.hypot(p.x - old.x, p.z - old.z) / dt);
        }
        prev.set(n, (old ?? new THREE.Vector3()).copy(p));
      }
    },
    /** 착지 순간: 앞발 끝이 착지 면에서 얼마나 떠 있나(+ 뜸, - 박힘) */
    land(drop: number, y1: number, planErr: number) {
      const front = ['ftoe_L', 'ftoe_R'].map((n) => { bones.get(n)!.getWorldPosition(p); return p.y - y1 - 0.019 * HR.unit; });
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
      const out: Record<string, { max: number; p95: number; pen: number; penAt: string; jerks: number; jerkAt: string }> = {};
      for (const [k, r] of rows) {
        const s = [...r.slides].sort((a, b) => a - b);
        out[k] = { max: s.length ? s[s.length - 1] : 0, p95: s.length ? s[Math.floor(s.length * 0.95)] : 0, pen: r.pen, penAt: r.penAt, jerks: r.jerks, jerkAt: r.jerkAt };
      }
      return { modes: out, lands, byBone };
    },
  };
}
