// 꼬리 뺏기 처음 10초 알아보기 쉽게(docs/꼬리잡기-설계.md 4장): 상황 알림 한 줄 · 꼬리를 들면 발밑 화살표 + (화면 밖이면) 고양이 방향 ·
// 앞에서 두 번 연달아 빗나가면 "뒤로 돌아가요!" · 꼬리 2개 이상 든 사람 머리 위 개수 배지.
// 알림은 같은 판·같은 페이지에서 정해진 횟수까지만(처음 하는 사람에게만 자주 보이게). 글은 짧고 쉬운 말만.
import * as THREE from 'three';
import { RULES } from '../../shared/rules';
import { TAIL_CAT } from '../../shared/mapPoints';
import { held, homeOf, type TagEvent, type TagPlayer, type TagWorld } from '../../shared/tailTag';
import type { TailHud } from '../../src/ui/tailHud';
import type { Badge } from '../../src/ui/tailHudFx';

const R = RULES.tailTag;
const SEEN: Record<string, number> = {}; // 알림 이름 → 이 페이지에서 보인 횟수(새로 고치면 처음부터)
const LIMIT: Record<string, number> = { start: 2, carry: 3, front: 3, lost: 1, bare: 1 };

export interface HintCtx {
  scene: THREE.Scene; w: TagWorld; me: TagPlayer; hud: TailHud;
  screen(p: THREE.Vector3): { x: number; y: number } | null;
  edge(p: THREE.Vector3, m?: number): { x: number; y: number } | null;
  backPoint(id: number, out: THREE.Vector3): THREE.Vector3;
  sound(): void;
}

/** 발밑 화살표(갖다 줄 곳 쪽 갈매기 두 개, 그리기 1번) */
function arrowMesh() {
  const s = new THREE.Shape();
  s.moveTo(-0.55, -0.1); s.lineTo(0, 0.42); s.lineTo(0.55, -0.1); s.lineTo(0.55, -0.42); s.lineTo(0, 0.1); s.lineTo(-0.55, -0.42); s.closePath();
  const one = new THREE.ShapeGeometry(s).rotateX(-Math.PI / 2);
  const two = one.clone().translate(0, 0, -0.62);
  const g = new THREE.BufferGeometry();
  const pos = [...(one.toNonIndexed().attributes.position.array as Float32Array), ...(two.toNonIndexed().attributes.position.array as Float32Array)];
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xffc94a, transparent: true, opacity: 0.9, depthWrite: false }));
  m.renderOrder = 3; m.visible = false; m.frustumCulled = false;
  return m;
}

export function createTailHints(c: HintCtx) {
  const { w, me, hud } = c, fx = hud.fx;
  const arrow = arrowMesh(); c.scene.add(arrow);
  const _v = new THREE.Vector3();
  let time = 0, playT = 0, frontMiss = 0, wasHeld = 0, wasTail = true, delivered = false;
  const say = (key: string, html: string, sec = 3, sound = false) => {
    if ((SEEN[key] ?? 0) >= (LIMIT[key] ?? 1)) return;
    SEEN[key] = (SEEN[key] ?? 0) + 1; fx.hint(html, sec); if (sound) c.sound();
  };

  /** 내가 덮친 쪽에 있던 상대가 나를 보고 있었나(앞에서 덮침) */
  function facingMe(): boolean {
    let best: TagPlayer | null = null, bd = R.lungeDist + 2.5;
    const fx0 = Math.sin(me.yaw), fz0 = Math.cos(me.yaw);
    for (const e of w.players) {
      if (e.team === me.team) continue;
      const dx = e.x - me.x, dz = e.z - me.z, d = Math.hypot(dx, dz);
      if (d < bd && (dx * fx0 + dz * fz0) / (d || 1) > 0.3) { bd = d; best = e; }
    }
    if (!best) return false;
    const dx = me.x - best.x, dz = me.z - best.z, d = Math.hypot(dx, dz) || 1;
    return (dx * Math.sin(best.yaw) + dz * Math.cos(best.yaw)) / d > 0.2;
  }

  return {
    /** 새 판 */
    reset() { playT = 0; frontMiss = 0; wasHeld = 0; wasTail = true; fx.hint(null); },
    onEvent(e: TagEvent) {
      if (e.k === 'miss' && e.p === me.id) {
        if (facingMe()) { if (++frontMiss >= 2) { frontMiss = 0; say('front', '<b>뒤로</b> 돌아가요! 꼬리는 등 뒤에', 3, true); } }
        else frontMiss = 0;
      } else if (e.k === 'steal' && e.p === me.id) frontMiss = 0;
      else if (e.k === 'deliver' && e.p === me.id) { delivered = true; fx.hint(null); }
    },
    /** 매 프레임(판 중이면 play = true) */
    update(dt: number, play: boolean) {
      time += dt; fx.tick(dt);
      const n = held(me);
      if (play) {
        playT += dt;
        if (playT > 0.6 && playT < 1) say('start', '상대 <b>등 뒤</b>로 가서 덮치기!', 4);
        if (n > 0 && wasHeld === 0) say('carry', '<b>가운데 고양이</b>에게 가져가요!', 3.5, delivered);
        if (!me.tail && wasTail && n === 0) say('lost', '꼬리는 <b>곧 다시</b> 자라요', 2.5);
      }
      wasHeld = n; wasTail = me.tail;
      // 발밑 화살표 + 화면 밖 고양이 방향(꼬리를 들었을 때만)
      const h = homeOf(me.team), dx = h.x - me.x, dz = h.z - me.z, d = Math.hypot(dx, dz);
      const show = play && n > 0 && d > R.deliverR + 1.5;
      arrow.visible = show;
      if (show) {
        const a = Math.atan2(dx, dz), k = 1.5 + Math.sin(time * 6) * 0.18;
        arrow.position.set(me.x + Math.sin(a) * k, 0.07, me.z + Math.cos(a) * k); arrow.rotation.y = a + Math.PI;
        (arrow.material as THREE.MeshBasicMaterial).opacity = 0.75 + Math.sin(time * 6) * 0.2;
      }
      let ha: { x: number; y: number; a: number } | null = null;
      if (show) {
        _v.set(TAIL_CAT.body.x, 3, TAIL_CAT.body.z);
        const s = c.screen(_v), m = -10; // 고양이 몸이 정말 화면 밖일 때만
        if (!s || s.x < m || s.x > innerWidth - m || s.y < 90 || s.y > innerHeight - m) {
          const e = c.edge(_v, 48); if (e) ha = { x: e.x, y: Math.min(e.y, innerHeight - 250), a: Math.atan2(e.y - innerHeight / 2, e.x - innerWidth / 2) };
        }
      }
      fx.setHome(ha);
      // 머리 위 개수 배지(꼬리 2개 이상, 화면 안, 가까운 순 8명)
      const list: (Badge & { d: number })[] = [];
      if (play) for (const p of w.players) {
        const k = held(p);
        if (k < 2) continue;
        const dd = Math.hypot(p.x - me.x, p.z - me.z);
        if (dd > 30) continue;
        c.backPoint(p.id, _v).setY(_v.y + 1.25);
        const s = c.screen(_v);
        if (!s || s.x < 0 || s.x > innerWidth || s.y < 60 || s.y > innerHeight) continue;
        list.push({ x: s.x, y: s.y, n: k, team: p.team === 0 ? 1 : 0, gold: p.gold, d: dd });
      }
      list.sort((a, b) => a.d - b.d);
      fx.setBadges(list.slice(0, 8));
    },
  };
}
export type TailHints = ReturnType<typeof createTailHints>;
