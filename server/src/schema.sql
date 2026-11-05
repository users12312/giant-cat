-- D1 저장소 표. 처음 한 번: (server 폴더에서) npx wrangler d1 execute bigcat --local --file=src/schema.sql
-- 실제 서버에 올릴 땐 --local 대신 --remote (사장님이 계정 만든 뒤).
-- D1 무료 한도는 "읽은 줄 / 쓴 줄" 수로 센다 → 색인(INDEX)은 꼭 필요한 것만 둔다(색인도 쓸 때마다 줄 수가 는다).

-- 광부 한 명(익명 아이디). 매일 초기화되지 않는 개인 진행.
CREATE TABLE IF NOT EXISTS players (
  id          TEXT PRIMARY KEY,          -- 익명 아이디(서명된 무작위 값)
  nick_a      INTEGER NOT NULL DEFAULT 0, -- 닉네임 앞말 번호
  nick_b      INTEGER NOT NULL DEFAULT 0, -- 닉네임 뒷말 번호
  color       INTEGER NOT NULL DEFAULT 0, -- 안전모 색 번호
  ore         INTEGER NOT NULL DEFAULT 0, -- 광석 값
  churu       INTEGER NOT NULL DEFAULT 0, -- 들고 있는 츄르
  fur         INTEGER NOT NULL DEFAULT 0, -- 주운 털
  pick        INTEGER NOT NULL DEFAULT 1, -- 곡괭이 단계
  today_day   TEXT    NOT NULL DEFAULT '', -- today_fed 가 어느 날 것인지
  today_fed   INTEGER NOT NULL DEFAULT 0, -- 그날 바친 츄르
  total_fed   INTEGER NOT NULL DEFAULT 0, -- 지금까지 바친 츄르(평생)
  created_at  INTEGER NOT NULL,           -- 처음 온 시각(ms)
  updated_at  INTEGER NOT NULL            -- 마지막 저장 시각(ms)
);

-- 명예의 전당: 하루에 한 줄. 새벽 4시 초기화 때 고양이 서버가 쓴다.
CREATE TABLE IF NOT EXISTS hall_of_fame (
  day          TEXT PRIMARY KEY,  -- 'YYYY-MM-DD' (한국 시각 04:00 기준 날짜)
  pattern      TEXT NOT NULL,     -- 그날 무늬(shared/coat.ts)
  name_ko      TEXT NOT NULL,     -- 그날 고양이 이름(무늬 이름)
  max_size     REAL NOT NULL,     -- 그날 최고 몸집(배)
  final_size   REAL NOT NULL,     -- 초기화 직전 몸집
  final_mass   REAL NOT NULL,     -- 초기화 직전 몸무게
  stage        INTEGER NOT NULL,  -- 도달한 단계
  fed_total    INTEGER NOT NULL,  -- 전국에서 바친 츄르 수
  feeders      INTEGER NOT NULL,  -- 조공한 사람 수
  peak_players INTEGER NOT NULL,  -- 가장 많이 동시에 있던 사람 수
  top_nick_a   INTEGER,           -- 1등 집사 닉네임
  top_nick_b   INTEGER,
  top_fed      INTEGER,
  created_at   INTEGER NOT NULL
);

-- 그날의 집사 순위(하루 최대 20줄)
CREATE TABLE IF NOT EXISTS daily_top (
  day        TEXT NOT NULL,
  rank       INTEGER NOT NULL,   -- 1등부터
  player_id  TEXT NOT NULL,
  nick_a     INTEGER NOT NULL,
  nick_b     INTEGER NOT NULL,
  fed        INTEGER NOT NULL,
  PRIMARY KEY (day, rank)
);
