// エントリーポイント。起動の画面（index.html の #loading）を受け持ち、タイトル画像を描いてから、ゲームの本体（main.ts）を import する。
// 本体は大きいので、別に import する（このファイルはタイトル画像のほかに何も import せず、小さいまま先に読み込まれる）。
// 世界を作る間は、本体が語りの一行と進み具合を送る。語りは拍（loading.css の --beat）ごとに一行ずつ現れ、
// 前の行は薄くなって上へ送られる。この動きは透明度と位置の動きだけなので、メインスレッドが止まっている間も進む。
// 終わる時は、タイトルと添え書きがその下の遊び方の画面のタイトルの所まで動いて重なり、ほかは薄れて消える。
import { makeLogo } from './ui/logo';

const root = document.getElementById('loading');
const lines = root?.querySelector<HTMLElement>('.loading-lines') ?? null;
const fill = root?.querySelector<HTMLElement>('.loading-fill') ?? null;
const logo = root?.querySelector<HTMLElement>('.loading-logo') ?? null;
if (logo && !logo.firstChild) logo.appendChild(makeLogo());

let shown = 0;
let first = true;
/** 作れなかった（fail）。それからは、キーを止めない（リロードのキーを効かせるため）。 */
let failed = false;

// 閉じ終えた時（root を外した時）に resolve する。閉じた後に見せたい知らせ（古いセーブデータを捨てた等）は、これを待つ。
let markClosed: () => void = () => undefined;
export const closed = new Promise<void>((r) => { markClosed = r; });
function close(): void {
  root?.remove();
  markClosed();
}

// 起動の画面が残っている間は、キーとクリックを下の画面へ通さない（オーバーレイの下で遊び方の画面を先へ進めないように）。
// 下の画面（input.ts）より先に受けるため、capture フェーズで受ける。
for (const type of ['keydown', 'mousedown', 'click', 'wheel'] as const) {
  window.addEventListener(type, (e) => {
    if (!root?.isConnected || failed) return;
    e.stopImmediatePropagation();
    // ブラウザのキー（F5・Ctrl+R など）は止めない。止めるのは、画面を動かす Tab と Space だけ。
    if (e instanceof KeyboardEvent && (e.code === 'Tab' || e.code === 'Space')) e.preventDefault();
  }, { capture: true });
}

/** 起動の画面がまだ覆っているか（覆っている間は、下でゲームの時を進めない）。 */
export function isOpen(): boolean {
  return !!root?.isConnected;
}

/**
 * 語りの一行を、`delay` ms 後に出す。流れる行は、次の拍で一段上へ送られて薄くなり、三拍で消える。
 * `stay` の行は、出たまま残る（最後の一行と、続きからの一行）。
 */
export function say(text: string, delay = 0, stay = false): void {
  if (!lines) return;
  // 最初から書いてある一行（index.html）は、最初の語りと一緒に上へ送る。
  if (first) {
    first = false;
    const lead = lines.querySelector<HTMLElement>('.loading-line');
    if (lead) { lead.classList.add('leave'); lead.style.animationDelay = `${Math.round(delay)}ms`; }
  }
  const line = document.createElement('div');
  line.className = `loading-line ${stay ? 'stay' : 'flow'}`;
  line.textContent = text;
  line.style.animationDelay = `${Math.round(delay)}ms`;
  line.addEventListener('animationend', () => { if (!stay) line.remove(); });
  lines.appendChild(line);
}

/** 進み具合（0〜1）。戻ることはない。 */
export function progress(f: number): void {
  shown = Math.max(shown, Math.min(1, f));
  root?.classList.add('going');
  if (fill) fill.style.transform = `scaleX(${shown.toFixed(3)})`;
}

/** 作れなかった時：止まったまま待たせず、そう伝える。 */
export function fail(): void {
  failed = true;
  lines?.replaceChildren();
  first = false;
  say('世界を起こせなかった。読み込み直してほしい。', 0, true);
  lines?.lastElementChild?.classList.add('fail');
}

