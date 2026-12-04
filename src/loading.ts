// 入口。起動の画面（index.html の #loading）を受け持ち、題名の絵を描いてから、ゲームの本体（main.ts）を読む。
// 本体は大きいので、別に読む（このファイルは題名の絵のほかに何も読み込まず、小さいまま先に届く）。
// 世界を作る間は、本体が語りの一行と進み具合を送る。語りは拍（loading.css の --beat）ごとに一行ずつ現れ、
// 前の行は薄くなって上へ送られる。この動きは透明度と位置の動きだけなので、画面の仕事が止まっている間も進む。
// 終わる時は、題名と添え書きがその下の遊び方の画面の題名の所まで動いて重なり、ほかは薄れて消える。
import { makeLogo } from './ui/logo';

const root = document.getElementById('loading');
const lines = root?.querySelector<HTMLElement>('.loading-lines') ?? null;
const fill = root?.querySelector<HTMLElement>('.loading-fill') ?? null;
const logo = root?.querySelector<HTMLElement>('.loading-logo') ?? null;
if (logo && !logo.firstChild) logo.appendChild(makeLogo());

let shown = 0;
let first = true;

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
  lines?.replaceChildren();
  first = false;
  say('世界を起こせなかった。読み込み直してほしい。', 0, true);
  lines?.lastElementChild?.classList.add('fail');
}

/** 語りを描いてもらう（次の段の重い作業の前に、一度画面に出す）。 */
export function paint(): Promise<void> {
  return new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
}

/** 起動の画面を閉じる時の行き先：遊び方の画面の題名の絵と添え書き（続きからの時はない）。 */
export interface Landing { logo: HTMLElement | null; sub: HTMLElement | null }

/** 起動の画面の物を、行き先の所まで動かす（位置と大きさをそろえる。終われば行き先の物を見せて、こちらは消す）。 */
function glide(from: HTMLElement, to: HTMLElement, scale: number): void {
  const a = from.getBoundingClientRect(), b = to.getBoundingClientRect();
  const dx = b.left + b.width / 2 - (a.left + a.width / 2), dy = b.top + b.height / 2 - (a.top + a.height / 2);
  from.style.transform = `translate(${dx}px, ${dy}px) scale(${scale})`;
}

/**
 * 閉じる。`at`（performance.now の時刻）より前には閉じない（語りと地図の最後の拍を見せ切るため）。
 * 行き先があれば、題名と添え書きがそこへ動いて重なり、下地と地図と語りは薄れる。なければ全体が薄れる。
 */
export function finish(at = 0, landing?: Landing): void {
  if (!root) return;
  const go = () => {
    progress(1);
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const mark = logo?.querySelector<HTMLElement>('canvas') ?? null;
    const sub = root.querySelector<HTMLElement>('.loading-sub');
    const toLogo = landing?.logo?.querySelector<HTMLElement>('canvas') ?? landing?.logo ?? null;
    const toSub = landing?.sub ?? null;
    if (still || !mark || !sub || !toLogo || !toSub) {
      root.classList.add('gone');
      setTimeout(() => root.remove(), still ? 0 : 600);
      return;
    }
    // 行き先の画面が開く動きの途中だと、位置がずれて測れるので、開き終えてから動かす。
    const opening = toLogo.closest('.panel')?.getAnimations() ?? [];
    void Promise.all(opening.map((a) => a.finished)).catch(() => undefined).then(() => land(mark, sub, toLogo, toSub));
  };
  setTimeout(go, Math.max(0, at - performance.now()));
}

/** 題名と添え書きを行き先へ動かして重ね、ほかは薄れさせる。 */
function land(mark: HTMLElement, sub: HTMLElement, toLogo: HTMLElement, toSub: HTMLElement): void {
  if (!root) return;
  const el = root;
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
    el.remove();
  }, 900);
}

/** すぐ消す（開発時の ?seed=N。撮影の道具が待たずに写せるように）。 */
export function dismiss(): void {
  root?.remove();
}

// 本体を読む。読めなければ（回線が切れたなど）、そう伝える。
import('./main').catch((e: unknown) => {
  fail();
  throw e;
});
