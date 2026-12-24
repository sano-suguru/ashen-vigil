// 地図：歩いて見えた所だけを描く。小さな地図（画面の隅）と、広げた地図で同じ絵を使う。
import type { Game } from '../game/game';
import { nextRoads } from '../game/hordes';
import { openHunts } from '../game/hunting';
import { GRID_W, WORLD_W } from '../game/constants';
import { FREE, SOLID, SHUT, WATERY } from '../world/zone';
import { G_BRIDGE, G_OLDROAD, G_PAVE, G_ROAD } from '../world/surface';
import { spotShown } from '../game/spots';

const N = 256, S = GRID_W / N, SEE = 25;
export class MapView {
  private base = document.createElement('canvas');
  private seenImg = document.createElement('canvas');
  private seen: Uint8Array = new Uint8Array(N * N);
  private stamp = -1;
  private nav = -1;
  private at = -1;
  /** 区画ごとに見た所（始めたゲームの間だけ覚える）。 */
  private memo = new Map<string, Uint8Array>();
  readonly mini = document.createElement('canvas');
  constructor() { for (const c of [this.base, this.seenImg]) c.width = c.height = N; this.mini.className = 'mini'; this.mini.width = this.mini.height = 92; }
  forget(): void { this.memo.clear(); this.stamp = -1; }

  update(g: Game): void {
    const z = g.zone;
    if (this.stamp !== g.zoneStamp) { this.stamp = g.zoneStamp; this.nav = -1; this.at = -1; this.seen = this.memo.get(z.id) ?? new Uint8Array(N * N); this.memo.set(z.id, this.seen); if (z.id === 'home') this.seen.fill(1); this.fog(); }
    if (this.nav !== z.navStamp) { this.nav = z.navStamp; this.paint(g); }
    const k = N / WORLD_W, cx = Math.floor(g.hero.x * k), cy = Math.floor(g.hero.y * k), at = cx + cy * N;
    if (at !== this.at) {
      this.at = at; let fresh = false;
      for (let y = Math.max(0, cy - SEE); y <= Math.min(N - 1, cy + SEE); y++) for (let x = Math.max(0, cx - SEE); x <= Math.min(N - 1, cx + SEE); x++) if ((x - cx) ** 2 + (y - cy) ** 2 < SEE * SEE && !this.seen[x + y * N]) { this.seen[x + y * N] = 1; fresh = true; }
      if (fresh) this.fog();
    }
    this.draw(g, this.mini, 46, false);
  }
  private paint(g: Game): void {
    const z = g.zone, ctx = this.base.getContext('2d')!, im = ctx.createImageData(N, N);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const k = Math.floor(x * S + S / 2) + Math.floor(y * S + S / 2) * GRID_W, n = z.nav[k], s = z.ground[k], road = s === G_ROAD || s === G_OLDROAD || s === G_PAVE || s === G_BRIDGE;
      const c = n === WATERY ? [58, 82, 96] : n === SOLID ? [44, 40, 36] : n === SHUT ? [120, 60, 40] : n !== FREE ? [150, 116, 72] : road ? [156, 138, 104] : [98, 92, 74];
      im.data.set([c[0], c[1], c[2], 255], (x + y * N) * 4);
    }
    ctx.putImageData(im, 0, 0);
  }
  private fog(): void { const c = this.seenImg.getContext('2d')!, im = c.createImageData(N, N); for (let i = 0; i < N * N; i++) im.data[i * 4 + 3] = this.seen[i] ? 255 : 0; c.putImageData(im, 0, 0); }
  private known(x: number, y: number): boolean { return !!this.seen[Math.floor((x * N) / WORLD_W) + Math.floor((y * N) / WORLD_W) * N]; }

  /** half は映す半分の広さ（地図の点）。0 なら全体。 */
  draw(g: Game, cv: HTMLCanvasElement, half: number, big: boolean): void {
    const ctx = cv.getContext('2d')!, W = cv.width, k = N / WORLD_W, hx = g.hero.x * k, hy = g.hero.y * k, z = g.zone;
    const x0 = half ? hx - half : 0, y0 = half ? hy - half : 0, w = half ? half * 2 : N, s = W / w;
    ctx.imageSmoothingEnabled = false;
    ctx.globalCompositeOperation = 'source-over'; ctx.clearRect(0, 0, W, W);
    ctx.drawImage(this.seenImg, x0, y0, w, w, 0, 0, W, W);
    ctx.globalCompositeOperation = 'source-in'; ctx.drawImage(this.base, x0, y0, w, w, 0, 0, W, W);
    ctx.globalCompositeOperation = 'source-over';
    const dot = (x: number, y: number, r: number, c: string, clamp = false): void => { let X = (x * k - x0) * s, Y = (y * k - y0) * s; if (clamp) { X = Math.max(3, Math.min(W - 3, X)); Y = Math.max(3, Math.min(W - 3, Y)); } ctx.fillStyle = '#120f0e'; ctx.fillRect(X - r - 1, Y - r - 1, r * 2 + 2, r * 2 + 2); ctx.fillStyle = c; ctx.fillRect(X - r, Y - r, r * 2, r * 2); };
    const u = big ? 2 : 1;
    for (const p of z.portals) if (this.known(p.x, p.y)) dot(p.x, p.y, 2 * u, '#d8b060');
    for (const q of z.spots) if (this.known(q.x, q.y) && spotShown(g, q)) dot(q.x, q.y, u + 0.5, q.kind === 'npc' ? '#8fb4d0' : q.kind === 'chest' ? '#f0c860' : q.kind === 'post' || q.kind === 'gate' ? '#e08a34' : '#e8dcc0');
    for (const h of openHunts(g)) if (h.land === z.id) { const m = z.mark(h.at); dot(m.x, m.y, 2 * u, '#c98ad0', true); }
    if (g.lost?.zone === z.id) dot(g.lost.x, g.lost.y, 2 * u, '#ffe08a', true);
    if (z.id === 'home') { const l = z.mark('lamp'); dot(l.x, l.y, 2 * u, '#f0c860', true); if (g.plan && g.plan.day - g.day <= 1) for (const r of !g.horde ? g.plan.roads : g.horde.lull > 0 ? nextRoads(g.horde) : g.horde.roads) { const e = z.mark(`road${r}`); dot(e.x, e.y, 2 * u, '#c4452f', true); } }
    for (const f of g.foes) { if (f.state === 'dead' || f.hidden) continue; if (f.horde || (f.state !== 'sleep' && Math.hypot(f.x - g.hero.x, f.y - g.hero.y) < 420)) dot(f.x, f.y, f.rank === 3 ? 2 * u : u * 0.7, '#c4452f', f.rank === 3); }
    const a = g.hero.aim, X = (hx - x0) * s, Y = (hy - y0) * s, r = 4 * u;
    ctx.fillStyle = '#fff6dc'; ctx.strokeStyle = '#120f0e'; ctx.beginPath(); ctx.moveTo(X + Math.cos(a) * r, Y + Math.sin(a) * r); ctx.lineTo(X + Math.cos(a + 2.5) * r, Y + Math.sin(a + 2.5) * r); ctx.lineTo(X + Math.cos(a - 2.5) * r, Y + Math.sin(a - 2.5) * r); ctx.closePath(); ctx.fill(); ctx.stroke();
  }
}
