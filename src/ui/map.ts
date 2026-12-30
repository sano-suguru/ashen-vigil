// 地図：歩いて見えた所だけを描く。小さな地図（画面の隅）は暗い皮に、広げた地図は羊皮紙に墨で描く。印は色だけでなく形で見分ける。
import type { Game } from '../game/game';
import { Trail } from './trail';
import { GIANTS } from '../game/giants';
import { localPart, fitted } from '../game/builds';
import { LAST_CALL, nextRoads } from '../game/hordes';
import { HUNTS, type Hunt } from '../game/hunts';
import { openHunts } from '../game/hunting';
import { MAP_SIDE as N } from '../game/survey';
import { GRID_W, WORLD_W } from '../game/constants';
import { FREE, SOLID, SHUT, WATERY } from '../world/zone';
import { G_BRIDGE, G_OLDROAD, G_PAVE, G_ROAD } from '../world/surface';
import { spotShown } from '../game/spots';
import { handover } from '../game/keeps';
import { beside } from '../game/heirlooms';
import type { Portal, Spot, Zone } from '../world/zone';
import { bearing, drawRose, rosePosition } from './north';
import { noise, Pix, T } from './draw';

/** 印の絵。小さな地図でも形で分かるよう、7〜11 画素で描く。 */
const MARKS: Record<string, (p: Pix) => void> = {
  road: (p) => { p.poly([[1, 1], [5, 4.5], [1, 8]], T.gold, 0.6); p.poly([[4, 1], [8, 4.5], [4, 8]], T.gold, 0.4); },
  stair: (p) => { for (let i = 0; i < 4; i++) p.fill(i * 2, 7 - i * 2, 8, 8 - i * 2, (_x, y) => (y === 7 - i * 2 ? 0xe0d8c0 : 0x7c766c)); },
  gate: (p) => { p.fill(1, 1, 7, 8, (x, y) => (Math.hypot(x - 4, y - 4) > 3.6 && y < 4 ? -1 : x === 1 || x === 7 || y < 2 || (y < 4 && Math.hypot(x - 4, y - 4) > 2.6) ? 0xd8ceb4 : 0x5a3a24)); },
  npc: (p) => { p.ball(4, 2.4, 1.7, [0x8a6a4c, 0xe0bc94, 0xf0d4b0]); p.poly([[1, 8], [2.4, 4.6], [5.6, 4.6], [7, 8]], T.blue, 0.6); },
  chest: (p) => { p.fill(0, 2, 8, 7, (x, y) => (x === 4 && y === 4 ? 0xfff0a0 : y === 4 || x === 0 || x === 8 ? 0xd09a40 : 0x8a5630)); },
  post: (p) => { p.flame(4, 6, 6, 4.4, 1); p.fill(1, 7, 7, 8, () => 0x8a7e6c); },
  salvage: (p) => { // 頭に鉄の帯を巻いた木槌
    p.poly([[0, 7], [5, 2], [6.5, 3.5], [1.5, 8.5]], T.gold, 0.55);
    p.fill(1, 0, 8, 6, (x, y) => x + y < 4 || x + y > 8 || x - y < 0 || x - y > 5
      ? -1 : x + y <= 5 ? 0xf2e2c5 : x - y === 2 ? 0xb07544 : 0x84949a);
  },
  leaf: p => {
    p.fill(1, 0, 7, 8, (x, y) => x - y > 5 ? -1 : x > 4 && y < 3 ? 0xb2874c : x < 7 && x > 1 && (y === 4 || y === 6) ? 0x614231 : 0xffefc2);
  },
  seal: p => {
    p.fill(0, 1, 6, 7, (x, y) => y === 3 && x > 0 && x < 5 ? 0x835539 : y === 7 ? 0xc58d40 : 0xffe598);
    p.fill(5, 5, 7, 8, x => x === 6 ? -1 : 0x95190f);
    p.ball(6, 5, 2.45, [0x711811, 0xd44424, 0xff8556]);
  },
  parcel: p => {
    p.ball(4, 2, 2.3, T.gold);
    p.set(4, 2, 0x59322b);
    p.poly([[0, 4], [8, 4], [7, 8], [1, 8]], T.blood, 0.68);
    p.fill(4, 4, 4, 8, () => 0xffdf9b);
  },
  spot: (p) => { p.poly([[4, 0.4], [7.6, 4], [4, 7.6], [0.4, 4]], T.bone, 0.6); },
  boss: (p) => { p.ball(4, 3.6, 3.6, T.bone); p.fill(2, 6, 6, 8, (x) => (x % 2 ? 0x3a2c22 : 0xd8ccae)); for (const x of [2, 3, 5, 6]) p.set(x, 4, 0x7a1812); },
  hunt: (p) => { p.fill(0, 1, 8, 7, (x, y) => (Math.abs(y - 4) <= 3 - Math.abs(x - 4) * 0.72 ? (Math.hypot(x - 4, y - 4) < 1.5 ? 0x2a1430 : 0xc890d8) : -1)); },
  trail: p => {
    p.fill(0, 0, 8, 8, (x, y) => {
      const r = Math.abs(x - 4) + Math.abs(y - 4);
      return r === 4 ? 0xffffd9 : r === 3 ? 0xe4a844 : r < 3 ? 0x46291b : -1;
    });
    p.set(4, 4, 0xffe8a1);
  },
  way: p => {
    p.fill(1, 1, 2, 8, x => x === 1 ? 0xf0d47a : 0x976925);
    p.fill(2, 1, 8, 5, (x, y) => x > 6 + Math.abs(y - 3) ? -1 : y === 1 ? 0xf5ffeb : y === 5 ? 0x24736b : 0x68e7c7);
    p.set(1, 0, 0xffeea3);
  },
  lost: (p) => { p.fill(3, 4, 5, 8, () => 0xe8dcc0); p.flame(4, 3.4, 3.6, 3, 2, T.gold); },
  lamp: (p) => { p.flame(4.5, 8, 8, 6, 1, T.gold); },
  man: (p) => { p.fill(1, 0, 3, 1, () => 0xe0bc94); p.fill(0, 2, 4, 4, (x, y) => (y < 4 && (x === 0 || x === 4) ? -1 : 0x6f9cc0)); }, // 隅の地図の人。広げた地図の絵のままだと、集まった所で重なる
  spoor: (p) => {
    p.fill(1, 1, 7, 7, (x, y) => Math.abs(x - 4) + Math.abs(y - 4) < 4.6 && Math.abs(x - 4) + Math.abs(y - 4) > 2.1 ? 0xffca67 : 0);
    p.fill(3, 3, 5, 5, () => 0x942a1a);
  },
  giant: p => {
    p.poly([[4, 0], [8, 4], [4, 8], [0, 4]], T.blood, 0.72);
    p.fill(2, 2, 6, 6, (x, y) => Math.abs(x - 4) + Math.abs(y - 4) <= 2 ? 0xffc975 : -1);
  },
  foe: (p) => { p.fill(0, 0, 2, 2, () => 0xd0412c); },
  horde: (p) => { p.poly([[4, 0.6], [8, 7.6], [0.2, 7.6]], T.blood, 0.62); p.set(4, 3, 0xffe8c0); p.set(4, 4, 0xffe8c0); p.set(4, 6, 0xffe8c0); },
};
// 同じ土地の四件には固定した番号を振る。一人片づいても、残りの番号は変えない。
const digits = [[2,6,2,2,7],[7,1,7,4,7],[7,1,7,1,7],[5,5,7,1,1]];
for (const [i, rows] of digits.entries()) MARKS['night'+i] = p => {
  p.fill(0,0,8,8,(x,y) => {
    if (Math.abs(x-4)+Math.abs(y-4)>6) return -1;
    if (x>=3 && x<=5 && y>=2 && y<=6 && (rows[y-2] & (1<<(5-x)))) return 0xfff5de;
    return x===0 || x===8 || y===0 || y===8 || Math.abs(x-4)+Math.abs(y-4)===6 ? 0xcaa0df : 0x44224d;
  });
};
export const nightPin = (q:Hunt): string => 'night'+HUNTS.filter(h=>h.land===q.land).indexOf(q);

