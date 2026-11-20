// 집고양이 놀이: 칠 수 있는 물건(컵·리모컨·공)과 아주 간단한 낙하·미끄러짐·굴러감 계산(물리 엔진 없이).
// 다른 담당이 물리 엔진(cannon-es)을 붙일 때는 PushTarget 약속만 지키면 된다: 위치·크기를 알려 주고, 맞는 순간 push(속도) 를 받는다.
import * as THREE from 'three';
import { RULES } from '../../shared/rules';
import { HouseWorld, surfaceAt } from '../../shared/houseWorld';
import type { PawTarget } from '../../shared/houseMove';

/** 고양이가 칠 수 있는 물건의 약속(물리 엔진과 잇는 곳) */
export interface PushTarget {
  readonly id: string;
  readonly kind: string; // 재질·종류(소리 고르기): cup·remote·ball / ceramic·plastic·paper·soft·fruit·wood·yarn
  /** 바닥 가운데 위치(밑면 높이 = y) */
  readonly pos: THREE.Vector3;
  /** 가로 반지름·높이(m) */
  readonly r: number; readonly h: number;
  /** 쉬는 중(칠 수 있음) */
  readonly resting: boolean;
  /** 맞은 순간 속도를 더함(m/s, 가벼운 물건 기준. 무거우면 덜 움직임) */
  push(dv: THREE.Vector3): void;
}
export type PropKind = 'cup' | 'remote' | 'ball';

const SPEC: Record<PropKind, { r: number; h: number; mass: number; mu: number; e: number }> = {
  cup: { r: 0.036, h: 0.095, mass: 1, mu: 3.5, e: 0.28 },
  remote: { r: 0.03, h: 0.022, mass: 1.2, mu: 4.5, e: 0.2 },
  ball: { r: 0.032, h: 0.064, mass: 0.6, mu: 0.5, e: 0.6 },
};
const G = RULES.house.props.g;

