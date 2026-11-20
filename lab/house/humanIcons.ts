// 집사 머리 위 작은 말풍선(얼굴이 없으니 감정은 몸짓 + 이 표시로): ? 들음 · ! 봄 · 💢 짜증 · … 포기 · ♪ 한가함 · ♥ 쓰다듬기 · z 지쳐 누움 · !! 깜짝(깨진 것)
// 글자 대사는 없다. 그림은 캔버스에 직접 그림(기기마다 이모지 글꼴이 달라 모양이 바뀌지 않게). 나타날 때 통! 하고 커졌다 자리 잡음.
import * as THREE from 'three';

export type IconKind = 'hear' | 'see' | 'angry' | 'giveup' | 'calm' | 'heart' | 'sleep' | 'shock';

const INK = '#3b322b', PAPER = '#fffaf2';
const cache = new Map<IconKind, THREE.Texture>();

function draw(kind: IconKind) {
  const S = 128, cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const g = cv.getContext('2d')!;
  // 말풍선: 둥근 몸 + 아래 꼬리, 부드러운 그림자
  g.save();
  g.shadowColor = 'rgba(40,25,10,0.28)'; g.shadowBlur = 8; g.shadowOffsetY = 3;
  g.fillStyle = kind === 'see' ? '#ffe9a8' : PAPER;
  g.beginPath(); g.arc(64, 56, 42, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.moveTo(52, 90); g.lineTo(64, 116); g.lineTo(76, 90); g.fill();
  g.restore();
  g.lineWidth = 3; g.strokeStyle = 'rgba(59,50,43,0.18)';
  g.beginPath(); g.arc(64, 56, 42, 0, Math.PI * 2); g.stroke();
  g.fillStyle = INK; g.strokeStyle = INK; g.lineCap = 'round'; g.lineJoin = 'round';
  if (kind === 'hear') {
    g.lineWidth = 11;
    g.beginPath(); g.arc(64, 44, 15, Math.PI * 1.1, Math.PI * 0.35); g.quadraticCurveTo(64, 60, 64, 68); g.stroke();
    g.beginPath(); g.arc(64, 84, 6.5, 0, Math.PI * 2); g.fill();
  } else if (kind === 'see') {
    g.fillStyle = '#d9542b';
    g.beginPath(); g.moveTo(57, 26); g.lineTo(71, 26); g.lineTo(68, 70); g.lineTo(60, 70); g.closePath(); g.fill();
    g.beginPath(); g.arc(64, 84, 7, 0, Math.PI * 2); g.fill();
  } else if (kind === 'angry') {
    // 핏줄 표시: 네 귀퉁이에서 가운데로 휜 두 겹 갈고리
    g.strokeStyle = '#d9412b'; g.lineWidth = 8;
    for (let k = 0; k < 4; k++) {
      g.save(); g.translate(64, 56); g.rotate(k * Math.PI / 2 + Math.PI / 4);
      g.beginPath(); g.moveTo(-6, -24); g.quadraticCurveTo(-5, -7, -24, -6); g.stroke();
      g.restore();
    }
  } else if (kind === 'heart') {
    g.fillStyle = '#e0607a';
    g.beginPath(); g.moveTo(64, 82); g.bezierCurveTo(30, 60, 36, 28, 64, 44); g.bezierCurveTo(92, 28, 98, 60, 64, 82); g.fill();
  } else if (kind === 'sleep') {
    g.font = 'bold 34px system-ui, sans-serif'; g.textAlign = 'center';
    g.fillText('z', 50, 74); g.font = 'bold 26px system-ui, sans-serif'; g.fillText('z', 72, 56); g.font = 'bold 18px system-ui, sans-serif'; g.fillText('z', 88, 42);
  } else if (kind === 'shock') {
    g.fillStyle = '#d9542b';
    for (const x of [50, 78]) {
      g.beginPath(); g.moveTo(x - 6, 26); g.lineTo(x + 6, 26); g.lineTo(x + 3, 68); g.lineTo(x - 3, 68); g.closePath(); g.fill();
      g.beginPath(); g.arc(x, 82, 6, 0, Math.PI * 2); g.fill();
    }
  } else if (kind === 'giveup') {
    for (const x of [42, 64, 86]) { g.beginPath(); g.arc(x, 60, 7, 0, Math.PI * 2); g.fill(); }
  } else {
    // 음표 하나
    g.lineWidth = 7;
    g.beginPath(); g.moveTo(72, 28); g.lineTo(72, 72); g.stroke();
    g.beginPath(); g.moveTo(72, 28); g.quadraticCurveTo(88, 34, 90, 48); g.stroke();
    g.beginPath(); g.ellipse(61, 74, 13, 10, -0.4, 0, Math.PI * 2); g.fill();
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** 머리 위 표시 하나(한 번에 하나만). show(kind, 초) · hide() · update(dt, 머리 자리) */
export function createIcons(scene: THREE.Scene) {
  const mat = new THREE.SpriteMaterial({ transparent: true, depthTest: false, depthWrite: false, toneMapped: false });
  const spr = new THREE.Sprite(mat);
  spr.renderOrder = 20;
  spr.visible = false;
  scene.add(spr);
  let kind: IconKind | null = null, life = 0, age = 0, out = 0;
  const SIZE = 0.26;
  return {
    sprite: spr,
    current: () => kind,
    show(k: IconKind, secs = 1.6) {
      if (!cache.has(k)) cache.set(k, draw(k));
      if (kind !== k) age = 0;
      kind = k; life = secs; out = 0;
      mat.map = cache.get(k)!; mat.needsUpdate = true;
      spr.visible = true;
    },
    hide() { if (kind) life = Math.min(life, 0.01); },
    update(dt: number, head: THREE.Vector3) {
      if (!kind) return;
      age += dt; life -= dt;
      if (life <= 0) out += dt / 0.18;
      if (out >= 1) { kind = null; spr.visible = false; return; }
      // 통! 커졌다(1.25배) 자리 잡기 → 사라질 때 작아짐. 위아래로 아주 조금 흔들림
      const pop = age < 0.12 ? age / 0.12 * 1.25 : age < 0.26 ? 1.25 - (age - 0.12) / 0.14 * 0.25 : 1;
      const s = SIZE * pop * (1 - Math.min(1, out));
      spr.scale.set(s, s, 1);
      spr.position.set(head.x, head.y + 0.36 + Math.sin(age * 3.2) * 0.012, head.z);
    },
    dispose() { scene.remove(spr); mat.dispose(); },
  };
}