const baked = new Map<string, HTMLCanvasElement>();
export function mark(id: string): HTMLCanvasElement {
  let c = baked.get(id); if (c) return c;
  const n = id === 'foe' ? 3 : id === 'man' ? 5 : 9, a = new Pix(n); MARKS[id](a); const m = n + 2; c = document.createElement('canvas'); c.width = c.height = m; const x = c.getContext('2d')!;
  for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) { const v = a.get(i - 1, j - 1), e = v < 0 && (a.get(i, j - 1) >= 0 || a.get(i - 2, j - 1) >= 0 || a.get(i - 1, j) >= 0 || a.get(i - 1, j - 2) >= 0); if (v >= 0 || e) { x.fillStyle = `#${(e ? 0x17100c : v).toString(16).padStart(6, '0')}`; x.fillRect(i, j, 1, 1); } }
  baked.set(id, c); return c;
}
const spotMark = (k: string): string => (k === 'npc' || k === 'chest' || k === 'post' || k === 'gate' ? k : 'spot');
/** 歩ける所か。 */
const walk = (z: Zone, x: number, y: number): boolean => { if (x < 0 || y < 0 || x >= GRID_W || y >= GRID_W) return false; const n = z.nav[Math.floor(x) + Math.floor(y) * GRID_W]; return n === FREE || n === WATERY; };
/** 地形の一画素。ox, oy は紙の上の画素（網目をそろえる）、d は画素の幅（マス）。 */
function ink(z: Zone, gx: number, gy: number, ox: number, oy: number, d: number, paper: boolean): number {
  const at = (x: number, y: number): number => (x < 0 || y < 0 || x >= GRID_W || y >= GRID_W ? SOLID : z.nav[Math.floor(x) + Math.floor(y) * GRID_W]), n = at(gx, gy), s = z.ground[Math.floor(gx) + Math.floor(gy) * GRID_W];
  const open = (q: number): boolean => q === FREE || q === WATERY, hatch = (ox + oy) % 4 === 0;
  const edge = n === SOLID && (open(at(gx - d, gy)) || open(at(gx + d, gy)) || open(at(gx, gy - d)) || open(at(gx, gy + d)));
  const road = s === G_ROAD || s === G_OLDROAD || s === G_PAVE || s === G_BRIDGE, sp = noise(ox, oy, 3);
  if (paper) return n === WATERY ? ((oy + Math.round(Math.sin(ox * 0.7) * 1.2)) % 4 === 0 ? 0x4c6878 : 0x9aa48e) : n === SOLID ? (edge ? 0x3a2618 : hatch ? 0x8a6c48 : 0xa88a5e) : n === SHUT ? 0x8a3a24 : n !== FREE ? 0x7a5432 : road ? (sp > 0.93 ? 0xcdb488 : 0xe6d3a8) : sp > 0.95 ? 0xa48a5e : 0xc4a978;
  return n === WATERY ? (hatch ? 0x5c8496 : 0x36525f) : n === SOLID ? (edge ? 0x9a8c72 : hatch ? 0x35302a : 0x262220) : n === SHUT ? 0x9a4a2c : n !== FREE ? 0xa87c4c : road ? 0xa8966c : 0x5e5644;
}

