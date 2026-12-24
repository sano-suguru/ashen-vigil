// DOM を短く書くための小さな道具。
export type Child = Node | string | null | undefined | false;
export function el(tag: string, cls = '', ...kids: Child[]): HTMLElement {
  const e = document.createElement(tag); if (cls) e.className = cls;
  for (const k of kids) if (k) e.append(k);
  return e;
}
export function img(src: string, cls = 'ic'): HTMLImageElement { const i = document.createElement('img'); if (src) i.src = src; else i.hidden = true; i.className = cls; i.draggable = false; return i; }
/** 押せる一行。 */
export function btn(label: Child | Child[], f: () => void, cls = '', off = false): HTMLButtonElement {
  const b = document.createElement('button'); b.className = `opt ${cls}${off ? ' off' : ''}`; b.type = 'button';
  for (const k of Array.isArray(label) ? label : [label]) if (k) b.append(k);
  if (off) b.setAttribute('aria-disabled', 'true');
  b.addEventListener('click', () => { if (!off) f(); });
  return b;
}
/** 変わった時だけ書き換える。 */
export function text(e: HTMLElement, t: string): void { if (e.textContent !== t) e.textContent = t; }
export function cls(e: HTMLElement, c: string, on: boolean): void { if (e.classList.contains(c) !== on) e.classList.toggle(c, on); }
export function width(e: HTMLElement, k: number): void { const v = `${(Math.max(0, Math.min(1, k)) * 100).toFixed(1)}%`; if (e.style.width !== v) e.style.width = v; }
