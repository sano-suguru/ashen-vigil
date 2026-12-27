// 倒れた敵の後始末：経験と落とし物、骸、強敵の亡骸。
import type { Game } from './game';
import type { Foe, Mat } from './types';
import { FOES } from './foes';
import { foeXp } from './scale';
import { GIANTS } from './giants';
import { compatible, virtuesFor, VIRTUES } from './properties';
import { makeItem } from './gear';
import { UNIQUES, UNIQUE_IDS } from './uniques';
import { FIRST, TROPHY, GIFTS, giftsOf, spoilsOf } from './rewards';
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
      const q = g.rise(kind, x, y, level);
      // 数の上限で起き上がれないと、番や頼まれた相手がいつまでも片づかない。
      if (!g.foes.includes(q)) g.foes.push(q);
      q.rank = rank; q.traits = traits; q.name = name;
      q.max = q.hp = f.max * 0.5; q.r = f.r; q.scale = f.scale; q.dmgK = f.dmgK;
      q.cds.risen = 999; q.pack = f.pack; q.noLoot = f.noLoot;
      if (f.hunt) q.hunt = f.hunt;
      if (hd) q.horde = true;
    });
    return;
  }
  def.onDeath?.(g, f);
  if (f.traits.includes('rotting')) g.foePatch('rot', f.x, f.y, 44, 5, def.dmg * 0.3);
  if (f.traits.includes('burning')) { const { x, y } = f; g.tell(null, circle(x, y, 50), 0.7, false, false, 'ember'); g.after(0.7, () => { foeStrike(g, f, circle(x, y, 50), def.dmg, 'fire', { push: 160 }); g.fx({ k: 'blast', x, y, r: 50, type: 'fire' }); }); }
  if (!def.nobody) g.bodies.push({ id: f.id, ...(f.noLoot ? { raised: true } : {}), kind: f.kind, x: f.x, y: f.y, t: 0, rank: f.rank, used: false, heading: f.heading, dir: f.hitDir, scale: f.scale, tint: f.tint });
  if (f.noLoot) return;
  g.gainXp(foeXp(f.level, f.rank) * (def.xp ?? 1));
  loot(g, f);
  g.onFoeDead(f);
}

export function rollMats(g: Game, f: Foe, n: number): void {
  const table: Record<string, Mat[]> = { flesh: ['dust', 'wood'], bone: ['dust', 'stone'], armor: ['iron', 'iron', 'stone'], ghost: ['dust'], wood: ['wood', 'wood', 'dust'], metal: ['iron', 'stone'] };
  for (let i = 0; i < n; i++) g.dropMat(f.x, f.y, g.rng.pick(table[FOES[f.kind].sound]), Math.round(g.rng.range(2, 4) * (1 + f.level * 0.05)));
}

export function loot(g: Game, f: Foe): void {
  const { rng } = g, luck = g.luck();
  if (f.rank === 3) {
    // 主：傾向の決まった固有装備か逸品と、素材を必ず落とす。
    const own = UNIQUE_IDS.filter((id) => UNIQUES[id].boss === f.boss), first = !g.flags[`slain:${f.boss}`], gifts = [...(GIFTS[f.boss ?? ''] ?? []), ...giftsOf(g.zone.id)];
    if (own.length && (first || rng.chance(0.45))) g.dropItem(f.x, f.y, makeItem(rng, { level: f.level, unique: rng.pick(own), gifts }));
    for (let i = 0; i < 2; i++) g.dropItem(f.x, f.y, makeItem(rng, { level: f.level, rank: 2, gifts }));
    g.dropItem(f.x, f.y, makeItem(rng, { level: f.level, rank: 1, base: g.family(), gifts }));
    rollMats(g, f, 9);
    return;
  }
  if (GIANTS[f.kind] && !f.horde) {
    const p = g.zone.near(f.x, f.y, 6, 380);
    g.dropItem(p.x, p.y, prize(g, f.level, TROPHY[f.kind]));
    rollMats(g, f, 4);
    if (rng.chance(0.07 * (1 + luck))) dropUnique(g, p.x, p.y, f.level);
    return;
  }
  const q = (f.horde ? 0.45 : 1) * (FOES[f.kind].xp ?? 1);
  if (rng.chance(0.16 * q) || f.rank === 2) rollMats(g, f, f.rank === 2 ? 4 : 1);
  // 最初の農地で、使っている武器と同じ種類の良品を一つだけ保証する。
  if (!g.flags.firstFind && !f.horde && g.zone.id === 'field') {
    g.flags.firstFind = 1;
    const base = g.family(), it = makeItem(rng, { level: f.level, rank: 1, base });
    it.virtues = [rng.pick(FIRST[base])];
    g.dropItem(f.x, f.y, it);
  } else if (rng.chance([0.055 * q, 0.62, 1][f.rank])) {
    const rank = f.rank === 2 ? rng.chance(0.4 + luck * 0.2) ? 2 : 1 : undefined;
    const base = f.rank && rng.chance(0.3) ? g.family() : undefined;
    g.dropItem(f.x, f.y, makeItem(rng, { level: f.level, luck, gifts: spoilsOf(g.zone.id, f.kind), rank, base }));
  }
  if (rng.chance((f.rank === 2 ? 0.045 : f.rank === 1 ? 0.012 : 0.001) * (1 + luck))) dropUnique(g, f.x, f.y, f.level);
  if (rng.chance(f.rank ? 0.5 : 0.045)) g.dropOrb(f.x, f.y);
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

/** 主の持ち物でない固有装備を一つ落とす。まだ持っていない物を選びやすい。 */
export function dropUnique(g: Game, x: number, y: number, level: number): void {
  const pool = UNIQUE_IDS.filter((id) => !UNIQUES[id].boss && UNIQUES[id].from <= level + 1);
  if (!pool.length) return;
  const fresh = pool.filter((id) => !g.found.has(id));
  const id = g.rng.pick(fresh.length && g.rng.chance(0.75) ? fresh : pool);
  if (id) g.dropItem(x, y, makeItem(g.rng, { level, unique: id, gifts: giftsOf(g.zone.id) }));
}
