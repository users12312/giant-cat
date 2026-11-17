// game.html?closet=1 → 옷장만 띄움(게임 위를 덮음). 시험 값: &reset=1(저장 지우기) · &rich=1(털실·누적 채우기) · &slot=tail|ear|badge · &pick=물건(골라 둔 채로)
//  · &rewardDemo=1 → 결과 카드 속 보상 조각을 따로 보여 줌(저장은 안 바꿈, 정해진 예시 판: 뺏기 3 · 갖다 줌 4 · 황금 1 · 이김 → '꼬리 사냥꾼' 열림)
//  · &pioneer=1 → grantPioneer(1) 시험(개척자 깃발 받음)
import './theme';
const q = new URLSearchParams(location.search);
if (q.get('closet') === '1') void boot();

async function boot() {
  const [{ openCloset }, store, rw] = await Promise.all([import('./closet'), import('./rewardStore'), import('../../shared/reward')]);
  store.rewardDebug(q);
  const fresh = q.get('pioneer') === '1' ? store.grantPioneer(1) : [];
  const slot = q.get('slot');
  const pick = (q.get('pick') ?? undefined) as import('../../shared/reward').ItemId | undefined;
  const closing = openCloset({ fresh, pick, slot: (rw.SLOTS as readonly string[]).includes(slot ?? '') ? slot as import('../../shared/reward').Slot : fresh.length ? 'ear' : 'tail' });
  if (q.get('rewardDemo') === '1') {
    const { rewardBlock } = await import('./rewardCard');
    const { uiSfx } = await import('./soundBtn');
    const before = rw.sanitize({ yarn: 20, lastDay: '2000-01-01', life: { matches: 11, wins: 6, steals: 28, delivers: 38, golds: 1, yarnEarned: 480, bestSteals: 5 }, owned: ['badge_sprout', 'tail_stripe', 'ear_flower'] });
    const r = rw.applyMatch(before, { steals: 3, delivers: 4, golds: 1, win: true }, '2000-01-02');
    // 꼬리 뺏기 결과 카드처럼 보이는 껍데기(진짜는 tailFlow.ts 결과 카드 안에 들어감)
    const wrap = document.createElement('div');
    wrap.style.cssText = 'position:fixed;inset:0;z-index:calc(var(--gc-z-modal) + 1);display:grid;place-items:center;background:rgba(43,26,16,.45);font-family:var(--gc-font)';
    const card = document.createElement('div');
    card.style.cssText = 'width:min(340px,calc(100vw - 32px));box-sizing:border-box;background:var(--gc-paper);border-radius:28px;box-shadow:0 10px 0 rgba(74,42,20,.18),0 18px 40px rgba(43,26,16,.3);padding:20px;text-align:center;color:var(--gc-ink)';
    if (document.body.classList.contains('pc')) card.style.zoom = 'var(--gc-zoom,1)';
    card.innerHTML = '<div style="font-size:40px;color:var(--gc-or-deep);line-height:1.1">이겼다!</div><div style="font-size:16px;color:var(--gc-ink-sub);margin:2px 0 4px">이번 판 보상</div>';
    const sfx = uiSfx();
    card.append(rewardBlock(r, { sfx, onCloset: () => wrap.remove() }));
    const again = document.createElement('button');
    again.textContent = '한 판 더';
    again.style.cssText = 'display:block;width:100%;height:68px;border:0;border-radius:22px;background:radial-gradient(circle at 50% 30%,#ffe08a,var(--gc-gold) 70%);box-shadow:0 6px 0 var(--gc-gold-lip);font:400 26px var(--gc-font);color:var(--gc-ink)';
    again.onclick = () => wrap.remove();
    card.append(again); wrap.append(card); document.body.append(wrap);
  }
  await closing;
  location.href = location.pathname; // 닫으면 게임으로
}
