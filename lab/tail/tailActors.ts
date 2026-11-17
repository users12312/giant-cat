// 꼬리 뺏기: 선수 모습. AI 캐릭터 만들기 · 매 프레임 자리·자세(덮치기 웅크림/늘어남·헛디딤·구르기·점프·보호 깜빡임) · 꼬리 그리기.
// 캐릭터는 src/miner/avatar.ts 의 Miner 약속을 쓰고, 새 놀이 메서드(setTail·setCarried·lunge·grabHit·grabMiss·stolen·tumble·setSafe·jump 등)가 있으면 그걸 부른다.
// 없으면 여기서 대신: 내 꼬리 = 말랑이 꼬리 뼈 크기(뭉툭 0.3 ↔ 1), 든 꼬리 = 등 뒤 꼬리 모양(인스턴싱 한 번), 자세 = 몸 배율·기울기.
// 광부 고양이(cat2)면 떨어진·황금·날아가는 꼬리도 cat2Tails.setLooseTails 로 넘겨 캐릭터 꼬리와 같은 모양·색(0 주황 · 1 회색 · 2 황금)으로 그린다.
import * as THREE from 'three';
import type { Miner } from '../../src/miner/miner';
import { createAvatar, avatarHeight } from '../../src/miner/avatar';
import { setLooseTails, looseTailMatrix } from '../../src/miner/cat2Tails';
import type { MinerLod } from '../../src/miner/lod';
import { BB } from '../../src/miner/blobShape';
import { RULES } from '../../shared/rules';
import { aimTarget, tailTip, type TagEvent, type TagPlayer, type TagWorld } from '../../shared/tailTag';
import { groundY } from '../mapNpc';
import type { MineArea } from '../mapMine';
import { tailGeometry } from './tailMesh';

const R = RULES.tailTag;
const HAT = RULES.duel.teamHat;
const GOLD = 0xffc94a, LOOSE = 0xfff0dc;
/** 캐릭터가 나중에 갖출 놀이 메서드(docs/꼬리잡기-설계.md 3장 끝). 없으면 이 파일이 대신한다 */
export type TagMiner = Miner & Partial<{
  setTail(s: 'on' | 'stub' | 'grow'): void; setCarried(n: number, gold?: boolean): void;
  lunge(): void; grabHit(): void; grabMiss(): void; stolen(): void; tumble(dx: number, dz: number): void;
  setMood(m: string): void; lookAt(p: THREE.Vector3 | null): void; setSafe(on: boolean): void;
  cheer(): void; sad(): void; jump(): void; setMotion(v: { vx: number; vz: number; facing: number }): void;
}>;

interface Pose {
  m: TagMiner; tailBone: THREE.Bone | null; tailS: number; tailV: number; // 대신 그리는 내 꼬리 크기 용수철
  sy: number; sz: number; lean: number; bounce: number; bounceV: number; blinkT: number; wasTail: boolean; carried: number; gold: boolean;
}
interface Fly { from: THREE.Vector3; to: () => THREE.Vector3; t: number; dur: number; delay: number; gold: boolean; color: THREE.Color; team: number; stretch: boolean; arc: number; onLand?: () => void }

export interface ActorCtx { scene: THREE.Scene; w: TagWorld; me: Miner; ms: number; lod: MinerLod; area: MineArea }

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _s = new THREE.Vector3(), _p = new THREE.Vector3(), _c = new THREE.Color();
const damp = (a: number, b: number, k: number, dt: number) => a + (b - a) * (1 - Math.exp(-k * dt));

/** 말랑이(뼈 13개)면 꼬리 뼈·곡괭이 뼈. 다른 캐릭터면 null(그 캐릭터의 setTail 이 맡음) */
function blobBones(m: Miner): { tail: THREE.Bone; grip: THREE.Bone } | null {
  let sk: THREE.Skeleton | null = null;
  m.root.traverse((o) => { if (!sk && (o as THREE.SkinnedMesh).isSkinnedMesh) sk = (o as THREE.SkinnedMesh).skeleton; });
  const s = sk as THREE.Skeleton | null;
  if (!s || s.bones.length !== Object.keys(BB).length) return null;
  return { tail: s.bones[BB.tail0], grip: s.bones[BB.grip] };
}

