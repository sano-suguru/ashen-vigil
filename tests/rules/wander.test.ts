import { describe, it, expect } from 'vitest';
import { newGame, teleport, run, jumpToDusk, jumpToDawn, emptyWorld, fighter, slayLord } from '../helpers/game';
import * as Wander from '../../src/game/wander';
import { miasma, sourceUp } from '../../src/game/miasma';
import { dist } from '../../src/core/math';
import { RING_R, WORLD_W, WORLD_H } from '../../src/game/constants';
import { N_FREE } from '../../src/world/world';
import type { Game } from '../../src/game/game';

/** 濃さが at 以上で、場所の番人の持ち場から離れた、歩ける所。 */
function wildSpot(g: Game, at: number, below = 2, gap = 300, ok: (x: number, y: number) => boolean = () => true): { x: number; y: number } {
  for (let y = 300; y < WORLD_H - 300; y += 40)
    for (let x = 300; x < WORLD_W - 300; x += 40) {
      const w = Wander.wildAt(g, x, y);
      if (w < at || w >= below || g.world.nav[g.world.cellOf(x, y)] !== N_FREE) continue;
      if (g.world.sites.some((s) => dist(s.x, s.y, x, y) < s.r + gap)) continue;
      if (!ok(x, y)) continue;
      return { x, y };
    }
  throw new Error('濃い野が見つからない');
}

const wanderers = (g: Game) => g.undead.filter((u) => u.wander && u.deadT <= 0);

describe('野の穢れ（§53）', () => {
  it('場所の穢れから染み出し、集落の柵の内では 0、場所を浄めると薄まる', () => {
    const g = newGame();
    expect(Wander.wildAt(g, g.home.x, g.home.y)).toBe(0);
    const s = g.world.sites.slice().sort((a, b) => miasma(g, b) - miasma(g, a))[0];
    const at = { x: s.x + s.r + 300, y: s.y };
    const before = Wander.wildAt(g, at.x, at.y);
    expect(before).toBeGreaterThan(0);
    for (const o of g.world.sites) g.siteState[o.id].miasma = 0;
    Wander.invalidate(g);
    expect(Wander.wildAt(g, at.x, at.y)).toBe(0);
  });

  it('主を討つと、同じ昼夜のうちにまわりの野も薄まる（次の切り替わりを待たない）', () => {
    const g = newGame();
    const s = g.world.sites.filter((o) => sourceUp(g, o)).sort((a, b) => miasma(g, b) - miasma(g, a))[0];
    const at = { x: s.x + s.r + 200, y: s.y };
    const before = Wander.wildAt(g, at.x, at.y);
    slayLord(g, s);
    expect(Wander.wildAt(g, at.x, at.y)).toBeLessThan(before);
  });

  it('遠くの旅人が夜に襲われる確率の倍率は、濃い野ほど大きい', () => {
    expect(Wander.nightRisk(0.9)).toBeGreaterThan(Wander.nightRisk(0.4));
    expect(Wander.nightRisk(0)).toBeLessThan(1);
  });
});

