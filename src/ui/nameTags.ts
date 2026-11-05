import * as THREE from 'three';

/**
 * 캐릭터 위에 떠다니는 이름표 시스템
 * 50+ 캐릭터에 대해 저렴하게 렌더링
 */

interface TagData {
  sprite: THREE.Sprite;
  name: string;
  rank: 0 | 1 | 2 | 3;
  worldPos: THREE.Vector3;
}

interface TextureKey {
  name: string;
  rank: 0 | 1 | 2 | 3;
}

export interface NameTags {
  add(id: string, name: string, rank: 0 | 1 | 2 | 3): void;
  setRank(id: string, rank: 0 | 1 | 2 | 3): void;
  remove(id: string): void;
  update(id: string, worldPos: THREE.Vector3): void;
  setVisibleDistance(distance: number): void;
  updateAll(camera: THREE.Camera): void;
  dispose(): void;
}

const RANK_TITLES: Record<0 | 1 | 2 | 3, string> = {
  0: '',
  1: '수석 집사',
  2: '어전 집사',
  3: '총애받는 집사',
};

const RANK_COLORS: Record<0 | 1 | 2 | 3, { bg1: string; bg2: string; text: string }> = {
  0: { bg1: '#ffffff', bg2: '#ffffff', text: '#333333' },
  1: { bg1: '#ffd700', bg2: '#ffed4e', text: '#8b4513' },
  2: { bg1: '#c0c0c0', bg2: '#e8e8e8', text: '#333333' },
  3: { bg1: '#cd7f32', bg2: '#daa06d', text: '#4a2511' },
};

