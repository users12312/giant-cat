// 입구(Worker). 폰이 처음 만나는 곳.
//   POST /id   → 익명 신분증 발급(처음 온 폰)
//   GET  /ws   → 신분증 확인 → 고양이 서버에 방 배정 요청 → 그 방 서버로 웹소켓 넘기기
//                꽉 차면 503 {watch:true} → 폰은 "구경 모드"(GET /cat 를 몇 초마다)
//   GET  /cat  → 지금 고양이 상태(2초 보관본. 구경 모드·첫 화면용)
//   GET  /hall → 명예의 전당 최근 7일(60초 보관본)
//   GET  /nation → 전국 고양이 시즌(10초 보관본) · POST /me, /me/match·fish·climb·buy·equip → 내 진행(me.ts, 약속 shared/nationApi.ts)
// 페이지·모델 파일은 여기서 주지 않는다(Cloudflare 정적 파일로 따로, 무료).
import type { Env } from './env';
import { catStub, roomStub } from './env';
import { issueToken, verifyToken, ipGroup } from './auth';
import { recentDays } from './db';
import { PROTOCOL_VERSION } from '../../shared/protocol';
import { RULES } from '../../shared/rules';
import { handleMe } from './me';

export { RoomDO } from './room';
export { CatDO } from './cat';

export default {
  async fetch(req: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(req.url);
    const origin = req.headers.get('Origin');
    if (!originOk(origin, env)) return new Response('허락되지 않은 주소', { status: 403 });
    const cors = corsHeaders(origin, env);
    if (req.method !== 'OPTIONS' && !(await underLimit(req, url.pathname, env))) return new Response('잠시 뒤에 다시', { status: 429, headers: cors });
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });

    try {
      if (url.pathname === '/id' && req.method === 'POST') {
        // TODO(공개 전, 사장님 결정): Cloudflare Turnstile 확인을 여기 붙일 자리(신분증 무한 발급 막기). 키 발급이 필요해서 아직 안 넣음
        //   폰이 보낸 Turnstile 답(token)을 https://challenges.cloudflare.com/turnstile/v0/siteverify 로 확인하고, 실패면 403
        return json(await issueToken(env.ID_SECRET), 200, cors);
      }
      if (url.pathname === '/ws' && req.method === 'GET') return await connect(req, url, env, cors);
      if (url.pathname === '/cat' && req.method === 'GET') {
        return await cached(req, ctx, 2, cors, async () => json(await catStub(env).look(), 200));
      }
      if (url.pathname === '/hall' && req.method === 'GET') {
        return await cached(req, ctx, 60, cors, async () => json(await recentDays(env.DB, 7), 200));
      }
      if (url.pathname === '/nation' && req.method === 'GET') {
        return await cached(req, ctx, RULES.nation.cacheSec, cors, async () => json(await catStub(env).nationLook(), 200));
      }
      if ((url.pathname === '/me' || url.pathname.startsWith('/me/')) && req.method === 'POST') {
        const [st, body] = await handleMe(req, url.pathname, env);
        return json(body, st, cors);
      }
      return new Response('없는 주소', { status: 404, headers: cors });
    } catch (e) {
      console.error('입구 오류', e); // 비밀값은 찍지 않는다
      return new Response('서버 오류', { status: 500, headers: cors });
    }
  },
} satisfies ExportedHandler<Env>;

/**
 * 웹소켓 접속: /ws?v=2&tk=신분증&nick=12-7&c=3&room=r2(친구 방, 없어도 됨)
 * 버전·신분증은 웹소켓인지 보기 전에 먼저 검사한다. 브라우저는 웹소켓 접속이 거절된 이유(409·401)를 알려 주지 않으므로,
 * 폰이 접속에 실패하면 같은 주소를 일반 요청으로 한 번 보내 이유를 확인한다(방 배정은 하지 않고 426 으로 끝남).
 */
