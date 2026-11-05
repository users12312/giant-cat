// 기기 판단: PC(마우스·키보드) 면 body 에 class 'pc', 폰(터치) 이면 'touch'.
// 처음엔 "마우스가 주 입력(pointer: fine)이고 가로 화면" 이면 PC. 그 뒤 키보드·마우스를 쓰면 PC 로, 화면을 터치하면 폰으로 바뀐다.
// 시험용 ?device=pc / ?device=touch 로 고정할 수 있다(고정하면 바뀌지 않음).
export type DeviceMode = 'pc' | 'touch';

const listeners = new Set<(m: DeviceMode) => void>();
let mode: DeviceMode = 'touch';
let started = false;
let fixed = false; // ?device= 로 고정
let byUser = false; // 사람이 직접 입력해서 정했다 → 화면 크기로 다시 추측하지 않음

function guess(): DeviceMode {
  return matchMedia('(pointer: fine)').matches && innerWidth > innerHeight ? 'pc' : 'touch';
}

function apply(m: DeviceMode) {
  const first = !document.body.classList.contains('pc') && !document.body.classList.contains('touch');
  if (m === mode && !first) return;
  mode = m;
  document.body.classList.toggle('pc', m === 'pc');
  document.body.classList.toggle('touch', m === 'touch');
  listeners.forEach((fn) => fn(m));
}

/** 한 번만 시작한다(여러 번 불러도 됨). 페이지 맨 처음에 부른다 */
export function initDevice(): void {
  if (started) return;
  started = true;
  const forced = new URLSearchParams(location.search).get('device');
  if (forced === 'pc' || forced === 'touch') { fixed = true; apply(forced); return; }
  apply(guess());
  const by = (m: DeviceMode) => { if (!fixed) { byUser = true; apply(m); } };
  // window 앞 단계(capture)에서 듣는다: 단추가 이벤트를 막아도 놓치지 않게
  addEventListener('keydown', () => by('pc'), { capture: true, passive: true });
  addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') by('touch'); else if (e.pointerType === 'mouse') by('pc'); }, { capture: true, passive: true });
  addEventListener('resize', () => { if (!byUser) apply(guess()); });
}

export const deviceMode = (): DeviceMode => mode;
export const isPc = (): boolean => mode === 'pc';
/** 기기 모드가 바뀔 때마다 부른다(처음 정해질 때도 포함) */
export function onDeviceChange(fn: (m: DeviceMode) => void): void { listeners.add(fn); }
