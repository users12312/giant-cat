// 오르기 로봇(&bot=1, 영상·사진·성능 재기용): 지금 설 수 있는 다음 발판을 골라 걷다가, 점프로 닿을 거리면 꾹 눌러 뛰고, 공중에서는 발판 위로 맞춘다.
// 떨어져서 바닥·몸 위에 있으면 닿을 수 있는 가장 앞 발판부터 다시. tools/climb-sim.ts 와 같은 조종 식. 몸 털기 때는 climbMain 이 꼭 잡기를 대신 눌러 준다.
import { RULES } from '../../shared/rules';
import { NONE, jumpReach, type Mover, type ClimbWorld } from '../../shared/climbMove';
import { GOAL } from '../../shared/climbCourse';

const M = RULES.climb.move, UP = M.jumpV * M.jumpV / (2 * M.gravity);

export function createClimbBot() {
  let press = 0, wait = 0.5, lastOn = -9, target = 0, jumpedFrom = -9;
  return {
    /** 세상 기준 이동·점프(카메라 무관). dt = 이번 프레임 초 */
    input(m: Mover, w: ClimbWorld, progress: number, dt = 1 / 60) {
      const out = { x: 0, z: 0, jump: false };
      if (progress >= GOAL && m.ground === GOAL) return out;
      // 고르기: 발판 위면 다음 것, 아니면(바닥·몸 위) 높이로 닿는 가장 앞 발판
      if (m.ground !== lastOn && m.ground !== NONE) {
        lastOn = m.ground; wait = 0.25 + Math.random() * 0.2;
        if (m.ground >= 0) target = Math.min(GOAL, Math.max(m.ground + 1, Math.min(progress + 1, m.ground + 1)));
        else { target = 0; for (let i = Math.min(GOAL, progress + 1); i >= 0; i--) if (w.holds[i].y <= m.y + UP - 0.5) { target = i; break; } }
      }
      const T = w.holds[target], dx = T.x - m.x, dz = T.z - m.z, d = Math.hypot(dx, dz), edge = d - T.r;
      out.x = d > 0.05 ? dx / d : 0; out.z = d > 0.05 ? dz / d : 0;
      if (wait > 0 && m.ground !== NONE) { wait -= dt; out.x = out.z = 0; return out; }
      if (m.ground !== NONE && m.ground !== jumpedFrom) {
        const up = T.y - m.y, reach = jumpReach(Math.max(0, up));
        const atEdge = m.ground >= 0 && Math.hypot(m.x - w.holds[m.ground].x, m.z - w.holds[m.ground].z) > w.holds[m.ground].r - 0.35;
        if ((up > M.stepUp - 0.05 || edge > 0.3) && (edge <= Math.min(1.1, reach * 0.4) || (atEdge && edge <= reach * 0.8))) { press = 0.34; jumpedFrom = m.ground; }
      }
      if (m.ground === NONE) jumpedFrom = -9;
      if (press > 0) { out.jump = true; press -= dt; }
      if (m.ground === NONE) { // 공중: 목표 위에서 멈출 수 있게 속도를 맞춤(사람이 스틱을 늦추듯)
        const want = Math.min(M.speed, Math.sqrt(2 * M.airAccel * 0.8 * Math.max(0, d - 0.15)));
        const vx = (d > 0.05 ? dx / d : 0) * want - m.vx, vz = (d > 0.05 ? dz / d : 0) * want - m.vz, L = Math.hypot(vx, vz);
        out.x = L > 0.3 ? vx / Math.max(L, M.speed * 0.25) : 0; out.z = L > 0.3 ? vz / Math.max(L, M.speed * 0.25) : 0;
      }
      if (m.ground !== NONE && d < T.r * 0.3) out.x = out.z = 0;
      return out;
    },
  };
}
