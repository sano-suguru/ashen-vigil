import { describe, expect, it } from 'vitest';
import type { Game } from '../../src/game/game';
import type { Fx, SlotName } from '../../src/game/types';
import { arena, foe, learn, run, wear } from '../helpers/game';
import { GIFTS, REGIONAL } from '../../src/game/rewards';
import { VIRTUES, VIRTUE_IDS, virtuesFor, compatible } from '../../src/game/properties';
import { PROOFS } from '../helpers/traits';
import { UNIQUES } from '../../src/game/uniques';
import { BASES, itemName, makeItem } from '../../src/game/gear';
import { AIMS, forge, change, engrave, temper, smithGift } from '../../src/game/craft';
import { hurtHero, kill } from '../../src/game/combat';
import { Rng } from '../../src/core/rng';
import { SKILLS } from '../../src/game/skills';
import { readFileSync } from 'node:fs';
import { BOONS } from '../../src/render/boons';
import { STRIKES } from '../../src/render/strikes';

const SLOT: Record<string, [string, SlotName]> = { weapon: ['sword', 'weapon'], hands: ['gauntlets', 'hands'], feet: ['boots', 'feet'], body: ['mail', 'body'], head: ['helm', 'head'], ring: ['ring', 'ring1'], amulet: ['charm', 'amulet'] };
const bearing = (id: string): Game => { const g = arena(); g.level = 20; const [base, slot] = SLOT[VIRTUES[id].kinds[0]]; if (slot !== 'weapon') wear(g, 'sword'); wear(g, base, slot, { virtues: [id] }); g.hero.hp = g.stats.hp; g.hero.spirit = g.stats.spirit; g.takeFx(); return g; };
/** 動かしながら合図を集める。 */
const watch = (g: Game, ticks: number, o: Parameters<typeof run>[2] = {}): Fx[] => { const out: Fx[] = []; for (let i = 0; i < ticks; i++) { run(g, 1, typeof o === 'function' ? o(i) : o); out.push(...g.takeFx()); } return out; };
const COMBO = 80;

