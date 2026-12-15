// 穢れの樹（設計書 §28）：浄化していない墓所と廃村のおよそ半分に一本。主人公が近づくと現れ、昼も夜も消えない。
// 半径 60 の内に来た者の足元に、予兆（0.8 秒）の後に根が突き出る（盾で受けられない・回避でよける・足を取られる）。
// 松明の一撃は倍で、火が移って焼ける。倒すと骨が三つこぼれ、二度と生えない。
import { describe, expect, test } from 'vitest';
import type { Game } from '../../src/game/game';
import type { Site, Undead } from '../../src/game/types';
import type { BodyInput } from '../../src/game/body';
import * as UndeadSys from '../../src/game/undead';
import { USTATS, TREE, TREE_SEEN } from '../../src/game/undead';
import { sourceUp } from '../../src/game/miasma';
import { newGame, run, addAdults, noRaids, toDay, teleport, breakAltar } from '../helpers/game';

/** 樹のある、浄化していない場所。 */
function treeSite(g: Game): Site {
  const s = g.world.sites.find((o) => UndeadSys.hasTree(g, o) && sourceUp(g, o));
  if (!s) throw new Error('樹のある場所がない');
  return s;
}

/** 樹を一本、集落から離れた野に立てる（主人公は遠くへ）。地面は自分で平らにする。 */
function treeAt(g: Game): Undead {
  noRaids(g);
  toDay(g);
  const x = g.home.x + 900, y = g.home.y, w = g.world;
  for (let dy = -100; dy <= 100; dy += 4) for (let dx = -100; dx <= 100; dx += 4) {
    const k = w.cellOf(x + dx, y + dy);
    w.baseNav[k] = 0; w.nav[k] = 0; w.navOwner[k] = -1; w.propCell[k] = -1;
  }
  w.baseVersion++;
  g.body.x = g.home.x - 900; g.body.y = g.home.y;
  const s = treeSite(g);
  const u = g.spawnUndead('tree', x, y, s.id);
  u.leash = s.id;
  u.rootT = 0;
  return u;
}

const trees = (g: Game, s: Site) => g.undead.filter((u) => u.kind === 'tree' && u.leash === s.id && u.deadT <= 0);

