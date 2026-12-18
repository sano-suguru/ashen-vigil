// 家ごとの垣（設計書 §55「囲いのない村の夜」）：柵で囲わない数人の村で、大工が家の菜園の側に腰ほどの垣をめぐらす。
// 屍者は越えられず叩き、攻撃は垣を越えないが、長い槍だけが越えて届く。死霊・人狼・膨れ屍の瘴気には効かない。
import { describe, expect, test } from 'vitest';
import { Game } from '../../src/game/game';
import type { Building, Settlement } from '../../src/game/types';
import { BUILD_DEFS, bodyRect, isWall } from '../../src/game/buildings';
import { chooseConstruction, enclosing } from '../../src/game/village';
import * as Hedge from '../../src/game/hedge';
import * as Hero from '../../src/game/hero';
import * as Undead from '../../src/game/undead';
import { BODY } from '../../src/game/body';
import { canStand } from '../../src/game/residents';
import { findPath, wallBetween } from '../../src/world/nav';
import { G_ROAD, N_WALL } from '../../src/world/world';
import { rescueOf } from '../../src/game/downed';
import * as Body from '../../src/game/body';
import { campOf, fieldSpot, jumpToDusk, newGame, noRaids, reload, run, teleport, toDay } from '../helpers/game';

/** 柵のない村に、垣を一つ計画させて建て上げる。 */
function hedged(g: Game): { s: Settlement; h: Building; b: Building } {
  noRaids(g);
  const s = campOf(g);
  teleport(g, s.x, s.y + 60);
  toDay(g);
  for (const b of g.bOf(s)) if (b.progress < 1) g.removeBuilding(b);
  for (let i = 0; i < 12; i++) {
    s.stock.wood = 300; s.stock.stone = 300; s.stock.food = 300;
    for (const o of g.bOf(s)) o.hp = o.maxHp; // 直す物があると、大工は先に直す
    const b = chooseConstruction(g, s);
    if (!b) break;
    if (b.type === 'hedge') {
      b.progress = 1;
      g.navDirty = true;
      run(g, 0.1);
      return { s, h: g.building(b.house!)!, b };
    }
    b.progress = 1;
  }
  throw new Error('垣を計画しない');
}

/**
 * 野の (x, y) に、向き rot の垣を n 枚、線に並べて建てる（両端から回り込めないように）。垣は柵のない村の家にめぐらせた物にする
 * （持ち主の家がないと、大工が片づける）。
 */
function hedgeLine(g: Game, x: number, y: number, rot: number, n = 1): Building[] {
  const s = campOf(g);
  const h = g.bOf(s).find((b) => b.type === 'house')!;
  const w = BUILD_DEFS.hedge.w, c = Math.cos(rot), sn = Math.sin(rot);
  const out: Building[] = [];
  for (let i = 0; i < n; i++) {
    const t = (i - (n - 1) / 2) * w;
    const b = g.addBuilding(s, 'hedge', x + c * t, y + sn * t, rot, true);
    b.house = h.id;
    out.push(b);
  }
  g.navDirty = true;
  run(g, 0.05);
  return out;
}

/** 主人公を野に連れ出し、務め job の手の物にする（剣は持たせない）。 */
function heroAt(job: 'watchman' | 'farmer'): Game {
  const g = new Game(12345, undefined, { birth: 'farmer' });
  noRaids(g);
  toDay(g);
  const r = Hero.heroOf(g)!;
  r.age = 25; r.job = job; Hero.refreshBody(g);
  const at = fieldSpot(g, g.home);
  teleport(g, at.x, at.y);
  g.undead.length = 0;
  run(g, 0.05);
  return g;
}

/** 主人公の正面（東）の d に屍者を置き、一振りして当たったか。 */
function strikes(g: Game, d: number): boolean {
  const k = g.body;
  k.facing = 0; k.stamina = 100;
  const u = g.spawnUndead('zombie', k.x + d, k.y, -1);
  u.hp = 1e5; u.spd = 0;
  const hp = u.hp;
  k.action = 'attack'; k.actionT = BODY.attackHit - 0.01; k.hitDone = false;
  g.update(1 / 30, null);
  const hit = u.hp < hp;
  g.undead.length = 0;
  return hit;
}

