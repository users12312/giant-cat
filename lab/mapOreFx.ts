// 타격·깨짐 3단의 눈 연출: ① 맞음 = 멈칫 + 광석 찌그러짐(스프링으로 통 튀며 돌아옴) + 작은 파편
// ② 금 감 = 체력이 줄 때마다 광석이 기울고 내려앉으며 발치에 돌 부스러기가 떨어져 남음 ③ 깨짐 = 큰 파편 + 번쩍 + 부스러기까지 튐.
// 금 간 단계는 광석 체력(ore.hp)을 매 프레임 보고 정한다(혼자 = 내 계산, 온라인 = 서버 'hp'·'ore' 값 → 남이 친 광석도 똑같이 보임).
// 소리·진동·화면 떨림은 mapFeel 이 맡는다. 광석 모양은 ores.ts setPose. 그리기: 조각 풀 1번 + 번쩍 1번(둘 다 쓸 때만).
import * as THREE from 'three';
import { createBits, facetGeo } from './mapBits';
import { oreColors } from '../src/world/mine/ores';
import { oreHp, type Zone } from './mapWorld';
import type { MineArea } from './mapMine';

/** 연출 숫자(게임 숫자 아님) */
export const ORE_FX = {
  hitStopSec: 0.034, // 맞는 순간 광부 동작 멈칫
  breakStopSec: 0.06, // 깨지는 순간 멈칫
  hitSquash: 0.14, // 맞는 순간 광석 키가 줄어드는 몫(옆으로는 절반만큼 퍼짐)
  springK: 650, springC: 18, // 찌그러졌다 돌아오는 스프링(약 0.3초 안에 멎음)
  hitShards: 5, breakShards: 14,
  shardLife: [0.28, 0.52] as const,
  /** 금 간 단계별 [옆 배, 키 배, 기울기 rad] (0 = 멀쩡) */
  crack: [[1, 1, 0], [1.03, 0.93, 0.09], [1.07, 0.84, 0.17]] as const,
  crackAt: [0.999, 0.4] as const, // 남은 체력 비율이 이보다 작으면 1단계·2단계
  crackPebbles: 3, // 한 단계마다 발치에 떨어지는 부스러기
  flashSec: 0.16, flashM: 1.9,
  pool: 64,
};

export interface OreFx {
  hit(z: Zone, from: THREE.Vector3): void;
  /** 깨짐. power = 연출 세기(1 = 보통, 대박이면 더 크게: 조각 수·번쩍 크기·멈칫에 곱함) */
  broke(z: Zone, power?: number): void;
  /** 둘레로 튀는 조각(조공 부스러기 등) */
  burst(p: THREE.Vector3, color: THREE.ColorRepresentation, n: number, speed: number, size: number, floor?: number): void;
  /** 멈칫 중이면 true(광부 동작을 멈춘다) */
  readonly frozen: boolean;
  /** 금이 한 단계 더 감(소리용). 매 프레임 */
  update(dt: number, onCrack: (z: Zone, stage: number) => void): void;
}

interface OreState { s: number; v: number; stage: number; dir: number; pebbles: number[]; moving: boolean }