describe('穢れの樹', () => {
  test('体力 300。動かない', () => {
    expect(USTATS.tree.hp).toBe(300);
    expect(USTATS.tree.speed).toBe(0);
  });

  test('浄化していない墓所と廃村の、およそ半分にある。特別な場所にはない', () => {
    const g = newGame();
    let n = 0, yes = 0;
    for (let id = 0; id < 2000; id++) {
      n++;
      if (UndeadSys.hasTree(g, { id, kind: id % 2 ? 'ruin' : 'graveyard' })) yes++;
      expect(UndeadSys.hasTree(g, { id, kind: 'graveyard', special: 'lamp' })).toBe(false);
    }
    expect(yes / n).toBeGreaterThan(0.4); expect(yes / n).toBeLessThan(0.6);
  });

  test('主人公が場所に近づくと現れ、日が変わっても立ち続ける', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    const s = treeSite(g);
    teleport(g, s.x, s.y + s.r + 60);
    run(g, 0.5);
    const [u] = trees(g, s);
    expect(u).toBeDefined();
    expect(Math.hypot(u.x - s.x, u.y - s.y)).toBeLessThan(s.r);
    u.hp = 200;
    g.siteState[s.id].guardDay = -1; // 次の日の番人が出る時と同じにする
    teleport(g, s.x, s.y + s.r + 80);
    run(g, 0.5);
    expect(trees(g, s)).toEqual([u]);
    expect(u.hp).toBeLessThanOrEqual(200);
  });

  test('根の届く所に来た主人公の足元に、予兆の後で根が突き出る。盾では受けられず、足を取られる', () => {
    const g = newGame();
    const u = treeAt(g);
    const k = g.body;
    k.x = u.x - 40; k.y = u.y; k.facing = 0;
    const hp = k.hp;
    run(g, 0.1, { keepKnight: false, each: () => { k.blocking = true; k.facing = 0; } });
    expect(u.rootWarn).toBeGreaterThan(0);
    expect(k.hp).toBe(hp);
    run(g, TREE.warn, { keepKnight: false, each: () => { k.blocking = true; k.facing = 0; k.invulnT = 0; } });
    expect(hp - k.hp).toBeGreaterThan(USTATS.tree.dmg * 0.5);
    expect(k.action).toBe('stagger');
  });

  test('物の裏の輪郭は、予兆が始まってから出し、攻めている間は途切れず、狙う相手がいなくなると薄れて消える', () => {
    const g = newGame();
    const u = treeAt(g);
    const k = g.body;
    // 根の届く所の外では出さない。
    run(g, 3, { keepKnight: false });
    expect(u.shown ?? 0).toBe(0);
    // 届く所に入ると、予兆と一緒に出始めて、すぐ濃くなる。
    k.x = u.x - 40; k.y = u.y;
    run(g, 0.1, { keepKnight: false, each: () => { k.invulnT = 9; } });
    expect(u.rootWarn).toBeGreaterThan(0);
    expect(u.shown).toBeGreaterThan(0);
    // 根が何本も来る間（予兆の合間も）ずっと出ている。
    run(g, TREE_SEEN.fade * 2, { keepKnight: false, each: () => { k.invulnT = 9; k.x = u.x - 40; k.y = u.y; } });
    let min = 1;
    run(g, TREE.every * 3, { keepKnight: false, each: () => { k.invulnT = 9; k.x = u.x - 40; k.y = u.y; min = Math.min(min, u.shown ?? 0); } });
    expect(min).toBeCloseTo(1);
    // 離れると、少しして消える。
    k.x = u.x - 300;
    run(g, 1, { keepKnight: false });
    expect(u.shown).toBe(1);
    run(g, TREE_SEEN.hold + TREE_SEEN.fade, { keepKnight: false });
    expect(u.shown).toBe(0);
  });

  test('回避の最中なら根はよけられる。根の届く所の外では何もしない', () => {
    const g = newGame();
    const u = treeAt(g);
    const k = g.body;
    k.x = u.x - 40; k.y = u.y;
    const hp = k.hp;
    run(g, TREE.warn + 0.2, { keepKnight: false, each: () => { k.invulnT = 0.3; } });
    expect(k.hp).toBe(hp);
    k.x = u.x - TREE.r - 20;
    u.rootT = 0; u.rootWarn = undefined;
    run(g, TREE.every * 2, { keepKnight: false });
    expect(k.hp).toBe(hp);
    expect(u.rootWarn).toBeUndefined();
  });

  test('住民も根に貫かれる', () => {
    const g = newGame();
    const u = treeAt(g);
    const [r] = addAdults(g, g.home, 1);
    r.hp = 100;
    run(g, TREE.warn + 0.3, { each: () => { r.x = u.x + 30; r.y = u.y; r.task = null; r.inside = null; } });
    expect(r.hp).toBeLessThan(100 - USTATS.tree.dmg * 0.9);
  });

  test('松明を持った主人公の一撃は盾の時の倍で、さらに火が移って焼ける', () => {
    const hit = (offhand: 'shield' | 'torch') => {
      const g = newGame();
      const u = treeAt(g);
      u.rootT = 99;
      const k = g.body;
      k.offhand = offhand;
      k.x = u.x - 14; k.y = u.y;
      const input = (): BodyInput => ({ mx: 0, my: 0, aimX: u.x, aimY: u.y, attack: k.action !== 'attack', block: false, dodge: false, swap: false });
      run(g, 0.05, { input });
      run(g, 1.5, { until: () => k.action !== 'attack' });
      const swing = USTATS.tree.hp - u.hp;
      run(g, TREE.burn + 0.5);
      return { swing, after: USTATS.tree.hp - u.hp };
    };
    const shield = hit('shield'), torch = hit('torch');
    expect(shield.swing).toBeGreaterThan(0);
    expect(torch.swing / shield.swing).toBeGreaterThan(TREE.torch * 0.9);
    expect(shield.after).toBe(shield.swing);
    expect(torch.after - torch.swing).toBeGreaterThan(TREE.burnDmg * 0.8);
  });

  test('倒すと、その場所の骨が三つこぼれ、樹は二度と生えない', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    const s = treeSite(g);
    teleport(g, s.x, s.y + s.r + 60);
    run(g, 0.5);
    const [u] = trees(g, s);
    const bones = g.remains.length;
    UndeadSys.damageUndead(g, u, 999, 0, 0);
    expect(g.remains.length - bones).toBe(TREE.bones);
    expect(g.remains.slice(-TREE.bones).every((r) => r.site === s.id)).toBe(true);
    g.siteState[s.id].guardDay = -1;
    teleport(g, s.x, s.y + s.r + 80);
    run(g, 3);
    expect(trees(g, s).length).toBe(0);
  });

  test('祭壇を砕くと、樹も枯れ崩れる（骨はこぼれない）', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    const s = treeSite(g);
    teleport(g, s.x, s.y + s.r + 60);
    run(g, 0.5);
    const [u] = trees(g, s);
    const bones = g.remains.length;
    breakAltar(g, s);
    run(g, 5);
    expect(g.undead.includes(u)).toBe(false);
    expect(g.remains.length).toBeLessThanOrEqual(bones);
  });
});
