-- 전국 고양이 시즌 기록 + 내 진행(털실·꾸미기·기록)을 서버에 두는 표(2026-11-18).
-- 이미 있는 표(players·hall_of_fame·daily_top, src/schema.sql)는 건드리지 않는다. 여러 번 돌려도 안전(IF NOT EXISTS).
-- 내 컴퓨터: (server 폴더에서) npx wrangler d1 migrations apply bigcat --local
-- 실제 서버: npx wrangler d1 migrations apply bigcat --remote   (사장님이 배포 직전에)

-- 내 진행 한 줄 = 익명 아이디 하나. data = JSON(server/src/progress.ts Progress: 털실·가진 것·입은 것·누적·오르기 기록·오늘 상한·이번 오르기 판)
-- rev = 고칠 때마다 +1(같은 사람의 요청 두 개가 동시에 와도 서로 덮지 않게 "rev 가 같을 때만 쓰기")
CREATE TABLE IF NOT EXISTS progress (
  id          TEXT PRIMARY KEY,
  rev         INTEGER NOT NULL DEFAULT 0,
  data        TEXT    NOT NULL,
  created_at  INTEGER NOT NULL,
  updated_at  INTEGER NOT NULL
);

-- 지난 전국 고양이 시즌(우주에 닿아 끝난 것). 지금 시즌은 고양이 서버(CatDO) 저장소에 있다
CREATE TABLE IF NOT EXISTS nation_seasons (
  season      INTEGER PRIMARY KEY,
  started_at  INTEGER NOT NULL,
  ended_at    INTEGER NOT NULL,
  total       INTEGER NOT NULL,  -- 끝날 때 쌓인 몫
  adds        INTEGER NOT NULL,  -- 보탠 횟수
  th          TEXT    NOT NULL,  -- 층 문턱 JSON [0, 2층, 3층, 4층, 5층]
  pioneers    TEXT    NOT NULL,  -- 층 → 개척자 별명 JSON {"1":[[앞,뒤],…]}
  created_at  INTEGER NOT NULL
);
