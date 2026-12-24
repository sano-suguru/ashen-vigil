// 地図を描く。ミニマップは主人公のまわりだけ、手帳の地図は歩いた所の広さに合わせた縮尺で描く。
// どちらも踏んだ所だけを描き、世界の端も枠も描かない（世界全体の大きさが分からないように）。
// 手帳の地図の地面は、起動の画面の地図と同じドット絵（src/ui/atlas.ts）で描く。
// ミニマップには木や山の記号を描かない（近くの死者や薬草の点が埋もれる）。範囲の外を指す矢印も出さない
// （選んだ住民と届け先は、画面の端の矢印で示している）。
import { followers } from '../game/travel';
import { personAt } from '../game/whereabouts';
import type { Game } from '../game/game';
import { WORLD_W, WORLD_H, GRID_W, GRID_H, CELL, EXPLORE_W, EXPLORE_H, EXPLORE_CELL, RING_R, HOLY_WALL } from '../game/constants';
import { G_WATER, G_FORD, G_BRIDGE, G_ROAD, G_OLDROAD, G_PAVE, G_HOLY, G_FOREST, G_GRAVE, G_RUIN, G_SWAMP, G_WASTE, G_ROCK, G_BATTLE, G_FIELD, G_TILLED } from '../world/world';
import { starMap } from '../game/lore';
import * as Miasma from '../game/miasma';
import * as Hero from '../game/hero';
import * as Skills from '../game/skills';
import { fbm } from '../core/rng';
import { Atlas, PX as A_PX, D as A_D, AW, AH, shadeOf, level } from './atlas';

/** 地図の下地（まだ踏んでいない所）の色。真っ黒にするとマスの境目がくっきり出て塗り残しに見えるので、枠の鉄に合う灰の積もったような暗い灰茶にする。 */
export const MAP_BG = '#1d1a16';
const BG = [29, 26, 22];
/** ミニマップの 1 ピクセルが表す広さ（地面のマス 1 つ）。180×106 で、画面のおよそ 2.6 倍の広さが見える。 */
export const MINI_UNIT = CELL;
/** 手帳の地図を、ドット絵の地図の何倍で描くか（大きい順に、収まる物を選ぶ。2 倍で横およそ 3000 の広さ）。 */
const MAP_ZOOMS = [2, 1];
/** 縁を下地の色へ溶かす帯の幅（ピクセル。3 の倍数）。 */
const FADE_W = 18;
/** ミニマップの溶かす帯は細くする。高さ 106 で、自分の集落の真ん中に立った時に柵の輪（RING_R）が帯の内に収まるように。 */
const MINI_FADE_W = 12;
/** 霧の縁の点描に使う 4×4 の閾値（ドット絵らしく、なめらかなぼかしにしない）。 */
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);

/** 地面の色（マス 1 つにつき RGB）。世界ごとに一度だけ作る。水の上でない所は、起動の画面の地図と同じ三段の明るさで陰をつける。 */
export interface Ground {
  rgb: Uint8Array; fog: Float32Array; fogKey: number; heroCell: number;
  /** 手帳の地図に使う、世界全体のドット絵（AW×AH の RGBA）。手帳の地図を初めて開いた時に作る。 */
  atlas: Uint8ClampedArray | null;
  /** 世界の端の霧（踏んだ所のマスごとに 0..1。端に近いほど 0）。初めて霧を作る時に作る。 */
  edge: Float32Array | null;
}

