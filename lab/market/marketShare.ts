// 결과 카드 [사진 저장]: 위 = 지금 게임 화면 · 아래 = '나랑놀아' 글자 · 등급 · 몸길이 비교 · 도장 n/30 · 주소 → 1080×1350 PNG(Canvas 2D, 새 라이브러리 없음).
// 폰은 공유 창(navigator.share 파일), 안 되면 내려받기. 3D 세상 안엔 글자를 넣지 않고 이 그림에만 넣는다. 숫자 shared/rules/records.ts photo.
import { RECORDS_RULES } from '../../shared/rules/records';
import '../../src/ui/juaFont'; // 사진 글꼴(시장 단독 화면엔 시작 화면이 안 불러서 여기서도)
import { grabFrame } from './marketSnap';

const P = RECORDS_RULES.photo;
const FONT = `'Jua','Malgun Gothic','Apple SD Gothic Neo',sans-serif`;

export interface PhotoInfo { grade: string; kind: string; lens: [string, number][]; stamps: [number, number] }

const fmt = (m: number) => (m < 1 ? `${Math.round(m * 100)} cm` : `${m.toFixed(1)} m`);

function rr(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}

/** PNG 그림 만들기(글꼴을 먼저 불러온 뒤 그림) */
export async function drawPhoto(frame: HTMLCanvasElement | null, o: PhotoInfo): Promise<HTMLCanvasElement> {
  const wait = new Promise((r) => setTimeout(r, P.fontMs)); // 글꼴이 안 와도 fontMs 뒤엔 대체 글꼴로 그림
  try { await Promise.race([Promise.all([document.fonts.load(`140px Jua`, '나랑놀아'), document.fonts.load(`120px Jua`, 'SABC'), document.fonts.load(`44px Jua`, '아기어른도장지붕위의이동장낮잠엔딩cm0123456789/.:lasttrain.kr/play')]), wait]); } catch { /* 글꼴이 없어도 대체 글꼴로 그림 */ }
  const c = document.createElement('canvas'); c.width = P.w; c.height = P.h;
  const g = c.getContext('2d')!;
  const fh = Math.round(P.h * P.frameFrac);
  g.fillStyle = '#fbecd2'; g.fillRect(0, 0, P.w, P.h);
  if (frame && frame.width > 0) { // 화면을 위 칸에 꽉 채워(가운데 기준 잘라) 넣음
    const k = Math.max(P.w / frame.width, fh / frame.height), sw = P.w / k, sh = fh / k;
    g.drawImage(frame, (frame.width - sw) / 2, (frame.height - sh) / 2, sw, sh, 0, 0, P.w, fh);
  } else { g.fillStyle = '#f3d9b0'; g.fillRect(0, 0, P.w, fh); }
  g.fillStyle = '#4a2a14'; g.fillRect(0, fh, P.w, 10); // 칸 나눔 줄
  // 로고 + 엔딩 이름
  g.textBaseline = 'alphabetic'; g.textAlign = 'left';
  g.font = `140px ${FONT}`; g.lineJoin = 'round';
  g.lineWidth = 22; g.strokeStyle = '#5a3417'; g.strokeText('나랑놀아', 64, fh + 180);
  g.fillStyle = '#f08a3c'; g.fillText('나랑놀아', 64, fh + 190); g.fillStyle = '#fff4de'; g.fillText('나랑놀아', 64, fh + 180);
  g.font = `48px ${FONT}`; g.fillStyle = '#c9692a'; g.fillText(RECORDS_RULES.endName[o.kind] ?? '', 70, fh + 250);
  // 등급 동그라미: 등급 색 + 진한 갈색 테두리 + 아래로 두꺼운 그림자(시작 단추처럼) + 흰 굵은 글자
  const cx = P.w - 64 - 105, cy = fh + 118, R = 96;
  g.fillStyle = RECORDS_RULES.edge; g.beginPath(); g.arc(cx, cy + 14, R + 8, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.arc(cx, cy, R + 8, 0, Math.PI * 2); g.fill();
  g.fillStyle = RECORDS_RULES.gradeColor[o.grade] ?? RECORDS_RULES.gradeColor.C; g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2); g.fill();
  g.fillStyle = 'rgba(255,255,255,.22)'; g.beginPath(); g.ellipse(cx - 18, cy - 50, 52, 26, -0.4, 0, Math.PI * 2); g.fill();
  g.font = `130px ${FONT}`; g.textAlign = 'center'; g.lineWidth = 14; g.strokeStyle = RECORDS_RULES.edge; g.strokeText(o.grade, cx, cy + 46);
  g.fillStyle = '#fff'; g.fillText(o.grade, cx, cy + 46);
  // 몸길이 막대
  const top = fh + 300, gap = o.lens.length > 2 ? 90 : 108, most = Math.max(...o.lens.map((l) => l[1])), bx = 64 + 150, bw = P.w - 64 - bx - 190;
  g.textAlign = 'left';
  o.lens.forEach(([a, m], i) => {
    const y = top + i * gap;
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

const late = <T,>(ms: number, v: T) => new Promise<T>((r) => setTimeout(() => r(v), ms));

/** 화면 잡기 → 그림 → PNG(어디서 멈춰도 makeMs 뒤엔 null) */
async function makeBlob(o: PhotoInfo): Promise<Blob | null> {
  const make = (async () => {
    const c = await drawPhoto(await grabFrame(), o);
    return await new Promise<Blob | null>((r) => c.toBlob((b) => r(b), 'image/png'));
  })().catch((e) => { console.warn('[사진 저장]', e); return null; });
  return Promise.race([make, late(P.makeMs, null)]);
}

/** 카드 단추가 부름: 화면 잡기 → 그림 → 공유 또는 내려받기. 어떤 경우에도 끝남(만들기 makeMs · 공유 창 shareMs 상한) */
export async function savePhoto(o: PhotoInfo): Promise<'shared' | 'saved' | 'fail'> {
  const blob = await makeBlob(o);
  if (!blob) return 'fail';
  const file = new File([blob], P.file, { type: 'image/png' });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  const phone = matchMedia('(pointer:coarse)').matches; // PC 크롬도 공유 창이 있지만 파일로 내려받는 쪽이 자연스러움
  if (phone && nav.share && nav.canShare?.({ files: [file] })) {
    try { await Promise.race([nav.share({ files: [file], text: P.shareText }), late(P.shareMs, undefined)]); return 'shared'; } // 공유 창이 답을 안 줘도 shareMs 뒤 단추를 되살림
    catch (e) { if ((e as Error).name === 'AbortError') return 'shared'; /* 닫음 — 그대로 끝 · 다른 오류는 내려받기로 */ }
  }
  const url = URL.createObjectURL(blob), a = document.createElement('a');
  a.href = url; a.download = P.file; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return 'saved';
}
