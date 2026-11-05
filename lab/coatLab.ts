// 날짜별 코트(색조·채도·명도)가 셰이더에서 제대로 컴파일·적용되는지 구체 6개로 확인.
import * as THREE from 'three';
import { coatForDay } from '../shared/coat';
import { applyCoat } from '../src/cat/coatShader';

const canvas = document.getElementById('c') as HTMLCanvasElement;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight, false);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x2a2f45);
const camera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.1, 100);
camera.position.set(0, 0, 17);
scene.add(new THREE.HemisphereLight(0xffffff, 0x444466, 1.6));
const sun = new THREE.DirectionalLight(0xffffff, 2); sun.position.set(3, 5, 6); scene.add(sun);

// 주황 줄무늬 비슷한 간단한 텍스처(맵이 있는 경우도 시험)
const cv = document.createElement('canvas'); cv.width = 256; cv.height = 256;
const g = cv.getContext('2d')!; g.fillStyle = '#E9923A'; g.fillRect(0, 0, 256, 256);
g.fillStyle = '#F7E4CF'; for (let i = 0; i < 8; i++) g.fillRect(0, i * 32 + 6, 256, 10);
const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;

const days = ['2026-11-05', '2026-11-06', '2026-11-07', '2026-11-08', '2026-11-09', '2026-11-10'];
console.log(days.map((d) => coatForDay(d).nameKo).join(' | '));
const base = new THREE.MeshStandardMaterial({ map: tex });
days.forEach((d, i) => {
  const m = base.clone();
  applyCoat(m, coatForDay(d));
  const s = new THREE.Mesh(new THREE.SphereGeometry(1.7, 48, 32), m);
  s.position.set((i % 2 - 0.5) * 4.2, (1 - Math.floor(i / 2)) * 4.0, 0);
  scene.add(s);
});
renderer.render(scene, camera);
console.log('coat lab rendered');
