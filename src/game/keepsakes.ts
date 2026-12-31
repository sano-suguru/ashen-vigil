// 武器を持ち替えても貯めた三打目を繰り返せない。放った時点の位置と一打の重さを使う。
import { runOn } from './ground-path';
import type { Foe, Hit } from './types';
import type { Game } from './game';
import { hypot } from '../core/math';
import { circle, hitFoe, line, strike, strikeTargets } from './combat';
import { movable } from './weapon-tech';

type Point = { x: number; y: number };
interface Hook extends Point { kit: Game['kit']; t: number; damage: number; taut: boolean; hit: Set<number> }
interface Hound extends Point { kit: Game['kit']; a: number; t: number; hit: number; seen: Set<number>; scent?: Foe; stop: boolean }
interface Whirlpool extends Point { kit: Game['kit']; t: number; stage: number; damage: number }

// 兜を替えても、同じ夜の二度目は救えない。
export const lastStandReady = (g: Game) => g.flags.lastStandDay !== g.day;

export class Keepsakes {
  still: (Point & { t: number }) | null = null;
  skep: (Point & { t: number; brood: number }) | null = null;
  hook: Hook | null = null;
  dog: Hound | null = null;
  pool: Whirlpool | null = null;
  hooves: (Point & { a: number; t: number; left: boolean })[] = [];

  hive(g: Game, dir: number): void {
    // 狙った敵と挟み撃ちになる位置に置く。壁の向こうへ巣を押し込まない。
    const h = g.hero;
    const d = hypot(g.lastIntent.ax - h.x, g.lastIntent.ay - h.y) + 56;
    const p = g.aimPoint(h.x + Math.cos(dir) * d, h.y + Math.sin(dir) * d, 246);
    this.skep = { ...p, t: 6, brood: 2 };
    g.fx({ k: 'straw', ...p });
  }

  /** 蜂は照準へまっすぐ飛ぶ一群。分裂や連続発射は灯にだけ働く。
   * 巣の方が近ければ蜂が先に着く。別の射撃の当たりと混ぜない。 */
  sting(g: Game, hit: Hit): void {
    const p = this.skep;
    if (!p) return;
    const h = g.hero;
    if (hypot(h.x - p.x, h.y - p.y) > 355) return;
    const lamps = new Set<number>(), previous = hit.onHit;
    let stung = 0, waxed = false;
    const meet = (game: Game, f: Foe) => {
      if (waxed || f.hp <= 0 || stung !== f.id || !lamps.has(f.id)) return;
      waxed = true;
      f.slow = Math.max(f.slow, f.rank === 3 ? 0.48 : 1.2);
      game.fx({ k: 'honey', x: f.x, y: f.y, z: 8 });
    };
    hit.onHit = (game, f, n) => {
      previous?.(game, f, n);
      if (n > 0) { lamps.add(f.id); meet(game, f); }
    };
    const tx = g.lastIntent.ax, ty = g.lastIntent.ay;
    const a = hypot(tx - p.x, ty - p.y) < 4 ? Math.atan2(h.y - p.y, h.x - p.x) : Math.atan2(ty - p.y, tx - p.x);
    g.shoot({
      team: 'hero', x: p.x, y: p.y, z: 12, vx: 326 * Math.cos(a), vy: 326 * Math.sin(a), r: 7, life: 0.9,
      pierce: 0, chain: 0, ret: false, look: 'bees', home: 0,
      hit: { kit: hit.kit ?? g.kit, type: 'pierce', dmg: hit.dmg * 0.69, far: true, poise: 6, stop: 0,
        onHit(game, f, n) { if (n > 0) { stung = f.id; meet(game, f); } } },
    });
    g.fx({ k: 'swarming', x: p.x, y: p.y, a });
    if (--p.brood === 0) this.skep = null;
  }

  dropHook(g: Game): void {
    const h = g.hero;
    if (this.hook || h.cds.wellchain > 0) return;
    this.hook = { kit: g.kit, x: h.x, y: h.y, t: 3, damage: g.stats.wpn * 1.05, taut: false, hit: new Set() };
    h.cds.wellchain = 4;
    g.fx({ k: 'dropHook', x: h.x, y: h.y });
  }

  /** 鎖は構えた場所から伸びる。後ずさりで追っ手を止め、横への回避で列を払える。
   * 毎歩の当たり判定で壺や地形に何度も衝撃を与えない。 */
  private trip(g: Game, p: Hook, dt: number): void {
    const h = g.hero, dx = h.x - p.x, dy = h.y - p.y, d = hypot(dx, dy);
    if (h.dead || g.gear.weapon?.unique !== 'wellchain' || (p.t -= dt) <= 0 ||
        d > 194 || !g.zone.sees(p.x, p.y, h.x, h.y) || g.relics.across(p.x, p.y, h.x, h.y)) {
      this.hook = null;
      g.fx({ k: 'unhook', x: p.x, y: p.y });
      return;
    }
    p.taut = d >= 34;
    if (!p.taut) return;
    const path = line(p.x, p.y, Math.atan2(dy, dx), d, 3);
    const blow = { kit: p.kit, type: 'blunt', dmg: p.damage, ground: true, solid: true, far: true, poise: 65, slow: 0.52, stop: 2 } as const;
    for (const f of strikeTargets(g, path, blow, { seen: p.hit })) {
      if (f.state === 'rise' || f.immune > 0) continue;
      p.hit.add(f.id);
      hitFoe(g, f, blow, p.x, p.y);
      g.fx({ k: 'trip', x: f.x, y: f.y, a: path.dir });
    }
  }

