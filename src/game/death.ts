// 倒れた敵の後始末：経験と落とし物、骸、強敵の亡骸。
import type { Game } from './game';
import type { Foe, Mat } from './types';
import { FOES, type FoeDef } from './foes';
import { foeXp } from './scale';
import { LOAD_CHANCE } from './loosen';
import { GIANTS } from './giants';
import { compatible, virtuesFor, VIRTUES } from './properties';
import { BASES, makeItem, patternName } from './gear';
import { delivery, takenOrder } from './orders';
import { UNIQUES, UNIQUE_IDS } from './uniques';
import { HUNTS } from './hunts';
import { TRACES } from './heirlooms';
import { FIRST, TROPHY, GIFTS, giftsOf, regionOf, spoils, spoilsOf } from './rewards';
import { circle, foeStrike } from './combat';

export function foeDied(g: Game, f: Foe): void {
  const def = FOES[f.kind];
  g.tally.kills++;
  if (f.traits.includes('unquiet') && !f.cds.risen) {
    // 一度だけ起き上がる。
    const { x, y, kind, level, rank, name } = f, traits = f.traits.filter((t) => t !== 'unquiet'), hd = f.horde ? g.horde : null;
    if (hd) hd.coming++;
    if (f.pack && !f.horde && !f.noLoot) g.waking.set(f.pack, (g.waking.get(f.pack) ?? 0) + 1);
    g.after(1.6, () => {
      if (hd) { if (g.horde !== hd) return; hd.coming--; }
      if (f.pack && !f.horde && !f.noLoot) {
        const left = (g.waking.get(f.pack) ?? 1) - 1;
        if (left) g.waking.set(f.pack, left); else g.waking.delete(f.pack);
      }
      const scene = f.hunt ? g.errands.get(f.hunt) : undefined;
      const at = scene?.rule?.returnTo?.(g) ?? { x, y };
      const q = g.rise(kind, at.x, at.y, level);
      if (scene) scene.leader = q;
      // 数の上限で起き上がれないと、番や頼まれた相手がいつまでも片づかない。
      if (!g.foes.includes(q)) g.foes.push(q);
      q.rank = rank; q.traits = traits; q.name = name; q.tint = f.tint; q.burial = f.burial;
      // 一度沈めた後は体力を半分にするが、同じ鎧を着て起きる。通常の死者の値では初撃でまた倒れ込む。
      q.poise = q.poiseMax = f.poiseMax;
      if (f.cds.called) q.cds.called = f.cds.called;
      if (f.draughts !== undefined) {
        q.draughts = f.draughts;
        if (f.cds.drinking > 0) q.cds.drinking = Math.max(0, f.cds.drinking - 1.6);
      }
      if (traits.includes('swift')) q.speed = f.speed;
      q.max = q.hp = f.max * 0.5; q.r = f.r; q.scale = f.scale; q.dmgK = f.dmgK;
      q.cds.risen = 999; q.pack = f.pack; q.noLoot = f.noLoot;
      if (f.hunt) q.hunt = f.hunt;
      g.company?.rejoin(f,q);
      if (hd) q.horde = true;
    });
    return;
  }
  def.onDeath?.(g, f);
  if (f.traits.includes('rotting')) g.foePatch('rot', f.x, f.y, 44, 5, def.dmg * 0.3, f.id);
  if (f.traits.includes('burning')) { const { x, y } = f; g.tell(null, circle(x, y, 50), 0.7, false, false, 'ember'); g.after(0.7, () => { foeStrike(g, f, circle(x, y, 50), def.dmg, 'fire', { push: 160 }); g.fx({ k: 'blast', x, y, r: 50, type: 'fire' }); }); }
  if (!def.nobody) g.bodies.push({ id: f.id, ...(f.loosed ? {loosed:true} : {}), ...(f.hunt ? {hunt:f.hunt} : {}), ...(f.spine ? {spine:f.spine} : {}), ...(f.noLoot ? { raised: true } : {}), kind: f.kind, x: f.x, y: f.y, t: 0, rank: f.rank, used: false, heading: f.heading, dir: f.hitDir, scale: f.scale, tint: f.tint, burial: f.burial });
  if (f.noLoot) return;
  g.gainXp(foeXp(f.level, f.rank) * (def.xp ?? 1));
  loot(g, f);
  g.onFoeDead(f);
}

