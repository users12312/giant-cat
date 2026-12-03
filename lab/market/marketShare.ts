// 결과 카드 [사진 저장]: 위 = 지금 게임 화면 · 아래 = '빅캣' 글자 · 등급 · 몸길이 비교 · 도장 n/30 · 주소 → 1080×1350 PNG(Canvas 2D, 새 라이브러리 없음).
// 폰은 공유 창(navigator.share 파일), 안 되면 내려받기. 3D 세상 안엔 글자를 넣지 않고 이 그림에만 넣는다. 숫자 shared/rules/records.ts photo.
import { RECORDS_RULES } from '../../shared/rules/records';
import { grabFrame } from './marketSnap';

const P = RECORDS_RULES.photo;
const FONT = `'Jua','Malgun Gothic','Apple SD Gothic Neo',sans-serif`;
const GRADE_COL: Record<string, [string, string]> = { S: ['#ffd76a', '#f0a92e'], A: ['#ffb37a', '#ec7a3c'], B: ['#8fd0c0', '#4f9f8e'], C: ['#cfc4b8', '#b9ada0'] };

export interface PhotoInfo { grade: string; lens: [string, number][]; stamps: [number, number] }

const fmt = (m: number) => (m < 1 ? `${Math.round(m * 100)} cm` : `${m.toFixed(1)} m`);

function rr(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}

/** PNG 그림 만들기(글꼴을 먼저 불러온 뒤 그림) */
export async function drawPhoto(frame: HTMLCanvasElement | null, o: PhotoInfo): Promise<HTMLCanvasElement> {
  const wait = new Promise((r) => setTimeout(r, 2500)); // 글꼴이 안 와도 2.5초 뒤엔 대체 글꼴로 그림
  try { await Promise.race([Promise.all([document.fonts.load(`80px Jua`, '빅캣ABCS0123456789'), document.fonts.load(`40px Jua`, '아기어른도장')]), wait]); } catch { /* 글꼴이 없어도 대체 글꼴로 그림 */ }
  const c = document.createElement('canvas'); c.width = P.w; c.height = P.h;
  const g = c.getContext('2d')!;
  const fh = Math.round(P.h * P.frameFrac);
  g.fillStyle = '#fbecd2'; g.fillRect(0, 0, P.w, P.h);
  if (frame && frame.width > 0) { // 화면을 위 칸에 꽉 채워(가운데 기준 잘라) 넣음
    const k = Math.max(P.w / frame.width, fh / frame.height), sw = P.w / k, sh = fh / k;
    g.drawImage(frame, (frame.width - sw) / 2, (frame.height - sh) / 2, sw, sh, 0, 0, P.w, fh);
  } else { g.fillStyle = '#f3d9b0'; g.fillRect(0, 0, P.w, fh); }
  g.fillStyle = '#4a2a14'; g.fillRect(0, fh, P.w, 10); // 칸 나눔 줄
  // 로고
  g.textBaseline = 'alphabetic'; g.textAlign = 'left';
  g.font = `150px ${FONT}`; g.lineJoin = 'round';
  g.lineWidth = 22; g.strokeStyle = '#5a3417'; g.strokeText('빅캣', 64, fh + 190);
  g.fillStyle = '#f08a3c'; g.fillText('빅캣', 64, fh + 200); g.fillStyle = '#fff4de'; g.fillText('빅캣', 64, fh + 190);
  // 등급 동그라미
  const [c1, c2] = GRADE_COL[o.grade] ?? GRADE_COL.C, cx = P.w - 64 - 100, cy = fh + 130;
  const gr = g.createLinearGradient(cx - 100, cy - 100, cx + 100, cy + 100); gr.addColorStop(0, c1); gr.addColorStop(1, c2);
  g.fillStyle = 'rgba(74,42,20,.3)'; g.beginPath(); g.arc(cx, cy + 8, 100, 0, Math.PI * 2); g.fill();
  g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, 100, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#fff'; g.font = `120px ${FONT}`; g.textAlign = 'center'; g.fillText(o.grade, cx, cy + 42);
  // 몸길이 막대
  const top = fh + 270, most = Math.max(...o.lens.map((l) => l[1])), bx = 64 + 150, bw = P.w - 64 - bx - 190;
  g.textAlign = 'left';
  o.lens.forEach(([a, m], i) => {
    const y = top + i * 86;
    g.fillStyle = '#5a3417'; g.font = `44px ${FONT}`; g.fillText(a, 64, y + 44);
    g.fillStyle = 'rgba(90,52,23,.12)'; rr(g, bx, y + 8, bw, 46, 23); g.fill();
    g.fillStyle = i === o.lens.length - 1 ? '#f08a3c' : '#c9a36b'; rr(g, bx, y + 8, Math.max(46, bw * m / most), 46, 23); g.fill();
    g.fillStyle = '#4a2a14'; g.textAlign = 'right'; g.fillText(fmt(m), P.w - 64, y + 44); g.textAlign = 'left';
  });
  // 아래: 도장 · 주소
  g.fillStyle = '#5a3417'; g.font = `42px ${FONT}`; g.textAlign = 'left'; g.fillText(`도장 ${o.stamps[0]}/${o.stamps[1]}`, 64, P.h - 52);
  g.textAlign = 'right'; g.fillStyle = '#8b6f55'; g.fillText(P.url, P.w - 64, P.h - 52);
  return c;
}

/** 카드 단추가 부름: 화면 잡기 → 그림 → 공유 또는 내려받기. 끝나면 알림 글(다른 글로 바꿀 것) */
export async function savePhoto(o: PhotoInfo): Promise<'shared' | 'saved' | 'fail'> {
  const frame = await grabFrame();
  const c = await drawPhoto(frame, o);
  const blob: Blob | null = await new Promise((r) => c.toBlob((b) => r(b), 'image/png'));
  if (!blob) return 'fail';
  const file = new File([blob], P.file, { type: 'image/png' });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  const phone = matchMedia('(pointer:coarse)').matches; // PC 크롬도 공유 창이 있지만 파일로 내려받는 쪽이 자연스러움
  if (phone && nav.share && nav.canShare?.({ files: [file] })) {
    try { await nav.share({ files: [file], text: P.shareText }); return 'shared'; }
    catch (e) { if ((e as Error).name === 'AbortError') return 'shared'; /* 닫음 — 그대로 끝 · 다른 오류는 내려받기로 */ }
  }
  const url = URL.createObjectURL(blob), a = document.createElement('a');
  a.href = url; a.download = P.file; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return 'saved';
}
