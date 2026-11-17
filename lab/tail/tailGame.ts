// 미니게임 꼬리 뺏기(혼자 모드 ?game=tail): 판 흐름·이벤트 → 손맛(멈춤·뽁·흔들림·소리)·화면. mapLab 은 연결 몇 줄만(stepMe·lunge·jump·slow·meY·catSize·shake·update).
// 판 계산은 shared/tailTag.ts, AI 는 tailAi.ts, 모습은 tailActors.ts, 효과는 tailFx.ts, 화면은 src/ui/tailHud.ts·tailFlow.ts, 소리는 src/audio/sfxTail.ts.
// 시험 주소(사진용): &tt=play(바로 판) · auto(내 캐릭터도 AI 가 움직임 — 성능 재기) · chase(등 뒤 추격자) · count(3·2·1부터) · rules(규칙 화면) · steal(앞 상대 꼬리 뺏는 순간에서 멈춤) · deliver(꼬리 3개 넘기기) · gold(황금 꼬리) · result(빨리 돌린 판의 결과)
// 고양이는 마을 가운데 한 마리(mapLab 이 광장 분수 자리에 앉힘, 자리 shared/mapPoints TAIL_CAT). 두 팀 모두 그 고양이 앞에 넘기고, 판 안에서는 안 자람.
import * as THREE from 'three';
import type { Miner } from '../../src/miner/miner';
import type { MinerLod } from '../../src/miner/lod';
import { RULES } from '../../shared/rules';
import type { TeamId } from '../../shared/round';
import { aimTarget, held, homeOf, inFront, nationalGain, newWorld, resetWorld, room, startJump, startLunge, stepWorld, tagResult, type TagEvent } from '../../shared/tailTag';
import { uiSfx } from '../../src/ui/soundBtn';
import { createTailSfx } from '../../src/audio/sfxTail';
import { createTailHud } from '../../src/ui/tailHud';
import { createTailFlow } from '../../src/ui/tailFlow';
import type { MineArea } from '../mapMine';
import type { CatSlot } from '../mapCats';
import { createTailAi } from './tailAi';
import { createTailActors } from './tailActors';
import { createTailFx } from './tailFx';
import { makeCollide, type Circle } from './tailMap';
import { createTailCat } from './tailCat';
import { createTailHints } from './tailHints';
import { isPc } from '../../src/ui/device';
import { rewardStore } from '../../src/ui/rewardStore';
import { rewardBlock } from '../../src/ui/rewardCard';
import { openCloset } from '../../src/ui/closet';
import { dressCat2 } from '../../src/miner/cat2Cos';
import type { Cat2Miner } from '../../src/miner/cat2';
import { ITEMS, type ItemId } from '../../shared/reward';
import type { TagMiner } from './tailActors';
import { goScene } from '../../src/ui/hubGo';
import { leaveBack } from '../hub/hubNation';

const R = RULES.tailTag, HAT = RULES.duel.teamHat;
type Phase = 'intro' | 'count' | 'play' | 'end' | 'result';

export interface TailCtx {
  scene: THREE.Scene; me: Miner; ms: number; lod: MinerLod; area: MineArea; blockers: readonly Circle[];
  catOf(t: TeamId): CatSlot | null; renderer: THREE.WebGLRenderer; q: URLSearchParams;
}

/** 불러오는 화면 글자(모델을 받는 몇 초) — mapLab 이 맨 처음 부름 */
export function tailBoot() {
  document.body.classList.add('tt-on');
  const s = document.createElement('style');
  s.textContent = `body.tt-on>#hud,body.tt-on>#act,body.tt-on>#keychip{display:none!important}
body.tt-on #ui>:not(.joy){display:none!important}
body.tt-on>:not(#c):not(#ui):not(#load):not(#hud):not(.tt-hud):not(.tf):not(.hg):not(script):not(style){display:none!important}
body.tt-on .joy.run{border-color:rgba(255,246,227,.8);box-shadow:none}body.tt-on .joy.run .joy-knob{background:#FFF6E3}`;
  document.head.appendChild(s);
  const span = document.querySelector('#load span'), small = document.querySelector('#load small');
  if (span) span.textContent = '고양이를 데려오는 중…';
  if (small) small.textContent = '꼬리를 뺏어 가운데 고양이에게 갖다 줘요';
}

