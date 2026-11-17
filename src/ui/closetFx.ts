// 옷장 미리보기 꾸밈(closetPreview.ts 가 씀): 바닥에 붙는 부드러운 그림자 · 둥근 받침 · '새 꾸미기' 반짝 터짐.
// 그리기 수: 그림자 판 1 + 받침 2 + 반짝이 1(점 묶음 하나).
import * as THREE from 'three';

function canvasTex(size: number, draw: (g: CanvasRenderingContext2D, s: number) => void) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  draw(c.getContext('2d')!, size);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** 발밑 부드러운 그림자(가운데 진하고 가장자리로 사라짐) — 그림자 지도보다 넓고 부드러운 '닿은' 느낌 */
export function contactShadow(r = 0.62) {
  const tex = canvasTex(128, (g, s) => {
    const gr = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    gr.addColorStop(0, 'rgba(90,52,24,0.55)'); gr.addColorStop(0.45, 'rgba(90,52,24,0.28)'); gr.addColorStop(1, 'rgba(90,52,24,0)');
    g.fillStyle = gr; g.fillRect(0, 0, s, s);
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(r * 2, r * 2).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
  m.position.y = 0.003; m.renderOrder = 1;
  return m;
}

/** 둥근 받침: 윗면이 살짝 볼록한 크림색 방석 + 금빛 테(옆으로 둥글게) */
export function stand() {
  const g = new THREE.Group();
  const prof: THREE.Vector2[] = [];
  const R = 1.0, H = 0.16, rr = 0.07;
  prof.push(new THREE.Vector2(0, 0.012));
  for (let i = 0; i <= 10; i++) { const x = (i / 10) * (R - rr); prof.push(new THREE.Vector2(x, 0.012 - 0.012 * (x / R) ** 2)); }
  for (let i = 0; i <= 8; i++) { const a = (i / 8) * Math.PI; prof.push(new THREE.Vector2(R - rr + Math.sin(a) * rr, -rr + Math.cos(a) * rr)); }
  prof.push(new THREE.Vector2(R * 0.97, -H)); prof.push(new THREE.Vector2(0, -H));
  const top = new THREE.Mesh(new THREE.LatheGeometry(prof, 56), new THREE.MeshLambertMaterial({ color: 0xf6e6c8 }));
  top.receiveShadow = true; g.add(top);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(R + 0.005, 0.045, 10, 64).rotateX(Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0xffc84a, emissive: 0x6a3a00, emissiveIntensity: 0.15 }));
  rim.position.y = -0.075; g.add(rim);
  return g;
}

const N = 46;
/** 반짝 터짐: 별 모양 점들이 퍼졌다 떨어지며 사라짐 + 가운데 번쩍. burst(자리) 로 시작, update(dt) 매 프레임 */
export function sparkles() {
  const tex = canvasTex(64, (g, s) => {
    const c = s / 2;
    const gr = g.createRadialGradient(c, c, 0, c, c, c);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,240,190,0.9)'); gr.addColorStop(1, 'rgba(255,200,80,0)');
    g.fillStyle = gr; g.beginPath();
    for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4, r = i % 2 ? s * 0.12 : s * 0.5; g.lineTo(c + Math.cos(a) * r, c + Math.sin(a) * r); }
    g.closePath(); g.fill();
  });
  const pos = new Float32Array(N * 3), col = new Float32Array(N * 3), size = new Float32Array(N);
  const vel = Array.from({ length: N }, () => new THREE.Vector3()), life = new Float32Array(N), max = new Float32Array(N);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.setAttribute('size', new THREE.BufferAttribute(size, 1));
  const mat = new THREE.ShaderMaterial({
    uniforms: { uMap: { value: tex }, uScale: { value: 300 } }, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, vertexColors: true,
    vertexShader: `attribute float size; varying vec3 vC; uniform float uScale;
      void main(){ vC = color; vec4 mv = modelViewMatrix * vec4(position,1.0); gl_PointSize = size * uScale / -mv.z; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform sampler2D uMap; varying vec3 vC; void main(){ vec4 t = texture2D(uMap, gl_PointCoord); gl_FragColor = vec4(vC * t.rgb, t.a); }`,
  });
  const pts = new THREE.Points(geo, mat); pts.frustumCulled = false; pts.renderOrder = 10; pts.visible = false;
  const palette = [0xffe27a, 0xffffff, 0xffb3cf, 0xa8e6ff, 0xffd04a].map((h) => new THREE.Color(h));
  let alive = 0;
  return {
    obj: pts,
    /** at = 세계 자리, k = 크기(장면 단위) */
    burst(at: THREE.Vector3, k = 1) {
      for (let i = 0; i < N; i++) {
        const u = Math.random() * 2 - 1, a = Math.random() * Math.PI * 2, s = Math.sqrt(1 - u * u);
        const sp = (0.6 + Math.random() * 1.3) * k;
        vel[i].set(Math.cos(a) * s * sp, u * sp * 0.8 + 0.9 * k, Math.sin(a) * s * sp);
        pos.set([at.x, at.y, at.z], i * 3);
        palette[i % palette.length].toArray(col, i * 3);
        max[i] = life[i] = 0.7 + Math.random() * 0.7;
      }
      alive = 1.5; pts.visible = true; mat.uniforms.uScale.value = 1100 * k * Math.min(2, devicePixelRatio);
    },
    update(dt: number) {
      if (alive <= 0) return;
      alive -= dt;
      for (let i = 0; i < N; i++) {
        if (life[i] <= 0) { size[i] = 0; continue; }
        life[i] -= dt; vel[i].multiplyScalar(Math.exp(-2.6 * dt)); vel[i].y -= 1.6 * dt;
        pos[i * 3] += vel[i].x * dt; pos[i * 3 + 1] += vel[i].y * dt; pos[i * 3 + 2] += vel[i].z * dt;
        const f = Math.max(0, life[i] / max[i]);
        size[i] = 0.12 * Math.sin(f * Math.PI) ** 0.6 * (0.7 + 0.3 * Math.sin(life[i] * 30 + i));
      }
      geo.attributes.position.needsUpdate = true; geo.attributes.size.needsUpdate = true; geo.attributes.color.needsUpdate = true;
      if (alive <= 0) pts.visible = false;
    },
  };
}