const S = GRID_W / N;
export interface MapPin { x: number; y: number; point: Portal | Spot }
export class MapView {
  way?: Portal | Spot;
  readonly trail = new Trail();
  private base = document.createElement('canvas');
  private seenImg = document.createElement('canvas');
  private seen: Readonly<Uint8Array> = new Uint8Array(0);
  private stamp = -1;
  private nav = -1;
  private surveyStamp = -1;
  readonly mini = document.createElement('canvas');
  constructor() { for (const c of [this.base, this.seenImg]) c.width = c.height = N; this.mini.className = 'mini'; this.mini.width = this.mini.height = 92; }
  forget(): void { this.trail.set(); this.stamp = this.surveyStamp = -1; this.way = undefined; }

  update(g: Game): void {
    const z = g.zone;
    if (this.stamp !== g.zoneStamp) { this.stamp = g.zoneStamp; this.nav = -1; this.way = undefined; }
    const q = this.way;
    if (q && 'kind' in q && (!spotShown(g, q) || (q.kind === 'note' && g.flags['read:' + q.data]) ||
      (q.kind === 'npc' && !handover(g, q.data!)))) this.way = undefined;
    if (this.nav !== z.navStamp) { this.nav = z.navStamp; this.paint(g); }
    if (this.surveyStamp !== g.survey.stamp) {
      this.surveyStamp = g.survey.stamp;
      this.seen = g.survey.seen;
      this.fog();
    }
    this.trail.update(g);
    this.draw(g, this.mini, 46, false);
  }
  private paint(g: Game): void {
    const ctx = this.base.getContext('2d')!, im = ctx.createImageData(N, N);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const c = ink(g.zone, x * S + S / 2, y * S + S / 2, x, y, S, false); im.data.set([c >> 16, (c >> 8) & 255, c & 255, 255], (x + y * N) * 4); }
    ctx.putImageData(im, 0, 0);
  }
  private fog(): void { const c = this.seenImg.getContext('2d')!, im = c.createImageData(N, N); for (let i = 0; i < N * N; i++) im.data[i * 4 + 3] = this.seen[i] ? 255 : 0; c.putImageData(im, 0, 0); }
  private known(x: number, y: number): boolean { return !!this.seen[Math.floor((x * N) / WORLD_W) + Math.floor((y * N) / WORLD_W) * N]; }

  /** half は映す半分の広さ（地図の点）。0 なら、歩いた所が紙いっぱいに入る広さ。 */
  draw(g: Game, cv: HTMLCanvasElement, half: number, big: boolean, pins?: MapPin[]): void {
    const ctx = cv.getContext('2d')!, W = cv.width, k = N / WORLD_W, z = g.zone;
    let x0 = g.hero.x * k - half, y0 = g.hero.y * k - half, s = W / (half * 2);
    ctx.imageSmoothingEnabled = false;
    const hunts = openHunts(g).filter(h=>h.land===z.id);
    if (big) {
      let ax = N, ay = N, bx = 0, by = 0; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (this.seen[x + y * N] && walk(z, x * S, y * S)) { ax = Math.min(ax, x); bx = Math.max(bx, x); ay = Math.min(ay, y); by = Math.max(by, y); }
      // 紙の端に押し込むと離れた依頼先が重なる。居場所だけを含め、道を見たことにはしない。
      const known = [g.hero,...hunts.map(h=>z.mark(h.at))];
      if (g.sighting) known.push(g.sighting);
      if (g.lost?.zone===z.id) known.push(g.lost);
      for (const p of known) {
        ax=Math.min(ax,p.x*k); ay=Math.min(ay,p.y*k);
        bx=Math.max(bx,p.x*k); by=Math.max(by,p.y*k);
      }
      s = Math.max(1, Math.min(4, W / (Math.max(bx - ax, by - ay) + 14))); x0 = (ax + bx - W / s) / 2; y0 = (ay + by - W / s) / 2;
      this.sheet(z, ctx, W, x0, y0, s);
    } else {
      const w = half * 2;
      ctx.globalCompositeOperation = 'source-over'; ctx.clearRect(0, 0, W, W); ctx.drawImage(this.seenImg, x0, y0, w, w, 0, 0, W, W);
      ctx.globalCompositeOperation = 'source-in'; ctx.drawImage(this.base, x0, y0, w, w, 0, 0, W, W); ctx.globalCompositeOperation = 'source-over';
    }
    const marks = big ? [] as { x: number; y: number }[] : undefined;
    const put = (x: number, y: number, id: string, clamp = false): void => {
      const m = mark(id), r = m.width / 2;
      let X = (x * k - x0) * s, Y = (y * k - y0) * s;
      if (clamp) { X = Math.max(r, Math.min(W - r, X)); Y = Math.max(r, Math.min(W - r, Y)); }
      marks?.push({ x: X, y: Y });
      ctx.drawImage(m, Math.round(X - r), Math.round(Y - r));
    };
    // 行き方は凡例で知っても、手の届く場所は歩いて見てから記す。動く葬列も未踏の先へ出たら隠す。
    const part = localPart(z.id);
    const looking = part && !fitted(g, part.kind);
    for (const q of z.spots) if (this.known(q.x, q.y) && spotShown(g, q)) {
      // 既読の本文と場所は手記に残す。未踏の場所や他の階からは印を出さない。
      const parcel = q.kind === 'keep' || (q.kind === 'npc' && handover(g, q.data!));
      if (parcel || q.kind === 'note') {
        if (!parcel && g.flags['read:' + q.data]) continue;
        put(q.x, q.y, parcel ? 'parcel' : beside[q.data!] ? 'seal' : 'leaf');
        pins?.push({ x: (q.x * k - x0) * s / W, y: (q.y * k - y0) * s / W, point: q });
        continue;
      }
      const icon = looking && part.spot === q.id ? 'salvage' : !big && q.kind === 'npc' ? 'man' : spotMark(q.kind);
      put(q.x, q.y, icon);
    }
    if (looking && !part.spot) {
      const net = z.mark('fishnet');
      if (this.known(net.x, net.y)) put(net.x, net.y, 'salvage');
    }
    for (const p of z.portals) if (this.known(p.x, p.y)) {
      put(p.x, p.y, p.look);
      pins?.push({ x: (p.x * k - x0) * s / W, y: (p.y * k - y0) * s / W, point: p });
    }
    if (g.sighting && (big || this.known(g.sighting.x, g.sighting.y))) put(g.sighting.x, g.sighting.y, 'spoor', big);
    if (g.lost?.zone === z.id) put(g.lost.x, g.lost.y, 'lost', true);
    if (z.id === 'home') { const l = z.mark('lamp'); put(l.x, l.y, 'lamp', true); if (g.plan && g.plan.day - g.day <= 1) for (const r of !g.horde ? g.plan.roads : g.horde.lull > 0 ? nextRoads(g.horde) : g.horde.roads) { const e = z.mark(`road${r}`); put(e.x, e.y, 'horde', true); } }
    // 最後の波が来てなお長引いたら、地図の端にも残兵を示す。
    const late = g.horde && !g.horde.lull && g.horde.last >= LAST_CALL;
    for (const f of g.foes) { if (f.state === 'dead' || f.hidden) continue; if (f.horde || (f.state !== 'sleep' && Math.hypot(f.x - g.hero.x, f.y - g.hero.y) < 420)) put(f.x, f.y, f.rank === 3 ? 'boss' : GIANTS[f.kind] ? 'giant' : 'foe', f.rank === 3 || !!GIANTS[f.kind] || !!(late && f.horde)); }
    const heroX = (g.hero.x*k-x0)*s, heroY = (g.hero.y*k-y0)*s;
    for (const h of hunts) {
      const p = z.mark(h.at), dx=(p.x-g.hero.x)*k*s, dy=(p.y-g.hero.y)*k*s;
      const m = mark(nightPin(h));
      const u = big ? 1 : Math.min(1,(half-6)/Math.max(1,Math.abs(dx),Math.abs(dy)));
      const x=Math.round(heroX+dx*u), y=Math.round(heroY+dy*u);
      // 現地に着いた時は自分の矢印の下に隠さず、すぐ脇に出す。
      const aside = Math.max(Math.abs(dx),Math.abs(dy))<13;
      const py = y + (aside ? (y > W / 2 ? -13 : 13) : 0);
      marks?.push({ x, y: py });
      ctx.drawImage(m, x - 5, py - 5);
    }
    // 自分で立てた旗と荷探しの印を消さない。未踏の出口まで測量してしまわない。
    const target = this.trail.step;
    if (target && (big || !this.way) && this.known(target.x, target.y)) {
      const tx = (target.x * k - x0) * s, ty = (target.y * k - y0) * s;
      const x = tx - heroX, y = ty - heroY;
      const u = Math.min(1, (W / 2 - 7) / Math.max(1, Math.abs(x), Math.abs(y)));
      const dx = big ? tx + (tx < W / 2 ? 9 : -9) : heroX + u * x;
      const dy = big ? ty + (ty < W / 2 ? 8 : -8) : heroY + u * y;
      if (big || Math.hypot(x, y) >= 10) {
        ctx.drawImage(mark('trail'), Math.round(dx) - 5, Math.round(dy) - 5);
        marks?.push({ x: dx, y: dy });
      }
    }
    if (!big && this.way) {
      // 四隅でも方角を変えない。入口まで来たら矢じりに旗を重ねない。
      const dx = (this.way.x - g.hero.x) * k * s, dy = (this.way.y - g.hero.y) * k * s;
      const d = Math.max(Math.abs(dx), Math.abs(dy));
      if (d > 2) {
        const u = Math.max(13, Math.min(W / 2 - 6, d)) / d;
        ctx.drawImage(mark('way'), Math.round(heroX + u * dx) - 5, Math.round(heroY + u * dy) - 5);
      }
    }
    if (marks) {
      marks.push({ x: heroX, y: heroY });
      const corner = rosePosition(W, marks, (x, y) => {
        const u = x0 + x / s, v = y0 + y / s;
        // 歩ける所と水面を避ける。縁に引いた斜線まで含めると、余白があっても記号が消える。
        return walk(z, u * S, v * S) && !!this.seen[Math.floor(u) + Math.floor(v) * N];
      });
      if (corner) drawRose(ctx, corner);
    }
    bearing(ctx, Math.round((g.hero.x * k - x0) * s), Math.round((g.hero.y * k - y0) * s), g.hero.aim);
  }
  /** 広げた地図の地形。紙の画素のまま描き、歩いた所の縁は墨がかすれて終わる。 */
  private sheet(z: Zone, ctx: CanvasRenderingContext2D, W: number, x0: number, y0: number, s: number): void {
    const im = ctx.createImageData(W, W);
    // 網目は歩ける所の縁のまわりだけ。奥まで塗ると、土地の外の四角い端が見える。
    const near = new Uint8Array(N * N), R = Math.ceil(9 / s) + 1; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (walk(z, x * S + S / 2, y * S + S / 2)) for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) if (i * i + j * j <= R * R && x + i >= 0 && x + i < N && y + j >= 0 && y + j < N) near[x + i + (y + j) * N] = 1;
    const seen = (x: number, y: number): number => { x = Math.floor(x); y = Math.floor(y); return x < 0 || y < 0 || x >= N || y >= N ? 0 : this.seen[x + y * N] & near[x + y * N]; };
    for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
      const mx = x0 + x / s, my = y0 + y / s, sp = noise(x, y, 1), far = 3.2 * noise(x >> 1, y >> 1, 9);
      const c = seen(mx, my) && seen(mx + far, my) && seen(mx - far, my) && seen(mx, my + far) && seen(mx, my - far) ? ink(z, mx * S, my * S, x, y, S / s, true) : sp > 0.97 ? 0x8c7048 : noise(x >> 3, y >> 3, 4) > 0.8 && sp > 0.5 ? 0xa3865a : 0xaa8e60;
      im.data.set([c >> 16, (c >> 8) & 255, c & 255, 255], (x + y * W) * 4);
    }
    ctx.putImageData(im, 0, 0);
  }
}