export function buildGround(g: Game): Ground {
  const rgb = new Uint8Array(GRID_W * GRID_H * 3);
  // 高さはマスごとに一度だけ測る。坂の向きは、起動の画面の地図と同じく北西へ 32 単位（マス 4 つ）の所と比べる。
  const terrain = g.world.terrain, step = A_PX / CELL;
  const h = new Float32Array(GRID_W * GRID_H);
  for (let gy = 0; gy < GRID_H; gy++)
    for (let gx = 0; gx < GRID_W; gx++) h[gx + gy * GRID_W] = terrain.hAt((gx + 0.5) * CELL, (gy + 0.5) * CELL);
  const water = g.world.water.edge;
  for (let i = 0; i < GRID_W * GRID_H; i++) {
    const gr = g.world.ground[i];
    let col = [70, 74, 56];
    if (gr === G_WATER) {
      // 深い所ほど暗く（川の真ん中・湖の奥）。
      const t = Math.min(1, Math.max(0, -water[i] / 18));
      col = [50 - 20 * t, 66 - 22 * t, 74 - 20 * t];
    } else if (gr === G_FORD) col = [86, 92, 86]; // 浅瀬：明るい水と石
    else if (gr === G_BRIDGE) col = [126, 104, 74]; // 橋：板の色
    else if (gr === G_ROAD) col = [104, 96, 78];
    else if (gr === G_OLDROAD) col = [88, 86, 66]; // 古い街道：草に埋もれかけた筋
    else if (gr === G_PAVE) col = [112, 108, 100]; // 石畳
    else if (gr === G_HOLY) col = [150, 145, 132]; // 白い敷石
    else if (gr === G_FOREST) col = [48, 56, 42];
    else if (gr === G_GRAVE) col = [84, 78, 70];
    else if (gr === G_RUIN) col = [64, 56, 46];
    else if (gr === G_SWAMP) col = [52, 62, 52];
    else if (gr === G_WASTE) col = [40, 37, 35];
    else if (gr === G_ROCK) col = [96, 94, 86];
    else if (gr === G_BATTLE) col = [84, 70, 54];
    else if (gr === G_FIELD) col = [90, 86, 60];
    else if (gr === G_TILLED) col = [86, 72, 50]; // 耕された畑
    if (gr !== G_WATER && gr !== G_FORD && gr !== G_BRIDGE) {
      const gx = i % GRID_W, gy = (i - gx) / GRID_W;
      const t = level(shadeOf(h[i], h[Math.max(0, gx - step) + Math.max(0, gy - step) * GRID_W]));
      col = [col[0] * t, col[1] * t, col[2] * t];
    }
    rgb[i * 3] = Math.min(255, col[0]); rgb[i * 3 + 1] = Math.min(255, col[1]); rgb[i * 3 + 2] = Math.min(255, col[2]);
  }
  return { rgb, fog: new Float32Array(EXPLORE_W * EXPLORE_H), fogKey: -1, heroCell: -1, atlas: null, edge: null };
}

/** 踏んだ所を 3 度ならした濃さ（0..1）。踏んだ所の縁が、霧の中へ溶けていくように。踏んだ所が増えた時だけ作り直す。 */
function fogField(g: Game, gd: Ground): Float32Array {
  // 踏んだ所は主人公のまわりにしか増えないので、主人公が同じマスにいる間は数え直さない。
  const cell = Math.floor(g.body.x / EXPLORE_CELL) + Math.floor(g.body.y / EXPLORE_CELL) * EXPLORE_W;
  if (cell === gd.heroCell && gd.fogKey >= 0) return gd.fog;
  gd.heroCell = cell;
  let key = 0;
  for (let i = 0; i < g.explored.length; i++) key += g.explored[i];
  if (key === gd.fogKey) return gd.fog;
  gd.fogKey = key;
  const W = EXPLORE_W, H = EXPLORE_H;
  let a = new Float32Array(W * H), t = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++) a[i] = g.explored[i];
  for (let pass = 0; pass < 3; pass++) {
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        let sum = 0;
        for (let dy = -1; dy <= 1; dy++)
          for (let dx = -1; dx <= 1; dx++) {
            const X = x + dx, Y = y + dy;
            if (X >= 0 && Y >= 0 && X < W && Y < H) sum += a[X + Y * W];
          }
        t[x + y * W] = sum / 9;
      }
    [a, t] = [t, a];
  }
  // 世界の端は霧に溶かす（まっすぐな切れ目で世界の果てが分からないように）。
  if (!gd.edge) gd.edge = edgeField(g);
  for (let i = 0; i < W * H; i++) a[i] *= gd.edge[i];
  gd.fog = a;
  return a;
}