describe('さまよう死者（§53）', () => {
  it('夜の濃い野では、主人公の画面の外に這い出し、上限を超えない。集落へは向かわない', () => {
    const g = newGame();
    const p = wildSpot(g, 0.8);
    teleport(g, p.x, p.y);
    jumpToDusk(g);
    const seen = new Set<number>();
    let near = 0;
    run(g, 40, {
      each: () => {
        for (const u of wanderers(g)) {
          if (seen.has(u.id)) continue;
          seen.add(u.id);
          if (dist(u.x, u.y, g.body.x, g.body.y) < 600) near++;
        }
      },
      input: () => null,
    });
    expect(seen.size).toBeGreaterThan(0);
    expect(near).toBe(0);
    expect(wanderers(g).length).toBeLessThanOrEqual(Wander.CAP_NIGHT + 2);
    for (const u of wanderers(g)) {
      expect(u.sid).toBe(-1);
      expect(u.anchor).toBeDefined();
      for (const s of g.settlements) expect(dist(u.anchor!.x, u.anchor!.y, s.x, s.y)).toBeGreaterThan(RING_R);
    }
  });

  it('野の区切りごとに一晩に這い出す数には限りがあり、倒し尽くせばその夜は湧かず、次の夜にはまた湧く', () => {
    const g = newGame();
    const p = wildSpot(g, 0.8);
    teleport(g, p.x, p.y);
    jumpToDusk(g);
    const night = g.clock.day;
    const per = new Map<number, number>();
    const seen = new Set<number>();
    // 這い出した端から片付ける（倒し続けるのと同じ）。夜のうちだけ。
    run(g, 400, {
      until: () => !g.night,
      each: () => {
        g.body.x = p.x; g.body.y = p.y;
        for (const u of wanderers(g)) {
          if (seen.has(u.id)) continue;
          seen.add(u.id);
          const r = Math.floor(u.anchor!.y / 640) * 1000 + Math.floor(u.anchor!.x / 640);
          per.set(r, (per.get(r) ?? 0) + 1);
        }
        g.undead = g.undead.filter((u) => !u.wander);
      },
    });
    expect(g.clock.day === night || !g.night).toBe(true);
    expect(seen.size).toBeGreaterThan(0);
    for (const n of per.values()) expect(n).toBeLessThanOrEqual(Wander.BUDGET_MIN + Wander.BUDGET_ADD);
    // 限りに達した夜は、もう湧かない。
    jumpToDusk(g);
    const spent = Wander.spentOf(g);
    for (let y = p.y - 1800; y < p.y + 1800; y += 320) for (let x = p.x - 1800; x < p.x + 1800; x += 320) spent.used.set(Math.floor(y / 640) * 1000 + Math.floor(x / 640), 1e9);
    run(g, 20, { each: () => { g.body.x = p.x; g.body.y = p.y; } });
    expect(wanderers(g).length).toBe(0);
    // 次の夜には、また湧く。
    jumpToDawn(g);
    jumpToDusk(g);
    run(g, 30, { until: () => wanderers(g).length > 0, each: () => { g.body.x = p.x; g.body.y = p.y; } });
    expect(wanderers(g).length).toBeGreaterThan(0);
  });

  it('濃い野の奥では、まとまった群れで這い出す', () => {
    const g = newGame();
    // 群れの大きさは湧いた所の濃さで決まるので、足元だけでなく、湧く輪（SPAWN_MIN〜SPAWN_MAX）の湧ける所（NIGHT_AT 以上）も濃い所に立つ。
    let p = { x: 0, y: 0 }, best = -1;
    // 重い探しなので、import した値をローカル変数にコピーする（AGENTS.md）。
    const wildAt = Wander.wildAt, AT = Wander.NIGHT_AT, R = [Wander.SPAWN_MIN, Wander.SPAWN_MAX];
    const d = dist, FREE = N_FREE, W = WORLD_W, H = WORLD_H;
    for (let y = 1200; y < H - 1200; y += 160)
      for (let x = 1200; x < W - 1200; x += 160) {
        if (wildAt(g, x, y) < 0.85 || g.world.nav[g.world.cellOf(x, y)] !== FREE || g.world.sites.some((o) => d(o.x, o.y, x, y) < o.r + 120)) continue;
        let sum = 0, n = 0;
        for (let i = 0; i < 24; i++) {
          const a = (i / 24) * Math.PI * 2;
          for (const r of R) {
            const w = wildAt(g, x + Math.cos(a) * r, y + Math.sin(a) * r * 0.8);
            if (w >= AT) { sum += w; n++; }
          }
        }
        // 湧ける所が少なすぎる所（輪のほとんどが薄い）は選ばない。
        const score = n >= 12 ? sum / n : -1;
        if (score > best) { best = score; p = { x, y }; }
      }
    expect(best, '湧く輪の湧ける所の濃さ').toBeGreaterThan(0.7);
    teleport(g, p.x, p.y);
    jumpToDusk(g);
    let biggest = 0;
    run(g, 60, {
      each: () => {
        g.body.x = p.x; g.body.y = p.y;
        const by = new Map<string, number>();
        for (const u of wanderers(g)) { const k = `${u.anchor!.x},${u.anchor!.y}`; by.set(k, (by.get(k) ?? 0) + 1); }
        for (const n of by.values()) biggest = Math.max(biggest, n);
        // 数え終えた群れ（這い出しきった者）はどける：まわりの数の上限で次の群れが止まらないように（群れは一度に揃って這い出すので、這い出す間に数え終わる）。
        g.undead = g.undead.filter((u) => !u.wander || u.rising);
      },
    });
    expect(biggest).toBeGreaterThanOrEqual(4);
  });

  it('薄い野や清められた集落のそばには出ない', () => {
    const g = newGame();
    teleport(g, g.home.x, g.home.y + RING_R + 40);
    jumpToDusk(g);
    run(g, 30);
    expect(wanderers(g).length).toBe(0);
  });

  it('持ち場に入った主人公を追う', () => {
    const g = newGame();
    emptyWorld(g, true);
    const p = wildSpot(g, 0.8);
    teleport(g, p.x, p.y);
    jumpToDusk(g);
    run(g, 60, { until: () => wanderers(g).length > 0 });
    const u = wanderers(g)[0];
    expect(u).toBeDefined();
    g.body.x = u.anchor!.x + 40; g.body.y = u.anchor!.y;
    const d0 = dist(u.x, u.y, g.body.x, g.body.y);
    run(g, 4, { each: () => { g.body.x = u.anchor!.x + 40; g.body.y = u.anchor!.y; } });
    expect(u.targetKind).toBe('body');
    expect(dist(u.x, u.y, g.body.x, g.body.y)).toBeLessThan(d0);
  });

  for (const deep of [false, true])
    it(deep ? 'とりわけ濃い野の者は、夜明けにも沈まず昼に残る' : '夜明けには土に沈む', () => {
      const g = newGame();
      const p = deep ? wildSpot(g, Wander.DAY_AT + 0.03, 2, 120) : wildSpot(g, Wander.NIGHT_AT + 0.05, Wander.DAY_AT - 0.1);
      teleport(g, p.x, p.y);
      jumpToDusk(g);
      run(g, 60, { until: () => wanderers(g).length > 0 });
      const u = wanderers(g)[0];
      u.x = p.x + 30; u.y = p.y; u.anchor = { x: u.x, y: u.y, r: Wander.HOME_R };
      jumpToDawn(g);
      run(g, 5);
      expect(g.undead.includes(u)).toBe(deep);
      if (deep) expect(u.burnT).toBe(0);
    });

  it('倒しても場所の穢れは下がらない', () => {
    const g = newGame();
    const p = wildSpot(g, 0.8);
    teleport(g, p.x, p.y);
    jumpToDusk(g);
    run(g, 60, { until: () => wanderers(g).length > 0 });
    const before = g.world.sites.map((s) => miasma(g, s));
    const killed = g.stats.killed;
    const u = wanderers(g)[0];
    u.hp = 1; // 一太刀で倒れるように（何が這い出したかで、倒すまでの長さを変えない）
    teleport(g, u.x + 30, u.y); // 這い出した所までの間の川や崖で、主人公が回り道しないように
    const input = fighter(g, () => (u.deadT > 0 ? null : u));
    run(g, 40, { input, until: () => u.deadT > 0 });
    expect(g.stats.killed).toBeGreaterThan(killed);
    expect(g.world.sites.map((s) => miasma(g, s))).toEqual(before);
  });

  it('主人公から遠ざかった者は消える（近くにだけ姿を出す）', () => {
    const g = newGame();
    const p = wildSpot(g, 0.8);
    teleport(g, p.x, p.y);
    jumpToDusk(g);
    run(g, 60, { until: () => wanderers(g).length > 0 });
    expect(wanderers(g).length).toBeGreaterThan(0);
    g.body.x = g.home.x; g.body.y = g.home.y;
    run(g, 0.2);
    expect(g.undead.some((u) => u.wander)).toBe(false);
  });
});

