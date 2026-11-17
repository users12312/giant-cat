import { NICK_FRONT, NICK_BACK } from '../ui/nickWords';
// 서버 연결(폰 쪽): 신분증(/id) 받아 두기 → /ws 접속 → 끊기면 다시 접속 → 'p'/'q' 로 살아 있음 확인 → 받은 메시지를 종류별 콜백으로.
// 메시지 모양은 shared/protocol.ts. 서버 주소: VITE_SERVER(.env), 없으면 내 컴퓨터 wrangler dev 주소.
// 화면·게임 로직은 모른다. 쓰는 쪽(lab/mapOnline.ts)이 콜백으로 받아서 화면을 고친다.
import { CLOSE, PROTOCOL_VERSION, type CatView, type ClientMsg, type ServerMsg } from '../../shared/protocol';
import { RULES } from '../../shared/rules';

const DEFAULT_SERVER = 'http://127.0.0.1:8787';
export const TOKEN_KEY = 'bigcat.token'; // src/net/progressApi.ts 도 같은 신분증을 씀
const COLOR_KEY = 'bigcat.color';
const RETRY_FIRST_SEC = 1, RETRY_MAX_SEC = 15; // 다시 접속 간격: 1 → 2 → 4 → 8 → 15 → 15 …
const PING_SEC = 20; // 살아 있나 확인 간격(설계서 3장)
const DEAD_SEC = 30; // 이 시간 동안 서버에서 아무것도 못 받으면 끊긴 걸로 보고 다시 접속
const REISSUE_MAX = 2; // 신분증이 틀리다는 답을 받고 새로 받아 바로 다시 접속하는 연속 횟수(그 뒤엔 천천히 재시도)
const PROBE_MS = 5000; // 접속 실패 이유를 물어보는 일반 요청의 제한 시간

/** connecting 접속 중 · online 연결됨 · retry 끊겨서 기다리는 중 · reload 버전이 달라(서버 409) 새로고침 필요(멈춤) · dup 다른 창이 같은 아이디로 들어옴(멈춤) · idle 오래 가만히 있어서 서버가 끊음(멈춤. connect() 로 다시) · stopped 시작 전/직접 닫음 */
export type NetState = 'connecting' | 'online' | 'retry' | 'reload' | 'dup' | 'idle' | 'stopped';

type Kind = ServerMsg['t'];
type Of<K extends Kind> = Extract<ServerMsg, { t: K }>;

export interface NetClient {
  readonly state: NetState;
  /** 안전모 색 번호(처음 한 번 무작위로 정해 폰에 저장) */
  readonly color: number;
  /** 서버 메시지를 종류별로 받는다 */
  on<K extends Kind>(t: K, fn: (m: Of<K>) => void): void;
  /** 연결 상태가 바뀔 때 */
  onState(fn: (s: NetState) => void): void;
  /** 보내기. 연결이 열려 있지 않으면 false(쌓아 두지 않는다) */
  send(m: ClientMsg): boolean;
  connect(): void;
  close(): void;
  /** 저장해 둔 신분증을 버린다(새 사람이 됨). 다음 접속 때 새로 받는다 */
  forgetId(): void;
}

/** 서버 주소(끝의 / 뺌) */
export function serverBase(): string {
  const v = import.meta.env.VITE_SERVER as string | undefined;
  return (v && v.trim() ? v.trim() : DEFAULT_SERVER).replace(/\/+$/, '');
}

const store = {
  get(k: string): string | null { try { return localStorage.getItem(k); } catch { return null; } },
  set(k: string, v: string) { try { localStorage.setItem(k, v); } catch { /* 저장 못 해도 이번 접속은 된다 */ } },
  del(k: string) { try { localStorage.removeItem(k); } catch { /* 지울 수 없으면 그대로 */ } },
};

/** 지금 고양이 상태 한 번 가져오기(처음 화면용). 못 가져오면 null */
export async function fetchCat(timeoutMs = 2000): Promise<CatView | null> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const r = await fetch(`${serverBase()}/cat`, { signal: ctl.signal });
    if (!r.ok) return null;
    const c = (await r.json()) as Partial<CatView> | null;
    return c && typeof c.mass === 'number' && typeof c.size === 'number' && typeof c.stage === 'number' ? (c as CatView) : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** room = 친구 방 이름(예: 'r3'). 없으면 서버가 정해 준다 */
