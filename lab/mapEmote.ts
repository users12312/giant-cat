// 맵 시험장 감정 표현 연결: 감정 단추(emotePicker)·말풍선(emoteBubble)·연타 막기를 한데 묶는다.
// mapLab.ts 는 createMapEmotes 한 번 + 매 프레임 update 한 줄 + NPC 에게 say 를 넘기는 것만 한다. 숫자는 shared/rules.ts emote.
import * as THREE from 'three';
import { RULES } from '../shared/rules';
import type { EmoteId } from '../src/ui/emotes';
import { createEmoteBubbles } from '../src/ui/emoteBubble';
import { createEmotePicker } from '../src/ui/emotePicker';

/**
 * ui = 화면 덮개(#ui), anchor = 오른쪽 아래 행동 단추, meRoot = 내 광부, headH = 광부 키(m)
 * onSend = (온라인 모드) 내가 고른 감정을 서버에 보내는 함수. 내 풍선은 기다리지 않고 바로 띄운다
 */
export function createMapEmotes(scene: THREE.Scene, ui: HTMLElement, anchor: HTMLElement, meRoot: THREE.Object3D, headH: number,
  onSend?: (id: EmoteId) => void) {
  const bubbles = createEmoteBubbles(scene, headH);
  let cd = 0; // 다음 감정까지 남은 시간(초)
  const picker = createEmotePicker(ui, anchor, (id: EmoteId) => {
    if (cd > 0) return false; // 연타 막힘
    cd = RULES.emote.cooldownSec;
    bubbles.show(meRoot, id, true);
    onSend?.(id);
    return true;
  });
  return {
    /** 남(NPC)의 감정을 그 사람 머리 위에 띄운다 */
    say(owner: THREE.Object3D, id: EmoteId) { bubbles.show(owner, id); },
    /** 매 프레임, 카메라 위치를 정한 뒤 렌더 직전에 */
    update(dt: number, camera: THREE.Camera) {
      cd = Math.max(0, cd - dt);
      picker.setCooling(cd > 0);
      bubbles.update(dt, camera);
    },
  };
}
