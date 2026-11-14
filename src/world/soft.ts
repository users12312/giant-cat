// 부드러운 '펠트·점토' 그림체 시험(주소 ?soft=1) + 새 광부(blob) 공용 음영. 기본(soft 없음)은 예전 그대로.
// 셰이더에 세 가지만 얹는다(삼각형·그리기 수 그대로, 화소마다 계산 몇 줄):
//  · 감싸는 빛(wrap): 해가 안 닿는 쪽도 완전히 꺼지지 않아 둥근 물체가 부드럽게 넘어간다
//  · 솜털빛(rim): 가장자리가 살짝 밝아져 펠트·벨벳처럼 보인다(밤엔 mapLook 이 줄임)
//  · 파스텔(pastel): 채도를 조금 빼고 따뜻한 크림빛을 살짝 섞는다(캐릭터와 같은 색 가족)
//  · 결(grain): 아주 옅은 섬유 잡음. 가까울 때만 보이고 멀면 저절로 꺼진다(흔들림 방지)
import * as THREE from 'three';

/** ?soft=1 이면 켬. 노드 시험 도구에서는 늘 꺼짐 */
export const SOFT = typeof location !== 'undefined' && new URLSearchParams(location.search).get('soft') === '1';

/** 모든 부드러운 재질이 함께 쓰는 값: rim = 솜털빛 세기 배율(낮 1, 밤 작게) */
export const softU = { uSoftRim: { value: 1 } };

export interface SoftOpt {
  wrap?: number; // 감싸는 빛 0~1 (0 = 보통 램버트)
  rim?: number; // 솜털빛 세기
  pastel?: number; // 0~1 채도 빼고 크림빛 섞기
  grain?: number; // 결 세기(0 = 없음)
  grainScale?: number; // 결 촘촘함(1m 당 칸 수)
}

const WRAP_FROM = 'float dotNL = saturate( dot( geometryNormal, directLight.direction ) );';
const f = (n: number) => n.toFixed(4);

/** 재질에 부드러운 음영을 얹는다(이미 있는 onBeforeCompile 뒤에 이어서). Lambert·Standard 둘 다 됨 */
export function soften<T extends THREE.Material>(mat: T, o: SoftOpt = {}): T {
  const wrap = o.wrap ?? 0.45, rim = o.rim ?? 0.12, pastel = o.pastel ?? 0.15, grain = o.grain ?? 0, gs = o.grainScale ?? 30;
  const prev = mat.onBeforeCompile.bind(mat);
  const prevKey = mat.customProgramCacheKey.bind(mat);
  mat.onBeforeCompile = (sh, r) => {
    prev(sh, r);
    Object.assign(sh.uniforms, softU);
    const W = f(wrap);
    // 빛 계산 조각을 펼쳐서 dotNL 한 줄만 바꾼다
    for (const c of ['lights_lambert_pars_fragment', 'lights_physical_pars_fragment'] as const) {
      sh.fragmentShader = sh.fragmentShader.replace(`#include <${c}>`,
        THREE.ShaderChunk[c].replace(WRAP_FROM, `float dotNL = saturate( ( dot( geometryNormal, directLight.direction ) + ${W} ) / ${f(1 + wrap)} );`));
    }
    if (grain > 0) {
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vSoftP;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSoftP = position;');
    }
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
uniform float uSoftRim;
${grain > 0 ? `varying vec3 vSoftP;
float sHash(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float sNoise(vec3 x){ vec3 i = floor(x), t = fract(x); t = t * t * (3.0 - 2.0 * t);
  return mix(mix(mix(sHash(i), sHash(i + vec3(1,0,0)), t.x), mix(sHash(i + vec3(0,1,0)), sHash(i + vec3(1,1,0)), t.x), t.y),
             mix(mix(sHash(i + vec3(0,0,1)), sHash(i + vec3(1,0,1)), t.x), mix(sHash(i + vec3(0,1,1)), sHash(i + vec3(1,1,1)), t.x), t.y), t.z); }` : ''}`)
      .replace('#include <emissivemap_fragment>', `{
  vec3 sc = diffuseColor.rgb;
  float sl = dot(sc, vec3(0.299, 0.587, 0.114));
  sc = mix(sc, vec3(sl), ${f(pastel * 0.35)});
  diffuseColor.rgb = sc * ${f(1 - pastel * 0.12)} + vec3(1.0, 0.93, 0.82) * ${f(pastel * 0.11)}; // 어두운 색일수록 크림빛이 더 티 나게 들림
  ${grain > 0 ? `vec3 gp = vSoftP * ${f(gs)};
  float gw = 1.0 - smoothstep(0.35, 0.9, length(fwidth(gp)));
  float gn = sNoise(gp) * 0.6 + sNoise(gp * 2.7 + 3.1) * 0.4;
  diffuseColor.rgb *= 1.0 + (gn - 0.5) * ${f(grain)} * gw;` : ''}
}
#include <emissivemap_fragment>
{
  float fr = 1.0 - saturate(dot(normalize(normal), normalize(vViewPosition)));
  totalEmissiveRadiance += mix(diffuseColor.rgb, vec3(1.0, 0.97, 0.92), 0.35) * (fr * fr * fr * ${f(rim)} * uSoftRim);
}`);
  };
  mat.customProgramCacheKey = () => `${prevKey()}|soft${wrap}/${rim}/${pastel}/${grain}/${gs}`;
  return mat;
}

/** 마을·가게·숲 몸체용 부드러운 재질(꼭짓점 색, 반짝임 없는 램버트 = 폰에서 Standard 보다 가볍다) */
export function softSolid() {
  return soften(new THREE.MeshLambertMaterial({ vertexColors: true }), { wrap: 0.4, rim: 0.1, pastel: 0.18 });
}

/** 부드러운 공(구) 도형의 법선을 덩어리 가운데에서 바깥을 보게 섞는다(나뭇잎 덩어리 여러 개가 한 덩어리처럼 부드럽게 보임).
 *  g 는 이미 놓인 도형(세계/묶음 좌표), c = 덩어리 가운데, k = 섞는 정도(0~1) */
export function blobNormals(g: THREE.BufferGeometry, c: THREE.Vector3, k = 0.65) {
  const p = g.attributes.position, n = g.attributes.normal, v = new THREE.Vector3(), w = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).sub(c).normalize();
    w.fromBufferAttribute(n, i).lerp(v, k).normalize();
    n.setXYZ(i, w.x, w.y, w.z);
  }
  n.needsUpdate = true;
  return g;
}

/** 두 색 사이를 t(0~1)로 섞은 색(hex) */
export function mixHex(a: number, b: number, t: number) {
  return _ca.set(a).lerp(_cb.set(b), Math.min(1, Math.max(0, t))).getHex();
}
const _ca = new THREE.Color(), _cb = new THREE.Color();