/** それぞれの効果を起こし、画面に出る証（専用の絵・飛ぶ物・地に残る物・値の変化）を返す。 */
const PROOF: Record<string, () => boolean> = {
  flame: () => { const g = bearing('flame'), f = foe(g, 'zombie', 30, 0, { still: true, hp: 1e6 }); return watch(g, 20, { attack: true }).some((e) => e.k === 'swing' && e.text === 'fire') && f.burnT > 0; },
  hallow: () => { const g = bearing('hallow'), f = foe(g, 'zombie', 30, 0, { still: true, hp: 1e6 }); return watch(g, 20, { attack: true }).some((e) => e.k === 'hit' && e.type === 'holy') && f.mark > 0; },
  blight: () => { const g = bearing('blight'), f = foe(g, 'zombie', 30, 0, { still: true, hp: 1e6 }); watch(g, 20, { attack: true }); return f.rotT > 0; },
  rift: () => { const g = bearing('rift'), far = foe(g, 'zombie', 110, 0, { still: true, hp: 1e6 }); return watch(g, COMBO, { attack: true }).some((e) => e.art === 'hewn') && far.hp < far.max; },
  second: () => { const g = bearing('second'); return watch(g, COMBO + 20, { attack: true }).some((e) => e.k === 'swing' && e.text === 'ghost' && e.n === 2); },
  butcher: () => { const g = bearing('butcher'); foe(g, 'zombie', 26, 0, { still: true, hp: 1e6 }); return watch(g, COMBO, { attack: true }).some((e) => e.art === 'cleaver'); },
  gale: () => { const g = bearing('gale'); let seen = false; for (let i = 0; i < COMBO; i++) { run(g, 1, { attack: true }); seen ||= g.shots.some((s) => s.look === 'gale'); } return seen; },
  shards: () => { const g = bearing('shards'); foe(g, 'zombie', 28, 0, { still: true, hp: 1e6 }); let seen = 0; for (let i = 0; i < 20; i++) { run(g, 1, { attack: true }); seen = Math.max(seen, g.shots.filter((s) => s.look === 'bone').length); } return seen === 5; },
  piledriver: () => { const g = bearing('piledriver'); learn(g, 'lunge'); watch(g, 40, { skills: 1 }); return g.buffed('pile') && watch(g, 20, { attack: true }).some((e) => e.art === 'stake') && !g.buffed('pile'); },
  duel: () => { const g = bearing('duel'), f = foe(g, 'zombie', 30, 0, { still: true, hp: 1e6 }); g.hero.ghost = 0.2; hurtHero(g, 5, 'cut', f.x, f.y, { foe: f }); const armed = g.buffed('duel'); return armed && watch(g, 20, { attack: true }).some((e) => e.art === 'riposteLine') && !g.buffed('duel'); },
  knives: () => { const g = bearing('knives'); foe(g, 'zombie', 160, 0, { still: true, hp: 1e6 }); let seen = 0; for (let i = 0; i < COMBO; i++) { run(g, 1, { attack: true }); seen = Math.max(seen, g.shots.filter((s) => s.look === 'knife').length); } return seen > 0; },
  gatewall: () => { const g = bearing('gatewall'), f = foe(g, 'zombie', 40, 0, { hp: 1e6 }); run(g, 1); hurtHero(g, 5, 'cut', f.x, f.y, { foe: f }); return f.vx > 60 && g.takeFx().some((e) => e.art === 'portcullis'); },
  stubble: () => { const g = bearing('stubble'); watch(g, 24, (i) => ({ mx: 1, dodge: i === 0 })); return g.patches.filter((p) => p.kind === 'fire').length > 0; },
  landing: () => { const g = bearing('landing'); return watch(g, 40, (i) => ({ mx: 1, dodge: i === 0 })).some((e) => e.art === 'burden'); },
  caltrops: () => { const g = bearing('caltrops'), x = g.hero.x; watch(g, 20, (i) => ({ mx: 1, dodge: i === 0 })); return g.patches.some((p) => p.kind === 'caltrops' && Math.abs(p.x - x) < 1) && g.hero.x > x + 40; },
  sentry: () => { const g = bearing('sentry'); learn(g, 'sweep'); wear(g, 'great'); learn(g, 'sweep'); const f = foe(g, 'zombie', 36, 0, { still: true, hp: 1e6 }); watch(g, 70); if (g.works.still < 1) throw new Error(`still ${g.works.still}`); return watch(g, 70, (i) => ({ skills: i === 0 ? 1 : 0 })).filter((e) => e.art === 'sweep').length === 2 && f.hp < f.max; },
  furnace: () => { const g = bearing('furnace'), f = foe(g, 'zombie', 40, 0, { hp: 1e6 }); hurtHero(g, g.stats.hp * 0.6, 'cut', f.x, f.y, { foe: f }); watch(g, 8); return f.hp < f.max && f.burnT > 0; },
  window: () => { const g = bearing('window'), f = foe(g, 'zombie', 40, 0, { hp: 1e6 }); g.hero.hp = g.stats.hp * 0.52; hurtHero(g, g.stats.hp * 0.3, 'cut', f.x, f.y, { foe: f }); watch(g, 4); return g.hero.ward > 0; },
  spines: () => { const g = bearing('spines'), f = foe(g, 'zombie', 40, 0, { hp: 1e6 }); for (let i = 0; i < 4; i++) hurtHero(g, 1, 'cut', f.x, f.y, { foe: f }); return g.shots.filter((s) => s.look === 'quill').length === 12; },
  pawned: () => { const g = bearing('pawned'); learn(g, 'lunge'); g.hero.spirit = 0; const hp = g.hero.hp; watch(g, 3, { skills: 1 }); return g.hero.act?.skill === 'lunge' && g.hero.hp < hp - 1; },
  stray: () => { const g = bearing('stray'), a = foe(g, 'zombie', 30), b = foe(g, 'zombie', 120, 40, { still: true, hp: 1e6 }); run(g, 1); kill(g, a, { dmg: 1, type: 'cut' }, 0); const flew = g.shots.some((s) => s.look === 'wisp'); watch(g, 80); return flew && b.hp < b.max; },
  belfry: () => { const g = bearing('belfry'); learn(g, 'lunge'); return watch(g, 20, { skills: 1 }).some((e) => e.art === 'belfry'); },
  bounty: () => { const g = bearing('bounty'); learn(g, 'lunge'); foe(g, 'zombie', 40, 0, { still: true }); const f = foe(g, 'deadknight', 150, 0, { still: true, rank: 1 }); watch(g, 30); g.hero.cds.lunge = 9; const marked = g.works.bounty === f.id && f.mark > 0; kill(g, f, { dmg: 1, type: 'cut' }, 0); return marked && g.hero.cds.lunge === 0; },
  ossuary: () => { const g = bearing('ossuary'), a = foe(g, 'zombie', 30), b = foe(g, 'zombie', 60, 0, { still: true, hp: 1e6 }); kill(g, a, { dmg: 1, type: 'cut' }, 0); return watch(g, 12).some((e) => e.art === 'charnel') && b.hp < b.max; },
  pyre: () => { const g = bearing('pyre'), a = foe(g, 'zombie', 30); a.burnT = 3; kill(g, a, { dmg: 1, type: 'cut' }, 0); return g.patches.some((p) => p.kind === 'fire'); },
  tally: () => { const g = bearing('tally'); learn(g, 'lunge'); for (let i = 0; i < 6; i++) kill(g, foe(g, 'zombie', 200), { dmg: 1, type: 'cut' }, 0); const armed = g.buffed('tally'); g.hero.spirit = 1; watch(g, 3, { skills: 1 }); return armed && g.hero.act?.skill === 'lunge'; },
  bloom: () => { const g = bearing('bloom'), a = foe(g, 'zombie', 80), b = foe(g, 'zombie', 110, 0, { hp: 1e6 }); run(g, 1); a.rotT = 3; kill(g, a, { dmg: 1, type: 'cut' }, 0); return b.root > 0; },
  quack: () => { const g = bearing('quack'); g.hero.hp = 1; watch(g, 30, (i) => ({ flask: i === 0 })); return g.patches.some((p) => p.kind === 'smoke'); },
  nightwatch: () => { const g = bearing('nightwatch'); g.hero.hp = 1; watch(g, 40, (i) => ({ flask: i === 0 })); watch(g, 12, { attack: true }); return g.shots.some((s) => s.look === 'mote'); },
  rearguard: () => { const g = bearing('rearguard'); for (let i = 0; i < 4; i++) foe(g, 'zombie', Math.cos(i * 1.57) * 80, Math.sin(i * 1.57) * 80, { still: true, hp: 1e6 }); g.hero.spirit = 0; const a = watch(g, 60).some((e) => e.art === 'lamps'), got = g.hero.spirit; const q = bearing('rearguard'); q.hero.spirit = 0; watch(q, 60); return a && got > q.hero.spirit * 2; },
  miniature: () => { const a = bearing('miniature'), b = arena(); b.level = 20; learn(a, 'lunge'); learn(b, 'lunge'); return a.params[0]!.area < b.params[0]!.area && a.params[0]!.dmg > b.params[0]!.dmg; },
};

