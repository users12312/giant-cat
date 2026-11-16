// 맵 시험장 온라인 연결(?online=1 일 때만 mapLab.ts 가 부른다).
// 서버가 주는 값으로 지갑·광석·털·냥님 크기를 화면에 반영하고(여기서는 계산하지 않는다), 다른 사람을 광부 모델로 보여 준다.
// 내 행동(캐기·사기·조공·털·곡괭이·감정)은 서버에 "하려고 한다"만 보낸다. 서버가 안 된다고 하면('no') 짧은 말로 알려 준다.
// 한 맵 대결(프로토콜 v9): 방 안 두 팀이 다 보인다. 안전모 색 = 팀 색(rules.duel.teamHat[MinerInfo.team]). 'fed' 의 츄르는 던진 사람 팀의 냥님에게 날아간다.
//   털·cat 은 우리 팀 것만 온다(cat.rivalSize = 상대 냥님 크기). 내 팀은 welcome.team(판 사이에 바뀌면 welcome 이 다시 옴).
// 연결(신분증·재접속·살아 있음 확인)은 src/net/client.ts. 메시지 모양은 shared/protocol.ts.
import * as THREE from 'three';
import type { Miner } from '../src/miner/miner';
import { createAvatar } from '../src/miner/avatar';
import type { MinerLod } from '../src/miner/lod';
import { createNetClient } from '../src/net/client';
import { EMOTE_LIST, EmoteId } from '../src/ui/emotes';
import { RULES, pickaxeSpec } from '../shared/rules';
import { EMOTES, type Anim, type CatView, type ClientMsg, type MinerInfo, type NoReason, type OutfitId, type RoundMsg, type Wallet, type ZoneId } from '../shared/protocol';
import type { TeamId } from '../shared/round';
import type { Zone, OreNode } from './mapWorld';
import type { MineArea } from './mapMine';
import type { FurSet } from './mapFur';
import { groundY } from './mapNpc';
import type { MapFeel } from './mapFeel';

const T = RULES.town;
const HATS = [0xf0b030, 0x7fc4ff, 0xff8fa3, 0x9be08a, 0xffa85c, 0xc9a2ff, 0xe8584a, 0x4fb7a3, 0xf2e04d, 0x8d7bd8, 0xf4f1ea, 0x6e8fd9]; // 안전모 색 번호(RULES.net.colors = 12개)
const SNAP_M = 25; // 남이 이만큼 이상 멀리 갔으면 미끄러지지 않고 바로 옮김(구역 이동 등)
const ACT_SEC = 0.6; // 캐기·조공을 한 뒤 이만큼은 그 동작(a=3, 4)으로 알림

/** 지갑 값(화면에 보이는 것). mapLab 의 st 와 같은 모양 */
export interface LabStats { coins: number; snacks: number; fur: number; pick: number }

