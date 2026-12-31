// 一つの地図を小窓と羊皮紙で共有する。描画の頻度や地図を開いた回数で、見た範囲が変わらないようにする。
import { WORLD_W } from './constants';

export const MAP_SIDE = 256;
const N = MAP_SIDE, R = 25, SCALE = N / WORLD_W;
// 以前からの円の内側だけ。端で隣の行に回り込まないよう、左右端は現地で切る。
const reach = Array.from({ length: R }, (_, y) => Math.floor(Math.sqrt(R * R - 1 - y * y)));

/** 各行で見た区間の行・左端・右端を各1バイトにする。同じ行の離れた道を結ばない。 */
function pack(cells: Uint8Array): string {
  let rows = '';
  for (let i = cells.indexOf(1); i >= 0;) {
    const y = Math.floor(i / N), left = i % N, end = (y + 1) * N;
    while (i < end && cells[i]) i++;
    rows += String.fromCharCode(y, left, i - y * N - 1);
    i = cells.indexOf(1, i);
  }
  return btoa(rows);
}

export class Survey {
  private id = '';
  private last = -1;
  private dirty = false;
  private pages: Record<string, string>;
  private cells = new Uint8Array(0);
  stamp = 0;
  get seen(): Readonly<Uint8Array> { return this.cells; }

  constructor(pages: Record<string, string> = {}) { this.pages = { ...pages }; }

  snapshot(): Record<string, string> {
    // 記録した後にも同じ場所を歩き続ける。枠の写しに後の足取りを混ぜない。
    const copy = { ...this.pages };
    if (this.dirty) copy[this.id] = pack(this.cells);
    return copy;
  }

  private turn(id: string) {
    if (this.dirty) this.pages[this.id] = pack(this.cells);
    this.dirty = false;
    this.id = id;
    this.last = -1;
    this.stamp++;
    if (!this.cells.length) this.cells = new Uint8Array(N * N);
    this.cells.fill(id === 'home' ? 1 : 0);
    if (!this.pages[id]) return;
    const rows = atob(this.pages[id]);
    for (let i = 0; i < rows.length; i += 3) {
      const start = rows.charCodeAt(i) * N;
      this.cells.fill(1, start + rows.charCodeAt(i + 1), start + rows.charCodeAt(i + 2) + 1);
    }
  }

  visit(id: string, x: number, y: number): void {
    if (this.id !== id) this.turn(id);
    if (id === 'home') return;
    const cx = Math.floor(x * SCALE), cy = Math.floor(y * SCALE), at = cx + cy * N;
    if (this.last === at) return;
    this.last = at;
    let more = false;
    const cells = this.cells;
    for (let row = Math.max(0, cy - R + 1); row <= Math.min(N - 1, cy + R - 1); row++) {
      const dx = reach[Math.abs(row - cy)];
      const right = row * N + Math.min(N - 1, cx + dx);
      for (let i = row * N + Math.max(0, cx - dx); i <= right; i++) {
        if (cells[i]) continue;
        cells[i] = 1;
        more = true;
      }
    }
    if (more) { this.stamp++; this.dirty = true; }
  }
}