/**
 * 世界の端の霧（踏んだ所のマスごと）。端から離れるほど 1 に近づき、端では 0。
 * 霧の入り込む深さは土地で決める：低い所ほど、まわりより窪んだ谷ほど深く入り込む（霧は低い所に溜まる）。
 * 高さが端に沿ってあまり変わらない所（高地が続く端など）でもまっすぐにならないよう、霧の舌（なめらかなノイズ）で深さを揺らす。
 * 端から晴れ始めるまで（start）はおよそ 40〜400、そこから晴れきるまで（depth）は 200〜600。
 */
function edgeField(g: Game): Float32Array {
  const W = EXPLORE_W, H = EXPLORE_H, C = EXPLORE_CELL, terrain = g.world.terrain, seed = g.world.seed + 4111;
  const h = new Float32Array(W * H);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) h[x + y * W] = terrain.hAt((x + 0.5) * C, (y + 0.5) * C);
  const e = new Float32Array(W * H);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = x + y * W;
      let sum = 0, n = 0;
      for (let dy = -3; dy <= 3; dy++)
        for (let dx = -3; dx <= 3; dx++) {
          const X = x + dx, Y = y + dy;
          if (X >= 0 && Y >= 0 && X < W && Y < H) { sum += h[X + Y * W]; n++; }
        }
      const low = Math.max(0, 0.65 - h[i]) + Math.max(0, sum / n - h[i]) * 10;
      // 霧の舌：数マス（150〜250 単位）ごとに深く入り込んだり退いたりする。
      // 深さは 200〜600 に収める（低い谷でも、踏んだ所が端から遠くまで消えないように）。
      const tongue = fbm(x / 6, y / 6, seed, 3);
      const depth = Math.min(600, 200 + 900 * low + 700 * Math.max(0, tongue - 0.35));
      const d = Math.min((x + 0.5) * C, (y + 0.5) * C, WORLD_W - (x + 0.5) * C, WORLD_H - (y + 0.5) * C);
      // 霧が晴れ始める所も揺らす（一番外の薄い点まで、端に沿って並ばないように）。
      const start = 40 + 520 * fbm(x / 4, y / 4, seed + 7, 3) * fbm(x / 9, y / 9, seed + 13, 2);
      e[i] = Math.min(1, Math.max(0, (d - start) / depth));
    }
  return e;
}

/** 世界の (wx, wy) の、踏んだ所の濃さを霧の明るさ（0..1）にしたもの。まわりの 4 つのマスから混ぜる（世界の外は 0）。 */
function fogAt(fog: Float32Array, wx: number, wy: number): number {
  const W = EXPLORE_W, H = EXPLORE_H;
  const fx = wx / EXPLORE_CELL - 0.5, fy = wy / EXPLORE_CELL - 0.5;
  const ix = Math.floor(fx), iy = Math.floor(fy), tx = fx - ix, ty = fy - iy;
  const inX0 = ix >= 0 && ix < W, inX1 = ix + 1 >= 0 && ix + 1 < W, inY0 = iy >= 0 && iy < H, inY1 = iy + 1 >= 0 && iy + 1 < H;
  const f00 = inX0 && inY0 ? fog[ix + iy * W] : 0, f10 = inX1 && inY0 ? fog[ix + 1 + iy * W] : 0;
  const f01 = inX0 && inY1 ? fog[ix + (iy + 1) * W] : 0, f11 = inX1 && inY1 ? fog[ix + 1 + (iy + 1) * W] : 0;
  const f = (f00 * (1 - tx) + f10 * tx) * (1 - ty) + (f01 * (1 - tx) + f11 * tx) * ty;
  return Math.min(1, Math.max(0, (f - 0.04) / 0.56));
}