export interface OnlineCtx {
  scene: THREE.Scene;
  zones: Zone[];
  area: MineArea;
  furs: FurSet;
  me: Miner;
  /** 남의 광부를 거리별로 단순하게 그리는 관리자 */
  lod: MinerLod;
  /** 내 자리. 서버가 되돌리거나(fix) 처음 자리를 알려 주면 이 객체를 직접 고친다 */
  pos: THREE.Vector3;
  st: LabStats;
  minerScale: number;
  room?: string;
  /** true 면 저장된 신분증을 버리고 새로 받는다(서버 열쇠를 바꿨을 때 등) */
  newId?: boolean;
  say(owner: THREE.Object3D, id: EmoteId): void;
  toast(s: string): void;
  /** 츄르 하나를 팀 team 냥님에게 날림(연출만). mine = 내가 바친 것 */
  throwSnack(from: THREE.Vector3, mine: boolean, team: TeamId): void;
  /** 서버가 알려 준 내 팀(welcome). 냥님 슬롯 자리·조공 자리를 그 팀으로 */
  onTeam(t: TeamId): void;
  /** 지금 화면에 보이는 냥님 크기 배율 */
  catSize(): number;
  /** 서버가 새 고양이 상태를 줄 때 */
  onCat(v: CatView): void;
  /** 팀 대결: 판 단계가 바뀜(serverOff = 서버 시계 - 내 시계, ms) */
  onRound(r: RoundMsg, serverOff: number): void;
  /** 내가 츄르 n 개를 바쳤다고 서버가 알려 줌(이번 판 합계는 부르는 쪽이 센다) */
  onMyFed?(n: number): void;
  /** 옷(mapOutfit): 서버가 정한 내 옷 · 남의 옷이 바뀜 */
  outfit: { fromServer(o: OutfitId): void; other(m: Miner, o: OutfitId): void };
  /** 타격 반응(mapFeel): 깨짐 '+N'·사기·곡괭이·털 소리 */
  feel: MapFeel;
  /** 반짝 광맥(mapVein): 서버가 알린 광석·끝 시각(서버 ms, off = 서버 - 내 시계) */
  vein: { set(i: number, end: number, off: number): void; clear(): void };
  /** 신바람(mapFever): 캐기 응답에 실린 게이지로 맞춤 */
  fever: { fromServer(g: number, fe: number | undefined, off: number): void };
  /** 낚시(mapFish): 서버가 알린 입질·결과·던지기 거절, 내가 낚시 중인가(동작 번호 5) */
  fish?: { bite(): void; result(k: number | undefined, got: number | undefined, miss: 'early' | 'late' | undefined): void; rejected(): void; fishing(): boolean };
}

export interface Online {
  /** 매 프레임: 내 이동 보내기(초당 moveHz 번 이하) + 남의 광부 움직이기. move = 움직이는 세기 0~1, run = 달리는 중 */
  update(dt: number, move: number, yaw: number, run: boolean): void;
  hit(i: number): void;
  /** 츄르 n 개 사기(0 = 살 수 있는 만큼). 몇 개 샀는지는 서버가 지갑으로 알려 준다 */
  buy(n: number): void;
  tribute(n: number): void;
  upgrade(): void;
  /** 준비 누르기(true) · 쉬기(false) */
  ready(v: boolean): void;
  emote(id: EmoteId): void;
  /** 옷을 바꿨다고 알림(정장은 옷장 앞에서만 서버가 받아 줌) */
  outfit(o: OutfitId): void;
  /** 털 줍기를 서버에 물어본다(mapFur.update 의 ask) */
  askPick(id: number): void;
  noteSwing(): void;
  /** 낚싯대 던지기 · 당기기(판정은 서버) */
  cast(): void;
  reel(): void;
  /** 지금 보이는 남 중 낚시 중(동작 5)인 사람(mapFish 가 낚싯대를 그림) */
  anglers(): Miner[];
  /** i 번 광석을 두 팀이 깎은 양(팀 번호 순, 내가 친 응답 'hp' 에서). 모르면 null → 광석 고리가 두 팀 비율을 보임 */
  oreShare(i: number): [number, number] | null;
  /** 서버 시계 - 내 시계(ms). 아직 모르면 0. 기차 시간표를 서버와 맞출 때 쓴다 */
  clockOffset(): number;
  noteTribute(): void;
  /** 정보 상자(냥님 카드)에 보일 온라인 값. 모두 서버가 준 값 */
  view(): OnlineView;
}

export interface OnlineView {
  /** 접속 상태 한 줄 + 문제 있음(빨강) */
  text: string;
  bad: boolean;
  /** 오늘 내가 바친 츄르(서버 값) */
  todayFed: number;
}

/** zone = 그 사람이 있는 구역. 내 구역과 다르면 화면에서 숨긴다(위치도 안 오므로 마지막 자리에 멈춰 보이기 때문) */
interface Other { m: Miner; tx: number; tz: number; tyaw: number; a: Anim; cd: number; zone: ZoneId; team: TeamId }

