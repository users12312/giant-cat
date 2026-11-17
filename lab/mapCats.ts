// 냥님 슬롯: 한 마리 냥님의 모델·크기·방석·그림자·동작·먹기·목소리를 한곳에 모은다(docs/한맵-계획.md 3·8장).
// 한 맵 대결: 서쪽 주황(팀 0)·동쪽 파랑(팀 1) 냥님 둘. 슬롯은 역할로 고정('mine' = 우리 팀 · 'rival' = 상대 팀)이고, 팀이 바뀌면 setTeam 으로 자리만 바꾼다.
// 자리: 앞발(얼굴) 고정, 뒤로 자람 — 몸 가운데·조공 자리·방향은 shared/mapPoints.ts catSpot(team, size) 한 곳(서버와 같은 식).
// mine : 지금 단계 모델(고화질은 뒤에서) · 진짜 그림자 · 목소리 · 왕냥 교체 · 큰 밥그릇(25배~, 시험 주소에서만).
// rival: 가벼운 모델(cat-adult-lod2.glb, 약 5천)만 · 바닥 동그라미 그림자 · 목소리·밥그릇 없음 · 화면 밖이면 안 그림(동작도 멈춤).
// 팀 1(파랑) 냥님은 털 채도를 rules.duel.rivalCoatSat 배로 낮춰 회색 줄무늬로(하루 무늬 위에 곱함, 텍스처는 그대로).
// spot 을 주면(꼬리 뺏기 가운데 고양이) 팀 자리 대신 그 자리·높이에 고정해 앉는다. light 면 가벼운 쌍(lod2 그림자 + lod1 보임, 폰 삼각형 예산).
import * as THREE from 'three';
import type { CatAction } from '../src/cat/cat';
import { createCatLod, type CatLod } from '../src/cat/catLod';
import { lookOfSize, allowedActions, isAllowed, MODEL_URL, LOD_URL, type CatModel } from '../src/cat/stages';
import { RULES, catBodyRadius } from '../shared/rules';
import { TEAM_POINTS, catSpot, faceGap } from '../shared/mapPoints';
import type { TeamId } from '../shared/round';
import type { CoatDesign } from '../shared/coat';
import { K, type Flag, type Zone } from './mapWorld';
import { createGiant, type Giant } from './mapGiant';
import { TRIBUTE_FX } from './mapTributeFeel';
import { createEvolution } from './mapEvolve';
import { createShadowFit } from './mapShadow';
import { createCatVoice } from './mapCatVoice';
import { updateFlags } from './mapFlags';
import type { DayCoat } from './mapCoat';

const CAT_LEN = RULES.town.catLength, CU = RULES.town.cushion;
const CUSHION_TOP = 0.52; // 방석 모델 윗면 높이(배율 전, altar.ts 방석 단면의 가운데 둘레 값)
/** 방석 윗면 높이(냥님이 앉는 바닥) */
export const CAT_Y = 1.7 * K;
/** 상대 냥님 모델(약 5천 삼각형) */
const RIVAL_URL = '/models/cat-adult-lod2.glb';

export type CatRole = 'mine' | 'rival';

/** 냥님 자리: x·z = 얼굴 앞(조공 자리 가운데, 판 내내 고정) · 모델 방향 yaw · 앞 방향 단위 벡터(fx,fz). 옆 방향은 (fz, -fx) */
export interface CatPlace { readonly x: number; readonly z: number; readonly yaw: number; readonly fx: number; readonly fz: number }
export function teamPlace(t: TeamId): CatPlace {
  const p = TEAM_POINTS[t];
  return { x: p.face.x, z: p.face.z, yaw: p.yaw, fx: p.dir.x, fz: p.dir.z };
}