/** 不透明な地面のピクセルに、印と縁の暗さを重ねる。座標と大きさは整数。 */
export class MapPixels {
  readonly image: ImageData;
  private color = 0;
  globalAlpha = 1;

  constructor(w: number, h: number) { this.image = new ImageData(w, h); }
  set fillStyle(hex: string) { this.color = parseInt(hex.slice(1), 16); }

  fillRect(x: number, y: number, w: number, h: number): void {
    const { width, height, data } = this.image;
    const a = this.globalAlpha, c = this.color;
    for (let j = Math.max(y, 0); j < Math.min(y + h, height); j++) {
      for (let i = Math.max(x, 0); i < Math.min(x + w, width); i++) {
        const at = (j * width + i) * 4;
        data[at] = (c >> 16) * a + data[at] * (1 - a);
        data[at + 1] = (c >> 8 & 255) * a + data[at + 1] * (1 - a);
        data[at + 2] = (c & 255) * a + data[at + 2] * (1 - a);
      }
    }
  }
}

/** 世界の (x0, y0) を左上に、1 単位を k ピクセルで、w×h の中に描く。 */
interface View { x0: number; y0: number; k: number; w: number; h: number }

/** 地面を描く（ミニマップ）。踏んだ所ははっきり、その縁は暗くなりながら点描で霧へ溶け、その先は下地の色。 */
function drawGround(ctx: MapPixels, g: Game, gd: Ground, v: View): void {
  const fog = fogField(g, gd);
  const img = ctx.image;
  const d = img.data, rgb = gd.rgb;
  for (let py = 0; py < v.h; py++) {
    const wy = v.y0 + (py + 0.5) / v.k;
    const gy = Math.floor(wy / CELL);
    for (let px = 0; px < v.w; px++) {
      const o = (px + py * v.w) * 4;
      const wx = v.x0 + (px + 0.5) / v.k;
      const b = fogAt(fog, wx, wy);
      const gx = Math.floor(wx / CELL);
      let r = BG[0], gg = BG[1], bb = BG[2];
      // 点描の模様は世界に貼りつける（ミニマップが動いても模様が泳がないように）。
      if (b > 0 && gx >= 0 && gy >= 0 && gx < GRID_W && gy < GRID_H && (b >= 1 || b > BAYER[(gx & 3) + (gy & 3) * 4])) {
        const c = (gx + gy * GRID_W) * 3, m = 0.45 + 0.55 * b;
        r = BG[0] + (rgb[c] - BG[0]) * m; gg = BG[1] + (rgb[c + 1] - BG[1]) * m; bb = BG[2] + (rgb[c + 2] - BG[2]) * m;
      }
      d[o] = r; d[o + 1] = gg; d[o + 2] = bb; d[o + 3] = 255;
    }
  }
}

/**
 * 地面を描く（手帳の地図）。起動の画面と同じドット絵の地図を、ドット 1 つを n×n ピクセルにして描く。
 * 霧はドットごとに決め、点描の模様もドットに貼りつける（ドットが欠けたり割れたりしないように）。
 * `ax0`・`ay0` は左上のドット（世界の外を指してもよい。外は下地の色）。
 */
