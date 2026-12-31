import { test, expect } from 'vitest';
import { NO_INTENT } from '../../src/game/types';
import { FIELDSET } from '../../src/world/land/fieldset';
import { MARSHSET } from '../../src/world/land/marshset';
import { HIGHSET } from '../../src/world/land/highset';
import { CITYSET } from '../../src/world/land/cityset';
import { Game } from '../../src/game/game';
import { LEVEL_CAP } from '../../src/game/scale';
import { buy, purse, restockDay, STALLS, wares } from '../../src/game/craft';
import { saveGame, loadGame } from '../../src/game/save';
import { useSpot } from '../../src/game/spots';
import { Rng } from '../../src/core/rng';
import { BASES, makeItem } from '../../src/game/gear';
import { leads, shopPair } from '../../src/game/leads';
import { virtuesFor, VIRTUES } from '../../src/game/properties';
import { traceOf } from '../../src/game/heirlooms';
import { regionOf } from '../../src/game/rewards';
import { UNIQUES } from '../../src/game/uniques';

function approach(g: Game, shop: string) {
  const s = g.zone.spots.find(q => q.kind === 'trade' && q.data === shop)!;
  useSpot(g, s);
  expect(g.asks.pop()).toEqual({ kind: 'trade', id: shop });
  return wares(g, shop);
}

for (const [shop, stall] of Object.entries(STALLS)) {
  test(`${stall.name}。深い夜の初めに古い棚の品を買える。次の入荷から向こうの敵と同じ段階に上がる`, () => {
    const g = new Game({ seed: 505 });
    g.level = LEVEL_CAP - 1;
    g.enter(stall.land); g.day = 10;
    const first = approach(g, shop);
    expect(first[0].item!.level).toBe(g.zone.cap);
    g.depth = 1; g.enter('home'); g.enter(stall.land); g.day++;
    expect(approach(g, shop)).toEqual(first);
    g.day++;
    const high = approach(g, shop);
    expect(high.filter(w => w.item)).toHaveLength(5);
    for (const w of high) if (w.item) expect(w.item.level).toBe(LEVEL_CAP - 1);
    g.level = LEVEL_CAP;
    const q = loadGame(saveGame(g))!;
    expect(approach(q, shop)).toEqual(high);
    q.day = restockDay(q);
    for (const w of approach(q, shop)) if (w.item) expect(w.item.level).toBe(LEVEL_CAP);
  });

  test(`${stall.name}。残滓を集める間にレベルが上がっても、入荷まで品も値段も保つ`, () => {
    const g = new Game({ seed: 42 });
    g.enter('home'); g.enter(stall.land);
    g.level = g.zone.level; g.day = 6;
    const first = approach(g, shop);
    const sold = first[1], keep = first.filter(w => w !== sold);
    const balance = g.store.dust = 500;
    g.bag.dust = 4;
    expect(buy(g, sold)).toBe(true);
    expect(buy(g, sold)).toBe(false);
    expect(g.bag.dust).toBe(0);
    expect(purse(g)).toBe(balance + 4 - sold.cost);
    g.day++; g.level = g.zone.cap;
    expect(restockDay(g)).toBe(8);
    expect(approach(g, shop)).toEqual(keep);

    const q = loadGame(JSON.parse(JSON.stringify(saveGame(g))))!;
    expect(approach(q, shop)).toEqual(keep);
    const special = keep.find(w => w.item?.unique)!;
    expect(buy(q, special)).toBe(true);
    expect(q.found.has(special.item!.unique!)).toBe(true);
    expect(q.items.at(-1)?.unique).toBe(special.item!.unique);
    q.day = 8;
    const stock = approach(q, shop);
    expect(stock).toHaveLength(first.length);
    expect(stock[0].item!.level).toBe(q.level);
    expect(stock[1].id).not.toBe(sold.id);
    expect(stock).toEqual(wares(q, shop));
  });

  test(`${stall.name}。土地で使う道具と古い品を扱う。主の遺品や野の細工は店に出ない`, () => {
    const g = new Game({ seed: 175 });
    g.enter('home'); g.enter(stall.land);
    g.level = g.zone.cap;
    const names = new Set<string>(), first = new Set<string>();
    let local = 0, suggested = 0;
    for (let n = 0; n < 64; n++) {
      g.day = 1 + n * 2;
      const goods = approach(g, shop);
      const plain = goods.slice(0, 4).map(w => w.item!);
      expect(new Set(plain.map(it => it.base)).size).toBe(4);
      expect(new Set(plain.map(it => it.virtues[0])).size).toBe(4);
      const weapons = plain.filter(it => it.kind === 'weapon');
      expect([1, 2]).toContain(weapons.length);
      expect(new Set(plain.filter(it => it.kind !== 'weapon').map(it => it.kind)).size).toBe(4 - weapons.length);
      const [front, next] = plain;
      if (front.kind !== next.kind && leads(front).some(l => l.from && next.virtues.includes(l.id))) suggested++;
      first.add(front.base);
      for (const w of goods) {
        if (!w.item) continue;
        const { unique, virtues } = w.item;
        if (unique) {
          expect(UNIQUES[unique].boss).toBeFalsy();
          expect(virtues).toEqual([]);
          if (regionOf(traceOf[unique].place) === stall.land) local++;
          names.add(unique);
        } else {
          expect(virtues).toHaveLength(1);
          const { kind, fam } = BASES[w.item.base];
          expect(virtuesFor(kind, undefined, fam)).toContain(VIRTUES[virtues[0]]);
          expect(VIRTUES[virtues[0]].foundOnly).toBeFalsy();
        }
      }
    }
    expect(suggested).toBeGreaterThan(6);
    expect(suggested).toBeLessThan(55);
    expect(first).toEqual(new Set(stall.stock));
    expect(names.size).toBeGreaterThan(2);
    expect(local).toBeGreaterThan(30);
  });
}

