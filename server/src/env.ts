// 서버가 받는 연결(바인딩) 목록. 이름은 wrangler.toml 과 같아야 한다.
import type { RoomDO } from './room';
import type { CatDO } from './cat';

export interface Env {
  /** 방 서버(방마다 하나, 50명) */
  ROOM: DurableObjectNamespace<RoomDO>;
  /** 고양이 서버(전국에 하나) */
  CAT: DurableObjectNamespace<CatDO>;
  /** D1 저장소: 광부 지갑, 명예의 전당 */
  DB: D1Database;
  /** 익명 아이디 서명 열쇠. 코드에 쓰지 않는다 → `wrangler secret put ID_SECRET`, 내 컴퓨터는 server/.dev.vars */
  ID_SECRET: string;
  /** 주소(IP)별 횟수 제한(wrangler.toml 의 ratelimits). 내 컴퓨터에서는 없을 수 있다 */
  RL_ID?: RateLimit; RL_WS?: RateLimit; RL_READ?: RateLimit; RL_ME?: RateLimit;
  /** 접속을 허락할 페이지 주소(쉼표로 여러 개). 비어 있으면 검사 안 함 */
  ALLOWED_ORIGINS?: string;
  /** 시험용(내 컴퓨터 server/.dev.vars 에만): 판 단계·자리 비움 시간을 이 배율로 줄인다. 예 0.1 → 8분 판이 48초. 실제 서버에는 넣지 않는다 */
  ROUND_SCALE?: string;
  /** 전국 고양이 2~5층 문턱(쉼표 4개, 예 "6000,20000,60000,150000"). 없으면 RULES.hub.nation.layers. 시험은 작게(--var NATION_TH:40,80,120,200) */
  NATION_TH?: string;
}

/** 고양이 서버는 이름 'main' 하나. 처음 만들어질 때 아시아 쪽에 두도록 부탁한다 */
export function catStub(env: Env) {
  return env.CAT.get(env.CAT.idFromName('main'), { locationHint: 'apac' });
}

/** 방 서버(이름 = 'r1', 'r2' …) */
export function roomStub(env: Env, room: string) {
  return env.ROOM.get(env.ROOM.idFromName(room), { locationHint: 'apac' });
}
