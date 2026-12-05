// 결과 카드 [사진 저장]용 화면 잡기: WebGL 그림판은 그린 직후 같은 순간에만 읽을 수 있다(preserveDrawingBuffer 를 켜면 매 프레임 느려지므로 안 켬).
// 그리기 고리(marketBoot)가 render 바로 뒤에 afterRender 를 부르고, 대기 중인 요청이 있으면 그 자리에서 2D 캔버스로 복사해 돌려준다.
let want: ((c: HTMLCanvasElement) => void) | null = null;

/** 다음 화면이 그려진 직후의 게임 화면을 받음(안 그려지면 timeoutMs 뒤 null) */
export function grabFrame(timeoutMs = 1500): Promise<HTMLCanvasElement | null> {
  return new Promise((res) => {
    const t = window.setTimeout(() => { want = null; res(null); }, timeoutMs);
    want = (c) => { clearTimeout(t); res(c); };
  });
}

/** render 바로 뒤에(같은 프레임, 같은 작업 안에서) 부름 */
export function afterRender(src: HTMLCanvasElement) {
  if (!want) return;
  const f = want; want = null;
  const c = document.createElement('canvas'); c.width = src.width; c.height = src.height;
  c.getContext('2d')!.drawImage(src, 0, 0);
  f(c);
}