export function createTailActors(c: ActorCtx) {
  const { w, scene } = c;
  const poses: Pose[] = [];
  for (const p of w.players) {
    let m: TagMiner;
    if (p.human) m = c.me as TagMiner;
    else { m = createAvatar(HAT[p.team]) as TagMiner; m.root.scale.setScalar(c.ms); scene.add(m.root); c.lod.track(m, HAT[p.team]); }
    m.root.rotation.order = 'YXZ';
    const bb = m.setTail ? null : blobBones(m);
    if (bb) bb.grip.scale.setScalar(0.001); else m.setOutfit('butler'); // 이 판에서는 곡괭이 없음(말랑이는 곡괭이 뼈, 다른 캐릭터는 곡괭이를 숨기는 옷)
    poses.push({ m, tailBone: bb?.tail ?? null, tailS: 1, tailV: 0, sy: 1, sz: 1, lean: 0, bounce: 0, bounceV: 0, blinkT: 0, wasTail: true, carried: -1, gold: false });
  }

  // 꼬리 모양(든 꼬리·떨어진 꼬리·날아가는 꼬리) 인스턴싱 1번 + 황금 꼬리 1번
  const CAP = w.players.length * 3 + 60;
  const tails = new THREE.InstancedMesh(tailGeometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 }), CAP);
  tails.instanceMatrix.setUsage(THREE.DynamicDrawUsage); tails.frustumCulled = false; tails.count = 0;
  tails.setColorAt(0, _c.set(0xffffff));
  const golds = new THREE.InstancedMesh(tailGeometry(), new THREE.MeshStandardMaterial({ vertexColors: true, color: GOLD, emissive: 0xff9a1a, emissiveIntensity: 0.12, roughness: 0.3, metalness: 0.2 }), 8);
  golds.instanceMatrix.setUsage(THREE.DynamicDrawUsage); golds.frustumCulled = false; golds.count = 0;
  tails.castShadow = false; golds.castShadow = false;
  scene.add(tails, golds);

  // 덮칠 수 있는 꼬리 빛(내 덮치기 거리 안 꼬리 끝)
  const glowTex = (() => {
    const cv = document.createElement('canvas'); cv.width = cv.height = 64;
    const x = cv.getContext('2d')!, g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,240,190,1)'); g.addColorStop(0.35, 'rgba(255,214,110,.55)'); g.addColorStop(1, 'rgba(255,200,80,0)');
    x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(cv);
  })();
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  glow.visible = false; glow.renderOrder = 5; scene.add(glow);

  const flies: Fly[] = [];
  let time = 0;
  const cat2 = !!(c.me as TagMiner).setCarried, TS = avatarHeight(c.ms) / 1.06; // cat2 꼬리 배율(U × 캐릭터 배율)
  const pool: THREE.Matrix4[] = [], loose: { m: THREE.Matrix4; kind: number }[] = [];
  const pushLoose = (x: number, y: number, z: number, yaw: number, s: number, kind: number, tilt = 0) => {
    const m = pool[loose.length] ??= new THREE.Matrix4();
    looseTailMatrix(m, x, y, z, yaw, TS * s, tilt); loose.push({ m, kind });
  };

  /** 선수 등 뒤 꼬리 자리(세계) */
  function backPoint(id: number, out = new THREE.Vector3()) {
    const p = w.players[id], r = poses[id].m.root;
    return out.set(p.x - Math.sin(p.yaw) * 0.3, r.position.y + 0.62, p.z - Math.cos(p.yaw) * 0.3);
  }
  /** 선수 꼬리 끝(세계, 땅 위 0.4m) */
  function tipPoint(id: number, out = new THREE.Vector3()) {
    const p = w.players[id], t = tailTip(p);
    return out.set(t.x, poses[id].m.root.position.y + 0.4, t.z);
  }

  function addTail(mesh: THREE.InstancedMesh, pos: THREE.Vector3, yaw: number, pitch: number, roll: number, s: number, sz: number, color?: number | THREE.Color) {
    if (mesh.count >= mesh.instanceMatrix.count) return;
    _e.set(pitch, yaw, roll); _q.setFromEuler(_e); _s.set(s, s, s * sz);
    _m.compose(pos, _q, _s); mesh.setMatrixAt(mesh.count, _m);
    if (color !== undefined && mesh === tails) mesh.setColorAt(mesh.count, typeof color === 'number' ? _c.set(color) : color);
    mesh.count++;
  }

  return {
    poses, backPoint, tipPoint,
    /** 꼬리 하나를 날림(뺏을 때 늘어났다 '뽁' · 넘길 때 고양이 입으로). onLand = 닿는 순간 */
    fly(from: THREE.Vector3, to: () => THREE.Vector3, o: { gold?: boolean; team?: number; delay?: number; dur?: number; stretch?: boolean; arc?: number; onLand?: () => void }) {
      if (cat2 && o.stretch) return; // cat2 는 뺏은 꼬리를 왼손에 번쩍 드는 동작(grabHit)이 대신함
      flies.push({ from: from.clone(), to, t: 0, dur: o.dur ?? 0.45, delay: o.delay ?? 0, gold: !!o.gold, team: o.team ?? 0, color: new THREE.Color(o.team === undefined ? LOOSE : HAT[o.team]), stretch: !!o.stretch, arc: o.arc ?? 1.2, onLand: o.onLand });
    },
    /** 판 일(shared/tailTag 이벤트) → 캐릭터 반응 */
    onEvent(e: TagEvent) {
      if (e.k === 'lunge') poses[e.p].m.lunge?.();
      else if (e.k === 'miss') { const m = poses[e.p].m; if (m.grabMiss) m.grabMiss(); }
      else if (e.k === 'jump') { const m = poses[e.p].m; if (m.jump) m.jump(); else m.hop(); }
      else if (e.k === 'steal') {
        const a = poses[e.p].m, v = poses[e.v];
        if (a.grabHit) a.grabHit(); else a.hop();
        if (v.m.stolen) v.m.stolen(); else { v.bounceV += 9; v.m.hop(); }
        v.blinkT = R.victimSafe;
      } else if (e.k === 'regrow') { const ps = poses[e.p]; if (ps.m.setTail) ps.m.setTail('grow'); else { ps.tailS = 0.3; ps.tailV = 9; } ps.bounceV += 4; }
      else if (e.k === 'paw') for (const id of e.hit) { const p = w.players[id]; poses[id].m.tumble?.(p.vx, p.vz); }
      else if (e.k === 'deliver') { const m = poses[e.p].m; if (m.cheer) m.cheer(); else m.hop(); }
    },
    /** 처음 자리로 돌아감(새 판) */
    reset() { flies.length = 0; for (const ps of poses) { ps.m.setTail?.('on'); ps.wasTail = true; ps.tailS = 1; ps.blinkT = 0; ps.carried = -1; ps.m.root.visible = true; ps.m.root.rotation.set(0, ps.m.root.rotation.y, 0); } },
    /** 매 프레임: 자리·자세·꼬리. glowOn = 내 덮치기 빛을 보일지(판 중에만) */
    update(dt: number, glowOn: boolean) {
      time += dt;
      tails.count = 0; golds.count = 0;
      for (const p of w.players) {
        const ps = poses[p.id], m = ps.m, root = m.root;
        // 자리(사람은 mapLab 이 옮김 → 높이만 tailGame meY 로)
        const jumpY = !m.jump && p.jumpT >= 0 ? 4 * R.jumpH * (p.jumpT / R.jumpSec) * (1 - p.jumpT / R.jumpSec) : 0;
        if (p.id !== 0) { // 0 = 사람(자리는 mapLab 이 옮김)
          _p.set(p.x, 0, p.z);
          root.position.set(p.x, groundY(_p, c.area) + jumpY, p.z);
          root.rotation.y = p.yaw;
          const sp = Math.hypot(p.vx, p.vz);
          m.setWalk(p.tumbleT > 0 || p.lunge ? 0 : sp < 0.3 ? 0 : Math.min(2.2, 0.6 + sp / R.moveSpeed * 1.5));
        }
        m.setMotion?.({ vx: p.vx, vz: p.vz, facing: p.yaw });
        // 자세: 예비 = 웅크림, 돌진 = 앞으로 길게, 헛디딤 = 앞으로 고꾸라짐
        const L = m.lunge ? 0 : p.lunge; // 캐릭터가 덮치기 동작을 가졌으면 그쪽에 맡김
        const ty = L === 1 ? 0.8 : L === 2 ? 0.86 : 1, tz = L === 2 ? 1.4 : L === 1 ? 1.08 : 1;
        const tl = L === 3 ? 0.6 : L === 2 ? 0.28 : 0;
        ps.sy = damp(ps.sy, ty, 26, dt); ps.sz = damp(ps.sz, tz, 26, dt); ps.lean = damp(ps.lean, tl, p.lunge === 3 ? 30 : 12, dt);
        ps.bounceV += (-170 * ps.bounce - 9 * ps.bounceV) * dt; ps.bounce += ps.bounceV * dt;
        const b = Math.max(-0.25, Math.min(0.3, ps.bounce * 0.05));
        const sy = ps.sy * (1 + b), sxz = 1 / Math.sqrt(Math.max(0.5, sy));
        root.scale.set(c.ms * sxz, c.ms * sy, c.ms * sxz * ps.sz);
        // 구르기(캐릭터 tumble 이 없을 때): 앞구르기 → 옆으로 누움 → 일어남
        let rx = ps.lean, rz = 0;
        if (p.tumbleT > 0 && !m.tumble) {
          const e = R.tumble - p.tumbleT;
          if (e < 0.35) { rx = (e / 0.35) * Math.PI * 2; root.position.y += Math.sin((e / 0.35) * Math.PI) * 0.5; }
          else if (e < 1.05) rz = 1.3 + Math.sin(e * 20) * 0.04;
          else { const u = (e - 1.05) / 0.45; rz = 1.3 * (1 - u) * Math.cos(u * 5) ; }
        }
        root.rotation.x = rx; root.rotation.z = rz;
        // 보호 깜빡임
        ps.blinkT = Math.max(0, ps.blinkT - dt);
        if (m.setSafe) m.setSafe(ps.blinkT > 0);
        else root.visible = !(ps.blinkT > 0 && Math.floor(time * 14) % 2 === 1);
        // 내 꼬리(대신 그리기: 꼬리 뼈 크기)
        if (m.setTail) { if (p.tail !== ps.wasTail && !p.tail) m.setTail('stub'); }
        else if (ps.tailBone) {
          const target = p.tail ? 1 : 0.3;
          ps.tailV += ((target - ps.tailS) * 160 - ps.tailV * 11) * dt; ps.tailS += ps.tailV * dt;
          if (!p.tail && ps.wasTail) { ps.tailS = 0.3; ps.tailV = 0; }
          ps.tailBone.scale.setScalar(Math.max(0.05, ps.tailS));
        }
        ps.wasTail = p.tail;
        // 든 꼬리: 캐릭터 setCarried 가 있으면 그것, 없으면 등 뒤에 부채꼴로(출렁)
        const n = p.carried + (p.gold ? 1 : 0);
        if (m.setCarried) { if (n !== ps.carried || p.gold !== ps.gold) m.setCarried(n, p.gold); } // n = 황금 포함, 황금은 마지막
        else if (n > 0 && root.visible) {
          backPoint(p.id, _p);
          const sp = Math.hypot(p.vx, p.vz), sway = Math.sin(time * 9 + p.id) * 0.1 * Math.min(1, sp / 4);
          for (let i = 0; i < n; i++) {
            const roll = n === 1 ? 0 : (i / (n - 1) - 0.5) * 1.1, pitch = -0.25 - sp * 0.03 + Math.sin(time * 6 + i * 1.7 + p.id) * 0.06;
            const gold = p.gold && i === n - 1;
            addTail(gold ? golds : tails, _p, p.yaw + sway, pitch, roll, gold ? 1.05 : 0.9, 1, HAT[p.team === 0 ? 1 : 0]);
          }
        }
        ps.carried = n; ps.gold = p.gold;
      }
      // 떨어진 꼬리(땅 위에서 천천히 돔, 사라지기 3초 전 깜빡) · 분수 위 황금 꼬리(떠서 돎)
      loose.length = 0;
      for (const d of w.drops) {
        if (d.life < 3 && Math.floor(time * 8) % 2) continue;
        if (cat2) { const floating = d.gold && d.r > R.pickR; pushLoose(d.x, floating ? 0.55 + Math.sin(time * 2.2) * 0.15 : 0.02, d.z, time * (floating ? 1.4 : 0.6) + d.x, floating ? 2.1 : 1, d.gold ? 2 : d.team < 0 ? 0 : d.team, floating ? 0.75 : 0); continue; } // 떠 있는 황금 꼬리는 끝을 들어 비스듬히(꼬리로 읽히게)
        if (d.gold && d.r > R.pickR) { _p.set(d.x, 0.9 + Math.sin(time * 2.2) * 0.18, d.z); addTail(golds, _p, time * 1.4, 0.55, 0, 1.5, 1); }
        else { _p.set(d.x, 0.12, d.z); addTail(d.gold ? golds : tails, _p, time * 1.2 + d.x, -1.15, 0, d.gold ? 1.3 : 1, 1, LOOSE); }
      }
      // 날아가는 꼬리
      for (let i = flies.length - 1; i >= 0; i--) {
        const f = flies[i];
        if (f.delay > 0) { f.delay -= dt; continue; }
        f.t += dt / f.dur;
        const to = f.to(), u = Math.min(1, f.t);
        let s = 1, sz = 1, k = u;
        if (f.stretch) { // 앞 30%: 제자리에서 고무줄처럼 늘어남 → 뽁 하고 날아감
          if (u < 0.3) { k = 0; sz = 1 + (u / 0.3) * 1.1; s = 1 - (u / 0.3) * 0.25; } else { k = (u - 0.3) / 0.7; sz = 1 + (1 - k) * 0.3; }
        }
        _p.lerpVectors(f.from, to, k); _p.y += Math.sin(k * Math.PI) * f.arc;
        const yaw = Math.atan2(f.from.x - to.x, f.from.z - to.z);
        if (cat2) { pushLoose(_p.x, _p.y, _p.z, yaw + k * 8, 1, f.gold ? 2 : f.team); if (f.t >= 1) { flies.splice(i, 1); f.onLand?.(); } continue; }
        addTail(f.gold ? golds : tails, _p, yaw, -0.5 + k * 1.2, k * 6, s * (f.gold ? 1.1 : 0.9), sz, f.color);
        if (f.t >= 1) { flies.splice(i, 1); f.onLand?.(); }
      }
      if (cat2) setLooseTails(loose);
      tails.instanceMatrix.needsUpdate = true; if (tails.instanceColor) tails.instanceColor.needsUpdate = true;
      golds.instanceMatrix.needsUpdate = true;
      // 덮칠 수 있는 꼬리 빛
      const me = w.players.find((p) => p.human);
      const t = glowOn && me && me.lunge === 0 && me.tumbleT <= 0 ? aimTarget(w, me) : null;
      glow.visible = !!t;
      if (t) { tipPoint(t.id, glow.position); glow.scale.setScalar(1.15 + Math.sin(time * 12) * 0.15); }
    },
  };
}
export type TailActors = ReturnType<typeof createTailActors>;
