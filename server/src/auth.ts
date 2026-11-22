// 익명 신분증: 처음 온 폰에 무작위 아이디 + 서명을 준다. 폰은 이걸 저장해 두고 접속 때 보낸다.
// 서명 열쇠(ID_SECRET)는 Cloudflare 비밀 설정에만 있다. 열쇠 없이는 남의 아이디를 흉내 낼 수 없다.
// 가입·비밀번호 없음. 폰 저장소를 지우면 새 사람이 된다(곡괭이 등 개인 진행도 사라짐).

const enc = new TextEncoder();
const ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

async function hmacKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
}

function toB64u(buf: ArrayBuffer): string {
  let s = '';
  for (const b of new Uint8Array(buf)) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromB64u(s: string): Uint8Array | null {
  try {
    const t = s.replace(/-/g, '+').replace(/_/g, '/');
    const bin = atob(t + '='.repeat((4 - (t.length % 4)) % 4));
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  } catch {
    return null;
  }
}

function needSecret(secret: string | undefined): string {
  // 짧은 열쇠는 맞히기 쉬워서 거절. 열쇠 값은 절대 화면·기록에 찍지 않는다
  if (!secret || secret.length < 32) throw new Error('ID_SECRET 설정이 없거나 너무 짧음(32자 이상)');
  return secret;
}

/**
 * 주소 묶음(횟수 제한·주소별 상한의 열쇠): IPv4 는 그대로, IPv6 는 앞 64비트(/64).
 * IPv6 는 한 집·한 폰이 /64 를 통째로 받아 끝자리를 마음대로 바꿀 수 있어서, 그대로 세면 주소별 제한을 쉽게 피한다.
 */
export function ipGroup(ip: string): string {
  const s = ip.trim().toLowerCase();
  if (!s.includes(':')) return s;
  if (s.includes('.')) return s.slice(s.lastIndexOf(':') + 1); // ::ffff:1.2.3.4 꼴 → IPv4
  const [head, tail] = s.split('::', 2);
  const h = head ? head.split(':') : [], t = tail ? tail.split(':') : [];
  const parts = s.includes('::') ? [...h, ...Array<string>(Math.max(0, 8 - h.length - t.length)).fill('0'), ...t] : h;
  return parts.slice(0, 4).map((x) => x.replace(/^0+/, '') || '0').join(':') + '::/64';
}

/** 주소를 그대로 저장하지 않으려고 서명 열쇠로 섞은 짧은 꼬리표(열쇠 없이는 되돌릴 수 없음). 고양이 서버 주소별 하루 상한용 */
export async function ipTag(ip: string, secret: string | undefined): Promise<string> {
  const key = await hmacKey(needSecret(secret));
  return toB64u(await crypto.subtle.sign('HMAC', key, enc.encode('ip:' + ipGroup(ip)))).slice(0, 16);
}

/** 새 신분증 발급: { id, token }. token = "아이디.서명" */
export async function issueToken(secret: string | undefined): Promise<{ id: string; token: string }> {
  const key = await hmacKey(needSecret(secret));
  const id = crypto.randomUUID();
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(id));
  return { id, token: `${id}.${toB64u(sig)}` };
}

/** 신분증 확인: 맞으면 아이디, 틀리면 null */
export async function verifyToken(token: string | null, secret: string | undefined): Promise<string | null> {
  if (!token || token.length > 200) return null;
  const dot = token.indexOf('.');
  if (dot < 0) return null;
  const id = token.slice(0, dot);
  const sig = fromB64u(token.slice(dot + 1));
  if (!ID_RE.test(id) || !sig) return null;
  const key = await hmacKey(needSecret(secret));
  // verify 는 비교 시간이 일정해서 한 글자씩 맞혀 보는 공격에 안전하다
  const ok = await crypto.subtle.verify('HMAC', key, sig, enc.encode(id));
  return ok ? id : null;
}
