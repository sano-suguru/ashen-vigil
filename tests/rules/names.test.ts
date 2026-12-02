// 人物の名前と家の名（設計書 §32）：一覧は重ならず、家の名は親から子へ受け継がれ、札と墓碑に添えられる。
import { describe, expect, test } from 'vitest';
import { MALE_NAMES, FEMALE_NAMES } from '../../src/game/lines';
import { KNIGHT_NAMES, TOWN_NAMES } from '../../src/world/names';
import * as Kin from '../../src/game/kin';
import * as Records from '../../src/game/records';
import * as Funeral from '../../src/game/funeral';
import { newGame, reload } from '../helpers/game';

describe('名前の一覧（§32）', () => {
  test('男女それぞれ 80 個以上あり、重なりがない', () => {
    expect(MALE_NAMES.length).toBeGreaterThanOrEqual(80);
    expect(FEMALE_NAMES.length).toBeGreaterThanOrEqual(80);
    const all = [...MALE_NAMES, ...FEMALE_NAMES];
    expect(new Set(all).size).toBe(all.length);
  });

  test('名のある騎士・滅んだ町の名前とは重ならない', () => {
    const others = new Set([...KNIGHT_NAMES, ...TOWN_NAMES]);
    expect([...MALE_NAMES, ...FEMALE_NAMES].filter((n) => others.has(n))).toEqual([]);
  });
});

describe('家の名（§32）', () => {
  test('始まりの住民は、みな家の名を持っている', () => {
    const g = newGame();
    const living = g.residents.filter((r) => r.alive);
    expect(living.length).toBeGreaterThan(0);
    for (const r of living) expect(r.house, r.name).toBeTruthy();
  });

  test('生まれた子は父の家の名を受け継ぐ（父がいなければ母の）', () => {
    const g = newGame();
    const s = g.settlements[0];
    const father = g.makeResident(s.id, 'm', 30, 'farmer', 'founder', s.x, s.y);
    const mother = g.makeResident(s.id, 'f', 28, 'gatherer', 'founder', s.x, s.y);
    father.house = '粉挽き';
    mother.house = '葦沼';
    const a = g.makeResident(s.id, 'f', 0, 'none', 'born', s.x, s.y);
    Kin.inherit(father, mother, a);
    expect(a.house).toBe('粉挽き');
    const b = g.makeResident(s.id, 'm', 0, 'none', 'born', s.x, s.y);
    Kin.inherit(null, mother, b);
    expect(b.house).toBe('葦沼');
  });

  test('始まりの世界の親子は、同じ家の名で繋がっている', () => {
    const g = newGame();
    const kids = g.residents.filter((r) => r.parents[0] != null && g.resident(r.parents[0])?.house);
    for (const c of kids) expect(c.house).toBe(g.resident(c.parents[0])!.house);
  });

  test('家の名は、仕事か土地の材料から作る', () => {
    const g = newGame();
    const words = new Set([...Object.values(Kin.HOUSE_BY_JOB).flat(), ...Object.values(Kin.HOUSE_BY_BIOME).flat(), ...g.world.history.towns.map((t) => t.name)]);
    for (const r of g.residents) expect(words.has(r.house), `${r.name}：${r.house}`).toBe(true);
  });

  test('人物の札と墓碑には「家の名の名」と出す', () => {
    const g = newGame();
    const s = g.settlements[0];
    const r = g.makeResident(s.id, 'f', 40, 'farmer', 'founder', s.x, s.y);
    r.house = '粉挽き';
    expect(Kin.fullName(r)).toBe(`粉挽きの${r.name}`);
    r.alive = false;
    r.deathDay = 3;
    r.deathCause = '屍者に襲われて死んだ';
    expect(Funeral.epitaph(g, r.id).startsWith(`粉挽きの${r.name}　`)).toBe(true);
  });

  test('保存して読み込んでも家の名は残る', () => {
    const g = newGame();
    const before = g.residents.map((r) => [r.id, r.house]);
    const h = reload(g);
    expect(h.residents.map((r) => [r.id, r.house])).toEqual(before);
  });

  test('人物の記録に家の名が入り、次の世界へ持っていける', () => {
    const g = newGame();
    const r = g.residents.find((o) => o.alive)!;
    r.house = '鐘撞き';
    const rec = Records.makeRecord(g, r);
    expect(rec.house).toBe('鐘撞き');
    expect(Records.validate(JSON.parse(JSON.stringify(rec)))).toEqual(rec);
  });
});
