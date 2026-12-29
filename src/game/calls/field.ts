import { EX_WHEEL } from '../../world/execution';
import { FIELDHOLD as F } from '../../world/land/fieldhold';
import { circle } from '../combat';
import { stir } from '../awaken';
import { face, pose, type Script } from '../foes';
import type { Game } from '../game';
import type { Foe } from '../types';
import { bearing, enlist, furniture, gap, offset, rally, holdingSill, site } from './common';

/** 車刑の輪の列。丘の途中で下ろした者の所は、間を空けたまま残す。 */
export function* condemned(g: Game, f: Foe): Script {
  const wheels = furniture(g, f, 'execution', EX_WHEEL);
  const a = face(g, f);
  const order = [0, 1, 2].filter(i => f.horde || !g.flags['gallows/hang' + i]);
  pose(f, 'call', 1.62, 0.62);
  for (const i of order) {
    const p = wheels[i] ?? offset(f, a, -98, (i - 1) * 53);
    stir(g, 'shackle', f, 22, p, 24);
    yield i === order[0] ? 0.58 : 0.23;
    enlist(g, f, f.phase && i === 2 ? 'hanged' : 'zombie', offset(p, bearing(p, f), 35));
  }
  yield 0.46;
}

/** 守備長を盾にして出る弓兵。歩兵が残っていれば新たに向き直り、回り込まれた方へ出す。 */
export function* garrison(g: Game, f: Foe): Script {
  const signal = f.horde ? 0 : g.flags['fort/signal'] ?? 0;
  if (signal === 3) return;
  const a = face(g, f);
  pose(f, 'horn', 1.55, 0.56);
  g.fx({ k: 'horn', x: f.x, y: f.y });
  yield 0.56;
  if (signal !== 2) {
    for (const side of [-1, 1]) enlist(g, f, 'archer', offset(f, a, -126, side * 80));
    if (!signal) yield 0.38;
  }
  if (signal !== 1) {
    const d = bearing(f, g.hero);
    stir(g, 'iron', f, 28);
    enlist(g, f, 'skeleton', offset(f, d, 70, -24));
    enlist(g, f, signal === 2 ? 'pavise' : 'skeleton', offset(f, d, 70, 24));
  }
  yield 0.55;
}

/** 剣塚の前衛から順に同じ列を起こす。正面を外して列の脇を取るか、先頭から貫く。 */
export function* call(g: Game, f: Foe, kinds: readonly string[], o: { cap?: number } = {}): Script {
  const dir = face(g, f), a = f.horde && g.horde ? bearing(g.horde, f) : dir;
  const tip = offset(f, a, 178);
  pose(f, 'rise', 1.82, 0.68);
  stir(g, 'iron', f, 38, tip, 4);
  yield 0.68;
  for (let i = 0; i < kinds.length; i++) {
    const p = offset(tip, a, -i * 39);
    if (enlist(g, f, kinds[i], p, o.cap)) stir(g, 'bone', p, 2);
    if (i + 1 < kinds.length) yield 0.17;
  }
  yield 0.51;
}

/** 鍵を差す音がした戸口にとどまれば、囚人が出る前に押し戻せる。檻の反対側からは届かない。 */
export function* inmates(g: Game, f: Foe): Script {
  const center = site(f), a = face(g, f);
  const cells = furniture(g, f, 'fieldhold', F.CELLBLOCK).sort((p, q) => gap(p, g.hero) - gap(q, g.hero));
  pose(f, 'lock', 2.78, 1.21);
  if (!f.horde && f.cds.barred === undefined) g.note('房の錠が回った。閂の前に立てば、扉を押し返せる。', 'warn');
  f.cds.barred = 1;
  for (const i of [0, 1]) {
    const cell = cells[i] ?? offset(f, a, -24, i ? 149 : -149), d = bearing(cell, center);
    const aim = rally(g, f, offset(cell, d, 88));
    const sill = g.zone.near(aim.x, aim.y, g.hero.r, 39);
    const wind = i ? 0.96 : 1.21;
    stir(g, 'shackle', cell, 42, sill, 2, 'sill');
    const key = g.tell(f, circle(sill.x, sill.y, 46), wind, false, true);
    key.sill = true;
    yield wind;
    if (holdingSill(g, key, key.r)) {
      stir(g, 'panel', cell, 14);
      continue;
    }
    for (const side of [-1, 1]) enlist(g, f, i ? 'zombie' : 'hanged', offset(sill, d, 6, side * 24));
  }
  yield 0.56;
}

/** 梁に吊った荷が一つの絞首台。縄をほかの一撃で先に切らせるほど、下りてくる数が減る。 */
export function* hanging(g: Game, f: Foe): Script {
  const a = face(g, f), n = f.phase ? 4 : 3;
  const beams = furniture(g, f, 'fieldhold', F.LOAD)
    .sort((p, q) => gap(p, g.hero) - gap(q, g.hero)).slice(0, n);
  pose(f, 'grab', 1.65, 0.9);
  const knots = f.horde ? Array.from({ length: n }, (_, i) => offset(f, a, -120, 46 * (i - (n - 1) / 2))) : beams;
  for (const p of knots) stir(g, 'rope', p, 55, offset(p, bearing(p, f), 32), 3, 'dropRope');
  if (!knots.length) stir(g, 'rope', f, 22);
  yield 0.9;
  for (const [i, p] of knots.entries()) {
    if (!f.horde && beams[i].breaks === undefined) continue;
    const drop = offset(p, bearing(p, f), 32);
    enlist(g, f, 'hanged', drop);
  }
  yield 0.62;
}

/** 石工は一つの切石の主に面した側へ集まる。裏へ回れば、次の水に備えつつ工兵を横から叩ける。 */
export function* masons(g: Game, f: Foe): Script {
  const banks = furniture(g, f, 'fieldhold', F.ASHLARS);
  const a = face(g, f);
  const chosen = banks.sort((p, q) => gap(p, g.hero) - gap(q, g.hero))[0];
  const stone = chosen ?? offset(f, a, 132), d = bearing(stone, f);
  pose(f, 'rise', 1.84, 0.74);
  stir(g, 'stone', stone, 18);
  yield 0.36;
  stir(g, 'chisel', stone, 17);
  yield 0.38;
  const standing = chosen && chosen.breaks !== undefined;
  if (standing || f.horde) enlist(g, f, 'armor', offset(stone, d, 65));
  const row = standing || f.horde ? [-1, 0, 1] : [-1, 1];
  for (const i of row) enlist(g, f, 'zombie', offset(stone, d, 35, i * 30));
  yield 0.88;
}
