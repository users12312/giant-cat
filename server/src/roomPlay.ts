// 방의 행동 처리(room.ts 에서 나눔, 0단계): 이동 · 캐기 · 사기 · 곡괭이 · 조공 · 털 줍기 · 옷 · 감정 · 낚시(roomFish.ts).
// 접속·판 시계·저장·팀 섞기는 room.ts(RoomDO 가 이 클래스를 이어받는다). 지갑만 만지는 계산은 roomActs.ts.
// 한 맵 대결(프로토콜 9): 광석은 방에 하나(this.ores). 이동·옷·광석·조공 연출·감정은 방 전체에, 털은 자기 팀에만 알린다.
// 판 중 검사: 판(play)이고 판 끝 시각 전(ctl.live)이며 준비한 사람만 캐고·사고·바치고·줍고·올린다.
// 자유 시간(lobby, ctl.free)에는 누구나 같은 검사(거리·속도·쿨다운·지갑)로 한다. wait·count·result·next 에는 아무도 못 한다.
import { RoomBase } from './roomBase';
import type { Att } from './roomAtt';
import { RoundCtl } from './roomRound';
import { RoomVein } from './roomVein';
import { CatLink } from './roomLink';
import { newOres, type Ore, type TeamState } from './roomTeam';
import { zoneRows, type PosRelay } from './roomPos';
import { RoomFish } from './roomFish';
import { buyChuru, upgradePick, mineHit, pickFur } from './roomActs';
import { moveOk, nearCatFace, nearWardrobe } from './roomCheck';
import { settleOre, type Claimant } from './roomClaim';
import { newStreak } from '../../shared/oreClaim';
import { feverWire } from '../../shared/fever';
import { RULES } from '../../shared/rules';
import { zoneOf } from '../../shared/mapPoints';
import type { TeamId } from '../../shared/round';
import type { ClientMsg, OutfitId } from '../../shared/protocol';

const T = RULES.town;
const N = RULES.net;
/** 판 중에는 준비한 사람만, 자유 시간에는 누구나 할 수 있는 행동 */
const PLAY_ONLY = new Set<ClientMsg['t']>(['hit', 'buy', 'tribute', 'pick', 'upgrade', 'cast', 'reel']);

export abstract class RoomPlay extends RoomBase {
  protected ctl = new RoundCtl();
  protected vein = new RoomVein(this.ctl, (m) => this.bcastAll(m)); // 반짝 광맥(방 하나에 하나, roomVein.ts)
  protected link = new CatLink(); // 고양이 서버에 보낼 합계·받은 날짜와 순위
  protected ores: Ore[] = newOres(); // 방에 하나뿐인 광석(두 팀 공용, 두 AI 무리도 같은 배열)
  protected teams!: [TeamState, TeamState]; // RoomDO 생성자가 만든다
  protected pos!: PosRelay;
  /** 낚시(roomFish.ts): 무는 시각은 여기만 앎 */
  protected fishing = new RoomFish({
    att: (ws) => this.players.get(ws), send: (ws, m) => this.send(ws, m), sendWallet: (ws, a) => this.sendWallet(ws, a),
    keep: (ws, a) => this.keep(ws, a), mark: (ws) => this.pos.mark(ws), setOutfit: (a, o) => this.setOutfit(a, o),
  });

  /** 한 팀 냥님에게 츄르 n 개 반영(목표 크기면 판 끝). room.ts 가 정한다 */
  protected abstract feedTeam(team: TeamId, n: number, share: number, now: number): void;
  /** 방 상태(광석·냥님)가 바뀜 → 곧 저장. room.ts 가 정한다 */
  protected abstract markSnap(now: number): void;

