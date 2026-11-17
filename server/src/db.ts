// D1 읽기·쓰기 모음. 표 모양은 schema.sql.
import type { Nick, Wallet } from '../../shared/protocol';

/** 광부 한 명 저장 내용 */
export interface PlayerSave {
  id: string;
  nick: Nick;
  color: number;
  w: Wallet;
  day: string; // fed 가 어느 날 것인지
  fed: number; // 그날 바친 츄르
  total: number; // 평생 바친 츄르
}

interface PlayerRow {
  id: string; nick_a: number; nick_b: number; color: number;
  ore: number; churu: number; fur: number; pick: number;
  today_day: string; today_fed: number; total_fed: number;
}

/** 아이디로 불러오기(없으면 null). 기본 키로 찾아서 1줄만 읽는다 */
export async function loadPlayer(db: D1Database, id: string): Promise<PlayerSave | null> {
  const r = await db
    .prepare('SELECT id, nick_a, nick_b, color, ore, churu, fur, pick, today_day, today_fed, total_fed FROM players WHERE id = ?')
    .bind(id)
    .first<PlayerRow>();
  if (!r) return null;
  return {
    id: r.id, nick: [r.nick_a, r.nick_b], color: r.color,
    w: { ore: r.ore, churu: r.churu, fur: r.fur, pick: Math.max(1, r.pick) },
    day: r.today_day, fed: r.today_fed, total: r.total_fed,
  };
}

function saveStmt(db: D1Database, p: PlayerSave, now: number): D1PreparedStatement {
  return db
    .prepare(
      `INSERT INTO players (id, nick_a, nick_b, color, ore, churu, fur, pick, today_day, today_fed, total_fed, created_at, updated_at)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?12)
       ON CONFLICT(id) DO UPDATE SET
         nick_a = ?2, nick_b = ?3, color = ?4, ore = ?5, churu = ?6, fur = ?7, pick = ?8,
         today_day = ?9, today_fed = ?10, total_fed = ?11, updated_at = ?12`,
    )
    .bind(p.id, p.nick[0], p.nick[1], p.color, p.w.ore, p.w.churu, p.w.fur, p.w.pick, p.day, p.fed, p.total, now);
}

/** 여러 명을 한 번에 저장(한 묶음 = D1 호출 1번). 실패하면 예외 → 부른 쪽이 다음에 다시 시도 */
export async function savePlayers(db: D1Database, list: PlayerSave[]): Promise<void> {
  if (list.length === 0) return;
  const now = Date.now();
  await db.batch(list.map((p) => saveStmt(db, p, now)));
}

/** 하루 기록 한 건 */
export interface DayRecord {
  day: string; pattern: string; nameKo: string;
  maxSize: number; finalSize: number; finalMass: number; stage: number;
  fedTotal: number; feeders: number; peakPlayers: number;
  top: { id: string; nick: Nick; fed: number }[]; // 1등부터
}

/** 명예의 전당 쓰기. 같은 날을 두 번 써도 처음 것만 남는다(INSERT OR IGNORE) → 다시 시도해도 안전 */
export async function writeDay(db: D1Database, r: DayRecord): Promise<void> {
  const now = Date.now();
  const first = r.top[0];
  const stmts: D1PreparedStatement[] = [
    db
      .prepare(
        `INSERT OR IGNORE INTO hall_of_fame
         (day, pattern, name_ko, max_size, final_size, final_mass, stage, fed_total, feeders, peak_players, top_nick_a, top_nick_b, top_fed, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        r.day, r.pattern, r.nameKo, r.maxSize, r.finalSize, r.finalMass, r.stage, r.fedTotal, r.feeders, r.peakPlayers,
        first ? first.nick[0] : null, first ? first.nick[1] : null, first ? first.fed : null, now,
      ),
  ];
  r.top.forEach((t, i) => {
    stmts.push(
      db
        .prepare('INSERT OR IGNORE INTO daily_top (day, rank, player_id, nick_a, nick_b, fed) VALUES (?, ?, ?, ?, ?, ?)')
        .bind(r.day, i + 1, t.id, t.nick[0], t.nick[1], t.fed),
    );
  });
  await db.batch(stmts);
}

/** 최근 며칠 명예의 전당(새 날부터) */
export async function recentDays(db: D1Database, days: number): Promise<Record<string, unknown>[]> {
  const n = Math.min(30, Math.max(1, Math.floor(days)));
  const r = await db
    .prepare(
      'SELECT day, pattern, name_ko, max_size, final_size, stage, fed_total, feeders, peak_players, top_nick_a, top_nick_b, top_fed FROM hall_of_fame ORDER BY day DESC LIMIT ?',
    )
    .bind(n)
    .all<Record<string, unknown>>();
  return r.results;
}

/** 지난 전국 고양이 시즌 한 줄(D1 nation_seasons, migrations/0001). 같은 시즌을 두 번 써도 처음 것만(다시 시도해도 안전) */
export async function writeSeason(db: D1Database, r: import('../../shared/nationApi').SeasonRec): Promise<void> {
  await db
    .prepare(
      `INSERT OR IGNORE INTO nation_seasons (season, started_at, ended_at, total, adds, th, pioneers, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(r.season, r.startedAt, r.endedAt, r.total, r.adds, JSON.stringify(r.th), JSON.stringify(r.pioneers), Date.now())
    .run();
}
