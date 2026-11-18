// 집고양이 동작 시험장: 엄격한 자동 점검. 단계마다 ① 뼈 점이 식탁·바닥을 뚫은 깊이 ② 디딘 발끝이 미끄러진 속도의 최댓값.
// 뼈 점만 보므로(살 두께 제외) 숫자가 0 이어도 화면으로 한 번 더 본다.
import * as THREE from 'three';
import type { Box } from './catRoom';

const TIPS = ['toe_L', 'toe_R', 'ftoe_L', 'ftoe_R'];
const BODY = ['hips', 'spine1', 'spine2', 'chest', 'neck', 'head', 'shin_L', 'shin_R', 'foot_L', 'foot_R',
  'forearm_L', 'forearm_R', 'paw_L', 'paw_R', 'tail1', 'tail2', 'tail3', 'tail4', 'tail5'];

interface Row { pen: number; penAt: string; slide: number; slideAt: string; edge: number }

export function createProbe(bones: Map<string, THREE.Bone>, table: Box, M: number) {
  const rows = new Map<string, Row>();
  const prev = new Map<string, THREE.Vector3>();
  const p = new THREE.Vector3();
  const support = (x: number, z: number) => (x > table.x0 && x < table.x1 && z > table.z0 && z < table.z1 ? table.h : 0);
  function row(phase: string) {
    let r = rows.get(phase);
    if (!r) { r = { pen: 0, penAt: '', slide: 0, slideAt: '', edge: 9 }; rows.set(phase, r); }
    return r;
  }
  return {
    reset() { rows.clear(); prev.clear(); },
    check(phase: string, dt: number, u = 0) {
      const r = row(phase);
      for (const n of [...TIPS, ...BODY]) {
        const b = bones.get(n); if (!b) continue;
        b.getWorldPosition(p);
        // 식탁 판 안쪽(위면 아래 3cm 두께)이나 바닥 아래면 뚫음
        const inTop = p.x > table.x0 && p.x < table.x1 && p.z > table.z0 && p.z < table.z1 && p.y < table.h - 0.004 && p.y > table.h - 0.03;
        const depth = inTop ? table.h - p.y : p.y < -0.004 ? -p.y : 0;
        // 식탁 앞 모서리 위를 지날 때 얼마나 떠 있나(공중에서 모서리를 스치면 안 됨)
        if (p.x > table.x0 && p.x < table.x1 && p.z > table.z0 - 0.03 && p.z < table.z0 + 0.04 && p.y > table.h - 0.2) r.edge = Math.min(r.edge, p.y - table.h);
        if (depth > r.pen) { r.pen = depth; r.penAt = `${n} ${u.toFixed(2)}초`; }
        if (TIPS.includes(n) && dt > 0) {
          const old = prev.get(n);
          const ground = support(p.x, p.z);
          const rest = (n[0] === 'f' ? 0.019 : 0.039) * M + 0.004; // 발볼 뼈의 서 있을 때 높이 + 4mm
          if (old && p.y - ground < rest && old.y - ground < rest) {
            const v = Math.hypot(p.x - old.x, p.z - old.z) / dt;
            if (v > r.slide) { r.slide = v; r.slideAt = `${n} ${u.toFixed(2)}초`; }
          }
          prev.set(n, (old ?? new THREE.Vector3()).copy(p));
        }
      }
    },
    report() {
      const out: Record<string, string> = {};
      for (const [k, r] of rows) out[k] = `뚫음 ${(r.pen * 100).toFixed(1)}cm(${r.penAt || '-'}) · 미끄러짐 ${(r.slide * 100).toFixed(0)}cm/s(${r.slideAt || '-'})` + (r.edge < 9 ? ` · 모서리 위 ${(r.edge * 100).toFixed(1)}cm` : '');
      return out;
    },
    line() {
      let pen = 0, slide = 0;
      for (const r of rows.values()) { pen = Math.max(pen, r.pen); slide = Math.max(slide, r.slide); }
      return `뚫음 최대 ${(pen * 100).toFixed(1)}cm · 미끄러짐 최대 ${(slide * 100).toFixed(0)}cm/s`;
    },
  };
}
