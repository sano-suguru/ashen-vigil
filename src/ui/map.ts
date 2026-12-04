// 地図を描く（設計書 §42）。ミニマップは主人公のまわりだけ、手帳の地図は歩いた所の広さに合わせた縮尺で描く。
// どちらも踏んだ所だけを描き、世界の端も枠も描かない（世界全体の大きさが分からないように）。
import { followers } from '../game/travel';
import type { Game } from '../game/game';
import { WORLD_W, WORLD_H, GRID_W, GRID_H, CELL, EXPLORE_W, EXPLORE_H, EXPLORE_CELL, RING_R } from '../game/constants';
import { G_WATER, G_FORD, G_BRIDGE, G_ROAD, G_FOREST, G_GRAVE, G_RUIN, G_SWAMP, G_WASTE, G_ROCK, G_BATTLE, G_FIELD } from '../world/world';
import { starMap } from '../game/lore';
import * as Miasma from '../game/miasma';
import * as Hero from '../game/hero';
import * as Skills from '../game/skills';

/** 地図の下地（まだ踏んでいない所）の色。 */
export const MAP_BG = '#121114';
/** ミニマップの 1 画素が表す広さ（地面の格子 1 つ）。240×120 で、画面のおよそ 4 倍の広さが見える。 */
export const MINI_UNIT = CELL;
/** 手帳の地図の、いちばん寄せた時に描く横の広さ（歩き始めでも、ミニマップより少し広く）。 */
const MAP_MIN_SPAN = 2400;