/** 크기 → 몸 가운데(세계, y = CAT_Y). 서버 몸 막힘 원과 같은 자리 */
export function bodyCenter(team: TeamId, size: number, out: THREE.Vector3) {
  const b = catSpot(team, size).body;
  return out.set(b.x, CAT_Y, b.z);
}
/** 몸 가운데 → 입 앞끝(앞으로 몸길이 × mouthFrac) */
export function headPoint(center: THREE.Vector3, p: CatPlace, size: number, out: THREE.Vector3) {
  const a = RULES.giant.anchor.mouthFrac * CAT_LEN * size;
  return out.set(center.x + p.fx * a, center.y, center.z + p.fz * a);
}
/** 팀 자리 대신 고정 자리(꼬리 뺏기 가운데 고양이): 얼굴 앞 · 바라보는 쪽 · 모델 방향 · 앉는 높이 */
export interface FixedSpot { face: { x: number; z: number }; dir: { x: number; z: number }; yaw: number; seatY: number }
/** 팀 털 색: 팀 0(주황)은 기본 털색, 팀 1(파랑)은 채도를 낮추고 조금 어둡게. rules.duel.dayCoat 가 꺼져 있으면 하루 무늬의 색은 쓰지 않는다 */
export function teamCoat(d: CoatDesign, team: TeamId): CoatDesign {
  const b = RULES.duel.dayCoat ? d : { ...d, hueShiftDeg: 0, saturation: 1, brightness: 1 };
  return team === 1 ? { ...b, saturation: b.saturation * RULES.duel.rivalCoatSat, brightness: b.brightness * RULES.duel.rivalCoatVal } : b;
}

/** 팀 단 꾸밈(mapWorld buildWorld 의 teams[팀]): 방석(altar.ts 'cushion'·'cushion1', 술은 방석을 따라감)·깃발. 냥님 크기에 맞춰 슬롯이 옮긴다 */
export interface CatDecor { readonly cushion: THREE.Object3D | null; readonly flags: Flag[] }

const _w = new THREE.Vector3(), _ps = new THREE.Vector3();
/** 한 물체를 세계 (x, 지금 높이, z) 로 옮긴다(부모 좌표로 바꿔서). 돌려주는 값 = 세계 높이 */
function moveTo(o: THREE.Object3D, x: number, z: number) {
  const par = o.parent;
  if (!par) return 0;
  par.updateWorldMatrix(true, false);
  _w.copy(o.position).applyMatrix4(par.matrixWorld).setX(x).setZ(z);
  const y = _w.y;
  o.position.copy(par.worldToLocal(_w));
  return y;
}
/**
 * 방석: 몸 가운데로 옮기고 냥님 방향으로 돌려 크기를 따라 키운다. 옆 반지름은 단 반지름 × maxFrac 까지, 앞뒤(로컬 z = 냥님이 보는 쪽)는
 * 옆 × depthRatio 이고 얼굴 앞 조공 자리를 덮지 않게 한다. 높이는 너비를 따라 조금(폭신함). 방석 모델 반지름 baseR 은 맵 배율 전 값이라 부모 배율로 나눈다
 */
function fitCushion(d: CatDecor, center: THREE.Vector3, p: CatPlace, size: number): number {
  const c = d.cushion;
  if (!c?.parent) return CAT_Y;
  const ps = c.parent.getWorldScale(_ps).x || 1;
  const side = Math.min(CU.baseR * size, CU.maxFrac * RULES.duel.daisR); // m
  const depth = Math.max(CU.baseR * 0.5, Math.min(side * CU.depthRatio, faceGap(size) - 0.4));
  const cx = side / (CU.baseR * K); // 예전 단위(배율 K 그룹 안)의 너비 배율
  const h = Math.min(CU.maxHeight, Math.max(1, 1 + (cx - 1) * CU.heightGrow)) * K / ps;
  c.rotation.y = p.yaw; // 부모(단 묶음)는 돌리지 않은 그룹이라 바로 세계 방향
  c.scale.set(side / (CU.baseR * ps), h, depth / (CU.baseR * ps));
  const y = moveTo(c, center.x, center.z); // 술(cushionTassels)은 방석 자리·배율·방향을 읽어 따라온다(altar.ts)
  return y + CUSHION_TOP * h * ps; // 방석 윗면 높이(가운데 둘레)
}