export function createOreFx(scene: THREE.Scene, zones: Zone[], area: MineArea): OreFx {
  const F = ORE_FX, ores = area.mine.ores;
  const bits = createBits(scene, facetGeo(0, 0.7), new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }), F.pool, 'fx-shards');
  const oreZones = zones.filter((z) => z.ore);
  const state = new Map<number, OreState>();
  const groundOf = (z: Zone) => area.groundY(z.pos.x, z.pos.z) ?? z.pos.y;

  // 번쩍: 가운데가 하얀 둥근 빛(코드로 그린 작은 그림 하나)
  const cv = document.createElement('canvas'); cv.width = cv.height = 64;
  const cx = cv.getContext('2d')!, gr = cx.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,0.85)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  cx.fillStyle = gr; cx.fillRect(0, 0, 64, 64);
  const flashMat = new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false });
  const flash = new THREE.Sprite(flashMat); flash.visible = false; scene.add(flash);
  let flashT = -1, stopT = 0, flashMul = 1;

  const p = new THREE.Vector3(), v = new THREE.Vector3(), c = new THREE.Color();
  const rnd = (a: number, b: number) => a + Math.random() * (b - a);
  function get(z: Zone): OreState {
    let s = state.get(z.ore!.index);
    if (!s) { s = { s: 0, v: 0, stage: 0, dir: (z.ore!.index * 2.399) % 6.283, pebbles: [], moving: false }; state.set(z.ore!.index, s); }
    return s;
  }
  function shards(z: Zone, at: THREE.Vector3, out: THREE.Vector3 | null, n: number, big: boolean) {
    const col = oreColors(z.ore!.type), floor = groundOf(z) + 0.04;
    for (let i = 0; i < n; i++) {
      // 맞은 쪽(out)으로 반구, 깨짐은 사방 위로
      v.set(rnd(-1, 1), rnd(0.9, 1.6), rnd(-1, 1));
      if (out) v.addScaledVector(out, 0.45); // 맞은 쪽으로 조금만(카메라 쪽으로 크게 날아오면 화면을 가림)
      v.normalize().multiplyScalar(big ? rnd(3.2, 6) : rnd(2.2, 3.6));
      c.set(Math.random() < (big ? 0.5 : 0.35) ? col.gem : col.rock);
      bits.spawn(at, v, { size: big ? rnd(0.1, 0.22) : rnd(0.06, 0.12), life: rnd(F.shardLife[0], F.shardLife[1]) * (big ? 1.3 : 1), color: c, g: 16, floor, spin: rnd(8, 18) });
    }
  }
  const stageOf = (hp: number, max: number) => { const f = hp / max; return f >= F.crackAt[0] ? 0 : f >= F.crackAt[1] ? 1 : 2; };

  return {
    hit(z, from) {
      if (!z.ore) return;
      const s = get(z);
      s.s = -F.hitSquash; s.v = 0; s.moving = true; // 맞는 순간 바로 찌그러진 모양 → 멈칫 뒤 스프링으로 튀어 오름
      stopT = F.hitStopSec;
      const out = v.set(from.x - z.pos.x, 0, from.z - z.pos.z).normalize().clone();
      p.set(z.pos.x + out.x * 0.55, groundOf(z) + 0.65, z.pos.z + out.z * 0.55);
      shards(z, p.clone(), out, F.hitShards, false);
    },
    broke(z, power = 1) {
      if (!z.ore) return;
      stopT = F.breakStopSec * power;
      const y0 = groundOf(z);
      shards(z, p.set(z.pos.x, y0 + 0.55, z.pos.z).clone(), null, Math.round(F.breakShards * power), true);
      const s = state.get(z.ore.index);
      if (s) { // 발치 부스러기도 같이 튐
        for (const id of s.pebbles) bits.kick(id, v.set(rnd(-2, 2), rnd(2.5, 4.5), rnd(-2, 2)), rnd(0.3, 0.5), 16);
        state.delete(z.ore.index);
      }
      flash.position.set(z.pos.x, y0 + 0.7, z.pos.z);
      flashMat.color.set(oreColors(z.ore.type).gem).lerp(c.set(0xffffff), 0.55);
      flashT = 0; flash.visible = true; flashMul = power;
    },
    burst(at, color, n, speed, size, floor) {
      for (let i = 0; i < n; i++) {
        v.set(rnd(-1, 1), rnd(0.6, 1.4), rnd(-1, 1)).normalize().multiplyScalar(speed * rnd(0.6, 1));
        bits.spawn(at, v, { size: size * rnd(0.7, 1.2), life: rnd(0.3, 0.5), color, g: 14, floor, spin: rnd(6, 14) });
      }
    },
    get frozen() { return stopT > 0; },
    update(dt, onCrack) {
      stopT -= dt;
      // 금 간 단계: 체력이 줄면 한 단계씩(살아난 광석·체력이 다시 찬 광석은 원래대로)
      for (const z of oreZones) {
        const o = z.ore!, s = state.get(o.index);
        if (o.respawn > 0) { if (s) { for (const id of s.pebbles) bits.kill(id); state.delete(o.index); } continue; }
        const st = stageOf(o.hp, oreHp(o.type));
        if (!s && st === 0) continue;
        const S = s ?? get(z);
        if (st > S.stage) {
          const y0 = groundOf(z), col = oreColors(o.type);
          for (let i = 0; i < F.crackPebbles * (st - S.stage); i++) { // 발치에 굴러떨어진 부스러기(깨질 때까지 남음)
            const a = S.dir + rnd(-1.4, 1.4), r = rnd(0.75, 1.0);
            p.set(z.pos.x + Math.cos(a) * r, y0 + 0.9, z.pos.z + Math.sin(a) * r);
            S.pebbles.push(bits.spawn(p, v.set(Math.cos(a) * 1.2, 0.5, Math.sin(a) * 1.2), { size: rnd(0.07, 0.12), life: Infinity, color: Math.random() < 0.3 ? col.gem : col.rock, g: 12, floor: y0 + 0.03, spin: 6 }));
          }
          onCrack(z, st);
        } else if (st < S.stage) { for (const id of S.pebbles) bits.kill(id); S.pebbles.length = 0; }
        if (st !== S.stage) { S.stage = st; S.moving = true; }
      }
      // 찌그러짐 스프링(멈칫 동안은 멈춤) + 금 간 모양
      const step = stopT > 0 ? 0 : dt / 3;
      for (const [k, s] of state) {
        if (!s.moving) continue;
        for (let i = 0; i < 3 && step > 0; i++) { s.v += (-F.springK * s.s - F.springC * s.v) * step; s.s += s.v * step; }
        const [sx, sy, tilt] = F.crack[s.stage];
        ores.setPose(k, sx * (1 - s.s * 0.5), sy * (1 + s.s), tilt * Math.cos(s.dir), tilt * Math.sin(s.dir));
        if (Math.abs(s.s) < 0.002 && Math.abs(s.v) < 0.02) {
          s.s = 0; s.v = 0; s.moving = false;
          ores.setPose(k, sx, sy, tilt * Math.cos(s.dir), tilt * Math.sin(s.dir));
          if (s.stage === 0) state.delete(k);
        }
      }
      bits.update(dt);
      if (flashT >= 0) {
        flashT += dt / F.flashSec;
        if (flashT >= 1) { flashT = -1; flash.visible = false; }
        else { const k = Math.sin(Math.min(1, flashT * 1.6) * Math.PI * 0.5); flash.scale.setScalar(F.flashM * flashMul * (0.5 + 0.5 * k)); flashMat.opacity = 1 - flashT * flashT; }
      }
    },
  };
}