describe('装備に宿る特別な効果', () => {
  it('全ての抽選枠に出番があり、同じ枠・相容れない挙動は重ならない', () => {
    expect(VIRTUE_IDS.length).toBeGreaterThanOrEqual(80);
    expect(new Set(VIRTUE_IDS).size).toBe(VIRTUE_IDS.length);
    expect(new Set(Object.values(VIRTUES).map(v => v.label)).size).toBe(VIRTUE_IDS.length);
    const rng = new Rng(3), found = new Set<string>();
    let surprise = 0, triple = 0;
    for (let i = 0; i < 9600; i++) {
      const it = makeItem(rng, { level: 10, rank: i % 3 });
      if (it.rank === 1 && it.virtues.length !== 1 || it.rank === 2 && it.virtues.length < 2) throw new Error(itemName(it));
      if (it.rank === 0 && it.virtues.length) surprise++;
      if (it.rank === 2 && it.virtues.length === 3) triple++;
      for (const [n, id] of it.virtues.entries()) {
        if (!compatible(id, it.virtues.slice(0, n)) || !virtuesFor(it.kind, undefined, BASES[it.base].fam).includes(VIRTUES[id])) throw new Error(itemName(it) + ' ' + id);
        found.add(id);
      }
    }
    expect(surprise).toBeGreaterThan(250); expect(surprise).toBeLessThan(512);
    expect(triple).toBeGreaterThan(60); expect(triple).toBeLessThan(230);
    expect(found).toEqual(new Set(VIRTUE_IDS));
    for (const unique in UNIQUES) {
      const u = UNIQUES[unique], variants = new Set<string>();
      for (let i = 0; i < 12; i++) {
        const it = makeItem(rng, { level: 10, unique });
        expect(it.virtues.length).toBe(1);
        expect(u.exclude ?? []).not.toContain(it.virtues[0]); variants.add(it.virtues[0]);
      }
      expect(variants.size, unique).toBeGreaterThan(1);
      expect(makeItem(rng, { level: 10, unique, source: 'smith' }).virtues).toEqual([]);
    }
  });
  it.each(VIRTUE_IDS.map((id) => [id]))('%s：起こすと、敵か自分に目に見える変化がある', (id) => { expect((PROOF[id] ?? PROOFS[id])?.()).toBe(true); });
  it('起こす絵はすべて実在し、技の絵を借りない', () => {
    const used = [...readFileSync(new URL('../../src/game/virtues.ts', import.meta.url), 'utf8').matchAll(/art: '(\w+)'/g)].map((m) => m[1]);
    expect(used.length).toBeGreaterThan(15);
    for (const a of used) { expect(BOONS[a] ?? STRIKES[a], a).toBeDefined(); expect(a in SKILLS, `${a} は技の絵`).toBe(false); }
  });
  it('主ごとの傾向は実在する効果で、どの主の逸品にも偏って付く', () => {
    for (const [boss, list] of Object.entries({ ...REGIONAL, ...GIFTS })) for (const id of list) expect(VIRTUES[id], `${boss}:${id}`).toBeDefined();
    for (const u of Object.values(UNIQUES)) if (u.boss) expect(GIFTS[u.boss], u.boss).toBeDefined();
    const rng = new Rng(5), n = (gifts?: readonly string[]): number => { let k = 0; for (let i = 0; i < 300; i++) if (makeItem(rng, { level: 6, rank: 2, gifts }).virtues.some(id => GIFTS.headsman.includes(id))) k++; return k; };
    expect(n(GIFTS.headsman)).toBeGreaterThan(n() * 2);
  });
  it('鍛冶は予告した細工の良品。現物の細工を保持し、打ち替えは最初の一枠だけ', () => {
    const g = arena(); g.level = 10; g.store.iron = g.store.dust = 99990;
    for (const a of AIMS) for (const base in BASES) {
      const it = forge(g, base, a.id), pool = virtuesFor(BASES[base].kind, a.id, BASES[base].fam);
      if (!it) continue;
      if (pool.length) expect(pool.map(v => v.id)).toContain(it.virtues[0]);
      expect(it.virtues).toEqual([smithGift(base, a.id).id]);
      expect(VIRTUES[it.virtues[0]].foundOnly).toBe(false);
      expect(it.rank).toBe(1);
    }
    const it = makeItem(g.rng, { level: 1, base: 'boots', rank: 2 });
    it.virtues = ['stubble', 'rewind']; g.addItem(it);
    expect(itemName(it)).toBe('野焼きのレザーシューズ');
    expect(temper(g, it)).toBe(true);
    expect(change(g, it, 0, 'wall') || change(g, it, 0, 'breath')).toBe(true);
    const stock = { ...g.store };
    expect(change(g, it, 1, 'wall')).toBe(false);
    expect(g.store).toEqual(stock);
    expect(engrave(g, it, 'wall')).toBe(false);
    expect(it.virtues).toEqual(['stubble', 'rewind']);
  });
});