describe('垣を立てる・片づける（§55）', () => {
  test('柵のない村では、大工が家の北（菜園の側）に、家から離して垣を立てる。垣は村の囲いに数えない', () => {
    const g = newGame();
    const { s, h, b } = hedged(g);
    expect(enclosing(g, s)).toBe(false);
    expect(isWall(b.type)).toBe(false);
    const body = bodyRect(h);
    expect(b.rot).toBe(0);
    expect(b.y).toBeLessThan(body.y0);
    expect(Math.abs(b.x - (body.x0 + body.x1) / 2)).toBeLessThan(1);
    // 垣の線は歩けない。
    expect(g.world.nav[g.world.cellOf(b.x, b.y)]).toBe(N_WALL);
    // 家と垣の間に、人が立って垣越しに突ける所が残る。
    expect(canStand(g, b.x, (b.y + body.y0) / 2)).toBe(true);
    // 一つの家に二つ目は立てない。
    s.stock.wood = 300;
    const next = chooseConstruction(g, s);
    expect(next?.type === 'hedge' && next.house === h.id).toBe(false);
  });

  test('垣の両端と戸口の側は開いている：どの家の戸口からも聖堂へ歩ける', () => {
    const g = newGame();
    const { s } = hedged(g);
    for (let i = 0; i < 6; i++) {
      s.stock.wood = 300;
      const b = chooseConstruction(g, s);
      if (!b || b.type !== 'hedge') break;
      b.progress = 1;
    }
    g.navDirty = true;
    run(g, 0.1);
    const hedges = g.bOf(s).filter((b) => b.type === 'hedge');
    expect(hedges.length).toBeGreaterThan(0);
    const ch = g.bOf(s).find((b) => b.type === 'chapel')!;
    for (const h of g.bOf(s).filter((b) => b.type === 'house')) {
      expect(findPath(g.world, h.doorX, h.doorY, ch.doorX, ch.doorY), `家 ${h.id} の戸口から聖堂へ`).not.toBeNull();
      // 家と垣の間（菜園の外）へも、回り込んで入れる。
      const hg = Hedge.hedgeOf(g, h);
      if (hg) expect(findPath(g.world, h.doorX, h.doorY, hg.x, (hg.y + bodyRect(h).y0) / 2), `家 ${h.id} の垣の内へ`).not.toBeNull();
    }
  });

  test('村が柵を立て始めたら垣を取り払い、払った木材の半分が蔵に戻る', () => {
    const g = newGame();
    const { s, b } = hedged(g);
    const wood = s.stock.wood;
    const p = g.addBuilding(s, 'palisade', s.x + 300, s.y, 0, false);
    p.progress = 0.2;
    chooseConstruction(g, s);
    expect(g.building(b.id)).toBeUndefined();
    expect(s.stock.wood).toBeGreaterThanOrEqual(wood + Math.floor((BUILD_DEFS.hedge.cost.wood ?? 0) / 2));
  });

  test('めぐらせた家が無くなれば、垣も片づける', () => {
    const g = newGame();
    const { s, h, b } = hedged(g);
    g.removeBuilding(h);
    chooseConstruction(g, s);
    expect(g.building(b.id)).toBeUndefined();
  });

  test('破られた垣は、大工が直す', () => {
    const g = newGame();
    const { s, b } = hedged(g);
    b.hp = 0; b.broken = true;
    g.navDirty = true;
    run(g, 0.05);
    expect(g.world.nav[g.world.cellOf(b.x, b.y)]).not.toBe(N_WALL);
    expect(chooseConstruction(g, s)).toBe(b);
  });

  test('垣の塞ぐマスは垣の敷地の内に収まり、そこに道が掛かる所には立てない', () => {
    const g = newGame();
    const { s, h, b } = hedged(g);
    const x = b.x, y = b.y;
    // 敷地の端のすぐ外は歩ける（隣に建物が建っても、垣の両端が閉じない）。線のすぐ脇は塞ぐ。
    for (const side of [-1, 1]) {
      const k = g.world.cellOf(x + side * (b.w / 2 + 4), y);
      expect(g.world.navOwner[k], '敷地の端のマスは垣が塞がない').not.toBe(b.id);
    }
    g.removeBuilding(b);
    g.world.ground[g.world.cellOf(x + 10, y + 6)] = G_ROAD;
    expect(Hedge.planHedge(g, s, h, g.bOf(s))).toBeNull();
  });

  test('家との間（垣の内）が物で塞がっている家には、垣を立てない', () => {
    const g = newGame();
    const { s, h, b } = hedged(g);
    g.removeBuilding(b);
    g.world.baseNav[g.world.cellOf(b.x, bodyRect(h).y0 - 4)] = 1; // 家の壁ぎわの岩や木
    expect(Hedge.planHedge(g, s, h, g.bOf(s))).toBeNull();
  });

  test('垣の上に立っていた屍者は、垣の外（家と反対の側）へ降ろす', () => {
    const g = newGame();
    const { s, b } = hedged(g);
    s.y = b.y - 300; // 村の真ん中が垣の北にあっても、垣の内は家の側
    jumpToDusk(g);
    g.undead.length = 0;
    const u = g.spawnUndead('zombie', b.x, b.y, -1);
    u.hp = 1e5;
    run(g, 0.3, { each: () => { u.hp = 1e5; } });
    expect(u.y, '家と反対の側').toBeLessThan(b.y);
  });

  test('保存して読み込んでも、垣とめぐらせた家が残る', () => {
    const g = newGame();
    const { h, b } = hedged(g);
    const c = reload(g);
    const b2 = c.building(b.id)!;
    expect(b2.type).toBe('hedge');
    expect(b2.house).toBe(h.id);
  });
});

