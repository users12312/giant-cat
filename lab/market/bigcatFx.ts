// 빅캣 20초 — 먼지·소리·화면 글(lab/market/bigcat.ts 가 부름). 숫자 shared/rules/bigCat.ts dust·secs.
//  · 먼지 = 납작하고 부드러운 판(늘 카메라를 봄, 뭉게 모양 그림 한 장) 인스턴싱 1번 그리기 — 천천히 퍼지며 옅어짐(크림 공 먼지는 쓰지 않음, 사장님)
//  · 소리 = 코드 합성(녹음 없음 · 사람 목소리 없음): 낮은 쿵 · 나무 우지끈 · 삐걱 · 우르르 · 우르르 와장창
//  · 화면 글 = 가운데 '빅캣!' · 위쪽 남은 초 + 부순 수 · 번쩍 빛. 시장 위 띠(.mk-top)는 빅캣 동안 숨김(body.bigcat)
import * as THREE from 'three';
import { RULES } from '../../shared/rules';

const D = RULES.bigCat.dust;

/** 뭉게 먼지 한 장(부드러운 원 여럿) */
function puffTex() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 128;
  const g = cv.getContext('2d')!;
  const blob = (x: number, y: number, r: number, a: number) => {
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, `rgba(255,255,255,${a})`); gr.addColorStop(0.55, `rgba(255,255,255,${a * 0.55})`); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  };
  blob(64, 68, 54, 0.75);
  for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2; blob(64 + Math.cos(a) * 24, 66 + Math.sin(a) * 20, 26 + (i % 3) * 6, 0.35); }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function createDust(scene: THREE.Scene) {
  const N = D.max;
  const base = new THREE.PlaneGeometry(1, 1);
  const g = new THREE.InstancedBufferGeometry();
  g.index = base.index; g.setAttribute('position', base.getAttribute('position')); g.setAttribute('uv', base.getAttribute('uv'));
  const P = new Float32Array(N * 3), S = new Float32Array(N), A = new Float32Array(N), R = new Float32Array(N);
  const aP = new THREE.InstancedBufferAttribute(P, 3), aS = new THREE.InstancedBufferAttribute(S, 1), aA = new THREE.InstancedBufferAttribute(A, 1), aR = new THREE.InstancedBufferAttribute(R, 1);
  for (const a of [aP, aS, aA, aR]) a.setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('iPos', aP); g.setAttribute('iSize', aS); g.setAttribute('iAlpha', aA); g.setAttribute('iRot', aR);
  g.instanceCount = 1; // 처음부터 한 장(안 보임)을 그려 셰이더를 미리 만들어 둠(첫 와르르 때 멈칫하지 않게)
  const mat = new THREE.ShaderMaterial({
    uniforms: { map: { value: puffTex() }, color: { value: new THREE.Color(D.color) } },
    vertexShader: `attribute vec3 iPos; attribute float iSize; attribute float iAlpha; attribute float iRot; varying vec2 vUv; varying float vA;
      void main(){ vUv = uv; vA = iAlpha; vec4 mv = modelViewMatrix * vec4(iPos, 1.0); float c = cos(iRot), s = sin(iRot);
        mv.xy += vec2(c * position.x - s * position.y, s * position.x + c * position.y) * iSize; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform sampler2D map; uniform vec3 color; varying vec2 vUv; varying float vA;
      void main(){ float a = texture2D(map, vUv).a * vA; if (a < 0.004) discard; gl_FragColor = vec4(color, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false,
  });
  const mesh = new THREE.Mesh(g, mat);
  mesh.frustumCulled = false; mesh.renderOrder = 5; mesh.name = 'bigcat_dust';
  scene.add(mesh);
  let warm = 0;
  const live: { p: THREE.Vector3; v: THREE.Vector3; t: number; life: number; s0: number; s1: number; r: number; vr: number; a: number }[] = [];
  return {
    /** (at) 둘레에 n 장 · k = 크기 배수 */
    puff(at: THREE.Vector3, n: number, k = 1) {
      for (let i = 0; i < n; i++) {
        if (live.length >= N) live.shift();
        const a = Math.random() * Math.PI * 2, sp = (0.4 + Math.random() * 0.9) * k;
        live.push({
          p: at.clone().add(new THREE.Vector3(Math.cos(a) * 0.4 * k, 0, Math.sin(a) * 0.4 * k)), v: new THREE.Vector3(Math.cos(a) * sp, 0.25 + Math.random() * 0.4, Math.sin(a) * sp),
          t: 0, life: D.life * (0.7 + Math.random() * 0.6), s0: D.size[0] * k * (0.7 + Math.random() * 0.5), s1: D.size[1] * k * (0.7 + Math.random() * 0.6),
          r: Math.random() * 6.3, vr: (Math.random() - 0.5) * 0.8, a: D.alpha * (0.6 + Math.random() * 0.5),
        });
      }
    },
    update(dt: number) {
      let n = 0;
      for (let i = live.length - 1; i >= 0; i--) {
        const d = live[i];
        d.t += dt;
        if (d.t >= d.life) { live.splice(i, 1); continue; }
      }
      for (const d of live) {
        const u = d.t / d.life;
        d.p.addScaledVector(d.v, dt); d.v.multiplyScalar(Math.exp(-2.2 * dt)); d.r += d.vr * dt;
        const s = d.s0 + (d.s1 - d.s0) * (1 - (1 - u) ** 2);
        P[n * 3] = d.p.x; P[n * 3 + 1] = Math.max(d.p.y, s * 0.32); P[n * 3 + 2] = d.p.z; // 바닥에 반 넘게 잘리지 않게
        S[n] = s; R[n] = d.r; A[n] = d.a * Math.min(1, u / 0.12) * (1 - u) ** 1.4;
        n++;
      }
      if (!n) { A[0] = 0; n = 1; } // 늘 한 장(투명)
      mesh.visible = live.length > 0 || ++warm < 4; // 처음 몇 화면은 셰이더 만들기용으로 그리고, 그 뒤로는 먼지가 있을 때만(그리기 호출 아낌)
      g.instanceCount = n;
      for (const a of [aP, aS, aA, aR]) a.needsUpdate = true;
    },
    clear() { live.length = 0; A[0] = 0; aA.needsUpdate = true; g.instanceCount = 1; },
    count: () => live.length,
  };
}

/** 소리(코드 합성): 처음 누르거나 키를 눌러야 남(브라우저 규칙) */
export function createBigSfx() {
  let ctx: AudioContext | null = null, out: GainNode | null = null;
  const unlock = () => {
    if (!ctx) {
      ctx = new AudioContext(); out = ctx.createGain(); out.gain.value = 0.55; out.connect(ctx.createDynamicsCompressor()).connect(ctx.destination);
      setTimeout(() => { for (const [d, sh] of [[1.6, 0.6], [0.25, 2], [0.18, 1.5], [0.5, 1.2], [0.07, 2], [0.06, 2], [0.09, 2], [0.22, 1.6], [0.03, 2], [0.08, 2]]) buf(d, sh); }, 50); // 소리 판을 미리(빅캣 첫 순간 멈칫 줄임)
    }
    if (ctx.state === 'suspended') void ctx.resume();
  };
  addEventListener('pointerdown', unlock); addEventListener('keydown', unlock);
  const nbuf = new Map<number, AudioBuffer>();
  function tone(type: OscillatorType, f0: number, f1: number, dur: number, vol: number, delay = 0) {
    if (!ctx || !out) return;
    const t = ctx.currentTime + delay, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(out); o.start(t); o.stop(t + dur + 0.02);
  }
  /** 잡음 판(길이·모양마다 한 번 만들어 다시 씀) */
  function buf(dur: number, shape: number) {
    const key = Math.round(dur * 100) * 10 + shape;
    let b = nbuf.get(key);
    if (!b && ctx) {
      const n = Math.ceil(ctx.sampleRate * dur); b = ctx.createBuffer(1, n, ctx.sampleRate);
      const d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** shape;
      nbuf.set(key, b);
    }
    return b;
  }
  function noise(dur: number, freq: number, q: number, vol: number, delay = 0, type: BiquadFilterType = 'bandpass', shape = 2) {
    if (!ctx || !out) return;
    const t = ctx.currentTime + delay, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = buf(dur, shape)!; s.playbackRate.value = 0.9 + Math.random() * 0.2; f.type = type; f.frequency.value = freq; f.Q.value = q; g.gain.value = vol;
    s.connect(f).connect(g).connect(out); s.start(t);
  }
  let crashT = 0;
  return {
    unlock,
    /** 커질 때: 낮게 차오르는 우르르 + 땅 울림 */
    rumble(secs: number) {
      if (!ctx || !out) return;
      noise(secs, 90, 0.7, 0.55, 0, 'lowpass', 0.6);
      tone('sine', 34, 52, secs, 0.35); tone('triangle', 58, 40, secs * 0.8, 0.12, 0.2);
      for (let i = 0; i < 5; i++) noise(0.25, 300 + Math.random() * 200, 1, 0.07, 0.2 + i * secs / 6); // 멀리서 덜컹
    },
    /** 발걸음 쿵(무겁게) */
    step(k = 1) { tone('sine', 62, 30, 0.32, 0.32 * k); noise(0.18, 160, 0.8, 0.18 * k, 0, 'lowpass', 1.5); },
    /** 착지 쿵(크게) */
    land() { tone('sine', 55, 24, 0.7, 0.6); noise(0.5, 120, 0.7, 0.5, 0, 'lowpass', 1.2); for (let i = 0; i < 6; i++) noise(0.07, 1200 + Math.random() * 1500, 1.5, 0.07, 0.05 + i * 0.05); },
    /** 와르르: 나무 우지끈(짧은 딱딱) + 낮은 쿵 + 가끔 삐걱 · 진열 쏟아짐(작은 톡톡) */
    crash(power: number, n: number) {
      const now = ctx?.currentTime ?? 0;
      if (!ctx || now - crashT < 0.07) return;
      crashT = now;
      const k = Math.min(1, 0.35 + power / 14);
      for (let i = 0; i < 3; i++) noise(i === 1 ? 0.09 : 0.06, 700 + Math.random() * 1600, 2.2, 0.16 * k, i * 0.03 + Math.random() * 0.02);
      tone('sine', 85, 38, 0.3, 0.26 * k); noise(0.22, 260, 0.9, 0.2 * k, 0.01, 'lowpass', 1.6);
      if (Math.random() < 0.35) { // 삐걱(나무가 휘어 꺾임)
        if (!out) return;
        const t = now + 0.05, o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
        o.type = 'sawtooth'; o.frequency.setValueAtTime(140 + Math.random() * 60, t); o.frequency.exponentialRampToValueAtTime(70, t + 0.35);
        f.type = 'bandpass'; f.frequency.value = 650; f.Q.value = 5;
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.06 * k, t + 0.05); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.38);
        o.connect(f).connect(g).connect(out); o.start(t); o.stop(t + 0.4);
      }
      for (let i = 0; i < Math.min(6, n); i++) noise(0.03, 2400 + Math.random() * 2000, 2, 0.04, 0.08 + Math.random() * 0.35); // 진열 쏟아짐
    },
    /** 조각이 바닥에 떨어짐(작게) */
    thump(v: number) { noise(0.08, 380 + Math.random() * 200, 1, Math.min(0.12, 0.02 * v)); },
  };
}

const CSS = `
body.bigcat .mk-top,body.bigcat .mk-hint,body.bigcat .mk-todo{display:none!important}
.bc-top{position:fixed;left:50%;top:calc(10px + env(safe-area-inset-top));transform:translateX(-50%);z-index:22;display:none;align-items:center;gap:12px;
  background:rgba(40,24,16,.78);border-radius:999px;padding:6px 16px;font:800 14px system-ui,"Malgun Gothic",sans-serif;color:#fff3e0;box-shadow:0 2px 12px rgba(0,0,0,.25);pointer-events:none}
.bc-top.on{display:flex}.bc-top b{font:900 26px system-ui,sans-serif;color:#ffc94a;min-width:34px;text-align:center;font-variant-numeric:tabular-nums}
.bc-top b.low{color:#ff7a5c;animation:bc-beat .5s infinite}.bc-top em{font-style:normal;color:#ffd9a8;font-variant-numeric:tabular-nums}
@keyframes bc-beat{50%{transform:scale(1.18)}}
.bc-big{position:fixed;left:50%;top:34%;transform:translate(-50%,-50%);z-index:23;font:900 64px system-ui,"Malgun Gothic",sans-serif;color:#ffc94a;-webkit-text-stroke:8px #4a2a14;paint-order:stroke fill;pointer-events:none;opacity:0;letter-spacing:.04em}
.bc-big.on{animation:bc-pop 1.6s ease-out}
@keyframes bc-pop{0%{opacity:0;transform:translate(-50%,-50%) scale(.4)}14%{opacity:1;transform:translate(-50%,-50%) scale(1.25)}28%{transform:translate(-50%,-50%) scale(1)}78%{opacity:1}100%{opacity:0;transform:translate(-50%,-62%) scale(1)}}
.bc-flash{position:fixed;inset:0;z-index:20;pointer-events:none;background:radial-gradient(circle at 50% 55%,rgba(255,244,214,.95),rgba(255,214,150,.55) 60%,rgba(255,200,120,.25));opacity:0}
.bc-flash.on{animation:bc-flash var(--fl,.55s) ease-out}
@keyframes bc-flash{0%{opacity:0}18%{opacity:1}100%{opacity:0}}
.bc-go{position:fixed;left:50%;top:calc(58px + env(safe-area-inset-top));transform:translateX(-50%);z-index:22;background:#ffc94a;color:#4a2a14;border-radius:999px;padding:5px 14px;font:800 14px system-ui,"Malgun Gothic",sans-serif;display:none;pointer-events:none}
.bc-go.on{display:block;animation:bc-beat .8s infinite}
body.clean .bc-top,body.clean .bc-go{display:none}
`;

/** 화면 글: 남은 초 · 부순 수 · '빅캣!' · 번쩍 · 끝 안내 */
export function createBigHud() {
  const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
  const top = document.createElement('div'); top.className = 'bc-top';
  top.innerHTML = '<span>빅캣</span><b>20</b><span>와장창 <em>0</em></span>';
  const big = document.createElement('div'); big.className = 'bc-big'; big.textContent = '빅캣!';
  const flash = document.createElement('div'); flash.className = 'bc-flash';
  const go = document.createElement('div'); go.className = 'bc-go'; go.textContent = '천창으로 뛰어올라요!';
  document.body.append(top, big, flash, go);
  const secs = top.querySelector('b') as HTMLElement, cnt = top.querySelector('em') as HTMLElement;
  let lastS = -1, lastN = -1;
  return {
    start(flashSecs: number) {
      document.body.classList.add('bigcat');
      flash.style.setProperty('--fl', flashSecs + 's');
      for (const e of [flash, big]) { e.classList.remove('on'); void e.offsetWidth; e.classList.add('on'); }
    },
    show(on: boolean) { top.classList.toggle('on', on); },
    set(left: number, n: number) {
      const s = Math.ceil(Math.max(0, left));
      if (s !== lastS) { lastS = s; secs.textContent = String(s); secs.classList.toggle('low', s <= 5); }
      if (n !== lastN) { lastN = n; cnt.textContent = String(n); }
    },
    go(on: boolean) { go.classList.toggle('on', on); },
    stop() { top.classList.remove('on'); go.classList.remove('on'); document.body.classList.remove('bigcat'); },
    state: () => ({ top: top.classList.contains('on'), secs: secs.textContent, n: cnt.textContent, go: go.classList.contains('on') }),
  };
}