it('血の契約は長押しで追加の血を取らない。気力が戻れば、押し直さなくても再び出る', () => {
  const g = bearing('pawned'); learn(g, 'lunge');
  const h = g.hero, hp = h.hp;
  g.stats.regen = 0;
  h.lastHitT = h.spirit = 0;
  run(g, 1, { skills: 1 });
  expect(h.hp).toBeLessThan(hp);
  const paid = h.hp;
  for (let i = 1; i < 600; i++) { h.lastHitT = h.spirit = 0; run(g, 1, { skills: 1 }); }
  expect(h.hp).toBe(paid);
  expect(h.hp).toBeGreaterThanOrEqual(hp * 0.4);
  const fx = g.takeFx();
  expect(fx.filter(e => e.k === 'cast')).toHaveLength(1);
  expect(fx.filter(e => e.k === 'bloodpay')).toHaveLength(1);
  h.spirit = g.stats.spirit;
  run(g, 1, { skills: 1 });
  expect(h.act?.skill).toBe('lunge');
  expect(h.hp).toBe(paid);
  expect(h.spirit).toBeLessThan(g.stats.spirit);
});

it('血の契約で十秒間連打して体力の二割以上を払っても、四割は残す', () => {
  const g = bearing('pawned'); learn(g, 'lunge'); const hp = g.stats.hp;
  for (let i = 0; i < 600; i++) { g.hero.spirit = 0; run(g, 1, { skills: i % 2 }); }
  expect(g.hero.hp).toBeLessThan(hp * 0.8); expect(g.hero.hp).toBeGreaterThanOrEqual(hp * 0.4);
});

describe('装備の言葉', () => {
  it('ふつうの武具は四等級とも違う名と説明を持ち、日本や仏教を思わせる名がない', () => {
    const all: string[] = [];
    for (const b of Object.values(BASES)) { expect(new Set(b.names).size).toBe(4); expect(new Set(b.lore).size).toBe(4); all.push(...b.names); for (const l of b.lore) expect(l.length).toBeLessThan(48); }
    expect(new Set(all).size).toBe(all.length);
    for (const n of [...all, ...Object.values(UNIQUES).map((u) => u.name), ...Object.values(VIRTUES).map((v) => v.owner)]) expect(n).not.toMatch(/竹|錫杖|数珠|侍|刀|仏|寺|鳥居|卒塔婆|念仏/);
  });
});