/** 語りを描いてもらう（次の段の重い作業の前に、一度画面に出す）。 */
export function paint(): Promise<void> {
  // 裏に回ったタブでは requestAnimationFrame が止まるので、描かずに次へ進む（世界を作るのを止めない）。
  // 裏のタブでは setTimeout が 1 秒ほどに間引かれるので、間引かれない MessageChannel で次へ回す。
  if (document.hidden) return yieldNow();
  return new Promise((r) => requestAnimationFrame(() => r(yieldNow())));
}

function yieldNow(): Promise<void> {
  return new Promise((r) => {
    const ch = new MessageChannel();
    ch.port1.onmessage = () => { ch.port1.close(); r(); };
    ch.port2.postMessage(0);
  });
}

/** 起動の画面を閉じる時の行き先：遊び方の画面のタイトル画像と添え書き（続きからの時はない）。 */
export interface Landing { logo: HTMLElement | null; sub: HTMLElement | null }

/** 起動の画面の物を、行き先の所まで動かす（位置と大きさをそろえる。終われば行き先の物を見せて、こちらは消す）。 */
function glide(from: HTMLElement, to: HTMLElement, scale: number): void {
  const a = from.getBoundingClientRect(), b = to.getBoundingClientRect();
  const dx = b.left + b.width / 2 - (a.left + a.width / 2), dy = b.top + b.height / 2 - (a.top + a.height / 2);
  from.style.transform = `translate(${dx}px, ${dy}px) scale(${scale})`;
}

/**
 * 閉じる。`at`（performance.now の時刻）より前には閉じない（語りと地図の最後の拍を見せ切るため）。
 * 行き先があれば、タイトルと添え書きがそこへ動いて重なり、下地と地図と語りは薄れる。なければ全体が薄れる。
 */
export function finish(at = 0, landing?: Landing): void {
  // もう消した時（開発時の ?seed=N の dismiss）は、何もしない。
  if (!root || !root.isConnected) return;
  const go = () => {
    progress(1);
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const mark = logo?.querySelector<HTMLElement>('img') ?? null;
    const sub = root.querySelector<HTMLElement>('.loading-sub');
    const toLogo = landing?.logo?.querySelector<HTMLElement>('img') ?? landing?.logo ?? null;
    const toSub = landing?.sub ?? null;
    if (still || !mark || !sub || !toLogo || !toSub) {
      root.classList.add('gone');
      setTimeout(close, still ? 0 : 600);
      return;
    }
    // 行き先の画面が開く動きの途中だと、位置がずれて測れるので、開き終えてから動かす。
    const opening = toLogo.closest('.panel')?.getAnimations() ?? [];
    void Promise.all(opening.map((a) => a.finished)).catch(() => undefined).then(() => land(mark, sub, toLogo, toSub));
  };
  setTimeout(go, Math.max(0, at - performance.now()));
}

/** タイトルと添え書きを行き先へ動かして重ね、ほかは薄れさせる。 */
function land(mark: HTMLElement, sub: HTMLElement, toLogo: HTMLElement, toSub: HTMLElement): void {
  if (!root) return;
  const el = root;
  // 行き先が外されていたら（待つ間に画面が替わった）、動かさずに薄れて消える。
  if (!toLogo.isConnected || !toSub.isConnected) {
    el.classList.add('gone');
    setTimeout(close, 600);
    return;
  }
  // 行き先の物は、こちらが重なり終えるまで隠しておく（二重に見えないように）。
  const hidden = [toLogo, toSub];
  for (const h of hidden) h.style.visibility = 'hidden';
  const fs = (e: HTMLElement) => parseFloat(getComputedStyle(e).fontSize) || 1;
  // 先に動きの決まり（transition）を効かせてから、行き先へ動かす。
  el.classList.add('leaving');
  void el.offsetWidth;
  glide(mark, toLogo, toLogo.getBoundingClientRect().width / Math.max(1, mark.getBoundingClientRect().width));
  glide(sub, toSub, fs(toSub) / fs(sub));
  setTimeout(() => {
    for (const h of hidden) h.style.visibility = '';
    close();
  }, 900);
}

/** すぐ消す（開発時の ?seed=N。スクリーンショットのツールが待たずに撮れるように）。 */
export function dismiss(): void {
  close();
}

// 本体を import する。import できなければ（回線が切れたなど）、そう伝える。
import('./main').catch((e: unknown) => {
  fail();
  throw e;
});
