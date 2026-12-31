// 先に題だけ描く。大きい本体はこの後で読み込む。
import { makeLogo } from './ui/logo';

const root = document.getElementById('loading');
const logo = root?.querySelector<HTMLElement>('.loading-logo');
if (logo && !logo.firstChild) logo.appendChild(makeLogo());

// 下の画面（input.ts）より先に受ける。ブラウザの再読み込みなどは妨げない。
const curtain = new AbortController();
for (const type of ['keydown', 'mousedown', 'click', 'wheel'] as const) {
  window.addEventListener(type, (e) => {
    if (!root?.isConnected) return;
    e.stopImmediatePropagation();
    if (e instanceof KeyboardEvent && (e.code === 'Tab' || e.code === 'Space')) e.preventDefault();
  }, { capture: true, signal: curtain.signal });
}

/** 入力と時の停止は同時に解く。薄れ始めたら裏のボタンを一度押すだけで通る。 */
export function isOpen(): boolean {
  return !!root?.isConnected && !curtain.signal.aborted;
}

export function dismiss(): void {
  curtain.abort();
  root?.remove();
}

export function finish(): void {
  if (!root || document.hidden || matchMedia('(prefers-reduced-motion: reduce)').matches) return dismiss();
  root.classList.add('ready');
  setTimeout(() => {
    curtain.abort();
    root.classList.add('gone');
    const fallback = setTimeout(dismiss, 400);
    root.addEventListener('transitionend', e => {
      if (e.target === root && e.propertyName === 'opacity') { clearTimeout(fallback); dismiss(); }
    });
  }, 220);
}

import('./main').catch((e: unknown) => {
  curtain.abort();
  root?.classList.add('failed');
  const line = root?.querySelector('.loading-line');
  if (line) line.textContent = '読み込めませんでした。ページを再読み込みしてください。';
  throw e;
});