  /** 'ready' 를 뺀 메시지 하나 처리 */
  protected act(ws: WebSocket, a: Att, m: ClientMsg, now: number) {
    if (PLAY_ONLY.has(m.t) && !this.ctl.free && (!this.ctl.live(now) || !a.ready)) { this.no(ws, this.ctl.live(now) ? 'notready' : 'round', m.t); return; }
    switch (m.t) {
      case 'move': this.onMove(ws, a, m, now); break;
      case 'hit': this.onHit(ws, a, m.i, now); break;
      case 'buy': { const r = buyChuru(a, m.n); if (r) this.no(ws, r, 'buy'); else this.sendWallet(ws, a); break; }
      case 'tribute': this.onTribute(ws, a, m.n, now); break;
      case 'pick': this.onPick(ws, a, m.id, now); break;
      case 'upgrade': { const r = upgradePick(a); if (r) this.no(ws, r, 'upgrade'); else this.sendWallet(ws, a); break; }
      case 'outfit': this.onOutfit(ws, a, m.o); break;
      case 'emote': this.onEmote(a, m.e, now); break;
      case 'cast': { const r = this.fishing.cast(ws, a, now); if (r) this.no(ws, r, 'cast'); break; }
      case 'reel': this.fishing.reel(ws, a, now); break;
    }
  }

  private onMove(ws: WebSocket, a: Att, m: Extract<ClientMsg, { t: 'move' }>, now: number) {
    if (!moveOk(a, m.x, m.z, now)) { // 저축(a.mb·a.mt)은 여기서 고쳐짐
      this.send(ws, { t: 'fix', x: a.x, z: a.z }); // 너무 빠르거나 맵 밖·물·벽 건너기 → 원래 자리로
      return;
    }
    a.x = m.x; a.z = m.z; a.yaw = m.yaw; a.a = m.a;
    this.fishing.moved(ws, a, now); // 낚시 중 1.5m 넘게 움직이면 그만
    const zone = zoneOf(m.x, m.z) ?? a.zone;
    if (zone !== a.zone) { // 마을↔광산을 넘음: 방 전체에 '마지막 위치 + 새 구역'을 한 번, 본인에게는 새 구역 사람들(두 팀 + AI) 위치를 한 번
      a.zone = zone;
      this.bcastAll({ t: 'zone', n: a.n, zone, x: Math.round(a.x * 10) / 10, z: Math.round(a.z * 10) / 10 });
      const rows = zoneRows(this.players, ws, a, this.teams);
      if (rows.length) this.send(ws, { t: 'pos', p: rows });
    }
    if (a.zone === 'mine' && a.outfit !== 'miner') this.setOutfit(a, 'miner'); // 광산에 들어가면 광부복
    this.pos.mark(ws);
  }

  /** 공용 광석 치기. 깨지면 oreBroke 가 받을 사람을 정한다(상대 팀이 더 많이 깎아 둔 광석은 마지막에 쳐도 상대 팀 것) */
  private onHit(ws: WebSocket, a: Att, i: number, now: number) {
    const r = mineHit(this.ores, a, i, now); // 검사·깎기·신바람은 서버가 계산(roomActs)
    if (r.no) return this.no(ws, r.no, 'hit');
    if (r.hp !== undefined) this.send(ws, { t: 'hp', i, hp: r.hp, d: r.d, ...r.fv });
    if (r.broke) this.oreBroke(i, a.n, now);
  }

  /** 광석을 받을 수 있는 n 번(방의 사람 또는 두 팀 AI). 없으면(나감) null */
  private claimant(n: number): Claimant | null {
    for (const a of this.players.values()) if (a.n === n) { a.st ??= newStreak(); return a as Claimant; }
    return this.teams[0].bots.claimant(n) ?? this.teams[1].bots.claimant(n);
  }

  /**
   * i 번 광석이 lastN 번의 타격에 깨짐(사람·AI 같은 길, AI 는 CrowdApi.oreBroke 로 옴): 더 많이 깎은 팀의 가장 많이 깎은 사람이 받는다(roomClaim).
   * 받은 사람이 사람이면 'mined'+지갑, 마지막에 친 사람이 못 받았으면 'lost'(화면은 상대 팀일 때만 알림). 깨짐은 방 전체에
   */
  protected oreBroke(i: number, lastN: number, now: number) {
    const ore = this.ores[i];
    if (!ore) return;
    const c = settleOre(ore, i, now, this.vein.on(i, now), (n) => this.claimant(n));
    for (const [ws, a] of this.players) {
      if (c && a.n === c.who.n) {
        this.send(ws, { t: 'mined', i, got: c.got, k: c.k, ...(c.jp ? { j: 1 as const } : {}), ...feverWire(a.fv, now) });
        this.sendWallet(ws, a);
      } else if (a.n === lastN) this.send(ws, { t: 'lost', i, w: c ? c.team : a.team, ...feverWire(a.fv, now) });
    }
    this.bcastAll({ t: 'ore', i, hp: 0, back: ore.back });
    this.markSnap(now); // 잠들었다 깨도 깨진 광석이 바로 되살아나지 않게
  }