export function createTailGame(c: TailCtx) {
  const q = c.q, test = q.get('tt') ?? '', fromHub = q.get('from') === 'hub'; // 광장 놀이 문에서 옴: 시작 카드 없이 바로, 끝나면 [광장으로]
  const people = Math.round(THREE.MathUtils.clamp(Number(q.get('npc') ?? R.teamSize * 2) || R.teamSize * 2, R.npcMin, R.npcMax) / 2) * 2;
  const w = newWorld(people, 0);
  const meP = w.players[0], myTeam = meP.team, enemy: TeamId = myTeam === 0 ? 1 : 0;
  const shown: [number, number] = [0, 0]; // 화면 점수(넘긴 꼬리가 고양이 입에 닿을 때 오름)
  const collide = makeCollide(c.blockers, (p, r) => c.area.constrain(p as THREE.Vector3, r));
  const auto = test === 'auto'; // 성능 재기: 내 캐릭터도 AI 가 몰아 카메라가 판 곳곳을 봄
  if (auto) meP.human = false;
  const ai = createTailAi(w, c.blockers);
  const actors = createTailActors({ scene: c.scene, w, me: c.me, ms: c.ms, lod: c.lod, area: c.area });
  const fx = createTailFx(c.scene);
  const sfx = createTailSfx(uiSfx());
  const hud = createTailHud({ onLunge: () => lunge(), onJump: () => jump(), myTeam, onTap: () => sfx.tap() });
  const flow = createTailFlow({ tap: () => sfx.tap(), closet: () => openCloset() });
  const catSlot = c.catOf(myTeam), catDir = catSlot ? createTailCat(catSlot, w, fx, meP.id) : null; // 가운데 고양이: 앉기·그루밍·시선·하트
  const hints = createTailHints({ scene: c.scene, w, me: meP, hud, screen, edge: (p, m) => edge(p, m), backPoint: (id, o) => actors.backPoint(id, o), sound: () => sfx.hint() });
  // 꾸미기(보상): 내 캐릭터는 입은 것 그대로(옷장에서 바꾸면 바로), AI 셋 중 하나는 아무거나(남의 꾸미기도 보이게)
  if ((c.me as TagMiner).setCarried) {
    const dress = dressCat2(c.me as Cat2Miner, rewardStore.get().equip); rewardStore.on((st) => dress.set(st.equip));
    const pickOf = (slot: 'tail' | 'ear') => { const l = ITEMS.filter((i) => i.slot === slot); return l[Math.floor(Math.random() * l.length)].id as ItemId; };
    actors.poses.forEach((ps, i) => { if (i > 0 && i % 3 === 1) dressCat2(ps.m as Cat2Miner, { tail: Math.random() < 0.7 ? pickOf('tail') : null, ear: Math.random() < 0.6 ? pickOf('ear') : null }); });
  }
  const phone = !isPc(), LB = R.lodBudget; let budT = 0, myGolds = 0;
  let phase: Phase = 'intro', hitStop = 0, freeze = false, endWait: (() => void) | null = null;
  const shake = new THREE.Vector3();
  const _v = new THREE.Vector3(), _a = new THREE.Vector3();
  let cam: THREE.Camera | null = null;

  const hideSigns = () => c.scene.traverse((o) => { if ((o as THREE.Sprite).isSprite && o.renderOrder === 10) o.scale.setScalar(0); }); // (마을 켜고 끄기가 visible 을 매 프레임 되돌려서 크기로 숨김) // 가게·옷장 글자판(mapWorld sign) 숨김(늦게 생기는 것도 있어 가끔 다시)
  let signT = 0, scared = false;
  let teleport = true; // 다음 stepMe 에서 내 자리를 판 자리로(새 판·시험)
  const placeMe = () => { c.me.root.rotation.y = meP.yaw; teleport = true; };
  placeMe();

  /** 세계 → 화면 px(카메라 뒤면 null) */
  function screen(p: THREE.Vector3): { x: number; y: number } | null {
    if (!cam) return null;
    _v.copy(p).project(cam);
    if (_v.z > 1) return null;
    return { x: (_v.x + 1) / 2 * innerWidth, y: (1 - _v.y) / 2 * innerHeight };
  }
  const near = (id: number, m = 20) => Math.hypot(w.players[id].x - meP.x, w.players[id].z - meP.z) < m;

  function onEvent(e: TagEvent) {
    actors.onEvent(e);
    hints.onEvent(e);
    if (e.k === 'lunge') { if (e.p === meP.id) sfx.whoosh(); }
    else if (e.k === 'miss') { // 배로 미끄러지는 착지 먼지(가까운 사람만)
      if (e.p === meP.id) sfx.miss();
      const p = w.players[e.p]; if (near(e.p, 22)) fx.dust(_a.set(p.x + p.ldx * 0.5, 0, p.z + p.ldz * 0.5), p.ldx, p.ldz, e.p === meP.id ? 8 : 5);
    }
    else if (e.k === 'jump') { if (e.p === meP.id) sfx.jump(); }
    else if (e.k === 'steal') {
      const thief = w.players[e.p], mine = e.p === meP.id, victim = e.v === meP.id;
      const tip = actors.tipPoint(e.v, new THREE.Vector3());
      fx.pop(tip, [HAT[w.players[e.v].team], 0xfff6e3, e.what === 'gold' ? 0xffc94a : HAT[thief.team]], mine || victim ? 16 : 9, mine ? 1.5 : 1.1);
      const thiefId = e.p;
      actors.fly(tip, () => actors.backPoint(thiefId, _a), { stretch: true, dur: 0.38, gold: e.what === 'gold', team: w.players[e.v].team, arc: 0.8 });
      if (mine || victim) { hitStop = R.hitStop; fx.kick(mine ? 0.35 : 0.25); }
      if (mine) { sfx.pop(); const s = screen(tip); if (s) hud.float('뽁!', s.x, s.y - 30, 'big'); }
      else if (victim) { sfx.stolen(); const s = screen(_a.set(meP.x, 1.6, meP.z)); if (s) hud.float('앗!', s.x, s.y - 40, 'sad'); try { navigator.vibrate?.(30); } catch { /* 없음 */ } }
      else if (near(e.v, 14)) sfx.pop();
      if (near(e.p, 22)) fx.dust(_a.set(thief.x, 0, thief.z), thief.ldx, thief.ldz, 4); // 덮친 사람 착지 먼지
      if (freeze && mine) setTimeout(() => { hitStop = 999; actors.poses[e.v].blinkT = 0; }, 260); // 사진용(&tt=steal): 번쩍 든 순간에서 멈춤(뺏긴 사람도 보이게)
    } else if (e.k === 'deliver') {
      const cat = c.catOf(e.team), mine = e.p === meP.id, from = actors.backPoint(e.p, new THREE.Vector3());
      catDir?.onDeliver(e.p);
      if (mine && e.gold) myGolds++;
      for (let i = 0; i < e.n; i++) {
        const gold = e.gold && i === e.n - 1, add = gold ? R.goldScore : 1, team = e.team;
        actors.fly(from, () => cat?.snackTarget() ?? from, { delay: i * 0.14, dur: 0.55, gold, team: team === 0 ? 1 : 0, arc: 3 + (cat?.size ?? 1) * 0.6,
          onLand: () => {
            cat?.fed(mine); cat?.gulp(mine ? 0.55 : 0.22, mine); catDir?.onFed(gold, mine);
            if (mine || near(e.p, 25)) sfx.ding(i);
            // 점수 칩: 고양이 머리 위에서 팀 점수로 날아가 닿을 때 점수가 오름(고양이가 화면 밖이면 바로)
            const s = cat && catDir ? screen(catDir.headTop(new THREE.Vector3())) : null;
            if (s && s.y > 0 && s.y < innerHeight) hud.fx.scoreFly(s.x, s.y, team, gold ? '+5' : '+1', () => { shown[team] += add; });
            else shown[team] += add;
            if (test === 'deliver' && i === 1) hitStop = 999; // 사진용: 다 넘긴 직후 멈춤
          } });
      }
    } else if (e.k === 'regrow') { if (e.p === meP.id) sfx.regrow(); }
    else if (e.k === 'pick') { if (e.p === meP.id) sfx.pick(); }
    else if (e.k === 'pawWarn') { // 고양이 앞 진치기 신호(바닥 빛 + 앞발 톡 동작이 1초 뒤 내려옴)
      fx.pawWarn();
      let camper = -1, ct = 0; for (const p of w.players) if (p.campT > ct) { ct = p.campT; camper = p.id; }
      catDir?.onPawWarn(camper); // 진치는 사람을 보며 일어나 앞발 톡 → 다시 앉음
      const h = homeOf(myTeam);
      if (Math.hypot(meP.x - h.x, meP.z - h.z) < 18) sfx.pawWarn();
      if (inFront(meP) && held(meP) === 0) { const s = screen(_a.set(meP.x, 1.8, meP.z)); if (s) hud.float('앞발 조심!', s.x, s.y - 40, 'sad'); }
    } else if (e.k === 'paw') {
      fx.pawHit();
      if (e.hit.includes(meP.id)) { sfx.pawHit(); fx.kick(0.6, 0.25); } else if (e.hit.length) sfx.pawHit();
    } else if (e.k === 'goldSpawn') { sfx.gold(); void flow.big('황금 꼬리!', 1300); if (test === 'gold') setTimeout(() => { hitStop = 999; }, 600); }
  }

  function lunge() { if (phase === 'play') startLunge(w, meP); }
  function jump() { if (phase === 'play') startJump(w, meP); }

  // ── 판 흐름
  async function round(first: boolean) {
    if (!first) { resetWorld(w); ai.reset(); actors.reset(); fx.reset(); catDir?.reset(); hints.reset(); shown[0] = shown[1] = 0; myGolds = 0; placeMe(); }
    if (first && (test === '' || test === 'rules')) {
      if (!fromHub) await flow.start(myTeam);
      await flow.team(myTeam); await flow.rules();
      if (test === 'rules') return;
    }
    hud.show(true);
    if (test === '' || test === 'count' || !first) {
      phase = 'count';
      for (const n of [3, 2, 1]) { sfx.tick(n); await flow.big(String(n), 820); }
      sfx.go(); void flow.big('시작!', 700);
    }
    phase = 'play';
    await new Promise<void>((r) => { endWait = r; });
    phase = 'end'; sfx.whistle();
    await flow.big('끝!', 1300);
    shown[0] = w.score[0]; shown[1] = w.score[1];
    phase = 'result';
    await showResult();
    void round(false);
  }
  async function showResult() {
    const r = tagResult(w), win = r.win;
    if (win === myTeam) sfx.win(); else sfx.lose();
    const badge = r.topSteal === meP.id && meP.steals > 0 ? '가장 많이 뺏음' : r.topDeliver === meP.id && meP.delivers > 0 ? '가장 많이 갖다 줌' : null;
    hud.show(false); hud.fx.setBadges([]); hud.fx.setHome(null);
    // reward hook: 이 판 기록 → 털실·새 꾸미기(rewardStore: 혼자 모드는 이 브라우저, 온라인은 서버가 다시 셈)
    const rw = rewardStore.recordMatch({ steals: meP.steals, delivers: meP.delivers, golds: myGolds, win: win === -1 ? null : win === myTeam, score: [w.score[myTeam], w.score[enemy]] }); // 온라인: 서버가 점수로 전국 몫·상한 계산
    const reward = rewardBlock(rw, { sfx: uiSfx(), onCloset: () => void openCloset({ fresh: rw.newItems }) });
    const gain = nationalGain(w.score);
    const next = await flow.result({ myTeam, win, score: [w.score[0], w.score[1]], gain, steals: meP.steals, delivers: meP.delivers, badge, reward, back: fromHub ? '광장으로' : undefined });
    if (next === 'back') { leaveBack(gain, win === -1 ? null : win === myTeam); goScene(`/game.html?hub=1${q.get('hour') ? `&hour=${encodeURIComponent(q.get('hour')!)}` : ''}`, '광장', '고양이가 기다려요'); await new Promise<void>(() => {}); }
  }

  // ── 시험 장면(사진용)
  if (test === 'steal') { freeze = true; const v = w.players.find((p) => p.team === enemy)!; let t = 0;
    v.human = true; meP.x = -14; meP.z = 24; placeMe(); // AI 가 움직이지 않게, 빈 곳에서(사진용)
    const tick = setInterval(() => { if (phase !== 'play') return; t += 0.1;
      if (t < 1.2) { v.x = meP.x + Math.sin(meP.yaw) * 2.4; v.z = meP.z + Math.cos(meP.yaw) * 2.4; v.yaw = v.tailYaw = meP.yaw; v.ix = v.iz = 0; }
      else { lunge(); clearInterval(tick); } }, 100); }
  if (test === 'chase') { const v = w.players.find((p) => p.team === enemy)!; v.human = true; // 사진용: 등 뒤 3m 에 상대(추격자 경고)
    setInterval(() => { v.x = meP.x - Math.sin(meP.yaw) * 3; v.z = meP.z - Math.cos(meP.yaw) * 3 + 0.8; v.yaw = meP.yaw; v.ix = v.iz = 0; }, 50); }
  if (test === 'deliver') { shown[0] = w.score[0] = 14; shown[1] = w.score[1] = 9; meP.carried = 3; meP.x = homeOf(myTeam).x + 1; meP.z = homeOf(myTeam).z + 9; meP.yaw = Math.PI; placeMe(); } // 고양이 정면 남쪽에서 북쪽으로(사진은 &yaw=0)
  if (test === 'gold') { w.left = R.goldAt + 1.5; meP.x = R.goldSpot.x - 7; meP.z = R.goldSpot.z + 2; meP.yaw = Math.PI / 2; placeMe(); }
  if (test === 'result') { // AI 끼리 빨리 돌린 판의 결과
    meP.human = false; const a2 = createTailAi(w, c.blockers);
    while (w.left > 0) { a2.update(1 / 30); stepWorld(w, 1 / 30, collide); w.events.length = 0; }
    meP.human = true; shown[0] = w.score[0]; shown[1] = w.score[1]; phase = 'result';
    void showResult();
  } else void round(true);

  return {
    /** 시험·사진용(?stats=1 일 때 window.__tail) */
    w, blockers: c.blockers,
    /** 내 이동(mapLab 의 mover 대신): 입력을 넣고 판을 한 걸음 → pos 를 판 자리로 */
    stepMe(dt: number, pos: THREE.Vector3, wx: number, wz: number) {
      if (teleport) teleport = false; else { meP.x = pos.x; meP.z = pos.z; }
      const go = phase === 'play' || phase === 'end';
      if (!auto) { meP.ix = phase === 'play' ? wx : 0; meP.iz = phase === 'play' ? wz : 0; }
      if (test === 'deliver' && phase === 'play' && meP.carried) { meP.ix = 0; meP.iz = -1; }
      if (go && dt > 0) {
        ai.update(dt);
        stepWorld(w, dt, collide);
        for (const e of w.events) onEvent(e);
        w.events.length = 0;
        if (phase === 'play' && w.left <= 0 && endWait) { const r = endWait; endWait = null; r(); }
      }
      pos.x = meP.x; pos.z = meP.z;
      c.me.root.rotation.y = meP.yaw;
      const sp = Math.hypot(meP.vx, meP.vz);
      c.me.setWalk(meP.tumbleT > 0 || meP.lunge ? 0 : sp < 0.3 ? 0 : Math.min(2.2, 0.6 + sp / R.moveSpeed * 1.5));
    },
    lunge, jump,
    /** 화면 멈춤(뺏는 순간): 멈춘 동안 0 */
    slow(dt: number) { if (hitStop > 0) { hitStop -= dt; return 0; } return dt; },
    /** 내 캐릭터 높이(점프) */
    meY() { return actors.poses[0].m.jump || meP.jumpT < 0 ? 0 : 4 * R.jumpH * (meP.jumpT / R.jumpSec) * (1 - meP.jumpT / R.jumpSec); },
    /** 가운데 고양이 크기(판 안에서 안 자람) */
    catSize: () => R.catSize,
    shake,
    /** 카메라를 놓은 뒤: 모습·효과·화면 */
    update(dt: number, camera: THREE.Camera) {
      cam = camera;
      if ((signT -= dt) <= 0) { signT = 1; hideSigns(); }
      // 폰: 가까이 단계 인원을 지난 프레임 삼각형으로 조절(넘으면 줄이고 남으면 늘림, rules.tailTag.lodBudget)
      if (phone && (budT -= dt) <= 0) {
        budT = LB.step; const tri = c.renderer.info.render.triangles, n = c.lod.nearMax;
        if (tri > LB.hi && n > LB.min) c.lod.setNearMax(n - 1); else if (tri < LB.lo && n < R.lod.nearMax) c.lod.setNearMax(n + 1);
      }
      catDir?.update(dt);
      hints.update(dt, phase === 'play');
      actors.update(dt, phase === 'play' && room(meP) > 0);
      // 황금 꼬리 자리 · 구르는 사람 머리 위
      let gold: THREE.Vector3 | null = null;
      const holder = w.players.find((p) => p.gold);
      if (holder) gold = actors.backPoint(holder.id, new THREE.Vector3());
      else { const d = w.drops.find((x) => x.gold); if (d) gold = new THREE.Vector3(d.x, 0, d.z); }
      const dizzy: THREE.Vector3[] = [];
      for (const p of w.players) if (p.tumbleT > 0 && p.tumbleT < R.tumble - 0.35 && dizzy.length < 3) dizzy.push(new THREE.Vector3(p.x, actors.poses[p.id].m.root.position.y + 1.45, p.z));
      fx.update(dt, gold, dizzy, camera.position);
      shake.copy(fx.shake);
      // 화면
      const tick = phase === 'play' ? hud.setTime(w.left) : (hud.setTime(w.left), null);
      if (tick !== null) sfx.count(tick); // 마지막 10초 째깍
      hud.setScores(shown[0], shown[1]);
      hud.setMe({ tail: meP.tail, regrow: meP.tail ? 1 : 1 - meP.regrowT / R.regrow, carried: meP.carried, gold: meP.gold, enemy });
      const total = R.lungeCd + R.lungeWind + R.lungeDash;
      hud.setCd(meP.lungeCd / total, meP.jumpCd / R.jumpCd, phase === 'play' && room(meP) > 0 && !!aimTarget(w, meP));
      // 등 뒤 추격자(잃을 것이 있을 때만)
      let chaser: { x: number; y: number } | null = null;
      if (phase === 'play' && (meP.tail || held(meP) > 0)) {
        const fx0 = Math.sin(meP.yaw), fz0 = Math.cos(meP.yaw);
        let best: number = R.chaseR;
        for (const e of w.players) {
          if (e.team === myTeam || e.tumbleT > 0 || room(e) <= 0) continue;
          const dx = e.x - meP.x, dz = e.z - meP.z, d = Math.hypot(dx, dz);
          if (d > best || (dx * fx0 + dz * fz0) / (d || 1) > -0.2) continue;
          best = d; chaser = edge(new THREE.Vector3(e.x, 0.8, e.z), 26, true);
          if (chaser) chaser.y = Math.min(chaser.y, innerHeight - 230); // 아래 단추에 가리지 않게
        }
        if (!!chaser !== scared) { scared = !!chaser; actors.poses[0].m.setMood?.(scared ? 'scared' : 'neutral'); }
      }
      hud.setChase(chaser);
      // 황금 꼬리 방향(화면 밖일 때)
      let ga: { x: number; y: number; a: number } | null = null;
      if (gold && !holder?.human) { const s = screen(gold.clone().setY(1)); const m = 30; if (!s || s.x < m || s.x > innerWidth - m || s.y < m || s.y > innerHeight - m) { const e = edge(gold.clone().setY(1), 44); if (e) ga = { x: e.x, y: e.y, a: Math.atan2(e.y - innerHeight / 2, e.x - innerWidth / 2) }; } }
      hud.setGold(ga);
      if (q.has('stats')) hud.debug(`삼각형 ${c.renderer.info.render.triangles} · 그리기 ${c.renderer.info.render.calls} · 인원 ${w.players.length}`);
    },
  };

  /** 세계 점 → 화면 가장자리(안쪽 m px) 자리. 카메라 뒤 점은 뒤집어서 */
  function edge(p: THREE.Vector3, m = 26, always = false): { x: number; y: number } | null {
    if (!cam) return null;
    _v.copy(p).project(cam);
    let x = _v.x, y = _v.y;
    if (_v.z > 1) { x = -x; y = -y; }
    const cx = innerWidth / 2, cy = innerHeight / 2;
    let sx = x * cx, sy = -y * cy;
    const k = Math.max(Math.abs(sx) / (cx - m), Math.abs(sy) / (cy - m), 1e-3);
    if (k > 1 || _v.z > 1 || always) { sx /= k; sy /= k; }
    return { x: cx + sx, y: cy + sy };
  }
}
export type TailGame = ReturnType<typeof createTailGame>;