function drawAtlasGround(ctx: MapPixels, g: Game, gd: Ground, v: View, ax0: number, ay0: number, n: number): void {
  const fog = fogField(g, gd);
  const atlas = prepareAtlas(g, gd);
  const img = ctx.image;
  const d = img.data;
  const cols = Math.ceil(v.w / n), rows = Math.ceil(v.h / n);
  for (let j = 0; j < rows; j++) {
    const ay = ay0 + j;
    for (let i = 0; i < cols; i++) {
      const ax = ax0 + i;
      let r = BG[0], gg = BG[1], bb = BG[2];
      if (ax >= 0 && ay >= 0 && ax < AW && ay < AH) {
        const b = fogAt(fog, ((ax + 0.5) * A_PX) / A_D, ((ay + 0.5) * A_PX) / A_D);
        if (b > 0 && (b >= 1 || b > BAYER[(ax & 3) + (ay & 3) * 4])) {
          const c = (ax + ay * AW) * 4, m = 0.45 + 0.55 * b;
          r = BG[0] + (atlas[c] - BG[0]) * m; gg = BG[1] + (atlas[c + 1] - BG[1]) * m; bb = BG[2] + (atlas[c + 2] - BG[2]) * m;
        }
      }
      for (let sy = 0; sy < n; sy++) {
        const py = j * n + sy;
        if (py >= v.h) break;
        for (let sx = 0; sx < n; sx++) {
          const px = i * n + sx;
          if (px >= v.w) break;
          const o = (px + py * v.w) * 4;
          d[o] = r; d[o + 1] = gg; d[o + 2] = bb; d[o + 3] = 255;
        }
      }
    }
  }
}

/**
 * 手帳の地図に使う世界全体のドット絵を作る（作ってあればそれを返す）。30〜40ms かかるので、
 * 手帳を開いた時に作ると引っかかる。UI がゲームの空いている時に先に呼んでおく（src/ui/ui.ts）。
 */
export function prepareAtlas(g: Game, gd: Ground): Uint8ClampedArray {
  if (!gd.atlas) {
    const a = new ImageData(AW, AH);
    new Atlas(g.world).paint(a, true, true, true);
    gd.atlas = a.data;
  }
  return gd.atlas;
}