test('店主のすぐ脇の品を見られる。店の正面を通れるまま売り台が残り、左右に寄っても会話にならない', () => {
  const stands = [
    ['market', 'fieldset', FIELDSET.spoils],
    ['stilts', 'marshset', MARSHSET.skiff],
    ['mine', 'highset', HIGHSET.toolcart],
    ['ward', 'cityset', CITYSET.wicket],
  ] as const;
  for (const seed of [42, 321, 13]) {
    const g = new Game({ seed });
    for (const [id, kind, variant] of stands) {
      g.enter(STALLS[id].land);
      g.foes = [];
      const z = g.zone, s = z.spots.find(q => q.kind === 'trade')!;
      const stand = z.props.find(p => p.kind === kind && p.variant === variant && !p.hidden)!;
      const why = `${id} ${seed}`;
      expect(stand, why).toBeDefined();
      expect(Math.hypot(stand.x - s.x, stand.y - s.y), why).toBeLessThan(55);
      if (id === 'stilts') {
        const quay = z.mark('stilts');
        const houses = z.props.filter(p => p.kind === 'marshset' && (p.variant === MARSHSET.stilthouse || p.variant === MARSHSET.stilthouse2));
        expect(houses.every(p => Math.hypot(p.x - quay.x - 119, p.y - quay.y - 206) > 86)).toBe(true);
      }
      for (const dx of [-19, 0, 19]) {
        g.hero.x = s.x + dx; g.hero.y = s.y + 25;
        expect(z.fits(g.hero.x, g.hero.y, 7), why).toBe(true);
        g.update({ ...NO_INTENT }); g.asks.length = 0;
        g.update({ ...NO_INTENT, use: true });
        expect(g.asks, why).toContainEqual({ kind: 'trade', id });
      }
    }
  }
});

test('前の土地で同じ細工を買って着けていても、今の店で見比べていた品に戻れる', () => {
  const r = new Rng(37);
  const goods = (base: string, gift: string) => ({ ...makeItem(r, { level: 9, base, rank: 1 }), virtues: [gift] });
  const sword = goods('sword', 'hallow'), hands = goods('gauntlets', 'shards');
  const worn = goods('spear', 'hallow');
  const pair = shopPair({ weapon: worn }, hands, [hands, sword], sword)!;
  expect(pair.wearing).toBe(worn);
  expect(pair.offer).toBe(sword);
  const feet = goods('boots', 'sentry'), bow = goods('bow', 'tripwire'), smoke = goods('charm', 'quack');
  const list = [feet, bow];
  expect(shopPair({ amulet: smoke }, feet, list)?.wearing).toBe(smoke);
  expect(shopPair({ amulet: smoke }, feet, list, bow)?.offer).toBe(bow);
  expect(shopPair({ body: goods('mail', 'window') }, goods('robe', 'pawned'), [])).toBeUndefined();
});