async function connect(req: Request, url: URL, env: Env, cors: Record<string, string>): Promise<Response> {
  if (Number(url.searchParams.get('v')) !== PROTOCOL_VERSION) return json({ reload: true }, 409, cors);
  // 메모: 신분증이 접속 주소(?tk=)에 실려 Cloudflare 기록에 남을 수 있다(브라우저 웹소켓은 머리글을 못 붙임). 지금은 그대로 둔다(검수 13번)
  const pid = await verifyToken(url.searchParams.get('tk'), env.ID_SECRET);
  if (!pid) return json({ newId: true }, 401, cors); // 폰은 /id 로 새 신분증을 받고 다시 접속
  if (req.headers.get('Upgrade') !== 'websocket') return new Response('웹소켓으로 접속하세요', { status: 426, headers: cors });

  // 신분증 하나 = 방 하나 · 주소(IP) 하나의 동시 접속 수 제한은 고양이 서버가 센다(cat.ts assign)
  const got = await catStub(env).assign(url.searchParams.get('room'), pid, ipGroup(req.headers.get('CF-Connecting-IP') ?? ''));
  if (got.busy) return json({ busy: true }, 429, cors); // 이 주소의 접속이 너무 많음 → 폰은 조금 뒤 다시 시도
  const room = got.room;
  if (!room) return json({ watch: true }, 503, cors); // 방 개수 상한 → 구경 모드
  if (got.prev) await roomStub(env, got.prev).kick(pid).catch((e) => console.error('옛 방 끊기 실패', e)); // 다른 방에 남은 옛 접속을 끊는다(새 접속이 이김)

  // 폰이 보낸 X-Player 같은 머리글은 덮어쓴다(방 서버는 이 값만 믿는다)
  const headers = new Headers(req.headers);
  headers.set('X-Player', pid);
  headers.set('X-Room', String(room));
  return roomStub(env, String(room)).fetch(new Request(req, { headers }));
}

/**
 * 한 주소(IP)가 너무 자주 부르면 막는다(1분 기준): 신분증 40번, 접속 60번, 내 진행(/me…) rules.nation.rate.ipPerMin, 나머지 120번. 교실처럼 한 주소를 여럿이 쓰는 곳을 생각해 넉넉히.
 * 두 겹: 이 서버 조각이 직접 세는 수(바로 막힘) + Cloudflare 횟수 제한(느슨하지만 여러 조각에 걸쳐 셈. 설정이 없으면 건너뜀).
 */
const LIMITS: Record<string, number> = { '/id': 40, '/ws': 60, '/me': RULES.nation.rate.ipPerMin };
const seen = new Map<string, { n: number; at: number }>();
async function underLimit(req: Request, path: string, env: Env): Promise<boolean> {
  const ip = ipGroup(req.headers.get('CF-Connecting-IP') ?? 'none'); // IPv6 는 /64 묶음(끝자리를 바꿔 피하지 못하게)
  const p = path.startsWith('/me/') ? '/me' : path;
  const kind = p in LIMITS ? p : '*', key = kind + ip, now = Date.now();
  if (seen.size > 5000) for (const [k, v] of seen) if (now - v.at > 60_000) seen.delete(k);
  const c = seen.get(key);
  if (!c || now - c.at > 60_000) seen.set(key, { n: 1, at: now });
  else if (++c.n > (LIMITS[kind] ?? 120)) return false;
  const rl = p === '/id' ? env.RL_ID : p === '/ws' ? env.RL_WS : p === '/me' ? env.RL_ME : env.RL_READ;
  if (!rl) return true;
  try { return (await rl.limit({ key: ip })).success; } catch (e) { console.error('횟수 제한 오류', e); return true; }
}

/** 허락된 페이지에서 온 요청인가. 설정이 비어 있으면(내 컴퓨터 시험) 다 받는다 */
function originOk(origin: string | null, env: Env): boolean {
  const list = allowed(env);
  if (list.length === 0 || !origin) return true; // Origin 이 없는 요청(봇 시험 도구 등)은 신분증 검사로 막는다
  return list.includes(origin);
}

function allowed(env: Env): string[] {
  return (env.ALLOWED_ORIGINS ?? '').split(',').map((s) => s.trim()).filter(Boolean);
}

function corsHeaders(origin: string | null, env: Env): Record<string, string> {
  const list = allowed(env);
  const allow = origin && (list.length === 0 || list.includes(origin)) ? origin : '';
  return allow
    ? { 'Access-Control-Allow-Origin': allow, 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type', Vary: 'Origin' }
    : {};
}

function json(body: unknown, status: number, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', ...headers },
  });
}

/**
 * 짧게 보관(캐시)해서 같은 내용을 여러 사람에게 줄 때 고양이 서버를 덜 부른다.
 * 주의: workers.dev 주소에서는 캐시가 동작하지 않는다(내 도메인에 연결해야 함) → 확인 필요.
 */
async function cached(
  req: Request, ctx: ExecutionContext, sec: number, cors: Record<string, string>, make: () => Promise<Response>,
): Promise<Response> {
  const key = new Request(new URL(req.url).origin + new URL(req.url).pathname, { method: 'GET' });
  const cache = caches.default;
  const hit = await cache.match(key);
  const res = hit ?? (await make());
  if (!hit && res.ok) {
    const toStore = new Response(res.clone().body, res);
    toStore.headers.set('Cache-Control', `public, max-age=${sec}`);
    ctx.waitUntil(cache.put(key, toStore));
  }
  const out = new Response(res.body, res);
  for (const [k, v] of Object.entries(cors)) out.headers.set(k, v);
  return out;
}