/** 印を描く。local はミニマップ（近くの死者・技で見える物も描く）。 */
function drawMarks(ctx: MapPixels, g: Game, v: View, tracked: number | null, local: boolean): void {
  const u = local ? 1 : 1.5;
  const px = (x: number) => (x - v.x0) * v.k, py = (y: number) => (y - v.y0) * v.k;
  // 手帳の地図は地面がドット絵で賑やかなので、印に 1 ピクセルの暗い縁をつける（印をすべて集め、縁を先に、色を後に描く）。
  const rects: [number, number, number, string][] = [];
  const rect = (X: number, Y: number, z: number, col: string) => {
    if (X < -z || Y < -z || X > v.w || Y > v.h) return;
    if (local) { ctx.fillStyle = col; ctx.fillRect(X, Y, z, z); } else rects.push([X, Y, z, col]);
  };
  const dot = (x: number, y: number, s: number, col: string) => {
    const z = Math.max(1, Math.round(s * u));
    rect(Math.round(px(x) - z / 2), Math.round(py(y) - z / 2), z, col);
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
    const r = (st.holy ? HOLY_WALL : RING_R) * v.k;
    // 手帳の地図の輪は、点を 2 ピクセルにして明るくする（木の点に紛れないように）。
    const n = local ? (r > 12 ? 32 : 16) : Math.max(16, Math.round((r * Math.PI * 2) / 9));
    const z = local ? 1 : 2, ringCol = !local && st.id === g.homeSid && !fallen ? '#f0d890' : col;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      rect(Math.round(px(st.x) + Math.cos(a) * r - (z - 1) / 2), Math.round(py(st.y) + Math.sin(a) * r - (z - 1) / 2), z, ringCol);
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
    // 技で見えるようになる物：「集める」60 で近くの薬草、「狩る」60 で近くの獣。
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
  const at = tr && personAt(g, tr); // 騎士は体の所。獣の姿で出ている間は印を出さない
  if (at) {
    const b = at.inside != null ? g.building(at.inside) : null;
    const x = b ? b.x : at.x, y = b ? b.y : at.y;
    // ミニマップでは点滅させる。手帳の地図は開いた時に一度だけ描くので、点滅させずに必ず描く。
    const blink = !local || Math.floor(performance.now() / 300) % 2 === 0;
    if (blink) dot(x, y, 4, '#e0c070');
  }
  dot(g.body.x, g.body.y, 3, '#ffffff');
  if (local) return;
  ctx.fillStyle = '#14110e';
  for (const [X, Y, z] of rects) ctx.fillRect(X - 1, Y - 1, z + 2, z + 2);
  for (const [X, Y, z, col] of rects) { ctx.fillStyle = col; ctx.fillRect(X, Y, z, z); }
}

/** 縁を下地の色へ段々に溶かす（四角い枠の端で世界が切れて見えないように）。 */
function fadeEdges(ctx: MapPixels, w: number, h: number, fadeW = FADE_W): void {
  const steps = fadeW / 3, band = 3;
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
export function drawMinimap(ctx: MapPixels, g: Game, ground: Ground, tracked: number | null, camAngle = 0): void {
  const w = ctx.image.width, h = ctx.image.height;
  // マス 1 つ = 1 ピクセルに揃え、地面がにじまないようにする。
  const x0 = (Math.round(g.body.x / MINI_UNIT) - w / 2) * MINI_UNIT;
  const y0 = (Math.round(g.body.y / MINI_UNIT) - h / 2) * MINI_UNIT;
  const v: View = { x0, y0, k: 1 / MINI_UNIT, w, h };
  drawGround(ctx, g, ground, v);
  const fx = Math.round((g.body.x - x0) / MINI_UNIT), fy = Math.round((g.body.y - y0) / MINI_UNIT);
  viewFan(ctx, fx, fy, camAngle);
  drawMarks(ctx, g, v, tracked, true);
  fadeEdges(ctx, w, h, MINI_FADE_W);
  edgeStars(ctx, g, v);
}

/** 画面の上が地図のどちらか（カメラの向き `a` のとき、ワールドの向き）。 */
const screenUp = (a: number) => ({ x: -Math.sin(a), y: -Math.cos(a) });

/**
 * 見ている向きの扇形：主人公から画面の上の向きへ、薄い光の扇（ドットで。遠いほど淡く）。
 * ミニマップは北が上のまま回さないので、カメラを回した時に、画面の上が地図のどちらかをこれで示す。
 * 主人公の向き（マウスの方）ではなく、W で進む向き。
 */
function viewFan(ctx: MapPixels, cx: number, cy: number, a: number): void {
  const u = screenUp(a), R = 22, half = (34 * Math.PI) / 180, cosH = Math.cos(half);
  ctx.fillStyle = '#f0e6c8';
  for (let y = -R; y <= R; y++)
    for (let x = -R; x <= R; x++) {
      const d = Math.hypot(x, y);
      if (d < 2.5 || d > R) continue;
      if ((x * u.x + y * u.y) / d < cosH) continue;
      ctx.globalAlpha = 0.46 * (1 - d / R) + 0.08;
      ctx.fillRect(cx + x, cy + y, 1, 1);
    }
  ctx.globalAlpha = 1;
}

/** 見えた目印（★）がミニマップの外にあれば、縁のその方向に薄く出す（地平線の向こうに見えている物）。 */
function edgeStars(ctx: MapPixels, g: Game, v: View): void {
  const stars = starMap(g);
  const cx = v.w / 2, cy = v.h / 2, m = 4;
  for (const s of g.world.sites) {
    if (s.special == null || (!g.sighted.includes(s.id) && !stars)) continue;
    const dx = (s.x - v.x0) * v.k - cx, dy = (s.y - v.y0) * v.k - cy;
    if (Math.abs(dx) < cx - m && Math.abs(dy) < cy - m) continue;
    const t = Math.min((cx - m) / Math.max(1e-6, Math.abs(dx)), (cy - m) / Math.max(1e-6, Math.abs(dy)));
    const X = Math.round(cx + dx * t), Y = Math.round(cy + dy * t);
    ctx.globalAlpha = 0.7;
    ctx.fillStyle = s.purified ? '#c8a860' : s.kind === 'origin' ? '#a0d060' : '#e0b060';
    ctx.fillRect(X - 1, Y - 1, 2, 2);
    ctx.fillRect(X - 3, Y - 1, 1, 2); ctx.fillRect(X + 2, Y - 1, 1, 2);
    ctx.fillRect(X - 1, Y - 3, 2, 1); ctx.fillRect(X - 1, Y + 2, 2, 1);
    ctx.globalAlpha = 1;
  }
}

/** 手帳の地図：歩いた所と知っている物が収まる広さに合わせて描く。 */
export function drawFullMap(ctx: MapPixels, g: Game, ground: Ground, tracked: number | null): void {
  const w = ctx.image.width, h = ctx.image.height;
  // 収める物の広さ：歩いた所と印（印だけの広さも別に数え、収まらない時に印を優先する）。
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  let mx0 = Infinity, my0 = Infinity, mx1 = -Infinity, my1 = -Infinity;
  const take = (x: number, y: number) => { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); };
  const mark = (x: number, y: number) => { take(x, y); mx0 = Math.min(mx0, x); my0 = Math.min(my0, y); mx1 = Math.max(mx1, x); my1 = Math.max(my1, y); };
  for (let y = 0; y < EXPLORE_H; y++)
    for (let x = 0; x < EXPLORE_W; x++)
      if (g.explored[x + y * EXPLORE_W]) { take(x * EXPLORE_CELL, y * EXPLORE_CELL); take((x + 1) * EXPLORE_CELL, (y + 1) * EXPLORE_CELL); }
  const stars = starMap(g);
  for (const s of g.world.sites) if ((s.special != null && g.sighted.includes(s.id)) || stars) mark(s.x, s.y);
  for (const st of g.settlements) if (st.seen || st.id === g.homeSid) mark(st.x, st.y);
  mark(g.body.x, g.body.y);
  // 縮尺はドット絵の地図の整数倍にする（ドットの大きさが揃うように）。縁を溶かす帯より広い余白を取って収まる、いちばん大きい倍率。
  // 1 倍でも世界の横幅より狭いので、世界の端は最後まで描かない。
  const pad = FADE_W + 8, dpu = A_D / A_PX;
  const n = MAP_ZOOMS.find((z) => (x1 - x0) * z * dpu <= w - pad * 2 && (y1 - y0) * z * dpu <= h - pad * 2) ?? 1;
  // 左上のドット。真ん中を合わせ、1 倍でも収まらない時は、印（無理なら主人公）が枠の内に残るようにずらす（歩いた所の端は切れてよい）。
  const place = (lo: number, hi: number, mlo: number, mhi: number, me: number, size: number) => {
    const m = 4;
    let s0 = Math.round(((lo + hi) / 2) * dpu - size / 2);
    const a = mlo * dpu, b = mhi * dpu;
    if (b - a <= size - m * 2) s0 = Math.min(Math.max(s0, Math.ceil(b + m - size)), Math.floor(a - m));
    else s0 = Math.min(Math.max(s0, Math.ceil(me * dpu + m - size)), Math.floor(me * dpu - m));
    return s0;
  };
  const ax0 = place(x0, x1, mx0, mx1, g.body.x, w / n), ay0 = place(y0, y1, my0, my1, g.body.y, h / n);
  const v: View = { x0: ax0 / dpu, y0: ay0 / dpu, k: n * dpu, w, h };
  drawAtlasGround(ctx, g, ground, v, ax0, ay0, n);
  // 印は縁を溶かした後に描く（縁の近くに来た印が薄れて消えないように）。
  fadeEdges(ctx, w, h);
  drawMarks(ctx, g, v, tracked, false);
}