  freeze(g: Game): void {
    // 凍るのはその場を中心にした敵と弾だけ。合図は敵の動作速度で進むので、解けた後に同じ構えから続く。
    const h = g.hero;
    g.flags.lastStandDay = g.day;
    h.hp = Math.max(h.hp, g.stats.hp * 0.25);
    h.ghost = Math.max(h.ghost, 1.5);
    this.still = { x: h.x, y: h.y, t: 1.5 };
    g.fx({ k: 'laststand', x: h.x, y: h.y });
  }

  held(p: Point): boolean {
    return !!this.still && (p.x - this.still.x) ** 2 + (p.y - this.still.y) ** 2 <= 260 ** 2;
  }

  send(g: Game, a: number, base: number): void {
    const { x, y } = g.hero;
    let scent: Foe | undefined, best = 213;
    for (const f of g.foesNear(x, y, best)) {
      if (f.state === 'dead' || f.hidden || f.bleedT <= 0) continue;
      const dx = f.x - x, dy = f.y - y, d = hypot(dx, dy);
      if (d <= best && dx * Math.cos(a) + dy * Math.sin(a) > 0.24 * d && g.zone.sees(x, y, f.x, f.y)) {
        scent = f; best = d;
      }
    }
    this.dog = { kit: g.kit, x, y, a, t: 0, hit: base * 0.92, seen: new Set(), scent, stop: false };
    g.fx({ k: 'hound', x, y, a });
  }

  drag(g: Game, dir: number, base: number): void {
    const h = g.hero, d = runOn(g, h.x, h.y, dir, 48);
    const x = h.x + Math.cos(dir) * d, y = h.y + Math.sin(dir) * d;
    this.pool = { kit: g.kit, x, y, t: 0, stage: 0, damage: base * 0.4 };
    g.fx({ k: 'anchorcast', x, y, a: dir });
  }

  gallop(g: Game, dir: number, left: boolean): void {
    const { x, y } = g.hero;
    const side = left ? -5.5 : 5.5;
    this.hooves.push({ x: x - Math.sin(dir) * side, y: y + Math.cos(dir) * side, a: dir, t: 0, left });
    g.fx({ k: 'spur', x, y, a: dir });
  }

  tick(g: Game, dt: number): void {
    if (this.still && (this.still.t -= dt) <= 0) {
      g.fx({ k: 'thaw', x: this.still.x, y: this.still.y });
      this.still = null;
    }
    if (this.hooves.length) this.hooves = this.hooves.filter(q => (q.t += dt) < 0.73);
    if (this.skep && (g.hero.dead || g.gear.weapon?.unique !== 'winter' || (this.skep.t -= dt) <= 0)) this.skep = null;
    if (this.hook) this.trip(g, this.hook, dt);
    if (this.dog) this.bound(g, this.dog, dt);
    const q = this.pool;
    if (!q) return;
    if ((q.t += dt) > 0.81) { this.pool = null; return; }
    if (q.stage < 3 && q.t >= 0.12 + 0.2 * q.stage) {
      const got = strike(g, circle(q.x, q.y, 83), { kit: q.kit, dmg: q.damage, type: 'blunt', push: 0, poise: 11, far: true, stop: 0, ground: true });
      for (const f of got) {
        if (f.hp <= 0 || !movable(f) || f.immune > 0 || f.z > 8) continue;
        const x = q.x - f.x, y = q.y - f.y, k = 268 / Math.max(40, hypot(x, y)), turn = q.stage === 2 ? 0 : 0.58;
        f.vx = (x + y * turn) * k;
        f.vy = (y - x * turn) * k;
      }
      q.stage++;
    }
  }

  private bound(g: Game, dog: Hound, dt: number): void {
    const target = dog.scent;
    if ((dog.t += dt) > 0.56 || g.hero.dead) { this.dog = null; return; }
    if (dog.stop || dog.t > 0.46) return;
    if (target && (target.hidden || target.state === 'dead' || !g.zone.sees(dog.x, dog.y, target.x, target.y))) delete dog.scent;
    if (dog.scent) dog.a = Math.atan2(dog.scent.y - dog.y, dog.scent.x - dog.x);
    const d = dt * 510, step = runOn(g, dog.x, dog.y, dog.a, d);
    dog.x += Math.cos(dog.a) * step;
    dog.y += Math.sin(dog.a) * step;
    const got = strike(g, circle(dog.x, dog.y, 14), { kit: dog.kit, dmg: dog.hit, type: 'cut', push: 108, poise: 20, stop: 2, far: true,
      onHit: (_g, f) => {
        if (dog.scent === f && movable(f) && f.immune <= 0) {
          f.vx = f.vy = 0;
          f.slow = Math.max(f.slow, 1.6);
        }
      } }, { seen: dog.seen });
    if (step < d || dog.scent && got.includes(dog.scent)) {
      dog.stop = true;
      dog.t = 0.41;
    }
  }
}
