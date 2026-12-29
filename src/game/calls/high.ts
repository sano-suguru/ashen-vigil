import { HIGHHOLD as H } from '../../world/land/highhold';
import { stir } from '../awaken';
import { face, pose, type Script } from '../foes';
import type { Game } from '../game';
import type { Foe } from '../types';
import { bearing, enlist, furniture, gap, offset, site } from './common';

/** 王の陣形。引き倒した旗の兵種は加わらない。弓は死角へ、旗は玉座へ。重装兵が先に主人公との間に立つ。 */
export function* muster(g: Game, f: Foe): Script {
  const a = face(g, f), h = g.hero;
  const field = (i: number) => f.horde || !g.flags['won:valley/flag' + i];
  const beds = furniture(g, f, 'highhold', H.BUNDLE).sort((p, q) => gap(q, h) - gap(p, h));
  const throne = furniture(g, f, 'highhold', H.THRONE)[0];
  const files = [...(field(0) ? ['archer'] : []), ...(field(2) ? ['armor'] : []), ...(field(1) ? ['banner'] : []), 'skeleton', 'skeleton'];
  const rear = throne ? offset(throne, bearing(throne, f), 40) : offset(f, a, -113, 80);
  pose(f, 'heave', 1.84, 0.68);
  stir(g, 'bone', f, 48, beds[0], 18);
  yield 0.64;
  const queue = files.slice(0, 1 + beds.filter(p => p.breaks !== undefined).length);
  if (queue.includes('armor')) enlist(g, f, 'armor', offset(f, a, 76));
  for (let i = 0; i < queue.filter(q => q === 'skeleton').length; i++) {
    enlist(g, f, 'skeleton', offset(f, a, 52, i ? -49 : 49));
  }
  yield 0.39;
  if (queue.includes('archer')) {
    const far = beds.find(p => p.breaks !== undefined);
    enlist(g, f, 'archer', far ? offset(far, bearing(h, far), 41) : offset(f, a, -148));
  }
  if (queue.includes('banner')) {
    stir(g, 'iron', rear, 22);
    enlist(g, f, 'banner', rear);
  }
  yield 0.66;
}

/** 空腹の猟犬。屍を残しておけば後続二頭はそちらへ駆けるが、主に食われれば癒される。 */
export function* hounds(g: Game, f: Foe): Script {
  const a = face(g, f), h = g.hero;
  const lone = !f.horde && g.flags['manor/well1'];
  const first = offset(f, a, -70, -68), last = offset(f, a, -70, 68);
  pose(f, 'chain', lone ? 1.24 : 1.96, 0.56);
  stir(g, 'shackle', f, 22);
  yield 0.56;
  enlist(g, f, 'dog', first);
  if (!lone) {
    enlist(g, f, 'dog', last);
    const body = g.corpses(f.x, f.y, 320)[0];
    const trail = body ?? { x: h.x, y: h.y };
    stir(g, 'snarl', f, 25, trail, 3);
    yield 0.55;
    const d = bearing(f, trail);
    for (const side of [-1, 1]) {
      const dog = enlist(g, f, 'dog', offset(f, d, 64, side * 83));
      if (dog && body && g.bodies.includes(body) && !body.used) {
        dog.bait = { x: body.x, y: body.y, r: 8 };
        dog.cds.bait = 3.3;
      }
    }
  }
  yield 0.62;
}

/** 二度の合図で台車を曳く二人、一拍遅い切羽の交替。坑木が倒れた区画は作業を切り上げ、監督役も来ない。 */
export function* shift(g: Game, f: Foe): Script {
  const a = face(g, f), center = site(f);
  const carts = furniture(g, f, 'highhold', H.CART).sort((p, q) => gap(p, g.hero) - gap(q, g.hero));
  const rail = carts[0] ?? offset(f, a, -148, 53);
  const track = bearing(rail, center);
  const timber = furniture(g, f, 'highhold', H.PROP).sort((p, q) => gap(p, rail) - gap(q, rail))[0];
  const ladder = furniture(g, f, 'highhold', H.LADDERS).sort((p, q) => gap(p, rail) - gap(q, rail))[0];
  const pit = ladder ? offset(ladder, bearing(ladder, center), 48) : offset(f, a, 88, -117);
  pose(f, 'horn', 2.33, 0.54);
  stir(g, 'chisel', rail, 20);
  for (const side of [-1, 1]) {
    yield side < 0 ? 0.54 : 0.27;
    enlist(g, f, 'zombie', offset(rail, track, 42, 23 * side));
  }
  stir(g, 'gravel', pit, 6);
  yield 0.74;
  enlist(g, f, 'skeleton', pit);
  if (f.horde || (timber && timber.breaks !== undefined && gap(timber, rail) < 177)) {
    const fore = timber ? offset(timber, bearing(timber, rail), 43) : offset(pit, a, -36);
    stir(g, 'iron', fore, 18);
    enlist(g, f, 'armor', fore);
  }
  yield 0.67;
}

/** 太鼓を失えば応えるはずの拍に穴が開く。最初に弓を狙って背骨へ走るか、肋の側で先に近衛を砕くか。 */
export function* marrow(g: Game, f: Foe): Script {
  const a = face(g, f), center = site(f);
  const drums = furniture(g, f, 'highhold', H.DRUM);
  const ribs = furniture(g, f, 'highhold', H.CHESTRIB);
  const spine = furniture(g, f, 'highhold', H.SPINE);
  pose(f, 'upbeat', 1.19, 0.56);
  stir(g, 'pulse', f, 42);
  yield 0.56;
  for (let i = 0; i < 3; i++) {
    const drum = drums[i];
    if (drum?.breaks !== undefined || f.horde) {
      const rib = drum && ribs.slice().sort((p, q) => gap(p, drum) - gap(q, drum))[0];
      const p = rib ? offset(rib, bearing(rib, center), 54) : offset(f, a, 106, (i - 1) * 72);
      stir(g, 'pulse', drum ?? f, 17, p, 9);
      enlist(g, f, 'skeleton', p);
    }
    if (i === 1) {
      pose(f, 'downbeat', 1.25, 0.33);
      for (const [j, side] of [-1, 1].entries()) {
        const bone = spine[j ? spine.length - 1 : 0];
        const p = bone ? offset(bone, bearing(center, bone), 38) : offset(f, a, -168, side * 61);
        stir(g, 'bone', p, 2);
        enlist(g, f, 'archer', p);
      }
    }
    yield 0.38;
  }
  yield 0.5;
}
