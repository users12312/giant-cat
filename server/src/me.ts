// 내 진행·전국 고양이 HTTP 입구(index.ts 가 /me*, /nation 을 여기로). 약속은 shared/nationApi.ts.
// 한 요청 = D1 progress 한 줄 읽기 → 계산(progress.ts) → rev 가 같을 때만 쓰기(동시에 온 요청이 서로 덮지 않게, 어긋나면 다시) → 고양이 서버에 전국 몫 더하기.
import type { Env } from './env';
import { catStub } from './env';
import { verifyToken, ipTag } from './auth';
import { RULES } from '../../shared/rules';
import type { Nick } from '../../shared/protocol';
import type { MeReply } from '../../shared/nationApi';
import {
  parseProgress, rateOk, view, doMatch, doFish, doClimb, doBuy, doEquip, doMigrate, grantTop, type Progress, type Out,
} from './progress';

const BODY_MAX = 8192, TRIES = 4;

/** POST /me… 처리. 돌려주는 것: [상태 번호, 몸] */
export async function handleMe(req: Request, path: string, env: Env): Promise<[number, MeReply]> {
  const text = await req.text();
  if (text.length > BODY_MAX) return [413, { ok: false, why: 'big' }];
  let body: Record<string, unknown>;
  try { body = JSON.parse(text) as Record<string, unknown>; } catch { return [400, { ok: false, why: 'json' }]; }
  if (!body || typeof body !== 'object') return [400, { ok: false, why: 'json' }];
  const pid = await verifyToken(typeof body.tk === 'string' ? body.tk : null, env.ID_SECRET);
  if (!pid) return [401, { ok: false, why: 'id' }];
  const kind = path.slice(4) || 'read'; // '/me/match' → 'match'
  if (!['read', 'match', 'fish', 'climb', 'buy', 'equip'].includes(kind)) return [404, { ok: false, why: 'path' }];
  const nick = nickOf(body.nick);

  for (let i = 0; i < TRIES; i++) {
    const row = await env.DB.prepare('SELECT rev, data FROM progress WHERE id = ?').bind(pid).first<{ rev: number; data: string }>();
    const rev = row ? row.rev : -1, p = parseProgress(row ? row.data : null), now = Date.now();
    if (kind !== 'read' && !rateOk(p, now)) return [429, { ok: false, why: 'rate', me: view(p) }];
    let out: Out = { ok: true };
    let changed = kind !== 'read';
    if (kind === 'read') changed = doMigrate(p, body.migrate) || !row;
    else if (kind === 'match') out = doMatch(p, body.m, now);
    else if (kind === 'fish') out = doFish(p, body.kind, now);
    else if (kind === 'buy') out = doBuy(p, body.id);
    else if (kind === 'equip') out = doEquip(p, body.slot, body.id ?? null);
    else if (kind === 'climb') {
      out = doClimb(p, body.run, body.e, now);
      if (out.ok && out.topped) { // 층 꼭대기: 이번 시즌 먼저 N명 안이면 개척자(고양이 서버가 같은 사람은 다시 물어도 true)
        const yes = await catStub(env).nationPioneer(pid, nick, out.topped).catch((e) => { console.error('개척자 묻기 실패', e); return false; });
        if (yes) out.newItems = grantTop(p, out.topped);
      }
    }
    if (changed && !(await save(env, pid, rev, p, now))) continue; // 다른 요청이 먼저 씀 → 다시 읽고 다시 계산
    if (out.nation && out.nation > 0) { // 주소 하루 상한은 고양이 서버가(가짜 신분증 여럿으로 시즌을 억지로 넘기지 못하게). 답에는 실제로 보탠 양
      const tag = await ipTag(req.headers.get('CF-Connecting-IP') ?? '', env.ID_SECRET);
      out.nation = await catStub(env).nationAdd(out.nation, tag).catch((e) => { console.error('전국 몫 더하기 실패', e); return 0; });
    }
    const { topped: _t, ...rest } = out;
    return [out.ok ? 200 : 409, { ...rest, me: view(p) }];
  }
  return [503, { ok: false, why: 'busy' }];
}

/** rev 가 같을 때만 쓰기(없으면 새 줄). 다른 요청이 먼저 썼으면 false */
async function save(env: Env, pid: string, rev: number, p: Progress, now: number): Promise<boolean> {
  const data = JSON.stringify(p);
  const r = rev < 0
    ? await env.DB.prepare('INSERT OR IGNORE INTO progress (id, rev, data, created_at, updated_at) VALUES (?1, 0, ?2, ?3, ?3)').bind(pid, data, now).run()
    : await env.DB.prepare('UPDATE progress SET rev = rev + 1, data = ?1, updated_at = ?2 WHERE id = ?3 AND rev = ?4').bind(data, now, pid, rev).run();
  return (r.meta.changes ?? 0) > 0;
}

/** 별명 "앞-뒤" 번호(정해진 목록 안만). 없으면 [0,0] */
function nickOf(v: unknown): Nick {
  const m = typeof v === 'string' ? /^(\d{1,2})-(\d{1,2})$/.exec(v) : null;
  const a = m ? Number(m[1]) : 0, b = m ? Number(m[2]) : 0, max = RULES.nation.nickMax;
  return a < max && b < max ? [a, b] : [0, 0];
}