function makeMesh(kind: PropKind) {
  const g = new THREE.Group();
  const std = (c: number, r = 0.5) => new THREE.MeshStandardMaterial({ color: c, roughness: r });
  if (kind === 'cup') {
    const s = SPEC.cup, m = std(0x6fb3dc, 0.35);
    const body = new THREE.Mesh(new THREE.CylinderGeometry(s.r, s.r * 0.86, s.h, 24, 1, true), m);
    (body.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
    const bottom = new THREE.Mesh(new THREE.CircleGeometry(s.r * 0.86, 24), m);
    bottom.rotation.x = -Math.PI / 2; bottom.position.y = -s.h / 2 + 0.002;
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.006, 8, 16, Math.PI), m);
    handle.rotation.set(0, Math.PI / 2, -Math.PI / 2); handle.position.set(0, 0.004, -s.r);
    g.add(body, bottom, handle);
  } else if (kind === 'remote') {
    const s = SPEC.remote;
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.048, s.h, 0.17), std(0x30343c, 0.6));
    g.add(body);
    const btn = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.004, 12), std(0xe0544a, 0.4));
    btn.position.set(0, s.h / 2, 0.055); g.add(btn);
    for (let i = 0; i < 6; i++) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.009, 0.004, 0.009), std(0xc8ccd4, 0.5));
      b.position.set(-0.011 + (i % 2) * 0.022, s.h / 2, -0.01 - Math.floor(i / 2) * 0.02); g.add(b);
    }
  } else {
    const s = SPEC.ball;
    const ball = new THREE.Mesh(new THREE.SphereGeometry(s.r, 24, 16), std(0xf2a03d, 0.45));
    const band = new THREE.Mesh(new THREE.TorusGeometry(s.r * 0.995, s.r * 0.12, 6, 24), std(0xfff3dc, 0.45));
    band.rotation.x = Math.PI / 2;
    g.add(ball, band);
  }
  g.traverse((o) => { if ((o as THREE.Mesh).isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return g;
}

interface Prop extends PushTarget {
  kind: PropKind;
  pos: THREE.Vector3; vel: THREE.Vector3; spin: THREE.Vector3; quat: THREE.Quaternion;
  state: 'rest' | 'slide' | 'fly'; lying: boolean; tumble: boolean; mesh: THREE.Group; home: { p: THREE.Vector3; yaw: number };
}

export function createProps(scene: THREE.Scene, world: HouseWorld, onImpact: (kind: PropKind, strength: number, at: THREE.Vector3) => void) {
  const list: Prop[] = [];
  const tmpQ = new THREE.Quaternion(), axis = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);

  function add(id: string, kind: PropKind, x: number, z: number, yaw = 0) {
    const s = SPEC[kind];
    const y = surfaceAt(world, x, z);
    const mesh = makeMesh(kind);
    scene.add(mesh);
    const p: Prop = {
      id, kind, r: s.r, h: s.h, pos: new THREE.Vector3(x, y, z), vel: new THREE.Vector3(), spin: new THREE.Vector3(),
      quat: new THREE.Quaternion().setFromAxisAngle(up, yaw), state: 'rest', lying: false, tumble: false, mesh,
      home: { p: new THREE.Vector3(x, y, z), yaw },
      get resting() { return p.state !== 'fly'; },
      push(dv: THREE.Vector3) {
        p.vel.addScaledVector(dv, 1 / s.mass);
        p.state = p.vel.y > 0.05 ? 'fly' : 'slide';
        if (kind !== 'ball') p.spin.set(0, (Math.random() - 0.5) * 8, 0);
        p.tumble = kind === 'cup';
      },
    };
    list.push(p);
    place(p);
    return p;
  }

  function place(p: Prop) {
    const s = SPEC[p.kind];
    const lift = p.lying ? s.r : s.h / 2;
    p.mesh.position.set(p.pos.x, p.pos.y + lift, p.pos.z);
    p.mesh.quaternion.copy(p.quat);
  }

  function reset() {
    for (const p of list) {
      p.pos.copy(p.home.p); p.vel.set(0, 0, 0); p.spin.set(0, 0, 0); p.quat.setFromAxisAngle(up, p.home.yaw);
      p.state = 'rest'; p.lying = false; p.tumble = false; place(p);
    }
  }

  function walls(p: Prop) {
    const s = SPEC[p.kind];
    for (const b of world.solids) {
      if (b.y1 <= p.pos.y + 0.01 || b.y0 >= p.pos.y + s.h) continue;
      const cx = Math.max(b.x0, Math.min(p.pos.x, b.x1)), cz = Math.max(b.z0, Math.min(p.pos.z, b.z1));
      let dx = p.pos.x - cx, dz = p.pos.z - cz, d = Math.hypot(dx, dz);
      if (d >= s.r) continue;
      if (d < 1e-6) { dx = 0; dz = 1; d = 0; } else { dx /= d; dz /= d; }
      p.pos.x += dx * (s.r - d); p.pos.z += dz * (s.r - d);
      const vn = p.vel.x * dx + p.vel.z * dz;
      if (vn < 0) { p.vel.x -= (1 + s.e) * vn * dx; p.vel.z -= (1 + s.e) * vn * dz; if (-vn > 0.4) onImpact(p.kind, -vn * 0.6, p.pos); }
    }
    const lim = (v: number, lo: number, hi: number, axisV: 'x' | 'z') => {
      if (v < lo + s.r) { p.pos[axisV] = lo + s.r; p.vel[axisV] = Math.abs(p.vel[axisV]) * s.e; }
      else if (v > hi - s.r) { p.pos[axisV] = hi - s.r; p.vel[axisV] = -Math.abs(p.vel[axisV]) * s.e; }
    };
    lim(p.pos.x, world.x0, world.x1, 'x'); lim(p.pos.z, world.z0, world.z1, 'z');
  }

  function step(dt: number) {
    for (const p of list) {
      if (p.state === 'rest') continue;
      const s = SPEC[p.kind];
      if (p.state === 'fly') {
        p.vel.y -= G * dt;
        p.pos.addScaledVector(p.vel, dt);
        if (p.tumble) { axis.set(p.vel.z, 0, -p.vel.x); if (axis.lengthSq() > 1e-6) { axis.normalize(); p.quat.premultiply(tmpQ.setFromAxisAngle(axis, 9 * dt)); } }
        if (p.spin.lengthSq() > 0) p.quat.premultiply(tmpQ.setFromAxisAngle(up, p.spin.y * dt));
        walls(p);
        const floor = surfaceAt(world, p.pos.x, p.pos.z, p.pos.y + 0.03);
        if (p.pos.y <= floor) {
          p.pos.y = floor;
          const vy = -p.vel.y;
          if (vy > 0.25) onImpact(p.kind, vy, p.pos);
          if (vy > 0.6) { p.vel.y = vy * s.e; p.vel.x *= 0.7; p.vel.z *= 0.7; }
          else {
            p.vel.y = 0; p.state = 'slide';
            if (p.tumble) { // 컵은 굴러떨어지면 옆으로 누움
              p.lying = true; p.tumble = false;
              axis.set(p.vel.z, 0, -p.vel.x); if (axis.lengthSq() < 1e-6) axis.set(1, 0, 0);
              axis.normalize();
              const yaw = Math.atan2(axis.x, axis.z);
              p.quat.setFromAxisAngle(up, yaw).multiply(tmpQ.setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2));
            }
          }
        }
      } else { // 미끄러짐·굴러감
        const sp = Math.hypot(p.vel.x, p.vel.z);
        const mu = p.lying ? s.mu * 0.4 : s.mu;
        const k = sp > 0 ? Math.max(0, sp - mu * dt) / sp : 0;
        p.vel.x *= k; p.vel.z *= k;
        p.spin.multiplyScalar(Math.exp(-6 * dt));
        p.pos.x += p.vel.x * dt; p.pos.z += p.vel.z * dt;
        if (p.kind === 'ball' || p.lying) {
          axis.set(p.vel.z, 0, -p.vel.x);
          if (axis.lengthSq() > 1e-8) { const len = axis.length(); p.quat.premultiply(tmpQ.setFromAxisAngle(axis.normalize(), len / s.r * dt)); }
        }
        if (p.spin.lengthSq() > 0) p.quat.premultiply(tmpQ.setFromAxisAngle(up, p.spin.y * dt));
        walls(p);
        const floor = surfaceAt(world, p.pos.x, p.pos.z, p.pos.y + 0.01);
        if (floor < p.pos.y - 0.005) { p.state = 'fly'; p.vel.y = 0; if (p.kind === 'cup' && !p.lying) p.tumble = true; }
        else if (sp < RULES.house.props.sleepV && p.spin.lengthSq() < 0.01) { p.state = 'rest'; p.vel.set(0, 0, 0); }
      }
      place(p);
    }
    // 물건끼리 겹치면 떼어 놓음
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
      const a = list[i], b = list[j];
      if (Math.abs(a.pos.y - b.pos.y) > 0.05) continue;
      const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z, d = Math.hypot(dx, dz), need = a.r + b.r;
      if (d >= need || d < 1e-6) continue;
      const nx = dx / d, nz = dz / d, push = (need - d) / 2;
      a.pos.x -= nx * push; a.pos.z -= nz * push; b.pos.x += nx * push; b.pos.z += nz * push;
      const rv = (b.vel.x - a.vel.x) * nx + (b.vel.z - a.vel.z) * nz;
      if (rv < 0) {
        a.vel.x += rv * nx * 0.8; a.vel.z += rv * nz * 0.8; b.vel.x -= rv * nx * 0.8; b.vel.z -= rv * nz * 0.8;
        if (a.state === 'rest') a.state = 'slide'; if (b.state === 'rest') b.state = 'slide';
      }
      place(a); place(b);
    }
  }

  /** 고양이 몸(캡슐 세 점)에 닿은 물건을 살짝 밀어냄(걸어가다 툭) */
  function bump(cx: number, cy: number, cz: number, fx: number, fz: number, half: number, rad: number, speed: number) {
    for (const p of list) {
      if (p.state === 'fly' || Math.abs(p.pos.y - cy) > 0.06) continue;
      for (const k of [-1, 0, 1]) {
        const qx = cx + fx * half * k, qz = cz + fz * half * k;
        const dx = p.pos.x - qx, dz = p.pos.z - qz, d = Math.hypot(dx, dz), need = rad + p.r;
        if (d >= need || d < 1e-6) continue;
        const nx = dx / d, nz = dz / d;
        p.pos.x += nx * (need - d); p.pos.z += nz * (need - d);
        const v = Math.max(0.15, speed * 1.2) / SPEC[p.kind].mass;
        p.vel.x = nx * v; p.vel.z = nz * v; p.state = 'slide';
        place(p);
      }
    }
  }

  return {
    list: list as PushTarget[],
    add, step, reset, bump,
    /** 앞발로 칠 후보(houseMove.pickPawTarget 에 넘김) */
    targets(): PawTarget[] { return list.filter((p) => p.state !== 'fly').map((p) => ({ id: p.id, x: p.pos.x, y: p.pos.y, z: p.pos.z, r: p.r, h: p.lying ? p.r * 2 : p.h })); },
    byId: (id: string) => list.find((p) => p.id === id) as PushTarget | undefined,
  };
}
export type Props = ReturnType<typeof createProps>;