// 打撃音を追加したときにも、その敵を倒せば何が残るか必ず決める。殻に混じるのは食い残した鉄片と石。
const SCRAPS: Record<FoeDef['sound'], readonly [Mat, ...Mat[]]> = {
  flesh: ['dust', 'wood'], bone: ['dust', 'stone'], armor: ['iron', 'iron', 'stone'], ghost: ['dust'],
  wood: ['wood', 'wood', 'dust'], metal: ['iron', 'stone'], shell: ['iron', 'stone'],
};

export function rollMats(g: Game, f: Foe, n: number): void {
  const pool = SCRAPS[FOES[f.kind].sound];
  for (let i = 0; i < n; i++) g.dropMat(f.x, f.y, g.rng.pick(pool), Math.round(g.rng.range(2, 4) * (1 + f.level * 0.05)));
}

export function loot(g: Game, f: Foe): void {
  const { rng } = g, luck = g.luck();
  if (!f.horde && !f.hunt && g.zone.id !== 'home') g.tracks[f.boss ?? f.kind] = g.zone.id;
  if (f.rank === 3) {
    // 初討伐には持ち主の品、全ての討伐には相手の手口を映す逸品。主の品は鍛冶場でも打てる。
    const own = UNIQUE_IDS.filter((id) => UNIQUES[id].boss === f.boss), first = !g.flags[`slain:${f.boss}`], gifts = [...(GIFTS[f.boss ?? ''] ?? []), ...giftsOf(g.zone.id)];
    if (own.length && (first || rng.chance(0.45))) g.dropItem(f.x, f.y, relicDrop(g, f.level, rng.pick(own), gifts));
    g.dropItem(f.x, f.y, f.boss ? lordPrize(g, f.level, f.boss) : prize(g, f.level, gifts));
    // 仕事場や上の主の品で危険が残ったら、三品目の枠にその場所の約束の品を置く。
    const order = takenOrder(g, f);
    if (order) {
      const item = delivery(g, f.level, order);
      g.dropItem(f.x, f.y, item);
      g.note((order.token ? '遺品と引き合わせた報い　' : '仕事場からの届け物　')
        + patternName(item) + '　' + item.virtues.map(k => VIRTUES[k].label).join('・'), 'place');
    } else if (!first || rng.chance(0.27)) g.dropItem(f.x, f.y, makeItem(rng, { level: f.level, rank: 2, base: g.family(), gifts }));
    rollMats(g, f, 9);
    return;
  }
  if (GIANTS[f.kind] && !f.horde) {
    const p = g.zone.near(f.x, f.y, 6, 380);
    const item = prize(g, f.level, TROPHY[f.kind]);
    // 一つ目と二つ目はそのまま。元から三つある品には足さない。
    if (f.loosed && item.virtues.length === 2 && rng.chance(LOAD_CHANCE)) {
      const options = virtuesFor(item.kind, undefined, BASES[item.base].fam).filter(v => compatible(v.id, item.virtues));
      if (options.length) item.virtues.push(rng.pick(options).id);
    }
    g.dropItem(p.x, p.y, item);
    rollMats(g, f, 4);
    if (rng.chance(0.07 * (1 + luck))) dropUnique(g, p.x, p.y, f.level);
    return;
  }
  const q = (f.horde ? 0.45 : 1) * (FOES[f.kind].xp ?? 1);
  if (rng.chance(0.16 * q) || f.rank === 2) rollMats(g, f, f.rank === 2 ? 4 : 1);
  // 最初の農地で、使っている武器と同じ種類の良品を一つだけ保証する。
  const firstFind = !g.flags.firstFind && !f.horde && g.zone.id === 'field';
  if (firstFind) {
    g.flags.firstFind = 1;
    const base = g.family(), it = makeItem(rng, { level: f.level, rank: 1, base });
    it.virtues = [rng.pick(FIRST[base])];
    g.dropItem(f.x, f.y, it, true);
  }
  // 番人を先に討ったときにも、初めての一振りで強敵自身の装備の枠を潰さない。
  const contract = f.hunt && HUNTS.find(row => row.id === f.hunt);
  if (contract) {
    // 夜の相手は一度しか倒せない。地図に書いた細工を通常の戦利品の枠で確約する。
    const p = g.zone.near(f.x, f.y, 6, 380);
    g.dropItem(p.x, p.y, prize(g, f.level, contract.find));
  } else if ((!firstFind || f.rank) && rng.chance([0.032 * q, 0.41, 1][f.rank])) {
    const rank = f.rank === 2 ? rng.chance(0.41 + luck * 0.2) ? 2 : 1 : undefined;
    const base = f.rank && rng.chance(0.32) ? g.family() : undefined;
    const item = rank === 2 && spoils[f.kind] ? prize(g, f.level, spoils[f.kind])
      : makeItem(rng, { level: f.level, luck, gifts: spoilsOf(g.zone.id, f.kind), rank, base });
    g.dropItem(f.x, f.y, item);
  }
  if (rng.chance((f.rank === 2 ? 0.045 : f.rank === 1 ? 0.009 : 0.0008) * (1 + luck))) dropUnique(g, f.x, f.y, f.level);
  if (rng.chance(f.rank ? 0.5 : 0.045)) g.dropOrb(f.x, f.y);
}

