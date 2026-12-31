import { CITYHOLD as C } from '../../world/land/cityhold';
import { stir } from '../awaken';
import { face, pose, type Script } from '../foes';
import type { Game } from '../game';
import { heroFacing } from '../handling';
import type { Foe } from '../types';
import { bearing, enlist, furniture, gap, offset, site, type Point } from './common';

/** 胴の納骨棚から三人分。どの聖遺物台を先に砕かせるかで、次に防壁・挟撃・背後の霊の何を消すかを選ぶ。 */
export function* spill(g: Game, f: Foe): Script {
  const a = face(g, f);
  pose(f, 'spill', 1.51, 0.63);
  const relics = [
    { v: C.helm, kind: 'pavise', from: offset(f, a, 56), signal: 'iron' },
    { v: C.sword, kind: 'skeleton', from: offset(f, a, 35, -76), signal: 'bone' },
    { v: C.lamp, kind: 'wraith', from: offset(g.hero, a, 74), signal: 'lamp' },
  ] as const;
  stir(g, 'bone', f, 54);
  yield 0.48;
  for (const { v, kind, from, signal } of relics) {
    const stand = furniture(g, f, 'cityhold', v)[0];
    if (!stand && !f.horde) continue;
    stir(g, signal, stand ?? f, 23, from, 1);
    yield 0.16;
    if (f.horde || stand?.breaks !== undefined) enlist(g, f, kind, from, 12);
  }
  yield 0.47;
}

/** 大司教の点呼。見届けた座席は空いたまま。二手に分かれて一人ずつ死角を作る。 */
export function* wake(g: Game, f: Foe): Script {
  const a = face(g, f), center = site(f), h = g.hero;
  const mark = (v: number, front: number, side: number) => furniture(g, f, 'cityhold', v)[0] ?? offset(f, a, front, side);
  const throne = mark(C.throne, -153, -125), list = mark(C.rota, -153, 125);
  const pews = furniture(g, f, 'cityhold', C.pews);
  const rows = [pews[0] ?? offset(f, a, 130, 155), pews[pews.length - 1] ?? offset(f, a, 130, -155)];
  pose(f, 'spill', 2.35, 0.86);
  if (f.cds.watch === undefined) g.note('長椅子が軋む。目を離した席から、白い手が伸びる。', 'warn');
  f.cds.watch = 1;
  for (const [i, row] of rows.entries()) {
    const roll = i ? list : throne;
    stir(g, 'paper', roll, 22, row, 28);
    yield i ? 0.75 : 0.86;
    enlist(g, f, 'deadknight', offset(roll, bearing(roll, center), 61));
    if (Math.cos(heroFacing(h) - bearing(h, row)) < 0.58) {
      enlist(g, f, 'wraith', offset(row, bearing(row, center), 51));
    } else stir(g, 'breath', row, 21);
  }
  yield 0.62;
}

/** 門番の引き継ぎ。二歩分の影を古い順に刻み、いまの立ち位置の背後から逆順に道を塞ぐ。
 * 前に出てまとめてから退けば一薙ぎに、輪を描いて走り続ければ各個に相手ができる。 */
export function* shades(g: Game, f: Foe): Script {
  const a = face(g, f), h = g.hero;
  const tracks: Point[] = [];
  pose(f, 'heave', 2.26, 1.16);
  stir(g, 'iron', f, 19);
  for (let i = 0; i < 2; i++) {
    yield 0.42;
    const point = { x: h.x, y: h.y };
    // 先に踏んだ跡は後まで残る。鎧の足は両方とも主人公の向き。
    g.fx({ k: 'stir', text: 'gravel', ...point, a: h.heading, r: 12, n: i ? 0.54 : 1.14, art: 'vigilStep' });
    tracks.push(point);
  }
  yield 0.36;
  const start = tracks[0];
  const d = gap(start, h) > 24 ? bearing(start, h) : a;
  const post = offset(h, d, 53);
  stir(g, 'shackle', post, 9, start, 1);
  enlist(g, f, 'deadknight', post);
  for (const p of tracks.reverse()) {
    yield 0.18;
    enlist(g, f, 'wraith', p);
  }
  yield 0.58;
}
