import { test, expect } from 'vitest';
import { Game } from '../../src/game/game';
import { buy, purse, restockDay, STALLS, wares } from '../../src/game/craft';
import { saveGame, loadGame } from '../../src/game/save';
import { useSpot } from '../../src/game/spots';
import { VIRTUES } from '../../src/game/properties';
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
    let local = 0;
    for (let n = 0; n < 64; n++) {
      g.day = 1 + n * 2;
      const goods = approach(g, shop);
      first.add(goods[0].item!.base);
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
          expect(VIRTUES[virtues[0]].foundOnly).toBeFalsy();
        }
      }
    }
    expect(first).toEqual(new Set(stall.stock));
    expect(names.size).toBeGreaterThan(2);
    expect(local).toBeGreaterThan(30);
  });
}