  /** 조공: 우리 팀 냥님 얼굴 앞에서만(상대 냥님 앞은 'far'), 집사 정장만 */
  private onTribute(ws: WebSocket, a: Att, want: number, now: number) {
    const t = this.teams[a.team];
    if (now - a.tribAt < T.tributeSec * 1000) return this.no(ws, 'wait', 'tribute');
    if (!nearCatFace(a.team, a.x, a.z, t.size)) return this.no(ws, 'far', 'tribute');
    if (a.outfit !== 'butler') return this.no(ws, 'suit', 'tribute');
    const n = Math.min(want, a.w.churu);
    if (n <= 0) return this.no(ws, 'poor', 'tribute');
    a.tribAt = now;
    // 자유 시간 조공도 오늘의 집사 순위·전국 합계(fed·total·pending)에 넣는 것은 의도(대결에서도 AI 와 판을 이어 하면 같은 속도로 쌓인다)
    a.w.churu -= n; a.fed += n; a.total += n; a.rfed += n;
    a.dirty = true; a.fedDirty = true;
    this.link.pending += n;
    this.sendWallet(ws, a);
    this.bcastAll({ t: 'fed', n: a.n, count: n }); // 날아가는 츄르는 상대 팀 화면에도(n 의 팀 냥님 쪽으로)
    this.feedTeam(a.team, n, 1, now);
    const drop = t.furRoll(n); // 먹을 때 가끔 털이 떨어진다
    if (drop > 0) this.fur(t, drop, now);
  }

  /** 털 줍기: 우리 팀 털만(상대 팀 털 번호는 우리 목록에 없어서 'gone') */
  private onPick(ws: WebSocket, a: Att, id: number, now: number) {
    const why = pickFur(this.teams[a.team].furs, a, id, now);
    if (why) return this.no(ws, why, 'pick');
    this.sendWallet(ws, a);
    this.bcast(a.team, { t: 'furGone', id, by: a.n });
  }

  /** 옷 바꾸기: 광부복은 어디서나, 정장은 마을의 옷장(공용) 앞에서만. 안 되면 본인에게 지금 옷을 다시 알려 줌 */
  private onOutfit(ws: WebSocket, a: Att, o: OutfitId) {
    if (o === a.outfit) return;
    if (o === 'butler' && !nearWardrobe(a.x, a.z)) { this.no(ws, 'far', 'outfit'); this.send(ws, { t: 'outfit', n: a.n, o: a.outfit }); return; }
    this.setOutfit(a, o);
  }

  protected setOutfit(a: Att, o: OutfitId) {
    a.outfit = o;
    this.bcastAll({ t: 'outfit', n: a.n, o });
  }

  /** 감정 표현: 방 전체에, 두 팀 AI 모두 듣는다(가까우면 가끔 답함) */
  private onEmote(a: Att, e: number, now: number) {
    if (now - a.emoteAt < N.emoteSec * 1000) return;
    a.emoteAt = now;
    this.bcastAll({ t: 'emote', n: a.n, e });
    for (const t of this.teams) t.bots.hear(a.x, a.z, e);
  }

  /** 팀 t 냥님 털 n 개 떨어뜨리기(그 팀 단 앞에, 그 팀에게만 알림) */
  protected fur(t: TeamState, n: number, now: number) {
    const list = t.dropFur(n, now);
    if (list.length) this.bcast(t.id, { t: 'fur', f: list });
  }
}
