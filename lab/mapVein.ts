// 반짝 광맥 화면: 광석 위 빛기둥(얇은 원기둥 1개, 더하기 섞기, 위로 갈수록 투명) + 광석 깜빡임 + 알림 한 줄.
// 온라인: 서버가 'vein'(시작 때 한 번)·welcome.vein 으로 알려 준 광석을 보여 주기만 한다(끝은 시각으로 셈). 판이 끝나면 mapLab 이 clear.
// 혼자 모드: 화면을 연 때부터 shared/vein.ts 시간표로 스스로 셈(광석도 같은 식으로 고름). 값·다시 생기는 시간은 mapLab 이 oreGain·oreRespawnSec 로.
// 숫자는 shared/rules.ts vein.
import * as THREE from 'three';
import { pickVeinOre, veinSlot } from '../shared/vein';
import type { Zone } from './mapWorld';
import type { MineArea } from './mapMine';
import type { OreType } from '../src/world/mine/index';

const NAME: Record<OreType, string> = { stone: '돌', copper: '구리', gold: '금', diamond: '다이아' };
const BEAM: Record<OreType, number> = { stone: 0xfff3d6, copper: 0xffb26b, gold: 0xffe27a, diamond: 0x9ff6ff }; // 빛기둥 색(광석 색에 맞춤)
const R = 0.5, H = 9; // 빛기둥 반지름·높이(m). 화면 보고 맞출 값
const FADE_IN = 400, FADE_OUT = 700; // 나타나기·사라지기(ms)

export interface VeinCtx {
  scene: THREE.Scene;
  zones: Zone[];
  area: MineArea;
  toast(s: string): void;
  online: boolean;
  /** 광맥이 바뀜(i = 광석 번호, -1 = 끝남). 혼자 모드 NPC 가 쓴다 */
  onChange?(i: number): void;
}

export interface MapVein {
  /** i 번 광석이 지금 반짝 광맥인가 */
  isOn(i: number): boolean;
  /** 온라인: 서버가 알린 광맥(end = 서버 시각 ms, off = 서버 시계 - 내 시계 ms) */
  set(i: number, end: number, off: number): void;
  /** 온라인: 판이 끝남 · 광맥 없음 */
  clear(): void;
  /** 매 프레임 */
  update(dt: number): void;
}

export function createMapVein(c: VeinCtx): MapVein {
  const zoneOf = new Map<number, Zone>();
  for (const z of c.zones) if (z.ore) zoneOf.set(z.ore.index, z);
  // 광석 번호 → 종류별 인스턴스 칸(ores.ts createOreField 와 같은 순서로 셈)
  const ores = c.area.mine.ores, slot: { type: OreType; i: number }[] = [];
  const cnt: Record<OreType, number> = { stone: 0, copper: 0, gold: 0, diamond: 0 };
  for (const s of c.area.mine.oreSpots) slot.push({ type: s.type, i: cnt[s.type]++ });
  // 깜빡임은 인스턴스 색으로(처음에 모두 흰색 = 원래 색. 첫 그리기 전에 넣어 재질을 한 번만 만든다)
  const col = new THREE.Color(1, 1, 1);
  for (const m of Object.values(ores.meshes)) { for (let k = 0; k < m.count; k++) m.setColorAt(k, col); if (m.instanceColor) m.instanceColor.needsUpdate = true; }
  const tint = (k: number, v: number) => {
    const s = slot[k], m = s && ores.meshes[s.type];
    if (!m) return;
    m.setColorAt(s.i, col.setRGB(v, v, v));
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  };

  // 빛기둥: 옆에서 볼 때 가운데가 진하고 가장자리·위로 갈수록 투명
  const geo = new THREE.CylinderGeometry(R, R, H, 24, 1, true).translate(0, H / 2, 0);
  const mat = new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color() }, uAlpha: { value: 0 } },
    vertexShader: `varying float vY; varying vec3 vN; varying vec3 vV;
      void main(){ vY = uv.y; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform vec3 uColor; uniform float uAlpha; varying float vY; varying vec3 vN; varying vec3 vV;
      void main(){ float f = abs(dot(normalize(vN), normalize(vV))); float a = uAlpha * pow(1.0 - vY, 1.6) * (0.2 + 0.8 * f * f);
        gl_FragColor = vec4(uColor, a);
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false,
  });
  const beam = new THREE.Mesh(geo, mat);
  beam.name = 'vein-beam';
  beam.visible = false;
  beam.renderOrder = 2;
  beam.frustumCulled = false; // 한 개뿐이고 늘 광석 위
  c.scene.add(beam);

  let cur = -1, end = 0, from = 0, t = 0;
  const born = Date.now(); // 혼자 모드 시간표 시작
  const test = Number(new URLSearchParams(location.search).get('vein') ?? -1); // 시험용 ?vein=<광석 번호>: 혼자 모드에서 그 광석이 바로 반짝
  let k = -1, last = -1; // 혼자 모드: 이미 고른 마지막 칸 · 직전 광석(다음엔 다른 것)

  function begin(i: number, endLocal: number) {
    const now = Date.now(), z = zoneOf.get(i);
    if (!z?.ore || endLocal <= now) return;
    if (cur >= 0 && cur !== i) tint(cur, 1);
    const same = cur === i && now < end;
    cur = i; end = endLocal;
    if (same) return; // 같은 광맥을 다시 받음(welcome 등)
    from = now;
    beam.position.set(z.pos.x, c.area.groundY(z.pos.x, z.pos.z) ?? 0, z.pos.z);
    mat.uniforms.uColor.value.set(BEAM[z.ore.type]);
    beam.visible = true;
    c.toast(`반짝 광맥! (${NAME[z.ore.type]})`);
    c.onChange?.(i);
  }

  function finish() {
    if (cur < 0) return;
    tint(cur, 1);
    beam.visible = false;
    cur = -1; end = 0;
    c.onChange?.(-1);
  }

  return {
    isOn: (i) => i === cur && Date.now() < end,
    set(i, endServer, off) { begin(i, endServer - off); },
    clear() { finish(); },
    update(dt) {
      const now = Date.now();
      if (!c.online) { // 혼자 모드: 시간표대로 스스로
        const s = veinSlot(born, now);
        if (s && s.k > k) { k = s.k; if (now < s.end) begin(last = pickVeinOre(last, Math.random), s.end); }
        if (test >= 0 && k < 0) { k = 0; begin(last = test, now + 15000); }
      }
      if (cur < 0) return;
      if (now >= end) { finish(); return; }
      t += dt;
      const env = Math.min(1, (now - from) / FADE_IN) * Math.min(1, (end - now) / FADE_OUT);
      mat.uniforms.uAlpha.value = env * (0.5 + 0.1 * Math.sin(t * 5));
      tint(cur, 1 + 0.8 * env * (0.5 + 0.5 * Math.sin(t * 10))); // 깜빡임: 원래 색 ↔ 밝은 색
    },
  };
}
