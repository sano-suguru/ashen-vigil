// 入口。起動の画面（index.html の #loading）を受け持ち、題名の絵を描いてから、ゲームの本体（main.ts）を読む。
// 本体は大きいので、別に読む（このファイルは題名の絵のほかに何も読み込まず、小さいまま先に届く）。
// 世界を作る間は、本体が段ごとに語りの一行と進み具合を送る。最初のコマを描き終えたら薄れて消える。
import { makeLogo } from './ui/logo';

const root = document.getElementById('loading');
const lines = root?.querySelector<HTMLElement>('.loading-lines') ?? null;
const fill = root?.querySelector<HTMLElement>('.loading-fill') ?? null;
const logo = root?.querySelector<HTMLElement>('.loading-logo') ?? null;
if (logo && !logo.firstChild) logo.appendChild(makeLogo());

let shown = 0;

/** 語りの一行を足す。前の行は薄くして上へ送り、三行より古い行は消す。 */
export function say(text: string): void {
  if (!lines) return;
  const last = lines.lastElementChild;
  if (last && last.textContent === text) return;
  const line = document.createElement('div');
  line.className = 'loading-line';
  line.textContent = text;
  lines.appendChild(line);
  const all = [...lines.children];
  all.forEach((el, i) => {
    const age = all.length - 1 - i;
    el.classList.toggle('old', age === 1);
    el.classList.toggle('older', age >= 2);
    if (age >= 3) el.remove();
  });
}

/** 進み具合（0〜1）。戻ることはない。 */
export function progress(f: number): void {
  shown = Math.max(shown, Math.min(1, f));
  root?.classList.add('going');
  if (fill) fill.style.transform = `scaleX(${shown.toFixed(3)})`;
}

/** 作れなかった時：止まったまま待たせず、そう伝える。 */
export function fail(): void {
  say('世界を起こせなかった。読み込み直してほしい。');
  lines?.lastElementChild?.classList.add('fail');
}

/** 語りを描いてもらう（次の段の重い作業の前に、一度画面に出す）。 */
export function paint(): Promise<void> {
  return new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
}

/** 薄れて消える（すぐ下の画面へ移る）。 */
export function finish(): void {
  if (!root) return;
  progress(1);
  root.classList.add('gone');
  const remove = () => root.remove();
  root.addEventListener('transitionend', remove, { once: true });
  setTimeout(remove, 800); // 動きを抑える設定で transitionend が来ない時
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