let blobTex: THREE.Texture | null = null;
/** 상대 냥님 바닥 동그라미 그림자(진짜 그림자 대신). 그리기 1번 */
function createBlob(scene: THREE.Scene) {
  if (!blobTex) {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const x = c.getContext('2d')!, g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(0,0,0,0.6)'); g.addColorStop(0.6, 'rgba(0,0,0,0.32)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = g; x.fillRect(0, 0, 64, 64);
    blobTex = new THREE.CanvasTexture(c);
  }
  const m = new THREE.Mesh(new THREE.CircleGeometry(1, 24).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: blobTex, color: 0x3b2c20, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
  m.name = 'catBlob'; m.renderOrder = -1; m.frustumCulled = false;
  scene.add(m);
  return m;
}

export interface CatSlotOpts {
  scene: THREE.Scene;
  team: TeamId;
  role: CatRole;
  /** 처음 크기 배율·도달한 단계 */
  size: number; stage: number;
  /** 고화질을 받을지(quality.fullCat, 매번 물어봄). rival 은 무시 */
  full(): boolean;
  /** 땅 흔들림 켜기(?shake=0 이면 끔). mine 만 */
  shake: boolean;
  /** 하루 무늬(두 슬롯 모두. 팀 1 은 채도를 낮춰 입힘) */
  dayCoat?: DayCoat;
  /** 팀 단 꾸밈(방석·깃발) — mapWorld 의 teams[팀] */
  decor?: (t: TeamId) => CatDecor;
  /** 아래는 mine 만 쓴다 */
  sun?: THREE.DirectionalLight; // 진짜 그림자 판 맞추기
  dropFur?: (n: number) => void; // 몸 털기 뒤 털 떨어뜨리기(혼자 모드만)
  toast?: (s: string) => void;
  eatTest?: boolean; // ?eat=1
  /** 고정 자리(꼬리 뺏기 가운데 고양이). 있으면 setTeam 은 털 색만 바꾼다 */
  spot?: FixedSpot;
  /** 가벼운 쌍: 그림자·먼 거리 lod2(약 5천) + 보이는 것 lod1(약 1.5만). 고화질(5.2만)은 안 받음(폰 꼬리 뺏기) */
  light?: boolean;
  /** 가벼운 쌍에서 lod1(약 1.5만)로 바꾸는 화면 크기 선(몸길이/카메라 거리) [켜기, 끄기]. 없으면 [0.78, 0.7](꼬리 뺏기). 광장은 고양이가 주인공이라 낮춤 */
  lightFrac?: readonly [number, number];
}

/** 매 프레임 넘겨주는 값 */
export interface SlotFrame {
  /** 목표 크기 · 도달한 단계 */
  target: number; stage: number;
  /** 내 광부 자리(발) · 키 */
  me: THREE.Vector3; minerH: number;
  /** 카메라 자리(지난 프레임) */
  camPos: THREE.Vector3;
  /** 하늘 뚫기 연출 중 */
  skyBreaking: boolean;
}

export interface CatSlot {
  readonly role: CatRole;
  /** 지금 이 슬롯이 그리는 팀 */
  readonly team: TeamId;
  readonly place: CatPlace;
  /** 앉는 높이 */
  readonly y: number;
  /** 지금 몸 가운데(크기 따라 뒤로 물러남, update 안에서 고쳐짐) */
  readonly center: THREE.Vector3;
  /** 지금 입 앞끝 자리 */
  readonly head: THREE.Vector3;
  /** 화면에 보이는 크기 배율(목표를 부드럽게 따라감) */
  readonly size: number;
  readonly giant: Giant;
  /** 먹는 중 */
  readonly eating: boolean;
  /** 다른 팀 자리로(온라인에서 판 사이 팀이 바뀜) */
  setTeam(t: TeamId): void;
  /** 크기를 바로 이 값으로(새 판) */
  snapSize(s: number): void;
  /** 몸 막힘 원 */
  body(): { x: number; z: number; r: number };
  /** 조공 자리(가운데 고정, 반지름은 크기 따라) */
  face(): { x: number; z: number; r: number };
  /** 조공 구역(Zone)을 지금 크기에 맞춰 옮긴다(거대하면 큰 밥그릇 앞) */
  fitTributeZone(z: Zone): void;
  /** 날아오는 먹이가 떨어질 곳(입 둘레 무작위) */
  snackTarget(): THREE.Vector3;
  /** 먹이 하나가 닿음(mine = 내가 바친 것) */
  fed(mine: boolean): void;
  /** 꿀꺽: 몸이 한 번 꿀렁 부풀었다 돌아옴(mapTributeFeel). strong 이 아니면 쉬고 있을 때만 */
  gulp(force: number, strong: boolean): void;
  /** 먹기 그만(하늘 뚫기) */
  stopEat(): void;
  /** 있는 동작 하나 틀기(꼬리 뺏기 앞발 톡 'paw_tap'). 모델에 없으면 무시. fade = 섞는 시간(초) */
  play(a: CatAction, fade?: number): void;
  /** 지금 동작 */
  current(): CatAction;
  /** 고정 자리(꼬리 뺏기) 고양이만: 바라볼 곳(null = 앞)·계속 볼지. 고정 자리면 스스로 고르는 작은 짓·먹기·시선을 쉬고 이 값을 따른다(lab/tail/tailCat.ts 가 지휘) */
  look(p: THREE.Vector3 | null, engaged?: boolean): void;
  /** 눈 감기 0~1(느린 눈 깜빡임), 음수 = 저절로 깜빡임으로 */
  squint(v: number): void;
  /** 왕냥 모델을 뒤에서 받기 시작(mine 만) */
  askKing(): void;
  /** 카메라를 놓기 전: 크기·모델 교체·방석·동작·시선·목소리 */
  update(dt: number, f: SlotFrame): void;
  /** 카메라를 놓은 뒤: 그림자 판 맞추기 · 화면 밖이면 안 그림 */
  afterCamera(camera: THREE.Camera): void;
}

export async function createCatSlot(o: CatSlotOpts): Promise<CatSlot> {
  const mine = o.role === 'mine', fixed = o.spot ?? null, seatY = fixed?.seatY ?? CAT_Y;
  const fixedPlace = (f: FixedSpot): CatPlace => ({ x: f.face.x, z: f.face.z, yaw: f.yaw, fx: f.dir.x, fz: f.dir.z });
  let team = o.team, place = fixed ? fixedPlace(fixed) : teamPlace(team);
  // 모델: mine = 지금 단계 모델(가벼운 것 먼저, 고화질은 뒤에서) · rival = lod2 만
  let curModel: CatModel = mine ? lookOfSize(o.size, o.stage).model : 'adult';
  const loadCat = (m: CatModel) => mine && o.light
    ? createCatLod({ lodUrl: RIVAL_URL, url: LOD_URL[m], length: CAT_LEN, full: true, farNoShadow: true }) // 멀면 진짜 그림자 대신 바닥 동그라미
    : mine
    ? createCatLod({ lodUrl: LOD_URL[m], url: MODEL_URL[m], length: CAT_LEN, full: o.full() }) // 느린 폰(low)은 고화질을 받지 않음
    : createCatLod({ lodUrl: RIVAL_URL, url: RIVAL_URL, length: CAT_LEN, full: false });
  // 털 색: 하루 무늬를 받아 팀 색을 곱해 입힘. 팀이 바뀌면 마지막 무늬로 다시
  const coats: (() => void)[] = [];
  const addCoat = (c: CatLod, king: boolean) => {
    let last: CoatDesign | null = null;
    const paint = () => { if (last) c.setCoat(teamCoat(last, team)); };
    coats.push(paint);
    o.dayCoat?.add({ setCoat: (d) => { last = d; paint(); } }, king);
  };
  let cat: CatLod = await loadCat(curModel);
  addCoat(cat, curModel === 'king');
  if (!mine) cat.root.traverse((m) => { if ((m as THREE.Mesh).isMesh) m.castShadow = false; }); // 상대는 진짜 그림자 없음
  let kingCat: CatLod | null = null; // 뒤에서 불러온 왕냥 (청년냥으로 시작했을 때만)
  const evo = mine ? createEvolution(o.scene) : null;
  const giant = createGiant(o.scene, mine && o.shake, mine); // 상대는 밥그릇·흔들림 없음
  const shadow = mine && o.sun ? createShadowFit(o.sun) : null; // 진짜 그림자는 우리 냥님만
  const blob = mine && !o.light ? null : createBlob(o.scene); // 상대 · 가벼운 쌍(멀 때만 보임)
  const voice = mine ? createCatVoice() : null;
  let decor = o.decor?.(team) ?? null, topY = seatY;

  let size = o.size;
  const center = new THREE.Vector3(), head = new THREE.Vector3();
  const place3 = () => {
    if (fixed) { const g = faceGap(size); center.set(fixed.face.x - fixed.dir.x * g, seatY, fixed.face.z - fixed.dir.z * g); }
    else bodyCenter(team, size, center);
    headPoint(center, place, size, head);
    cat.root.rotation.y = place.yaw; cat.root.position.copy(center);
  };
  place3();
  giant.update(size, 0, 0, 'idle', { head, fx: place.fx, fz: place.fz });
  o.scene.add(cat.root);

  let eatTimer = 0, idleTimer = 6, fullOn = false, kingAsked = false, seen = true;
  const lookAt = new THREE.Vector3(); let lookOn = 0; // 고정 자리: 지휘자가 정한 시선(0 없음 · 1 힐끗 · 2 계속)
  let gS = 0, gV = 0; // 꿀꺽 몸 스프링(부푼 몫·빠르기)
  const frustum = new THREE.Frustum(), _pv = new THREE.Matrix4(), sphere = new THREE.Sphere();

  function mouth() {
    if (giant.bowlMode) return giant.bowlPos.clone().setY(giant.bowlPos.y + 0.6 * giant.bowlR);
    const L = CAT_LEN * size;
    return new THREE.Vector3(center.x + place.fx * L * 0.42, seatY + L * 0.42, center.z + place.fz * L * 0.42);
  }
  const face = () => fixed ? { x: fixed.face.x, z: fixed.face.z, r: RULES.town.tributeZone.base + size * RULES.town.tributeZone.perSize } : catSpot(team, size).face;

  return {
    role: o.role, y: seatY, center, head, giant,
    get team() { return team; },
    get place() { return place; },
    get size() { return size; },
    get eating() { return eatTimer > 0; },
    setTeam(t) {
      if (t === team) return;
      team = t;
      if (fixed) { for (const p of coats) p(); return; } // 고정 자리: 털 색만
      place = teamPlace(t); decor = o.decor?.(t) ?? null;
      if (kingCat) kingCat.root.rotation.y = place.yaw;
      for (const p of coats) p();
      place3();
    },
    snapSize(s) { size = s; },
    body: () => fixed ? { x: center.x, z: center.z, r: catBodyRadius(size) } : catSpot(team, size).body, // 서버 털 자리·AI 막힘과 같은 식
    face,
    fitTributeZone(z) {
      if (giant.bowlMode) { // 거대(시험 주소): 큰 밥그릇 앞
        const k = giant.bowlR * 0.6;
        z.pos.set(giant.bowlPos.x + place.fx * k, 0, giant.bowlPos.z + place.fz * k); z.r = giant.bowlR + 4;
      } else { const f = face(); z.pos.set(f.x, 0, f.z); z.r = f.r; } // 얼굴 바로 앞(가운데 고정, 커질수록 넓어짐)
    },
    snackTarget() {
      const a = (Math.random() - 0.5) * (giant.bowlMode ? giant.bowlR * 0.8 : 0.6 * size); // 옆으로
      const b = (Math.random() - 0.5) * (giant.bowlMode ? giant.bowlR * 0.8 : 0.4 * size); // 앞뒤로
      return mouth().add(new THREE.Vector3(place.fz * a + place.fx * b, 0, -place.fx * a + place.fz * b));
    },
    fed(m) { eatTimer = 1.5; voice?.fed(m); },
    gulp(force, strong) { if (strong || (Math.abs(gS) < 0.008 && Math.abs(gV) < 0.05)) gV += force; },
    stopEat() { eatTimer = 0; },
    play(a, fade) { if (cat.available.includes(a)) { cat.play(a, fade); idleTimer = Math.max(idleTimer, 3); } },
    current: () => cat.current(),
    look(p, engaged = false) { if (p) lookAt.copy(p); lookOn = p ? (engaged ? 2 : 1) : 0; },
    squint(v) { cat.setShape('eyes_closed', v); },
    // 왕냥 모델(약 2MB)은 왕냥 한 단계 전(통통냥)부터 뒤에서 받는다: 폰 데이터를 아끼고, 진화는 다 오기 전엔 미룸
    askKing() {
      if (!mine || kingAsked || curModel !== 'adult') return;
      kingAsked = true;
      loadCat('king')
        .then((c) => { c.root.rotation.y = place.yaw; kingCat = c; addCoat(c, true); })
        .catch((e) => { console.warn('왕냥 모델 불러오기 실패', e); setTimeout(() => { kingAsked = false; }, 15000); });
    },
    update(dt, f) {
      size += (f.target - size) * Math.min(1, dt * 1.5);
      // 왕냥 단계가 되면(한번 올라간 단계는 안 내려감) 진화 연출로 모델 교체. 왕냥 모델이 아직 안 왔으면 올 때까지 기다림
      const want = lookOfSize(size, f.stage);
      if (evo && kingCat && !evo.active && curModel === 'adult' && want.model === 'king') {
        const L = CAT_LEN * size;
        o.toast?.('냥님이 왕냥으로 자랐다!');
        evo.start(cat, kingCat, new THREE.Vector3(center.x, seatY + L * 0.3, center.z), L * 0.6, (now) => {
          cat = now as CatLod; curModel = 'king'; // 지금 동작·크기·따라보기는 그대로 이어짐(따라보기는 아래에서 매 프레임 지정)
          if (!isAllowed('king', cat.current())) cat.play('idle', 0);
        });
      }
      const mul = evo ? evo.update(dt) : 1; // 연출 중 크기 배율(아니면 1)
      if (curModel === 'adult') { cat.setShape('thin', want.thin); cat.setShape('chubby', want.chubby); cat.setShape('fluffy', want.fluffy); }
      cat.setScale(size * Math.max(mul, 0.001));
      if (gS !== 0 || gV !== 0) { // 꿀꺽 스프링: 옆으로 가장 많이, 위·앞뒤로 조금 부풂
        const G = TRIBUTE_FX, h = Math.min(dt, 0.05) / 2;
        for (let i = 0; i < 2; i++) { gV += (-G.gulpK * gS - G.gulpC * gV) * h; gS += gV * h; }
        if (gS > G.gulpMax) { gS = G.gulpMax; gV = Math.min(gV, 0); }
        if (Math.abs(gS) < 1e-4 && Math.abs(gV) < 1e-3) gS = gV = 0;
        cat.root.scale.x *= 1 + gS; cat.root.scale.y *= 1 + gS * 0.6; cat.root.scale.z *= 1 + gS * 0.35;
      }
      place3(); // 몸 가운데(앞발 고정, 뒤로 자람)·입 자리·모델 자리
      if (decor) { topY = fitCushion(decor, center, place, size); updateFlags(decor.flags, CAT_LEN * size, center); } // 방석은 몸을 따라, 깃발은 몸에 닿으면 비킴
      giant.update(size, dt, performance.now() / 1000, cat.current(), { head, fx: place.fx, fz: place.fz });
      if (giant.wantEat(dt) && eatTimer <= 0 && !f.skyBreaking) eatTimer = RULES.giant.eatSec; // 거대: 가끔 고개 숙여 그릇 먹기
      eatTimer -= dt; idleTimer -= dt;
      const cur = cat.current(), dMe = Math.hypot(f.me.x - center.x, f.me.z - center.z);
      if (fixed) { // 꼬리 뺏기 가운데 고양이: 동작·시선은 지휘자(lab/tail/tailCat.ts)가 정함
        cat.setLookTarget(lookOn ? lookAt : null, lookOn === 2);
      } else {
        if (o.eatTest && giant.bowlMode && !f.skyBreaking && eatTimer < 1) eatTimer = 5; // ?eat=1: 시험용 계속 먹기
        if (eatTimer > 0) { if (cur !== 'eat') cat.play('eat'); }
        else if (cur === 'eat') cat.play('idle');
        else if (idleTimer <= 0) {
          const pool: CatAction[] = allowedActions(curModel, ['groom', 'shake_off', 'yawn', 'paw_tap', 'stretch', 'idle_sit', 'kneading']); // 왕냥은 금지 동작 뺌
          const a = pool[Math.floor(Math.random() * pool.length)];
          if (cat.available.includes(a)) { cat.play(a); voice?.action(a); }
          if (a === 'shake_off' && o.dropFur) { const drop = o.dropFur; setTimeout(() => drop(3 + Math.floor(Math.random() * 3)), 600); } // 온라인은 서버가 정한 털만
          idleTimer = 5 + Math.random() * 6;
        }
        if (giant.bowlMode && eatTimer > 0) cat.setLookTarget(giant.bowlPos.clone().setY(giant.bowlPos.y + 0.3), true); // 그릇 쪽으로 고개
        else cat.setLookTarget(f.me.clone().setY(f.me.y + f.minerH), dMe < 12 + size * 2);
      }
      // 고화질 고양이는 화면에서 클 때만(카메라 거리 대비 몸길이, 켜고 끄는 선을 달리해 깜빡임 방지)
      const catFrac = CAT_LEN * size / Math.max(1, f.camPos.distanceTo(cat.root.position));
      if (o.light) cat.setDetail(fullOn = catFrac > (fullOn ? o.lightFrac?.[1] ?? 0.7 : o.lightFrac?.[0] ?? 0.78)); // 가벼운 쌍: 아주 가까울 때(약 10m 안)만 lod1, 그 밖은 lod2(폰 세로 화면에서 12m 거리 나란히 비교해도 차이가 거의 없음 — 11-17 꼬리 뺏기 3차, 삼각형 약 1만 아낌)
      else cat.setDetail(fullOn = mine && o.full() && catFrac > (fullOn ? 0.1 : 0.14));
      if (mine || seen) cat.update(dt); // 상대 냥님이 화면 밖이면 뼈 동작 계산도 쉼
      voice?.update(dt, Math.max(0, dMe - CAT_LEN * size * 0.5), size, f.stage);
    },
    afterCamera(camera) {
      const L = CAT_LEN * size;
      // 그림자 판은 냥님 몸(과 밥그릇)에 맞춘다(mapShadow.ts)
      shadow?.update(center, L, seatY, giant.bowlMode ? Math.hypot(giant.bowlPos.x - center.x, giant.bowlPos.z - center.z) + giant.bowlR + 2 : 0);
      // 냥님이 화면 밖(그림자 판 밖도)이면 아예 그리지 않는다 (뼈 모델은 자동 판별이 꺼져 있음)
      camera.updateMatrixWorld(); frustum.setFromProjectionMatrix(_pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      sphere.center.copy(center).setY(seatY + L * 0.3); sphere.radius = L * 1.1;
      seen = frustum.intersectsSphere(sphere) || !!evo?.active;
      cat.root.visible = seen;
      if (blob) { // 상대: 몸 아래 타원 그림자(몸 앞뒤로 길게)
        blob.visible = seen && !(o.light && fullOn); // 가벼운 쌍은 가까울 때 진짜 그림자
        blob.position.set(center.x, Math.max(seatY, topY) + 0.04, center.z); blob.rotation.y = place.yaw; // 방석 윗면 위
        blob.scale.set(L * 0.36, 1, L * 0.6);
      }
    },
  };
}