const NO_TEXT: Record<NoReason, string> = {
  far: '너무 멀어요', poor: '광석이 모자라요', gone: '이미 없어요', max: '최대예요', wait: '잠깐만요',
  suit: '정장을 입어야 조공할 수 있어요', round: '곧 대결이 시작돼요. 잠깐만 기다려요', notready: '참가하기를 누르면 대결에 함께해요',
  afk: '한참 쉬어서 대결에서 빠졌어요',
};
function noText(why: NoReason, what: ClientMsg['t']): string {
  if (why === 'far' && what === 'outfit') return '정장은 집사 옷장 앞에서 입어요';
  if (why === 'poor' && what === 'tribute') return '츄르가 모자라요';
  if (why === 'poor' && what === 'upgrade') return '털이나 광석이 모자라요';
  if (why === 'wait' && what === 'ready') return '방금 바꿨어요. 조금 뒤에 다시 눌러요'; // 서버: 준비·쉬기는 net.readyGapSec 에 한 번
  return NO_TEXT[why];
}

const angleDiff = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
/** 안전모 색 = 팀 색. team 이 없는 옛 서버면 색 번호로 */
const hatOf = (i: { team?: TeamId; color: number }) => i.team === 0 || i.team === 1 ? RULES.duel.teamHat[i.team]
  : HATS[Number.isInteger(i.color) && i.color >= 0 ? i.color % HATS.length : 0];