describe('垣越しの攻め（§55）', () => {
  test('槍を持つ主人公は垣越しに突けるが、仕事道具は垣を越えない', () => {
    const spear = heroAt('watchman');
    expect(Hero.weaponOf(spear).kind).toBe('spear');
    hedgeLine(spear, spear.body.x + 14, spear.body.y, Math.PI / 2);
    expect(strikes(spear, 30)).toBe(true);
    const tool = heroAt('farmer');
    expect(Hero.weaponOf(tool).kind).toBe('tool');
    hedgeLine(tool, tool.body.x + 14, tool.body.y, Math.PI / 2);
    expect(strikes(tool, 24)).toBe(false);
    // 垣がなければ届く間合い。
    for (const o of tool.buildings.filter((b) => b.type === 'hedge')) tool.removeBuilding(o);
    run(tool, 0.05);
    expect(strikes(tool, 24)).toBe(true);
  });

  test('柵は、槍でも越えない（垣だけが低い）', () => {
    const g = heroAt('watchman');
    const s = g.settlements[0];
    g.addBuilding(s, 'palisade', g.body.x + 14, g.body.y, Math.PI / 2, true);
    g.navDirty = true;
    run(g, 0.05);
    expect(Hedge.hedgesOnly(g, g.body.x, g.body.y, g.body.x + 30, g.body.y)).toBe(false);
    expect(strikes(g, 30)).toBe(false);
  });

  test('屍者は垣を越えられず、垣を叩く。屍者の爪は垣の向こうの人に届かない', () => {
    const g = heroAt('farmer');
    const k = g.body;
    const line = hedgeLine(g, k.x, k.y - 20, 0, 5);
    const u = g.spawnUndead('zombie', k.x, k.y - 40, -1);
    u.hp = 1e5;
    const hp0 = k.hp;
    jumpToDusk(g);
    let hurt = false;
    run(g, 12, { keepKnight: false, each: () => { u.hp = 1e5; if (k.hp < hp0) hurt = true; k.hp = hp0; } });
    expect(u.y, '垣の北に留まる').toBeLessThan(k.y - 20);
    expect(hurt, '爪は垣を越えない').toBe(false);
    expect(line.some((b) => b.hp < b.maxHp), '垣を叩いた').toBe(true);
    expect(wallBetween(g.world, k.x, k.y, u.x, u.y)).toBe(true);
  });

  test('倒れた者の起こしに、垣の向こうからでも回り込んで行く（垣は見通せて、両端が開いている）', () => {
    const g = heroAt('farmer');
    const k = g.body;
    hedgeLine(g, k.x, k.y - 14, 0);
    const s = campOf(g);
    const r = g.makeResident(s.id, 'm', 30, 'farmer', 'founder', k.x, k.y - 34);
    r.hp = 100;
    g.residentsChanged();
    k.invulnT = 0; k.hp = 1;
    Body.hurtBody(g, 50, k.x + 5, k.y, 1, 'zombie');
    expect(k.down).toBeTruthy();
    expect(wallBetween(g.world, r.x, r.y, k.x, k.y)).toBe(true);
    expect(rescueOf(g, r)?.who).toBeNull();
  });

  test('人狼は垣を跳び越え、死霊は垣を抜ける（垣が効かない相手）', () => {
    const g = heroAt('farmer');
    const k = g.body;
    const [b] = hedgeLine(g, k.x, k.y - 14, 0);
    expect(Undead.wolfHops(b)).toBe(true);
    expect(Undead.blockingWall(g, b.x, b.y)).toBe(b);
    // 死霊は壁のマスへも進み、壁越しに命を啜る（柵と同じ）。
    const w = g.spawnUndead('wraith', k.x, k.y - 40, -1);
    w.hp = 1e5;
    jumpToDusk(g);
    run(g, 15, { each: () => { w.hp = 1e5; }, until: () => w.y > k.y - 10 });
    expect(w.y).toBeGreaterThan(k.y - 14);
  });

  test('膨れ屍の瘴気は、垣を越えて届く', () => {
    const g = heroAt('farmer');
    const k = g.body;
    hedgeLine(g, k.x, k.y - 14, 0);
    k.slowT = 0;
    Undead.burst(g, k.x, k.y - 28);
    run(g, 1);
    expect(k.slowT ?? 0).toBeGreaterThan(0);
  });
});
