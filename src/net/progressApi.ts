// 내 진행·전국 고양이 HTTP 창구(폰 쪽). 약속 shared/nationApi.ts, 서버 server/src/me.ts.
// 온라인 여부: 빌드 설정 VITE_ONLINE=1(실제), 또는 개발 중 주소 ?online=1(이 탭 동안 기억, ?online=0 이면 끔).
// 신분증은 방 접속(client.ts)과 같은 것(localStorage bigcat.token). 몸은 text/plain JSON(미리 묻기 없이 한 번에).
import { serverBase, TOKEN_KEY, myNick } from './client';
import type { MeReply, NationInfo } from '../../shared/nationApi';

const SS = 'gc-online';
function decideOnline(): boolean {
  if (import.meta.env.VITE_ONLINE === '1') return true;
  try {
    const q = new URLSearchParams(location.search).get('online');
    if (q === '1') sessionStorage.setItem(SS, '1');
    if (q === '0') sessionStorage.removeItem(SS);
    return sessionStorage.getItem(SS) === '1';
  } catch { return false; }
}
/** 서버에 진행을 두는가(아니면 이 브라우저에만 — 예전 그대로) */
export const ONLINE = decideOnline();

let memToken: string | null = null;
const lsGet = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const lsSet = (k: string, v: string | null) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* 이번 접속만 */ } };

/** 신분증(없으면 /id 로 받음). 못 받으면 null */
async function token(): Promise<string | null> {
  const t = memToken ?? lsGet(TOKEN_KEY);
  if (t) return t;
  try {
    const r = await fetch(`${serverBase()}/id`, { method: 'POST' });
    if (!r.ok) return null;
    const j = (await r.json()) as { token?: unknown };
    if (typeof j.token !== 'string' || !j.token || j.token.length > 200) return null;
    memToken = j.token; lsSet(TOKEN_KEY, j.token);
    return j.token;
  } catch { return null; }
}
/** 내 아이디(신분증 앞부분). 아직 없으면 null */
export const myId = () => (memToken ?? lsGet(TOKEN_KEY))?.split('.')[0] ?? null;

/** 서버에 보냄. 답 = { status, j } · 서버에 못 닿음 = null(나중에 다시) */
export async function post(path: string, body: Record<string, unknown>, ms = 7000): Promise<{ status: number; j: MeReply } | null> {
  for (let attempt = 0; attempt < 2; attempt++) {
    const tk = await token();
    if (!tk) return null;
    const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), ms);
    try {
      const r = await fetch(`${serverBase()}${path}`, {
        method: 'POST', signal: ctl.signal, headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
        body: JSON.stringify({ ...body, tk, nick: myNick() }),
      });
      const j = (await r.json().catch(() => ({ ok: false, why: 'json' }))) as MeReply;
      if (r.status === 401 && attempt === 0) { memToken = null; lsSet(TOKEN_KEY, null); continue; } // 신분증이 틀림 → 새로 받아 한 번 더
      if (r.status >= 500 || (r.status === 429 && !j.me)) return null; // 서버 탈·잠시 막힘 → 나중에
      return { status: r.status, j };
    } catch { return null; } finally { clearTimeout(timer); }
  }
  return null;
}

/** 전국 고양이 지금 시즌. 못 가져오면 null */
export async function fetchNation(ms = 5000): Promise<NationInfo | null> {
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), ms);
  try {
    const r = await fetch(`${serverBase()}/nation`, { signal: ctl.signal });
    if (!r.ok) return null;
    const j = (await r.json()) as Partial<NationInfo> | null;
    return j && typeof j.pts === 'number' && Array.isArray(j.th) && j.th.length === 5 && typeof j.season === 'number' ? (j as NationInfo) : null;
  } catch { return null; } finally { clearTimeout(timer); }
}