export function createNetClient(opts: { room?: string } = {}): NetClient {
  const base = serverBase();
  const wsBase = base.replace(/^http/, 'ws'); // http → ws, https → wss
  const handlers = new Map<Kind, Array<(m: ServerMsg) => void>>();
  const stateFns: Array<(s: NetState) => void> = [];

  let state: NetState = 'stopped';
  let running = false; // connect() 와 close() 사이
  let ws: WebSocket | null = null;
  let gen = 0; // 접속 시도 번호. 이미 끝난 소켓의 늦은 이벤트는 무시
  let wait = RETRY_FIRST_SEC;
  let retryTimer: ReturnType<typeof setTimeout> | null = null;
  let pingTimer: ReturnType<typeof setInterval> | null = null;
  let lastRecv = 0;
  let reissued = 0; // 연속으로 신분증을 새로 받은 횟수(welcome 을 받으면 0)
  let memToken: string | null = null; // localStorage 를 못 쓰는 환경에서도 이번 방문 동안은 같은 사람

  const savedColor = store.get(COLOR_KEY);
  let color = savedColor === null ? NaN : Number(savedColor);
  if (!Number.isInteger(color) || color < 0 || color >= RULES.net.colors) {
    color = Math.floor(Math.random() * RULES.net.colors);
    store.set(COLOR_KEY, String(color));
  }

  function setState(s: NetState) {
    if (s === state) return;
    state = s;
    for (const fn of stateFns) fn(s);
  }

  const readToken = () => memToken ?? store.get(TOKEN_KEY);

  /** 새 신분증 받기. 실패하면 null */
  async function issueId(): Promise<string | null> {
    try {
      const r = await fetch(`${base}/id`, { method: 'POST' });
      if (!r.ok) return null;
      const j = (await r.json()) as { token?: unknown };
      if (typeof j.token !== 'string' || j.token.length === 0 || j.token.length > 200) return null;
      memToken = j.token;
      store.set(TOKEN_KEY, j.token);
      return j.token;
    } catch {
      return null;
    }
  }

  function stopPing() {
    if (pingTimer !== null) { clearInterval(pingTimer); pingTimer = null; }
  }

  function startPing(sock: WebSocket) {
    stopPing();
    pingTimer = setInterval(() => {
      if (sock !== ws || sock.readyState !== WebSocket.OPEN) return;
      if (Date.now() - lastRecv > DEAD_SEC * 1000) { lost(1006, true); return; } // 서버 소식이 끊김
      try { sock.send('p'); } catch { /* 닫히는 중 */ }
    }, PING_SEC * 1000);
  }

  function retry() {
    if (!running) return;
    setState('retry');
    if (retryTimer !== null) clearTimeout(retryTimer);
    retryTimer = setTimeout(() => { retryTimer = null; void open(); }, wait * 1000);
    wait = Math.min(RETRY_MAX_SEC, wait * 2);
  }

  /** 신분증이 틀렸다 → 버리고 새로 받아 바로 다시 접속(연속 REISSUE_MAX 번까지. 계속 틀리면 서버 문제라 천천히 재시도) */
  function reissue() {
    memToken = null;
    store.del(TOKEN_KEY);
    if (reissued >= REISSUE_MAX) { retry(); return; }
    reissued++;
    void open(); // 신분증이 없으니 open() 이 /id 로 새로 받는다
  }

  /**
   * 웹소켓이 열리기도 전에 거절됐다. 브라우저는 이유(409 버전 다름·401 신분증 틀림)를 알려 주지 않으므로
   * 같은 주소를 일반 요청으로 한 번 보내 상태 번호를 본다(서버가 웹소켓인지 보기 전에 버전·신분증을 먼저 검사함).
   */
  async function diagnose() {
    const my = gen; // lost() 가 올려 둔 번호. 그 사이 close()·새 접속이 있으면 달라짐
    let status: number = 0; // 0 = 답을 못 받음(네트워크 문제 등)
    const tk = readToken();
    if (tk) {
      const ctl = new AbortController();
      const timer = setTimeout(() => ctl.abort(), PROBE_MS);
      try {
        status = (await fetch(`${base}/ws?${wsQuery(tk)}`, { signal: ctl.signal, cache: 'no-store' })).status;
      } catch { /* 답을 못 받음 → 그냥 다시 시도 */ } finally { clearTimeout(timer); }
    }
    if (my !== gen || !running) return;
    if (status === 409) { running = false; setState('reload'); return; } // 새 버전이 있음 → 새로고침 안내(자동 재접속 멈춤)
    if (status === 401) { reissue(); return; } // 신분증이 틀림 → 새로 받기
    retry();
  }

  /** 연결이 끝났다(서버가 닫음·네트워크 끊김·소식 없음). code = 닫힘 번호, opened = 열린 적이 있나 */
  function lost(code: number, opened: boolean) {
    gen++; // 이 소켓의 남은 이벤트는 무시
    stopPing();
    const s = ws; ws = null;
    try { s?.close(); } catch { /* 이미 닫힘 */ }
    if (!running) return;
    if (code === CLOSE.version) { running = false; setState('reload'); return; } // 서버와 버전이 다름 → 새로고침 안내
    if (code === CLOSE.duplicate) { running = false; setState('dup'); return; } // 다른 창이 같은 아이디로 들어옴(다시 들어가면 서로 쫓아냄)
    if (code === CLOSE.idle) { running = false; removeEventListener('online', onBrowserOnline); setState('idle'); return; } // 오래 쉬어서 끊김 → 쓰는 쪽이 화면을 누를 때 connect()
    if (code === CLOSE.auth) { reissue(); return; } // 신분증이 틀림
    if (!opened) { void diagnose(); return; } // 열리기 전에 거절됨 → 이유 확인
    retry(); // 방이 꽉 참(full)·도배(flood)·네트워크 끊김 등은 같은 방식으로 다시
  }

  function dispatch(text: string) {
    let raw: unknown;
    try { raw = JSON.parse(text); } catch { return; }
    if (typeof raw !== 'object' || raw === null || typeof (raw as { t?: unknown }).t !== 'string') return;
    const msg = raw as ServerMsg;
    if (msg.t === 'welcome') { wait = RETRY_FIRST_SEC; reissued = 0; } // 제대로 들어왔으니 기다리는 시간·신분증 새로 받은 횟수를 처음으로
    for (const fn of handlers.get(msg.t) ?? []) {
      try { fn(msg); } catch (e) { console.error('서버 메시지 처리 중 오류', msg.t, e); }
    }
  }

  /** 접속 주소의 물음표 뒤(버전·신분증·색·친구 방) */
  function wsQuery(tk: string): string {
    const q = new URLSearchParams({ v: String(PROTOCOL_VERSION), tk, c: String(color) });
    if (opts.room) q.set('room', opts.room);
    q.set('nick', myNick()); // 정해진 단어 두 개 번호(자유 입력 없음)
    return q.toString();
  }

  async function open() {
    if (!running) return;
    const my = ++gen;
    setState('connecting');
    let tk = readToken();
    if (!tk) {
      tk = await issueId();
      if (my !== gen || !running) return; // 그 사이 close() 나 새 접속이 있었음
      if (!tk) { retry(); return; }
    }
    let sock: WebSocket;
    try { sock = new WebSocket(`${wsBase}/ws?${wsQuery(tk)}`); } catch { retry(); return; }
    ws = sock;
    let opened = false; // 이 소켓이 한 번이라도 열렸나(안 열리고 닫혔으면 거절된 것)
    sock.onopen = () => {
      if (my !== gen) return;
      opened = true;
      lastRecv = Date.now();
      setState('online');
      startPing(sock);
    };
    sock.onmessage = (e: MessageEvent) => {
      if (my !== gen) return;
      lastRecv = Date.now();
      if (typeof e.data !== 'string' || e.data === 'q') return; // 'q' = 'p' 의 자동 답장
      dispatch(e.data);
    };
    sock.onerror = () => { /* 자세한 이유는 브라우저가 알려 주지 않는다. 뒤따르는 close 에서 처리 */ };
    sock.onclose = (e: CloseEvent) => {
      if (my !== gen) return;
      lost(e.code, opened);
    };
  }

  /** 인터넷이 다시 연결되면 기다리지 않고 바로 접속 */
  const onBrowserOnline = () => {
    if (!running || state !== 'retry') return;
    if (retryTimer !== null) { clearTimeout(retryTimer); retryTimer = null; }
    wait = RETRY_FIRST_SEC;
    void open();
  };

  return {
    get state() { return state; },
    get color() { return color; },
    on(t, fn) {
      const list = handlers.get(t) ?? [];
      list.push(fn as unknown as (m: ServerMsg) => void);
      handlers.set(t, list);
    },
    onState(fn) { stateFns.push(fn); },
    send(m) {
      if (!ws || ws.readyState !== WebSocket.OPEN) return false;
      try { ws.send(JSON.stringify(m)); return true; } catch { return false; }
    },
    connect() {
      if (running) return;
      running = true;
      wait = RETRY_FIRST_SEC;
      reissued = 0;
      addEventListener('online', onBrowserOnline);
      void open();
    },
    close() {
      running = false;
      gen++;
      stopPing();
      removeEventListener('online', onBrowserOnline);
      if (retryTimer !== null) { clearTimeout(retryTimer); retryTimer = null; }
      const s = ws; ws = null;
      setState('stopped');
      try { s?.close(1000, 'bye'); } catch { /* 이미 닫힘 */ }
    },
    forgetId() {
      memToken = null;
      store.del(TOKEN_KEY);
    },
  };
}

/** 내 닉네임 번호 "앞-뒤". 처음 한 번 무작위로 정해 저장(저장 안 되면 매번 새로) */
export function myNick(): string {
  try {
    const v = localStorage.getItem('bigcat.nick');
    if (v && /^\d+-\d+$/.test(v)) return v;
  } catch { /* 저장소 막힘 */ }
  const v = `${Math.floor(Math.random() * NICK_FRONT.length)}-${Math.floor(Math.random() * NICK_BACK.length)}`;
  try { localStorage.setItem('bigcat.nick', v); } catch { /* 무시 */ }
  return v;
}
