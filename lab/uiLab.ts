import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { createNameTags } from '../src/ui/nameTags';
import { createGuide, type GuideTarget } from '../src/ui/guideArrow';

/**
 * UI 시스템 테스트: 이름표와 가이드 화살표
 */

const KOREAN_NAMES = [
  '민준', '서연', '지훈', '수빈', '예준', '하은', '도윤', '지우',
  '시우', '서현', '하준', '민서', '주원', '지민', '건우', '수아',
  '준서', '윤서', '현우', '채원', '지호', '지아', '승현', '서아',
  '유준', '소율', '은우', '다은', '시윤', '채은', '정우', '예은',
  '승우', '하윤', '준혁', '지안', '태양', '나은', '우진', '연우',
];

interface Character {
  id: string;
  name: string;
  rank: 0 | 1 | 2 | 3;
  mesh: THREE.Mesh;
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  changeTime: number;
}

function init(): void {
  const app = document.getElementById('app')!;
  
  // Scene
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x87ceeb);
  scene.fog = new THREE.Fog(0x87ceeb, 30, 80);
  
  // Camera
  const camera = new THREE.PerspectiveCamera(
    60,
    window.innerWidth / window.innerHeight,
    0.1,
    200
  );
  camera.position.set(15, 12, 15);
  
  // Renderer
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  app.appendChild(renderer.domElement);
  
  // Controls
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.05;
  controls.maxDistance = 50;
  controls.minDistance = 5;
  
  // Lighting
  const ambientLight = new THREE.AmbientLight(0xffffff, 0.6);
  scene.add(ambientLight);
  
  const sunLight = new THREE.DirectionalLight(0xfff5e1, 0.8);
  sunLight.position.set(20, 30, 10);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.width = 2048;
  sunLight.shadow.mapSize.height = 2048;
  sunLight.shadow.camera.left = -40;
  sunLight.shadow.camera.right = 40;
  sunLight.shadow.camera.top = 40;
  sunLight.shadow.camera.bottom = -40;
  scene.add(sunLight);
  
  // Ground
  const groundGeometry = new THREE.PlaneGeometry(100, 100);
  const groundMaterial = new THREE.MeshStandardMaterial({
    color: 0x90c088,
    roughness: 0.8,
  });
  const ground = new THREE.Mesh(groundGeometry, groundMaterial);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);
  
  // Target pillars
  const targets: GuideTarget[] = [
    { id: 'mine', label: '광산', pos: new THREE.Vector3(-15, 0, -10) },
    { id: 'pickaxe', label: '곡괭이 상점', pos: new THREE.Vector3(12, 0, -8) },
    { id: 'treat', label: '간식 가게', pos: new THREE.Vector3(8, 0, 15) },
  ];
  
  const pillarGeometry = new THREE.CylinderGeometry(0.8, 0.8, 4, 8);
  const pillarColors = [0x8b4513, 0x4682b4, 0xff69b4];
  
  targets.forEach((target, i) => {
    const material = new THREE.MeshStandardMaterial({
      color: pillarColors[i],
      roughness: 0.7,
    });
    const pillar = new THREE.Mesh(pillarGeometry, material);
    pillar.position.copy(target.pos);
    pillar.position.y = 2;
    pillar.castShadow = true;
    scene.add(pillar);
  });
  
  // Characters
  const characters: Character[] = [];
  const capsuleGeometry = new THREE.CapsuleGeometry(0.3, 1, 4, 8);
  
  for (let i = 0; i < 40; i++) {
    const material = new THREE.MeshStandardMaterial({
      color: new THREE.Color().setHSL(Math.random(), 0.6, 0.5),
      roughness: 0.7,
    });
    
    const mesh = new THREE.Mesh(capsuleGeometry, material);
    mesh.castShadow = true;
    
    const position = new THREE.Vector3(
      (Math.random() - 0.5) * 30,
      1,
      (Math.random() - 0.5) * 30
    );
    mesh.position.copy(position);
    scene.add(mesh);
    
    // Assign ranks to first 3 characters
    let rank: 0 | 1 | 2 | 3 = 0;
    if (i === 0) rank = 1;
    else if (i === 1) rank = 2;
    else if (i === 2) rank = 3;
    
    const character: Character = {
      id: `char_${i}`,
      name: KOREAN_NAMES[i % KOREAN_NAMES.length],
      rank,
      mesh,
      position: position.clone(),
      velocity: new THREE.Vector3(
        (Math.random() - 0.5) * 2,
        0,
        (Math.random() - 0.5) * 2
      ).normalize().multiplyScalar(1.5),
      changeTime: Math.random() * 5,
    };
    
    characters.push(character);
  }
  
  // UI Systems
  const nameTags = createNameTags(scene);
  const guide = createGuide(app);
  
  nameTags.setVisibleDistance(40);
  
  for (const char of characters) {
    nameTags.add(char.id, char.name, char.rank);
    const headPos = char.position.clone();
    headPos.y += 1.5;
    nameTags.update(char.id, headPos);
  }
  
  guide.setTargets(targets);
  
  // Guide controls
  const buttons = document.querySelectorAll<HTMLButtonElement>('.controls button');
  let activeTarget: string | null = null;
  
  buttons.forEach(button => {
    button.addEventListener('click', () => {
      const target = button.dataset.target!;
      
      buttons.forEach(b => b.classList.remove('active'));
      
      if (target === 'none') {
        activeTarget = null;
        guide.setActive(null);
      } else {
        activeTarget = target;
        guide.setActive(target);
        button.classList.add('active');
      }
    });
  });
  
  // Player position (center)
  const playerPos = new THREE.Vector3(0, 0, 0);
  
  // Animation loop
  let lastTime = 0;
  
  function animate(time: number): void {
    requestAnimationFrame(animate);
    
    const deltaTime = (time - lastTime) / 1000;
    lastTime = time;
    
    // Update characters
    for (const char of characters) {
      char.changeTime -= deltaTime;
      
      if (char.changeTime <= 0) {
        // Change direction
        char.velocity.set(
          (Math.random() - 0.5) * 2,
          0,
          (Math.random() - 0.5) * 2
        ).normalize().multiplyScalar(1.5);
        char.changeTime = 3 + Math.random() * 4;
      }
      
      // Move
      char.position.addScaledVector(char.velocity, deltaTime);
      
      // Bounds
      const bound = 30;
      if (Math.abs(char.position.x) > bound) {
        char.position.x = Math.sign(char.position.x) * bound;
        char.velocity.x *= -1;
      }
      if (Math.abs(char.position.z) > bound) {
        char.position.z = Math.sign(char.position.z) * bound;
        char.velocity.z *= -1;
      }
      
      char.mesh.position.copy(char.position);
      
      // Update name tag
      const headPos = char.position.clone();
      headPos.y += 1.5;
      nameTags.update(char.id, headPos);
    }
    
    // Update UI
    nameTags.updateAll(camera);
    guide.update(camera, playerPos);
    
    controls.update();
    renderer.render(scene, camera);
  }
  
  animate(0);
  
  // Handle resize
  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });
}

init();
