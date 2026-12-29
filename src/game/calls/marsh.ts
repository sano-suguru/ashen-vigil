import { MARSHHOLD as M } from '../../world/land/marshhold';
import { stir } from '../awaken';
import { face, pose, type Script } from '../foes';
import type { Game } from '../game';
import { holds } from '../holds';
import type { Foe } from '../types';
import { bearing, type Point, enlist, furniture, gap, offset, site } from './common';

/** 水に沈んだ二つの鐘。近い方から順に鳴る。主の跳び込みで架を落としておけば、その岸は静か。 */
export function* drowned(g: Game, f: Foe): Script {
  const a = face(g, f), center = site(f);
  const bells = holds(g, 'belfry').sort((p, q) => gap(g.hero, p) - gap(g.hero, q));
  pose(f, 'horn', 1.9, 0.52);
  stir(g, 'chime', f, 40);
  for (let i = 0; i < 2; i++) {
    const bell = bells[i] ?? (f.horde ? offset(f, a, -117, i ? 102 : -102) : undefined);
    if (!bell) continue;
    yield 0.54;
    if (!f.horde && bells[i].breaks === undefined) continue;
    stir(g, 'water', bell, 2);
    const d = bearing(bell, center);
    enlist(g, f, 'zombie', offset(bell, d, 59, -29));
    enlist(g, f, i ? 'hanged' : 'zombie', offset(bell, d, 59, 29));
  }
  yield 0.72;
}

/** 沈んだ宿。浮き床の外で足を濡らすと、最後に水を踏んだ位置から膨れた死体が付いてくる。 */
export function* guests(g: Game, f: Foe, empty: boolean): Script {
  const h = g.hero, a = face(g, f);
  pose(f, 'grab', 1.98, 0.69);
  stir(g, 'vermin', f, 25);
  const beds = furniture(g, f, 'marshhold', M.bedstead);
  yield 0.62;
  for (const i of [0, 1]) {
    const bed = beds[i];
    enlist(g, f, 'zombie', bed ? offset(bed, bearing(bed, f), 45) : offset(f, a, -76, i ? 48 : -48));
  }
  if (!empty) {
    const boards = holds(g, 'raft');
    for (let i = 0; i < (f.phase ? 2 : 1); i++) {
      if (!boards.some(p => gap(p, h) <= 50)) {
        const ripple = gap(f, h) > 333 ? offset(f, a, 320) : { x: h.x, y: h.y };
        stir(g, 'water', ripple, 1);
        yield 0.36;
        enlist(g, f, 'bloated', ripple);
      }
    }
  }
  yield 0.56;
}

/** 吊り縄は主から外へ。最初の二本は主人公を挟む。三本目の側だけを鴉が追う。 */
export function* boughs(g: Game, f: Foe): Script {
  const a = face(g, f), ahead = Math.min(206, Math.max(76, gap(f, g.hero)));
  const left = offset(f, a, ahead, -79), right = offset(f, a, ahead, 79);
  pose(f, 'hang', 1.98, 0.81);
  stir(g, 'rope', offset(f, a, 5, -22), 71, left, 5, 'castRope');
  stir(g, 'rope', offset(f, a, 6, 22), 74, right, 5, 'castRope');
  yield 0.81;
  enlist(g, f, 'hanged', left);
  enlist(g, f, 'hanged', right);
  const side = gap(g.hero, left) < gap(g.hero, right) ? -1 : 1;
  const branch = offset(f, a, 48, side * 162);
  stir(g, 'vermin', branch, 43);
  yield 0.47;
  enlist(g, f, 'crow', branch);
  enlist(g, f, f.phase ? 'hanged' : 'crow', offset(branch, a, 49));
  yield 0.57;
}

export const LAMP_TIME = 0.95;

/** 光が最初に当たる衝立。主人公が動いても、合図に描く光と判定に使う光の長さは同じ。 */
export function lamplight(g: Game, from: Point) {
  const a = bearing(from, g.hero), c = Math.cos(a), s = Math.sin(a);
  let r = gap(from, g.hero), screen;
  for (const p of holds(g, 'screen')) {
    const x = p.x - from.x, y = p.y - from.y;
    const d = x*c + y*s;
    if (d <= 0 || d >= r || Math.abs(y*c - x*s) > p.r + 5) continue;
    screen = p;
    r = d;
  }
  return { a, r, screen };
}

