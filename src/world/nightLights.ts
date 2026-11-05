// 밤에 켜지는 빛: 빛나는 전구/창문(한 덩이) + 부드러운 번짐 점(한 번에 그림). 진짜 조명 아님.
import * as THREE from 'three';
import { Builder, mat } from './build';

const VERT = /* glsl */ `
attribute float size; attribute float phase; attribute vec3 color;
uniform float uScale, uTime, uTwinkle; varying vec3 vC;
void main(){
  vC = color;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  float tw = 1.0 - uTwinkle + uTwinkle * (0.5 + 0.5 * sin(uTime * 2.6 + phase));
  gl_PointSize = min(size * tw * uScale / -mv.z, 160.0);
  gl_Position = projectionMatrix * mv;
}`;
const FRAG = /* glsl */ `
uniform float uOpacity; varying vec3 vC;
void main(){
  float d = length(gl_PointCoord - 0.5) * 2.0;
  float a = pow(clamp(1.0 - d, 0.0, 1.0), 2.2);
  gl_FragColor = vec4(vC, a * uOpacity);
}`;

export class GlowPoints {
  private pos: number[] = []; private col: number[] = []; private size: number[] = []; private ph: number[] = [];
  uniforms = { uScale: { value: 400 }, uTime: { value: 0 }, uTwinkle: { value: 0 }, uOpacity: { value: 0 } };
  points!: THREE.Points;
  add(p: THREE.Vector3, size: number, color: number, phase = 0) {
    const c = new THREE.Color(color);
    this.pos.push(p.x, p.y, p.z); this.col.push(c.r, c.g, c.b); this.size.push(size); this.ph.push(phase);
    return this;
  }
  build(twinkle = 0) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('size', new THREE.Float32BufferAttribute(this.size, 1));
    g.setAttribute('phase', new THREE.Float32BufferAttribute(this.ph, 1));
    this.uniforms.uTwinkle.value = twinkle;
    const m = new THREE.ShaderMaterial({
      uniforms: this.uniforms, vertexShader: VERT, fragmentShader: FRAG,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    this.points = new THREE.Points(g, m);
    this.points.frustumCulled = false;
    const v = new THREE.Vector2();
    this.points.onBeforeRender = (r, _s, cam) => {
      this.uniforms.uScale.value = r.getDrawingBufferSize(v).y * 0.5 * (cam as THREE.PerspectiveCamera).projectionMatrix.elements[5];
    };
    return this.points;
  }
}

/** 낮엔 은은, 밤엔 따뜻하게 켜지는 전구·창문 */
export class NightLights {
  bulbs = new Builder();
  glow = new GlowPoints();
  private mesh!: THREE.Mesh;
  private mat = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, side: THREE.DoubleSide });
  private day = new THREE.Color(0xe9e2d0);
  private night = new THREE.Color(0xffcf78);
  /** 월드 좌표에 전구 하나 */
  bulb(p: THREE.Vector3, r: number, glowSize: number) {
    this.bulbs.base.identity();
    this.bulbs.add(new THREE.SphereGeometry(r, 10, 8), 0xffffff, mat([p.x, p.y, p.z]));
    this.glow.add(p, glowSize, 0xffb85a, Math.random() * 6);
  }
  /** 월드 좌표 창문(작은 판) — 행렬을 그대로 받음 */
  window(m: THREE.Matrix4, w: number, h: number, glowSize: number, glowPos: THREE.Vector3) {
    this.bulbs.base.identity();
    this.bulbs.add(new THREE.PlaneGeometry(w, h), 0xffffff, m);
    this.glow.add(glowPos, glowSize, 0xffb85a, Math.random() * 6);
  }
  build(scene: THREE.Scene) {
    this.mesh = this.bulbs.mesh(this.mat);
    scene.add(this.mesh, this.glow.build(0));
  }
  update(night: number, time: number) {
    this.mat.color.copy(this.day).lerp(this.night, night);
    this.glow.uniforms.uOpacity.value = night * 0.9;
    this.glow.uniforms.uTime.value = time;
  }
}