/** 地面の色を格子 1 つにつき 1 画素で焼いた絵。世界ごとに一度だけ作る。 */
export function buildGround(g: Game): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = GRID_W;
  c.height = GRID_H;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(GRID_W, GRID_H);
  for (let i = 0; i < GRID_W * GRID_H; i++) {
    const gr = g.world.ground[i];
    let col = [70, 74, 56];
    if (gr === G_WATER) col = [36, 48, 56];
    else if (gr === G_FORD || gr === G_BRIDGE) col = [80, 76, 64];
    else if (gr === G_ROAD) col = [104, 96, 78];
    else if (gr === G_FOREST) col = [48, 56, 42];
    else if (gr === G_GRAVE) col = [84, 78, 70];
    else if (gr === G_RUIN) col = [64, 56, 46];
    else if (gr === G_SWAMP) col = [52, 62, 52];
    else if (gr === G_WASTE) col = [40, 37, 35];
    else if (gr === G_ROCK) col = [96, 94, 86];
    else if (gr === G_BATTLE) col = [84, 70, 54];
    else if (gr === G_FIELD) col = [90, 86, 60];
    img.data[i * 4] = col[0]; img.data[i * 4 + 1] = col[1]; img.data[i * 4 + 2] = col[2]; img.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

/** 世界の (x0, y0) を左上に、1 単位を k 画素で、w×h の中に描く。 */
interface View { x0: number; y0: number; k: number; w: number; h: number }

/** 踏んだ所の地面だけを描く。 */
function drawGround(ctx: CanvasRenderingContext2D, g: Game, ground: HTMLCanvasElement, v: View): void {
  ctx.fillStyle = MAP_BG;
  ctx.fillRect(0, 0, v.w, v.h);
  const ex0 = Math.max(0, Math.floor(v.x0 / EXPLORE_CELL)), ey0 = Math.max(0, Math.floor(v.y0 / EXPLORE_CELL));
  const ex1 = Math.min(EXPLORE_W - 1, Math.floor((v.x0 + v.w / v.k) / EXPLORE_CELL));
  const ey1 = Math.min(EXPLORE_H - 1, Math.floor((v.y0 + v.h / v.k) / EXPLORE_CELL));
  ctx.save();
  ctx.beginPath();
  const s = EXPLORE_CELL * v.k;
  for (let y = ey0; y <= ey1; y++)
    for (let x = ex0; x <= ex1; x++)
      if (g.explored[x + y * EXPLORE_W]) ctx.rect(Math.floor((x * EXPLORE_CELL - v.x0) * v.k), Math.floor((y * EXPLORE_CELL - v.y0) * v.k), Math.ceil(s) + 1, Math.ceil(s) + 1);
  ctx.clip();
  ctx.drawImage(ground, -v.x0 * v.k, -v.y0 * v.k, WORLD_W * v.k, WORLD_H * v.k);
  ctx.restore();
}

/** 印を描く。local はミニマップ（近くの死者・技で見える物も描く）。 */
function drawMarks(ctx: CanvasRenderingContext2D, g: Game, v: View, tracked: number | null, local: boolean): void {
  const u = local ? 1 : 1.5;
  const px = (x: number) => (x - v.x0) * v.k, py = (y: number) => (y - v.y0) * v.k;
  const dot = (x: number, y: number, s: number, col: string) => {
    const z = Math.max(1, Math.round(s * u));
    const X = Math.round(px(x) - z / 2), Y = Math.round(py(y) - z / 2);
    if (X < -z || Y < -z || X > v.w || Y > v.h) return;
    ctx.fillStyle = col;
    ctx.fillRect(X, Y, z, z);
  };
  const seen = (x: number, y: number) => g.seen(x, y);
  const stars = starMap(g);
  for (const s of g.world.sites) {
    const landmark = s.special != null && g.sighted.includes(s.id);
    if (!seen(s.x, s.y) && !landmark && !stars) continue;
    if (s.special) {
      // 目印は遠くからでも見える（★）。
      const col = s.purified ? '#c8a860' : s.kind === 'origin' ? '#a0d060' : '#e0b060';
      const d = Math.round(2 * u);
      dot(s.x, s.y, 2, col);
      for (const [ox, oy] of [[-d, 0], [d, 0], [0, -d], [0, d]]) dot(s.x + ox / v.k, s.y + oy / v.k, 1, col);
      continue;
    }
    dot(s.x, s.y, 4, s.purified ? '#c8a860' : Miasma.calming(g, s) ? '#8e9070' : s.kind === 'graveyard' ? '#a4a89c' : '#7a6a5e');
  }
  // 知っている集落（訪れたことのある集落。落ちたら廃村の印）。
  for (const st of g.settlements) {
    if (!st.seen && st.id !== g.homeSid) continue;
    const fallen = st.fallen && (st.seen?.fallen ?? false);
    const col = fallen ? '#6a3020' : st.id === g.homeSid ? '#e0c070' : '#9c8040';
    ctx.fillStyle = col;
    const r = RING_R * v.k;
    const n = r > 12 ? 32 : 16;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      ctx.fillRect(Math.round(px(st.x) + Math.cos(a) * r), Math.round(py(st.y) + Math.sin(a) * r), 1, 1);
    }
    if (!fallen) dot(st.x, st.y, st.id === g.homeSid ? 3 : 2, st.id === g.homeSid ? '#f0e0a0' : '#c0b090');
    else dot(st.x, st.y, 2, '#7a6a5e');
  }
  if (local) {
    for (const d of g.undead) {
      if (d.deadT > 0 || !seen(d.x, d.y)) continue;
      if (Math.hypot(d.x - g.body.x, d.y - g.body.y) > 600) continue;
      dot(d.x, d.y, 2, '#c84030');
    }
    // 技で見えるようになる物（§26 E）：「集める」60 で近くの薬草、「狩る」60 で近くの獣。
    const hr = Hero.heroOf(g);
    if (Skills.skill(hr, 'gather') >= 60) {
      for (const p of g.world.props) if (p.kind === 'herb' && p.amount > 0 && Math.abs(p.x - g.body.x) < 900 && Math.abs(p.y - g.body.y) < 900) dot(p.x, p.y, 1, '#8cc070');
    }
    if (Skills.skill(hr, 'hunt') >= 60) {
      for (const a of g.animals) if (a.state !== 'down' && Math.hypot(a.x - g.body.x, a.y - g.body.y) < 1000) dot(a.x, a.y, 2, '#d0a070');
    }
  }
  for (const r of followers(g)) dot(r.x, r.y, 2, '#e8dcc0');
  const tr = g.resident(tracked);
  if (tr && tr.alive) {
    const b = tr.inside != null ? g.building(tr.inside) : null;
    const x = b ? b.x : tr.x, y = b ? b.y : tr.y;
    const blink = Math.floor(performance.now() / 300) % 2 === 0;
    if (blink) dot(x, y, 4, '#e0c070');
  }
  dot(g.body.x, g.body.y, 3, '#ffffff');
}