/** 騎手の槍や剣塚の弓を見て持ち替えたくなる余地と、今の得物で使える防具の両方を残す。 */
export function lordPrize(g: Game, level: number, boss: string) {
  const pool = GIFTS[boss], family = g.family();
  const usable = pool.filter(id => VIRTUES[id].weapon?.includes(family) !== false);
  const direct = usable.length > 0 && usable.length < pool.length && g.rng.chance(0.55);
  return prize(g, level, direct ? usable : pool);
}

/** 目撃した敵を追う理由。目当ての細工のうち一つは必ず入り、残りは通常の抽選に任せる。 */
export function prize(g: Game, level: number, find: readonly string[]) {
  const rng = g.rng, family = g.family(), now = virtuesFor('weapon', undefined, family);
  const match = find.filter(id => now.some(v => v.id === id));
  const id = rng.pick(match.length && rng.chance(0.48) ? match : find), v = VIRTUES[id];
  const kind = rng.pick(v.kinds);
  const base = kind === 'weapon' ? !v.weapon || v.weapon.includes(family) ? family : rng.pick(v.weapon) : undefined;
  const item = makeItem(rng, { level, base, kind, rank: 2, gifts: giftsOf(g.zone.id) });
  if (!item.virtues.includes(id)) {
    const n = item.virtues.length, rolls = [id];
    for (const other of item.virtues) if (rolls.length < n && compatible(other, rolls)) rolls.push(other);
    const pool = virtuesFor(kind, undefined, base).map(v => v.id);
    while (rolls.length < n) {
      const opts = pool.filter(k => compatible(k, rolls)); if (!opts.length) break;
      rolls.push(rng.pick(opts));
    }
    item.virtues = rolls;
  }
  return item;
}

/**
 * 一つの品を狙うなら、かつての持ち主がいた場所へ。そこにいる敵も宝箱も同じ傾向になる。
 * 道中や防衛でも拾えるので、同じ場所へ通い続ける必要はない。既にある品にも細工の違いがある。
 */
export function heirloom(g: Game, level: number): string | undefined {
  const here = g.zone.id, land = regionOf(here);
  const pool = TRACES.filter(t => UNIQUES[t.id].from <= level + 1);
  if (!pool.length) return;
  const near = pool.find(t => t.place === here);
  if (near && g.rng.chance(0.56)) return near.id;
  const local = pool.filter(t => regionOf(t.place) === land);
  const from = local.length && g.rng.chance(0.58) ? local : pool;
  const fresh = from.filter(t => !g.found.has(t.id));
  return g.rng.pick(fresh.length && g.rng.chance(g.depth ? 0.54 : 0.23) ? fresh : from).id;
}

export function relicDrop(g: Game, level: number, unique: string, gifts = giftsOf(g.zone.id)) {
  return makeItem(g.rng, { level, unique, gifts, seenGifts: g.relicGifts[unique] });
}

export function dropUnique(g: Game, x: number, y: number, level: number): void {
  const unique = heirloom(g, level);
  if (unique) g.dropItem(x, y, relicDrop(g, level, unique));
}