describe('さまよう死者の顔ぶれ（§53）', () => {
  const ruinWithTown = (g: Game) => {
    const s = g.world.sites.find((o) => o.kind === 'ruin' && o.town != null)!;
    return { s, town: g.world.history.towns.find((t) => t.id === s.town)! };
  };

  it('出どころの場所の死に方で顔ぶれが変わる（疫病の町は膨れ屍、砦は空の鎧、見捨てられた町は死霊）', () => {
    const g = newGame();
    const { s, town } = ruinWithTown(g);
    const at = { x: s.x + s.r + 200, y: s.y };
    town.cause = 'plague';
    expect(Wander.rosterAt(g, s, at.x, at.y).w.bloated ?? 0).toBeGreaterThan(0);
    town.cause = 'abandoned';
    const ab = Wander.rosterAt(g, s, at.x, at.y);
    expect(ab.w.wraith ?? 0).toBeGreaterThan(0);
    expect(ab.w.bloated ?? 0).toBe(0);
    town.kind = 'fort';
    expect(Wander.rosterAt(g, s, at.x, at.y).elite).toBe('armor');
    town.cause = 'fire';
    expect(Wander.rosterAt(g, s, at.x, at.y).variant).toBe('ashen');
  });

  it('同じ野の区切りは同じ顔ぶれ、区切りが違えば多く出る種類が変わりうる', () => {
    const g = newGame();
    const { s, town } = ruinWithTown(g);
    town.cause = 'plague';
    const a = Wander.rosterAt(g, s, s.x + 10, s.y + 10), b = Wander.rosterAt(g, s, s.x + 20, s.y + 20);
    expect(a).toEqual(b);
    const sigs = new Set<string>();
    for (let i = 0; i < 12; i++) {
      const r = Wander.rosterAt(g, s, s.x + i * 640, s.y);
      const top = Object.entries(r.w).filter(([k]) => k !== 'zombie').sort((p, q) => q[1]! - p[1]!)[0]?.[0];
      if (top) sigs.add(top);
    }
    expect(sigs.size).toBeGreaterThan(1);
  });

  it('いちばん強く染み出している場所が出どころになり、這い出す向きはその側に寄る', () => {
    const g = newGame();
    // 這い出す所は場所の中と縁（inSite）を避けるので、出どころの向きにほかの場所が湧く遠さの内にあると、その向きの分だけ数が欠ける。
    // 出どころの側（向きの寄りの幅）に、ほかの場所がない濃い野で試す（向きの寄りだけを見る）。
    const lone = (x: number, y: number) => {
      const src = Wander.sourceAt(g, x, y);
      if (!src) return false;
      const a = Math.atan2(src.y - y, src.x - x);
      return g.world.sites.every((s) => {
        if (s === src || dist(s.x, s.y, x, y) > Wander.SPAWN_MAX + s.r + 80) return true;
        const d = Math.abs(((Math.atan2(s.y - y, s.x - x) - a + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
        return d > 1.6 || dist(s.x, s.y, x, y) < Wander.SPAWN_MIN - s.r - 80;
      });
    };
    const p = wildSpot(g, 0.8, 2, 300, lone);
    teleport(g, p.x, p.y);
    const src = Wander.sourceAt(g, p.x, p.y)!;
    expect(src).toBeTruthy();
    const toSrc = Math.atan2(src.y - p.y, src.x - p.x);
    jumpToDusk(g);
    let toward = 0, all = 0;
    const seen = new Set<number>();
    for (let i = 0; i < 30; i++) {
      run(g, 1, { each: () => { g.body.x = p.x; g.body.y = p.y; } });
      for (const u of wanderers(g)) {
        if (seen.has(u.id)) continue;
        seen.add(u.id);
        all++;
        const d = Math.abs(((Math.atan2(u.anchor!.y - p.y, u.anchor!.x - p.x) - toSrc + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
        if (d < 1.3) toward++;
      }
      // 次の死者が出られるように片付ける。
      g.undead = g.undead.filter((u) => !u.wander);
    }
    expect(all).toBeGreaterThan(5);
    expect(toward / all).toBeGreaterThan(0.5);
  });

  it('強さは出どころの場所の手強さに合わせる', () => {
    const g = newGame();
    const p = wildSpot(g, 0.8);
    teleport(g, p.x, p.y);
    jumpToDusk(g);
    run(g, 60, { until: () => wanderers(g).length > 0 });
    const u = wanderers(g)[0];
    expect(u.power ?? 1).not.toBe(1);
    expect(u.maxHp).toBeGreaterThan(0);
  });

  for (const kind of ['zombie', 'skeleton', 'bloated', 'wraith', 'banner', 'armor', 'horse'] as const)
    it(`顔ぶれの${kind}は、野をさまよい持ち場に入った主人公を追う`, () => {
      const g = newGame();
      emptyWorld(g, true);
      const p = wildSpot(g, 0.8);
      teleport(g, p.x, p.y);
      jumpToDusk(g);
      const u = g.spawnUndead(kind, p.x + 120, p.y, -1);
      u.wander = true;
      u.anchor = { x: p.x + 120, y: p.y, r: Wander.HOME_R };
      const d0 = dist(u.x, u.y, p.x, p.y);
      run(g, 6, { each: () => { g.body.x = p.x; g.body.y = p.y; } });
      expect(g.undead.includes(u) || u.deadT > 0).toBe(true);
      expect(Math.min(dist(u.x, u.y, p.x, p.y), d0)).toBeLessThan(d0 + 1e-6);
      expect(dist(u.x, u.y, p.x, p.y)).toBeLessThan(d0);
    });
});
