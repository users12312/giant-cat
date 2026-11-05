// 명예의 전당 연결: 🏆 단추(src/ui/hall.ts)에 값을 대 준다.
// 온라인이면 서버 /cat(오늘 냥님·오늘의 집사 순위)와 /hall(지난 7일), 혼자 모드면 가짜 예시 값(화면에 '예시' 표시).
// 닉네임은 서버가 번호 2개로 주므로 src/ui/nickWords.ts 로 글자로 바꾼다. 서버 값은 모양을 확인하고 쓴다.
import { createHall, type HallDay, type HallRank, type HallToday, type HallUi, type HallView } from '../src/ui/hall';
import { nickText } from '../src/ui/nickWords';
import { fetchCat, serverBase } from '../src/net/client';
import { coatForDay, gameDayKst } from '../shared/coat';
import { stageOfSize } from '../shared/growth';
import { RULES } from '../shared/rules';
import type { CatView, Nick } from '../shared/protocol';
import { validDay } from './mapCoat';

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

/** 날짜 이름: 이상한 글자면 "오늘" 대신 빈 이름(coatForDay 가 깨지지 않게 모양을 먼저 확인) */
function nameOfDay(day: string): string {
  const d = validDay(day);
  return d ? coatForDay(d).nameKo : '';
}

function todayOf(c: CatView): HallToday {
  return { name: nameOfDay(c.day), size: c.size, stage: c.stage, feeders: c.feeders, fed: c.fedToday };
}

function ranksOf(c: CatView): HallRank[] {
  if (!Array.isArray(c.top)) return [];
  return c.top.slice(0, RULES.hall.topShow).map((t) => ({ nick: nickText(t.nick), fed: t.fed }));
}

/** /hall 한 줄(서버는 DB 칸 이름 그대로 준다). 모양이 틀리면 null */
function dayOf(row: unknown): HallDay | null {
  if (typeof row !== 'object' || row === null) return null;
  const r = row as Record<string, unknown>;
  const day = r.day;
  const size = num(r.final_size) ?? num(r.max_size); // 마지막 크기(없는 옛 서버면 그날 최고 크기)
  const stage = num(r.stage);
  if (typeof day !== 'string' || size === null || stage === null) return null;
  const a = num(r.top_nick_a), b = num(r.top_nick_b);
  return { day, size, stage, top: a !== null && b !== null ? nickText([a, b]) : null };
}

/** 지난 기록. 못 가져오면 null */
async function fetchHall(): Promise<HallDay[] | null> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), RULES.hall.loadTimeoutMs);
  try {
    const r = await fetch(`${serverBase()}/hall`, { signal: ctl.signal });
    if (!r.ok) return null;
    const rows: unknown = await r.json();
    if (!Array.isArray(rows)) return null;
    const out: HallDay[] = [];
    for (const row of rows) { const d = dayOf(row); if (d) out.push(d); }
    return out.slice(0, RULES.hall.pastDays);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

// ── 혼자 모드: 가짜 예시 값
const FAKE_TOP: [Nick, number][] = [
  [[3, 5], 48], [[8, 2], 41], [[1, 9], 37], [[12, 14], 33], [[5, 0], 29],
  [[7, 7], 24], [[10, 3], 20], [[2, 11], 17], [[14, 6], 12], [[9, 16], 9],
];
const FAKE_SIZES = [11.8, 8.4, 12.6, 6.1, 9.7, 14.2, 7.3]; // 어제부터 거꾸로

/** 'YYYY-MM-DD' 에서 며칠 뺀 날짜 */
function minusDays(day: string, n: number): string {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d - n)).toISOString().slice(0, 10);
}

function sample(today: string): HallView {
  const size = 5.3;
  const days: HallDay[] = FAKE_SIZES.slice(0, RULES.hall.pastDays).map((s, i) => ({
    day: minusDays(today, i + 1), size: s, stage: stageOfSize(s), top: nickText(FAKE_TOP[(i * 3) % FAKE_TOP.length][0]),
  }));
  return {
    sample: true,
    today: { name: nameOfDay(today), size, stage: stageOfSize(size), feeders: 37, fed: 412 },
    ranks: FAKE_TOP.slice(0, RULES.hall.topShow).map(([n, fed]) => ({ nick: nickText(n), fed })),
    days,
  };
}

/** ui = 화면 덮개(#ui), anchor = 글자판(#hud), day = 지금 입고 있는 하루 무늬 날짜(예시 값의 오늘 날짜로 씀) */
export function createMapHall(ui: HTMLElement, anchor: HTMLElement, opts: { online: boolean; day: () => string }): HallUi {
  return createHall(ui, anchor, async () => {
    if (!opts.online) return sample(opts.day() || gameDayKst(new Date()));
    const [cat, days] = await Promise.all([fetchCat(RULES.hall.loadTimeoutMs), fetchHall()]);
    return { sample: false, today: cat ? todayOf(cat) : null, ranks: cat ? ranksOf(cat) : null, days };
  });
}
