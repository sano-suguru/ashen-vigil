import logo from '../assets/logo.png';

// 起動と遊び方に同じ画像を出す。元の画像と焼き方は tools/screens/logo.mjs。
export function makeLogo(): HTMLElement {
  const holder = document.createElement('div');
  holder.className = 'logo';
  const img = document.createElement('img');
  img.alt = 'Lychgate';
  img.src = logo;
  img.style.width = 'calc(var(--s) * 240px)';
  img.style.height = 'calc(var(--s) * 64px)';
  holder.appendChild(img);
  return holder;
}