export function createOnline(c: OnlineCtx): Online {
  const net = createNetClient({ room: c.room });
  const others = new Map<number, Other>();
  const oreNodes = new Map<number, OreNode>();
  const oreZones = new Map<number, Zone>(); // 광석 번호 → 구역('+N' 띄울 자리)
  for (const z of c.zones) if (z.ore) { oreNodes.set(z.ore.index, z.ore); oreZones.set(z.ore.index, z); }
  let buyAt = -1e9, upAt = -1e9; // 사기·곡괭이를 마지막으로 보낸 시각(ms). ui.sendGapSec 간격 제한
  const gapOk = (t: number) => performance.now() - t >= RULES.ui.sendGapSec * 1000;
  let myN = 0; // 방 안 내 번호(welcome 전에는 0)
  let myZone: ZoneId = 'village'; // 서버가 정해 주는 내 구역(welcome·zone 메시지)
  let myTeam: TeamId = 0; // 서버가 정해 주는 내 팀(welcome)
  let cat: CatView | null = null;
  let clockOff: number | null = null; // 서버 시계 - 내 시계(ms). 광석 다시 생기는 시각을 맞출 때만 쓴다
  let todayFed = 0;
  let sent = { x: NaN, z: NaN, yaw: 0, a: 0 as Anim, at: 0 }; // 마지막으로 보낸 이동
  let swingT = 0, tribT = 0;

  // ───────── 남의 광부
  function removeOther(n: number) {
    const o = others.get(n);
    if (!o) return;
    c.lod.untrack(o.m);
    c.scene.remove(o.m.root);
    others.delete(n);
  }
  function clearOthers() { for (const n of [...others.keys()]) removeOther(n); }
  function addOther(i: MinerInfo) {
    if (i.n === myN) return;
    removeOther(i.n);
    const hat = hatOf(i);
    const m = createAvatar(hat); // 말랑이(팀 색 털 얼룩) · ?miner=old 옛 광부(안전모)
    m.root.scale.setScalar(c.minerScale);
    m.root.position.set(i.x, 0, i.z);
    m.root.rotation.y = i.yaw; // join·welcome 의 yaw 는 라디안, pos 묶음의 yaw 만 0~255
    m.setOutfit(i.outfit === 'butler' ? 'butler' : 'miner'); // 처음 보일 때는 연기 없이
    m.root.visible = i.zone === myZone;
    c.scene.add(m.root);
    c.lod.track(m, hat);
    others.set(i.n, { m, tx: i.x, tz: i.z, tyaw: i.yaw, a: i.a, cd: 0, zone: i.zone, team: i.team === 1 ? 1 : 0 });
  }

  /** 같은 구역 사람만 보인다. 새로 보이게 될 때는 마지막 자리로 바로 옮겨 놓고 시작(미끄러져 오지 않게) */
  function showIfSameZone(o: Other) {
    const vis = o.zone === myZone;
    if (vis === o.m.root.visible) return;
    o.m.root.visible = vis;
    if (vis) { o.m.root.position.x = o.tx; o.m.root.position.z = o.tz; }
  }

  // ───────── 서버 값 반영
  function applyWallet(w: Wallet, announce: boolean) {
    const st = c.st, oldChuru = st.snacks, oldFur = st.fur, oldPick = st.pick;
    st.coins = w.ore; st.snacks = w.churu; st.fur = w.fur; st.pick = w.pick;
    if (w.pick !== oldPick) c.me.setPickTier(pickaxeSpec(w.pick).headTier);
    if (!announce) return;
    if (w.churu > oldChuru) { c.me.hop(); c.toast(`츄르 ${w.churu - oldChuru}개 샀다`); c.feel.bought(w.churu - oldChuru); }
    if (w.fur > oldFur) { c.toast(`냥님 털 +${w.fur - oldFur}`); c.feel.fur(); }
    if (w.pick > oldPick) { c.me.hop(); c.toast(`곡괭이 ${w.pick}단계!`); c.feel.upgrade(); }
  }

  function takeCat(v: CatView) {
    cat = v;
    clockOff = v.serverTime - Date.now();
    c.onCat(v);
  }

  /** 광석 상태: back > 0 이면 깨져서 숨김(다시 생기는 건 mapLab 루프의 respawn 타이머가 한다) */
  function setOre(i: number, hp: number, back: number) {
    const n = oreNodes.get(i);
    if (!n) return;
    if (back > 0) {
      const left = clockOff === null ? T.ore.respawnSec : (back - (Date.now() + clockOff)) / 1000;
      n.respawn = Math.min(T.ore.respawnSec, Math.max(0.1, left));
      c.area.mine.ores.setVisible(i, false);
    } else {
      n.respawn = 0; n.hp = hp;
      c.area.mine.ores.setVisible(i, true);
    }
  }

  const furSize = () => cat?.size ?? c.catSize();

  // ───────── 서버 메시지
  net.on('welcome', (m) => {
    myN = m.me; todayFed = m.todayFed;
    myTeam = m.team === 1 ? 1 : 0; c.onTeam(myTeam); // 냥님 슬롯·조공 자리를 내 팀으로(팀이 바뀌면 welcome 이 다시 옴)
    applyWallet(m.wallet, false);
    clearOthers();
    const mine = m.miners.find((i) => i.n === myN);
    myZone = mine?.zone ?? 'village'; // 남을 놓기 전에 내 구역부터
    c.me.setHatColor(RULES.duel.teamHat[myTeam]); // 안전모 = 내 팀 색
    if (mine) c.outfit.fromServer(mine.outfit); // 옷 = 서버가 아는 값
    for (const i of m.miners) {
      if (i.n === myN) { c.pos.x = i.x; c.pos.z = i.z; } // 서버가 아는 내 자리에서 시작(다시 접속했을 때 어긋나지 않게)
      else addOther(i);
    }
    if (m.cat) takeCat(m.cat);
    if (m.round) c.onRound(m.round, clockOff ?? 0);
    if (m.vein) c.vein.set(m.vein.i, m.vein.end, clockOff ?? 0); else c.vein.clear(); // 판 중간에 들어옴: 지금 광맥
    for (const o of m.ores) setOre(o.i, o.hp, o.back);
    c.furs.clear();
    for (const f of m.furs) c.furs.put(f.id, f.x, f.z, furSize());
    sent = { ...sent, x: NaN }; // 첫 이동을 바로 보낸다
  });
  net.on('join', (m) => addOther(m.m));
  net.on('leave', (m) => removeOther(m.n));
  net.on('pos', (m) => {
    for (const [n, x10, z10, yaw8, a] of m.p) {
      const o = others.get(n);
      if (!o) continue;
      o.tx = x10 / 10; o.tz = z10 / 10; o.tyaw = (yaw8 / 256) * Math.PI * 2; o.a = a;
    }
  });
  net.on('zone', (m) => {
    if (m.n === myN) { // 내가 구역을 넘음: 이제 새 구역 사람만 보인다
      myZone = m.zone;
      for (const o of others.values()) showIfSameZone(o);
      return;
    }
    const o = others.get(m.n);
    if (!o) return;
    o.zone = m.zone; o.tx = m.x; o.tz = m.z; // 마지막 위치 + 새 구역
    showIfSameZone(o);
  });
  net.on('fix', (m) => { c.pos.x = m.x; c.pos.z = m.z; }); // 서버가 인정 못 한 이동 → 그 자리로
  net.on('wallet', (m) => { todayFed = m.todayFed; applyWallet(m.w, true); });
  const takeFever = (g?: number, fe?: number) => { if (g !== undefined) c.fever.fromServer(g, fe, clockOff ?? 0); }; // 신바람 게이지를 서버 값으로
  const shares = new Map<number, [number, number]>(); // 광석 번호 → 두 팀이 깎은 양(광석 고리 표시용)
  net.on('hp', (m) => { const n = oreNodes.get(m.i); if (n) n.hp = m.hp; if (m.d) shares.set(m.i, m.d); takeFever(m.g, m.fe); });
  net.on('ore', (m) => { shares.delete(m.i); setOre(m.i, m.hp, m.back); });
  net.on('mined', (m) => { // 깨짐 소리 + 광석 자리 '+N'(연속·대박이면 알림·소리 높이·연출 크기)
    takeFever(m.g, m.fe);
    const z = oreZones.get(m.i), o = { k: m.k, jackpot: m.j === 1 };
    if (z) c.feel.broke(z, m.got, o); else { c.toast(`+${m.got} 광석`); c.feel.claimNote(o); }
  });
  net.on('lost', (m) => { // 내가 마지막에 쳤지만 다른 사람이 가져감: 깨짐만(+N 없이), 상대 팀이면 짧은 알림
    takeFever(m.g, m.fe);
    const z = oreZones.get(m.i);
    if (z) c.feel.broke(z, 0);
    if (m.w !== myTeam) c.toast('상대 팀이 더 많이 깎았어요');
  });
  net.on('vein', (m) => c.vein.set(m.i, m.end, clockOff ?? 0)); // 반짝 광맥 시작(끝은 시각으로 셈)
  net.on('fed', (m) => {
    const mine = m.n === myN;
    if (mine) c.onMyFed?.(Math.max(0, Math.floor(m.count)));
    const o = mine ? undefined : others.get(m.n);
    if (o && !o.m.root.visible) return; // 다른 구역 사람이 바친 건 이 화면에 안 보임
    const from = mine ? c.pos : o?.m.root.position;
    if (!from) return;
    const team: TeamId = mine ? myTeam : o!.team; // 던진 사람 팀의 냥님에게
    const k = Math.min(T.tributeMax, Math.max(1, Math.floor(m.count)));
    if (mine) c.feel.paid(k); // 지갑 츄르 칸에서 츄르가 빠져나감
    for (let i = 0; i < k; i++) setTimeout(() => c.throwSnack(from, mine, team), i * 70);
  });
  net.on('cat', (m) => takeCat(m.c));
  net.on('round', (m) => c.onRound(m.r, m.r.serverTime - Date.now()));
  net.on('fur', (m) => { for (const f of m.f) c.furs.put(f.id, f.x, f.z, furSize()); });
  net.on('furGone', (m) => c.furs.take(m.id));
  net.on('emote', (m) => {
    if (m.n === myN) return; // 내 풍선은 누를 때 이미 띄웠다
    const o = others.get(m.n), def = EMOTE_LIST[m.e];
    if (o && def && o.m.root.visible) c.say(o.m.root, def.id);
  });
  net.on('outfit', (m) => {
    if (m.n === myN) { c.outfit.fromServer(m.o); return; } // 광산이라 서버가 바꿈 · 거절돼서 되돌림(같은 옷이면 그대로)
    const o = others.get(m.n);
    if (o) c.outfit.other(o.m, m.o);
  });
  net.on('bite', () => c.fish?.bite()); // 낚시: 지금 물었다(서버가 무는 순간에 보냄)
  net.on('fish', (m) => c.fish?.result(m.k, m.got, m.miss));
  net.on('reset', () => { c.toast('새 날이에요! 새 냥님이 왔어요'); c.furs.clear(); });
  net.on('no', (m) => {
    // 털은 가까이 가면 저절로 줍는 거라, 멀다·이미 없다는 말은 하지 않는다
    if (m.what === 'pick' && m.why !== 'max') return;
    if (m.what === 'cast') c.fish?.rejected();
    if (m.what === 'reel') { c.fish?.rejected(); if (m.why === 'round' || m.why === 'notready') c.toast(noText(m.why, m.what)); return; }
    c.toast(noText(m.why, m.what));
  });
  net.onState((s) => {
    if (s === 'online') c.toast('접속했어요');
    else if (s === 'retry') { c.toast('연결이 끊겼어요. 다시 접속해요'); clearOthers(); myN = 0; }
    else if (s === 'reload') { c.toast('새 버전이 있어요. 새로고침 해 주세요'); clearOthers(); myN = 0; }
    else if (s === 'dup') { c.toast('다른 창에서 접속했어요'); clearOthers(); myN = 0; }
    else if (s === 'idle') { // 오래 쉬어서 서버가 끊음: 화면을 누르거나 키를 누르면 다시 접속
      c.toast('오래 쉬어서 연결을 끊었어요. 화면을 누르면 다시 접속해요'); clearOthers(); myN = 0;
      const wake = () => { removeEventListener('pointerdown', wake); removeEventListener('keydown', wake); net.connect(); };
      addEventListener('pointerdown', wake); addEventListener('keydown', wake);
    }
  });

  // ───────── 내 이동 보내기
  function myAnim(move: number, run: boolean): Anim {
    if (move > 0.01) return run ? 2 : 1; // 1 걷기 · 2 달리기
    if (c.fish?.fishing()) return 5; // 낚시 중
    if (swingT > 0) return 3;
    if (tribT > 0) return 4;
    return 0;
  }
  function sendMove(move: number, yaw: number, run: boolean) {
    if (net.state !== 'online' || myN === 0) return;
    const now = performance.now();
    if (now - sent.at < 1000 / RULES.net.moveHz) return; // 초당 moveHz 번 이하
    const a = myAnim(move, run);
    const x = Math.round(c.pos.x * 10) / 10, z = Math.round(c.pos.z * 10) / 10;
    const moved = !(Math.hypot(x - sent.x, z - sent.z) <= 0.05); // 처음(NaN)도 움직인 걸로
    if (!moved && Math.abs(angleDiff(yaw, sent.yaw)) <= 0.1 && a === sent.a) return; // 바뀐 게 없으면 안 보냄
    if (net.send({ t: 'move', x, z, yaw: Math.round(yaw * 100) / 100, a })) sent = { x, z, yaw, a, at: now };
  }

  function updateOthers(dt: number) {
    const k = 1 - Math.exp(-12 * dt);
    for (const o of others.values()) {
      const r = o.m.root, p = r.position;
      if (!r.visible) continue; // 다른 구역 사람은 그리지도 움직이지도 않음
      const dx = o.tx - p.x, dz = o.tz - p.z, d = Math.hypot(dx, dz);
      if (d > SNAP_M) { p.x = o.tx; p.z = o.tz; } else { p.x += dx * k; p.z += dz * k; }
      p.y = groundY(p, c.area);
      r.rotation.y += angleDiff(o.tyaw, r.rotation.y) * k;
      o.m.setWalk(o.a === 1 || o.a === 2 || d > 0.15 ? (o.a === 2 ? T.minerAnim.run : T.minerAnim.walk) : 0); // 동작 2 = 달리기
      o.cd -= dt;
      if (o.cd <= 0 && o.a === 3) { o.m.swing(); o.cd = 0.5; }
      else if (o.cd <= 0 && o.a === 4) { o.m.toss(); o.cd = 0.8; } // 동작 4 = 조공(던지기)
      o.m.fishPose?.(o.a === 5); // 동작 5 = 낚시 중(낚싯대는 mapFish 가 그림)
      o.m.update(dt);
    }
  }

  addEventListener('pagehide', () => net.close()); // 탭을 닫으면 서버가 바로 지갑을 저장하도록 깔끔하게 끊는다
  addEventListener('pageshow', (e) => { if (e.persisted) net.connect(); }); // 뒤로가기로 되살아났으면 다시 접속
  c.me.setHatColor(RULES.duel.teamHat[myTeam]); // 내 안전모 = 팀 색(welcome 에서 서버가 정한 팀으로 다시)
  if (c.newId) net.forgetId();
  net.connect();

  return {
    update(dt, move, yaw, run) {
      swingT = Math.max(0, swingT - dt); tribT = Math.max(0, tribT - dt);
      sendMove(move, yaw, run);
      updateOthers(dt);
    },
    hit: (i) => { net.send({ t: 'hit', i }); },
    buy: (n) => { // 0 = 살 수 있는 만큼. 너무 잦으면 조용히 버림(도배 한도 보호)
      if (!gapOk(buyAt)) return;
      buyAt = performance.now(); net.send({ t: 'buy', n: Math.max(0, Math.floor(n) || 0) });
    },
    tribute: (n) => { net.send({ t: 'tribute', n }); },
    upgrade: () => { if (!gapOk(upAt)) return; upAt = performance.now(); net.send({ t: 'upgrade' }); },
    ready: (v) => { net.send({ t: 'ready', v }); },
    emote: (id) => {
      const e = EMOTES.indexOf(id);
      if (e >= 0) net.send({ t: 'emote', e });
    },
    outfit: (o) => { net.send({ t: 'outfit', o }); },
    askPick: (id) => { net.send({ t: 'pick', id }); },
    clockOffset: () => clockOff ?? 0,
    noteSwing: () => { swingT = ACT_SEC; },
    cast: () => { net.send({ t: 'cast' }); },
    reel: () => { net.send({ t: 'reel' }); },
    anglers: () => { const out: Miner[] = []; for (const o of others.values()) if (o.a === 5 && o.m.root.visible) out.push(o.m); return out; },
    oreShare: (i) => shares.get(i) ?? null,
    noteTribute: () => { tribT = ACT_SEC; },
    view() {
      // 알림은 금방 사라지므로 접속 문제는 여기 계속 보이게
      if (net.state === 'reload') return { text: '새 버전이 있어요 · 새로고침 해 주세요', bad: true, todayFed };
      if (net.state === 'dup') return { text: '다른 창에서 접속했어요', bad: true, todayFed };
      if (net.state === 'idle') return { text: '쉬는 중 · 화면을 누르면 다시 접속해요', bad: true, todayFed };
      if (net.state !== 'online') return { text: net.state === 'retry' || net.state === 'connecting' ? '서버에 접속 중…' : '서버와 끊겼어요', bad: true, todayFed };
      const nat = cat ? ` · 전국 ${cat.players}명 · 오늘 모두 ${cat.fedToday}개` : '';
      return { text: `같은 방 ${others.size + 1}명${nat}`, bad: false, todayFed };
    },
  };
}