/** 縁を下地の色へ段々に溶かす（四角い枠の端で世界が切れて見えないように）。 */
function fadeEdges(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const steps = 6, band = 3;
  ctx.fillStyle = MAP_BG;
  for (let i = 0; i < steps; i++) {
    ctx.globalAlpha = 1 - i / steps;
    const o = i * band;
    ctx.fillRect(o, o, w - o * 2, band);
    ctx.fillRect(o, h - o - band, w - o * 2, band);
    ctx.fillRect(o, o + band, band, h - o * 2 - band * 2);
    ctx.fillRect(w - o - band, o + band, band, h - o * 2 - band * 2);
  }
  ctx.globalAlpha = 1;
}

/** ミニマップ：主人公を真ん中に、まわりだけを描く。 */
export function drawMinimap(ctx: CanvasRenderingContext2D, g: Game, ground: HTMLCanvasElement, tracked: number | null): void {
  const w = ctx.canvas.width, h = ctx.canvas.height;
  ctx.imageSmoothingEnabled = false;
  // 格子 1 つ = 1 画素に揃え、地面がにじまないようにする。
  const x0 = (Math.round(g.body.x / MINI_UNIT) - w / 2) * MINI_UNIT;
  const y0 = (Math.round(g.body.y / MINI_UNIT) - h / 2) * MINI_UNIT;
  const v: View = { x0, y0, k: 1 / MINI_UNIT, w, h };
  drawGround(ctx, g, ground, v);
  drawMarks(ctx, g, v, tracked, true);
  fadeEdges(ctx, w, h);
}

/** 手帳の地図：歩いた所と知っている物が収まる広さに合わせて描く。 */
export function drawFullMap(ctx: CanvasRenderingContext2D, g: Game, ground: HTMLCanvasElement, tracked: number | null): void {
  const w = ctx.canvas.width, h = ctx.canvas.height;
  ctx.imageSmoothingEnabled = false;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const take = (x: number, y: number) => { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); };
  for (let y = 0; y < EXPLORE_H; y++)
    for (let x = 0; x < EXPLORE_W; x++)
      if (g.explored[x + y * EXPLORE_W]) { take(x * EXPLORE_CELL, y * EXPLORE_CELL); take((x + 1) * EXPLORE_CELL, (y + 1) * EXPLORE_CELL); }
  const stars = starMap(g);
  for (const s of g.world.sites) if ((s.special != null && g.sighted.includes(s.id)) || stars) take(s.x, s.y);
  for (const st of g.settlements) if (st.seen || st.id === g.homeSid) take(st.x, st.y);
  take(g.body.x, g.body.y);
  // 少し余白を取り、地図の形（横 2：縦 1）に広げる。世界の外にはみ出してもよい（踏んでいないので暗いだけ）。
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  let span = Math.max(MAP_MIN_SPAN, (x1 - x0) * 1.12, (y1 - y0) * 1.12 * (w / h));
  const k = w / span;
  span = w / k;
  const v: View = { x0: cx - span / 2, y0: cy - (h / k) / 2, k, w, h };
  drawGround(ctx, g, ground, v);
  drawMarks(ctx, g, v, tracked, false);
  fadeEdges(ctx, w, h);
}