/** 三つの灯が主人公を照らす。衝立の陰に入った分、足元から伸びる影が減る。 */
export function* shadows(g: Game, f: Foe): Script {
  const a = face(g, f), h = g.hero;
  const stands = holds(g, 'stand').sort((p, q) => gap(p, h) - gap(q, h)).slice(0, 3);
  const lamps = f.horde ? [-1, 0, 1].map(i => offset(f, a, -157, i * 106)) : stands;
  pose(f, 'heave', 1.74, 1.05);
  for (const lamp of lamps) g.fx({ k: 'stir', text: 'lamp', x: lamp.x, y: lamp.y, z: 28, art: 'lamplight', id: f.id });
  yield LAMP_TIME;
  for (const [i, lamp] of lamps.entries()) {
    if (!f.horde && stands[i].breaks === undefined) continue;
    const { a: d, screen: cover } = lamplight(g, lamp);
    if (cover) stir(g, 'panel', cover, 19);
    else enlist(g, f, 'wraith', offset(h, d, 69));
  }
  yield 0.65;
}

/** 歌の切れ目。動かないまま薬を飲む音には応えない。足音か武器の音を聞いた拍だけ返ってくる。 */
export function* voices(g: Game, f: Foe): Script {
  const a = face(g, f), h = g.hero;
  const pipe = furniture(g, f, 'marshhold', M.organ)[0];
  pose(f, 'guard', 1.45);
  stir(g, 'breath', f, 36);
  if (f.cds.silence === undefined) g.note('歌がやんだ。足音も剣の音も、水の底で二度鳴る。', 'warn');
  f.cds.silence = 1;
  yield 0.53;
  const echo: Point[] = [];
  for (let beat = 0; beat < 2; beat++) {
    let noise: Point | undefined;
    for (let i = 0; i < 7; i++) {
      if (!noise && (h.moving || h.act?.kind === 'dodge' || h.act?.kind === 'attack' || h.act?.kind === 'skill')) {
        noise = { x: h.x, y: h.y };
        stir(g, 'water', noise, 1);
      }
      yield 0.063;
    }
    if (noise) echo.push(noise);
  }
  pose(f, 'horn', 0.9, 0.38);
  stir(g, 'breath', pipe ?? f, 38);
  enlist(g, f, 'hanged', pipe ? offset(pipe, bearing(pipe, f), 49) : offset(f, a, -113));
  for (const p of echo) {
    yield 0.18;
    enlist(g, f, 'wraith', p);
  }
  yield 0.52;
}

/** 水没船から桟橋へ。最後の重い客は船腹が残っている時だけ。岸へ出る所を先回りできる。 */
export function* fares(g: Game, f: Foe): Script {
  const a = face(g, f), h = g.hero;
  const hull = holds(g, 'hulk').sort((p, q) => gap(h, p) - gap(h, q))[0];
  const from = hull ?? offset(f, a, -166, 88);
  const pier = furniture(g, f, 'marshhold', M.quay).sort((p, q) => gap(h, p) - gap(h, q))[0];
  const to = pier ?? offset(f, a, 122, -54);
  const d = bearing(from, to), dist = gap(from, to);
  pose(f, 'heave', 2.12, 0.79);
  stir(g, 'coin', f, 25, to, 8);
  yield 0.49;
  stir(g, 'rope', to, 8, from, 7);
  for (const t of [0.8, 0.5, 0.2]) {
    const p = offset(from, d, t * dist);
    stir(g, 'water', p, 1);
    yield 0.28;
    if (t > 0.2 || f.horde || hull?.breaks !== undefined) enlist(g, f, t > 0.2 ? 'zombie' : 'bloated', p);
  }
  yield 0.63;
}

/** 卵床を失った腹。身を反らせ、尾の下から順にこぼす。正面へ回り込めば甲に守られる前に一撃入る。 */
export function* hatch(g: Game, f: Foe): Script {
  const a = face(g, f);
  pose(f, 'rear', 1.57, 0.6);
  const tail = offset(f, a, -60);
  stir(g, 'vermin', tail, 8);
  yield 0.6;
  for (const side of f.horde || f.phase ? [1, -1, 0] : [1, -1]) {
    enlist(g, f, 'beetle', offset(tail, a, side ? -2 : -46, side * 30), 8);
    yield 0.15;
  }
  yield 0.42;
}
