/**
 * 효과음 테스트 랩
 */

import { createSfx } from '../src/audio/sfx';

const sfx = createSfx();

// UI 요소
const volumeSlider = document.getElementById('volume') as HTMLInputElement;
const volumeDisplay = document.getElementById('volumeDisplay') as HTMLSpanElement;
const muteBtn = document.getElementById('muteBtn') as HTMLButtonElement;

// 볼륨 조절
volumeSlider.addEventListener('input', () => {
  const val = parseInt(volumeSlider.value, 10);
  sfx.setMasterVolume(val / 100);
  volumeDisplay.textContent = `${val}%`;
});

// 음소거 토글
muteBtn.addEventListener('click', () => {
  const muted = sfx.toggleMute();
  if (muted) {
    muteBtn.textContent = '음소거 해제';
    muteBtn.classList.add('active');
  } else {
    muteBtn.textContent = '음소거';
    muteBtn.classList.remove('active');
  }
});

// 초기 음소거 상태 반영
if (sfx.isMuted()) {
  muteBtn.textContent = '음소거 해제';
  muteBtn.classList.add('active');
}

// 모든 버튼에 이벤트 리스너
let purrStop: (() => void) | null = null;

document.querySelectorAll('button[data-sound]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const sound = btn.getAttribute('data-sound');
    
    switch (sound) {
      case 'step-dirt':
        sfx.step('dirt');
        break;
      case 'step-stone':
        sfx.step('stone');
        break;
      case 'step-wood':
        sfx.step('wood');
        break;
      
      case 'pick-stone':
        sfx.pickaxeHit('stone');
        break;
      case 'pick-copper':
        sfx.pickaxeHit('copper');
        break;
      case 'pick-gold':
        sfx.pickaxeHit('gold');
        break;
      case 'pick-diamond':
        sfx.pickaxeHit('diamond');
        break;
      
      case 'break-stone':
        sfx.oreBreak('stone');
        break;
      case 'break-copper':
        sfx.oreBreak('copper');
        break;
      case 'break-gold':
        sfx.oreBreak('gold');
        break;
      case 'break-diamond':
        sfx.oreBreak('diamond');
        break;
      
      case 'coin':
        sfx.coin();
        break;
      case 'throw':
        sfx.throwTreat();
        break;
      case 'eat':
        sfx.catEat();
        break;
      case 'purr':
        if (purrStop) {
          purrStop();
          purrStop = null;
        }
        purrStop = sfx.purr(3);
        setTimeout(() => {
          purrStop = null;
        }, 3000);
        break;
      case 'meow':
        sfx.meow();
        break;
      case 'fur':
        sfx.furPickup();
        break;
      
      case 'upgrade':
        sfx.upgrade();
        break;
      case 'growth1':
        sfx.growth(1);
        break;
      case 'growth2':
        sfx.growth(3);
        break;
      case 'growth3':
        sfx.growth(7);
        break;
      case 'ui':
        sfx.uiTap();
        break;
    }
  });
});

// 첫 인터랙션에서 오디오 컨텍스트 언락
document.body.addEventListener('pointerdown', () => sfx.unlock(), { once: true });
document.body.addEventListener('keydown', () => sfx.unlock(), { once: true });