export function createNameTags(scene: THREE.Scene): NameTags {
  const tags = new Map<string, TagData>();
  const textureCache = new Map<string, THREE.CanvasTexture>();
  let visibleDistance = 50;

  function getTextureKey(name: string, rank: 0 | 1 | 2 | 3): string {
    return `${name}_${rank}`;
  }

  function createTexture(name: string, rank: 0 | 1 | 2 | 3): THREE.CanvasTexture {
    const key = getTextureKey(name, rank);
    const cached = textureCache.get(key);
    if (cached) return cached;

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d')!;
    
    // 2x resolution for sharpness
    const scale = 2;
    const fontSize = 14 * scale;
    const titleFontSize = 10 * scale;
    const padding = 8 * scale;
    const radius = 12 * scale;
    
    ctx.font = `${fontSize}px system-ui, 'Malgun Gothic', sans-serif`;
    const nameWidth = ctx.measureText(name).width;
    
    let titleWidth = 0;
    let titleHeight = 0;
    let crownSize = 0;
    
    if (rank > 0) {
      ctx.font = `${titleFontSize}px system-ui, 'Malgun Gothic', sans-serif`;
      titleWidth = ctx.measureText(RANK_TITLES[rank]).width;
      titleHeight = titleFontSize + 4 * scale;
      crownSize = 12 * scale;
    }
    
    const contentWidth = Math.max(nameWidth, titleWidth) + (rank > 0 ? crownSize + 4 * scale : 0);
    canvas.width = contentWidth + padding * 2;
    canvas.height = fontSize + padding * 2 + titleHeight;
    
    const colors = RANK_COLORS[rank];
    
    // Draw rounded pill background
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    
    const x = 0;
    const y = 0;
    const w = canvas.width;
    const h = canvas.height;
    
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + w - radius, y);
    ctx.arcTo(x + w, y, x + w, y + radius, radius);
    ctx.lineTo(x + w, y + h - radius);
    ctx.arcTo(x + w, y + h, x + w - radius, y + h, radius);
    ctx.lineTo(x + radius, y + h);
    ctx.arcTo(x, y + h, x, y + h - radius, radius);
    ctx.lineTo(x, y + radius);
    ctx.arcTo(x, y, x + radius, y, radius);
    ctx.closePath();
    
    // Gradient background for ranked tags
    if (rank > 0) {
      const gradient = ctx.createLinearGradient(0, 0, 0, canvas.height);
      gradient.addColorStop(0, colors.bg1);
      gradient.addColorStop(1, colors.bg2);
      ctx.fillStyle = gradient;
    } else {
      ctx.fillStyle = colors.bg1;
    }
    ctx.fill();
    
    // Draw crown for ranked tags
    if (rank > 0) {
      const crownX = padding + crownSize / 2;
      const crownY = padding + titleHeight / 2;
      drawCrown(ctx, crownX, crownY, crownSize * 0.8, colors.text);
    }
    
    // Draw title
    if (rank > 0) {
      ctx.fillStyle = colors.text;
      ctx.font = `${titleFontSize}px system-ui, 'Malgun Gothic', sans-serif`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      const titleX = padding + (rank > 0 ? crownSize + 4 * scale : 0);
      ctx.fillText(RANK_TITLES[rank], titleX, padding);
    }
    
    // Draw name
    ctx.fillStyle = colors.text;
    ctx.font = `${fontSize}px system-ui, 'Malgun Gothic', sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const textY = padding + titleHeight + fontSize / 2;
    ctx.fillText(name, canvas.width / 2, textY);
    
    const texture = new THREE.CanvasTexture(canvas);
    texture.needsUpdate = true;
    textureCache.set(key, texture);
    
    return texture;
  }

  function drawCrown(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    size: number,
    color: string
  ): void {
    ctx.save();
    ctx.fillStyle = color;
    ctx.translate(x, y);
    
    const w = size;
    const h = size * 0.7;
    
    ctx.beginPath();
    ctx.moveTo(-w / 2, h / 2);
    ctx.lineTo(-w / 3, -h / 4);
    ctx.lineTo(-w / 6, h / 4);
    ctx.lineTo(0, -h / 2);
    ctx.lineTo(w / 6, h / 4);
    ctx.lineTo(w / 3, -h / 4);
    ctx.lineTo(w / 2, h / 2);
    ctx.closePath();
    ctx.fill();
    
    ctx.restore();
  }

  function add(id: string, name: string, rank: 0 | 1 | 2 | 3): void {
    if (tags.has(id)) {
      remove(id);
    }
    
    const texture = createTexture(name, rank);
    const material = new THREE.SpriteMaterial({
      map: texture,
      transparent: true,
      depthTest: false,
    });
    
    const sprite = new THREE.Sprite(material);
    sprite.renderOrder = 1000;
    
    // Scale based on texture aspect ratio
    const aspect = texture.image.width / texture.image.height;
    sprite.scale.set(aspect * 0.5, 0.5, 1);
    
    scene.add(sprite);
    
    tags.set(id, {
      sprite,
      name,
      rank,
      worldPos: new THREE.Vector3(),
    });
  }

  function setRank(id: string, rank: 0 | 1 | 2 | 3): void {
    const tag = tags.get(id);
    if (!tag) return;
    
    if (tag.rank === rank) return;
    
    const worldPos = tag.worldPos.clone();
    remove(id);
    add(id, tag.name, rank);
    update(id, worldPos);
  }

  function remove(id: string): void {
    const tag = tags.get(id);
    if (!tag) return;
    
    scene.remove(tag.sprite);
    tag.sprite.material.dispose();
    tags.delete(id);
    
    cleanupUnusedTextures();
  }

  function update(id: string, worldPos: THREE.Vector3): void {
    const tag = tags.get(id);
    if (!tag) return;
    
    tag.worldPos.copy(worldPos);
  }

  function setVisibleDistance(distance: number): void {
    visibleDistance = distance;
  }

  function updateAll(camera: THREE.Camera): void {
    const cameraWorldPos = new THREE.Vector3();
    camera.getWorldPosition(cameraWorldPos);
    
    for (const tag of tags.values()) {
      const distance = tag.worldPos.distanceTo(cameraWorldPos);
      
      // Fade out by distance
      let opacity = 1;
      const fadeStart = visibleDistance * 0.7;
      if (distance > fadeStart) {
        opacity = Math.max(0, 1 - (distance - fadeStart) / (visibleDistance - fadeStart));
      }
      
      tag.sprite.material.opacity = opacity;
      tag.sprite.visible = opacity > 0.01;
      
      if (tag.sprite.visible) {
        // Position sprite
        tag.sprite.position.copy(tag.worldPos);
        
        // Scale to constant screen size
        const scale = distance * 0.04; // 화면에서 일정한 크기(폰에서 읽히게)
        const img = (tag.sprite.material.map as THREE.Texture).image as HTMLCanvasElement;
        const aspect = img.width / img.height;
        tag.sprite.scale.set(aspect * scale, scale, 1);
      }
    }
  }

  function cleanupUnusedTextures(): void {
    const usedKeys = new Set<string>();
    for (const tag of tags.values()) {
      usedKeys.add(getTextureKey(tag.name, tag.rank));
    }
    
    for (const [key, texture] of textureCache.entries()) {
      if (!usedKeys.has(key)) {
        texture.dispose();
        textureCache.delete(key);
      }
    }
  }

  function dispose(): void {
    for (const tag of tags.values()) {
      scene.remove(tag.sprite);
      tag.sprite.material.dispose();
    }
    tags.clear();
    
    for (const texture of textureCache.values()) {
      texture.dispose();
    }
    textureCache.clear();
  }

  return {
    add,
    setRank,
    remove,
    update,
    setVisibleDistance,
    updateAll,
    dispose,
  };
}
