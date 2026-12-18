// 打って出る（設計書 §45 の二段目）：主人公（か騎士）が群れの来る側で柵の外へ出ると、前線の夜番が一人ずつついて行くかを決める。
// ついて行った者は先頭のそばで戦い、先頭が戻った・遠くへ行き過ぎた・群れが柵に着いた・深手で戻る。柵の外で斃れた者は記録に残り、
// 家族は翌朝から話しかけられた時に言葉を返す。夜に主人公が開けた門は、離れれば見張りが閉める。高い所の射手は引きつけて射る。
import { describe, expect, test, vi } from 'vitest';
import type { Game } from '../../src/game/game';
import type { Resident, Settlement } from '../../src/game/types';
import { ringR } from '../../src/game/ring';
import * as Watch from '../../src/game/watch';
import * as Sortie from '../../src/game/sortie';
import * as UndeadSys from '../../src/game/undead';
import * as Residents from '../../src/game/residents';
import * as Npc from '../../src/game/npc';
import { Camera, FRAME_PERCH, FRAME_STD } from '../../src/render/camera';
import { addAdults, fencedOf, jumpToDawn, jumpToDusk, newGame, noRaids, reload, run, teleport } from '../helpers/game';

/** 騎士のいない柵の村の夜。前線を夜番みなで作るため、夜番に立てる大人みなを今夜の夜番にする。 */
function night(g: Game, n = 4): Settlement {
  noRaids(g);
  const s = fencedOf(g);
  g.npcs = g.npcs.filter((o) => o.sid !== s.id);
  addAdults(g, s, n);
  teleport(g, s.x, s.y);
  run(g, 1);
  jumpToDusk(g);
  const all = g.rOf(s).filter((o) => Watch.canWatch(g, o));
  g.watchDuty.set(s.id, { day: g.clock.day, rids: all.map((o) => o.id) });
  return s;
}

/** 向き a の輪の外 d に屍者を一体置き、遠くに留める（前線を作らせ、柵は叩かせない）。 */
function horde(g: Game, s: Settlement, a: number, d = 200) {
  const R = ringR(s) + d;
  const u = UndeadSys.spawn(g, 'zombie', s.x + Math.cos(a) * R, s.y + Math.sin(a) * R, -1);
  u.sid = s.id; u.wave = 0; u.hp = 1e6;
  const pin = () => { u.x = s.x + Math.cos(a) * R; u.y = s.y + Math.sin(a) * R; };
  return { u, pin };
}

/** 輪の上の向き a で、柵から d の所（負なら内）。 */
function at(s: Settlement, a: number, d: number) {
  return { x: s.x + Math.cos(a) * (ringR(s) + d), y: s.y + Math.sin(a) * (ringR(s) + d) };
}

/** 前線ができた村で、主人公を内から群れの来る側の外へ出す。決める乱数は、行く方へ倒す（ついて行く形を確かめる）。 */
function goOut(g: Game, s: Settlement, a: number, pin: () => void, join = true) {
  run(g, 1, { each: pin });
  expect(g.watchFront.get(s.id)).toBeDefined();
  const inn = at(s, a, -40), out = at(s, a, 40);
  g.body.x = inn.x; g.body.y = inn.y;
  run(g, 0.1, { each: pin });
  const spy = join ? vi.spyOn(g.rng, 'chance').mockReturnValue(true) : null;
  g.body.x = out.x; g.body.y = out.y;
  run(g, 0.05, { each: () => { pin(); g.body.x = out.x; g.body.y = out.y; } });
  spy?.mockRestore();
  return out;
}

/** 前線に並ぶ夜番（打って出る前の顔ぶれ）。 */
const fit = (r: Resident) => { r.hp = 100; r.skills = { ...r.skills, fight: 80 }; };

describe('打って出る（§45）', () => {
  test('群れの来る側で柵の外へ出ると、前線の夜番がついて行き、主人公のそばで並ぶ', () => {
    const g = newGame();
    const s = night(g);
    for (const r of g.rOf(s)) fit(r);
    const a = 0;
    const { pin } = horde(g, s, a);
    const out = goOut(g, s, a, pin);
    const so = g.sorties.get(s.id);
    expect(so).toBeDefined();
    expect(so!.members.size).toBeGreaterThan(0);
    // ついて行った者は輪の外へ出て、主人公のそばに来る。
    const m = [...so!.members].map((id) => g.resident(id)!);
    expect(run(g, 30, { each: () => { pin(); g.body.x = out.x; g.body.y = out.y; }, until: () => m.some((r) => Math.hypot(r.x - out.x, r.y - out.y) < 45) })).toBe(true);
    // 前線の並びからは外れる（残りの者が詰める）。
    for (const r of m) expect(Watch.frontPost(g, s, r)).toBeNull();
  });

  test('群れがもう柵に着いている間（柵が叩かれている）に出ても、打って出たとはみなさない', () => {
    const g = newGame();
    const s = night(g);
    for (const r of g.rOf(s)) fit(r);
    const { pin } = horde(g, s, 0);
    const b = g.bOf(s).find((o) => o.type === 'palisade' && !o.broken)!;
    const strike = () => { pin(); g.watchStruck.set(s.id, [{ bid: b.id, t: 5, recheck: 0 } as never]); };
    run(g, 1, { each: strike });
    const inn = at(s, 0, -40), out = at(s, 0, 40);
    g.body.x = inn.x; g.body.y = inn.y;
    run(g, 0.1, { each: strike });
    g.body.x = out.x; g.body.y = out.y;
    run(g, 0.2, { each: () => { strike(); g.body.x = out.x; g.body.y = out.y; } });
    expect(g.sorties.has(s.id)).toBe(false);
    expect(g.sortieWent.size).toBe(0); // 誰も名乗り出ていない（始めてすぐ解いたのでもない）
  });

  test('先頭が柵のすぐ外にいても、ついて行った者の立つ所は輪の外', () => {
    const g = newGame();
    const s = night(g);
    for (const r of g.rOf(s)) fit(r);
    const { pin } = horde(g, s, 0);
    goOut(g, s, 0, pin);
    const near = at(s, 0, Sortie.SORTIE.out + 2);
    g.body.x = near.x; g.body.y = near.y;
    for (const id of g.sorties.get(s.id)!.members) {
      const p = Sortie.followSpot(g, s, g.resident(id)!)!;
      expect(Math.hypot(p.x - s.x, p.y - s.y)).toBeGreaterThan(ringR(s) + Sortie.SORTIE.out);
    }
  });

  test('前線のない間に外へ出ていた主人公は、新しい前線ができても打って出たとはみなさない', () => {
    const g = newGame();
    const s = night(g);
    for (const r of g.rOf(s)) fit(r);
    const inn = at(s, 0, -40), out = at(s, 0, 60);
    g.body.x = inn.x; g.body.y = inn.y;
    run(g, 0.2);
    // 群れがいない間に外へ出る。
    g.body.x = out.x; g.body.y = out.y;
    run(g, 0.2, { each: () => { g.body.x = out.x; g.body.y = out.y; } });
    // 後から群れが来て前線ができる。
    const { pin } = horde(g, s, 0);
    run(g, 1, { each: () => { pin(); g.body.x = out.x; g.body.y = out.y; } });
    expect(g.watchFront.get(s.id)).toBeDefined();
    expect(g.sorties.has(s.id)).toBe(false);
  });

  test('夜番でなくなった者・逃げ出した者は、一団から外れる', () => {
    const g = newGame();
    const s = night(g);
    for (const r of g.rOf(s)) fit(r);
    const { pin } = horde(g, s, 0);
    const out = goOut(g, s, 0, pin);
    const so = g.sorties.get(s.id)!;
    const r = g.resident([...so.members][0])!;
    const cur = g.watchDuty.get(s.id)!;
    g.watchDuty.set(s.id, { day: cur.day, rids: cur.rids.filter((id) => id !== r.id) });
    run(g, 0.05, { each: () => { pin(); g.body.x = out.x; g.body.y = out.y; } });
    expect(so.members.has(r.id)).toBe(false);
    expect(g.sortieOut.has(r.id)).toBe(false);
  });

  test('群れの来ない側から出ても、誰もついて行かない', () => {
    const g = newGame();
    const s = night(g);
    for (const r of g.rOf(s)) fit(r);
    const { pin } = horde(g, s, 0);
    run(g, 1, { each: pin });
    const inn = at(s, Math.PI, -40), out = at(s, Math.PI, 40);
    g.body.x = inn.x; g.body.y = inn.y;
    run(g, 0.1, { each: pin });
    g.body.x = out.x; g.body.y = out.y;
    run(g, 0.5, { each: () => { pin(); g.body.x = out.x; g.body.y = out.y; } });
    expect(g.sorties.has(s.id)).toBe(false);
  });

  test('深手の者は断り、柵の内に残す守り手の数より多くはついて行かない', () => {
    const g = newGame();
    const s = night(g);
    const { pin } = horde(g, s, 0);
    run(g, 1, { each: pin });
    const line = g.rOf(s).filter((r) => Watch.frontPost(g, s, r) != null);
    expect(line.length).toBeGreaterThan(1);
    for (const r of line) fit(r);
    line[0].hp = Sortie.SORTIE.hurt - 10; // 退く体力（60）より上で、打って出るには深い傷
    line[0].sayText = null;
    goOut(g, s, 0, pin);
    const so = g.sorties.get(s.id)!;
    expect(so.members.has(line[0].id)).toBe(false);
    expect(line[0].sayText ?? '').not.toBe('');
    // 柵の内に残る守り手（前線に並ばない夜番・見張りと、ついて行かなかった前線の者）は stay を下回らない。
    const keep = g.rOf(s).filter((r) => r.alive && r.id !== g.heroRid && !so.members.has(r.id) && (r.job === 'watchman' || Watch.onWatch(g, r))).length;
    expect(keep).toBeGreaterThanOrEqual(Math.min(Sortie.SORTIE.stay, keep + so.members.size));
  });

  test('ついて行く確率は、体力・技・家族・その夜踏みとどまらせたかで上がる', () => {
    const g = newGame();
    const s = night(g);
    const r = g.rOf(s).find((o) => o.id !== g.heroRid && o.age >= 15)!;
    r.hp = 100; r.skills = { ...r.skills, fight: 10 };
    const low = Sortie.joinChance(g, Sortie.HERO, r);
    r.skills = { ...r.skills, fight: 80 };
    const skilled = Sortie.joinChance(g, Sortie.HERO, r);
    g.sortieRallied.add(r.id);
    const rallied = Sortie.joinChance(g, Sortie.HERO, r);
    r.hp = 50;
    const hurt = Sortie.joinChance(g, Sortie.HERO, r);
    expect(skilled).toBeGreaterThan(low);
    expect(rallied).toBeGreaterThan(skilled);
    expect(hurt).toBeLessThan(rallied);
  });

  test('主人公が柵の内へ戻れば、ついて行った者も戻る。遠くへ行き過ぎれば引き返す', () => {
    const g = newGame();
    const s = night(g);
    for (const r of g.rOf(s)) fit(r);
    const { pin } = horde(g, s, 0);
    goOut(g, s, 0, pin);
    expect(g.sorties.has(s.id)).toBe(true);
    const inn = at(s, 0, -40);
    g.body.x = inn.x; g.body.y = inn.y;
    run(g, 0.1, { each: pin });
    expect(g.sorties.has(s.id)).toBe(false);
    expect(g.sortieOut.size).toBe(0);
    // もう一度出て、見張りが群れに気づく遠さより先へ行く：ついて来ない。
    goOut(g, s, 0, pin);
    expect(g.sorties.has(s.id)).toBe(true);
    const far = at(s, 0, Watch.FRONT.see + 30);
    g.body.x = far.x; g.body.y = far.y;
    run(g, 0.1, { each: () => { pin(); g.body.x = far.x; g.body.y = far.y; } });
    expect(g.sorties.has(s.id)).toBe(false);
  });

  test('群れが柵に着いた（柵が叩かれた）ら、ついて行った者は戻る', () => {
    const g = newGame();
    const s = night(g);
    for (const r of g.rOf(s)) fit(r);
    const { pin } = horde(g, s, 0);
    const out = goOut(g, s, 0, pin);
    expect(g.sorties.has(s.id)).toBe(true);
    const b = g.bOf(s).find((o) => o.type === 'palisade' && !o.broken)!;
    g.watchStruck.set(s.id, [{ bid: b.id, t: 5, recheck: 0 } as never]);
    run(g, 0.05, { each: () => { pin(); g.body.x = out.x; g.body.y = out.y; } });
    expect(g.sorties.has(s.id)).toBe(false);
  });

  test('ついて行った者も、主人公がそばで斬っていれば踏みとどまる（§44）', () => {
    const g = newGame();
    const s = night(g);
    for (const r of g.rOf(s)) fit(r);
    const { pin } = horde(g, s, 0);
    const out = goOut(g, s, 0, pin);
    const m = [...g.sorties.get(s.id)!.members];
    g.sortieRallied.clear();
    run(g, 0.2, { each: () => { pin(); g.body.x = out.x; g.body.y = out.y; g.heroFightT = 2; g.heroFightX = out.x; g.heroFightY = out.y; } });
    expect(m.some((id) => g.sortieRallied.has(id))).toBe(true);
  });

  test('深手を負った者は、一人で柵の内へ戻る', () => {
    const g = newGame();
    const s = night(g);
    for (const r of g.rOf(s)) fit(r);
    const { pin } = horde(g, s, 0);
    const out = goOut(g, s, 0, pin);
    const so = g.sorties.get(s.id)!;
    const r = g.resident([...so.members][0])!;
    r.hp = 10;
    run(g, 0.2, { each: () => { pin(); g.body.x = out.x; g.body.y = out.y; } });
    expect(so.members.has(r.id)).toBe(false);
    expect(g.sortieOut.has(r.id)).toBe(false);
  });

  test('騎士が群れの来る側へ打って出ても、同じ決め方でついて行く', () => {
    const g = newGame();
    const s = night(g);
    for (const r of g.rOf(s)) fit(r);
    const { pin } = horde(g, s, 0);
    run(g, 1, { each: pin });
    // 騎士を一人置き、柵の内から外へ動かす（騎士の体を直に置く）。
    const k = Npc.create(g, s);
    const inn = at(s, 0, -40), out = at(s, 0, 40);
    k.x = inn.x; k.y = inn.y;
    Sortie.update(g, 0.05);
    k.x = out.x; k.y = out.y;
    const spy = vi.spyOn(g.rng, 'chance').mockReturnValue(true);
    Sortie.update(g, 0.05);
    spy.mockRestore();
    expect(g.sorties.get(s.id)?.leader).toBe(k.id);
  });
});

describe('連れ帰れなかった（§45）', () => {
  test('柵の外で斃れたら記録に残り、家族は翌朝から話しかけられた時に一度だけ言葉を返す', () => {
    const g = newGame();
    const s = night(g);
    for (const r of g.rOf(s)) fit(r);
    const { pin } = horde(g, s, 0);
    const out = goOut(g, s, 0, pin);
    const r = g.resident([...g.sorties.get(s.id)!.members][0])!;
    // 家族を一人つける（配偶者）。
    const kin = g.rOf(s).find((o) => o !== r && o.id !== g.heroRid && o.age >= 15)!;
    r.spouseId = kin.id; kin.spouseId = r.id;
    r.x = out.x + 10; r.y = out.y;
    Residents.die(g, r, '屍者に襲われた');
    expect(r.record.some((n) => n.text.includes('打って出て、柵の外で斃れた'))).toBe(true);
    expect(kin.sortieWord).toBeDefined();
    // 夜のうちは言わない。
    expect(Sortie.griefLine(g, kin)).toBeNull();
    jumpToDawn(g);
    const line = Sortie.griefLine(g, kin);
    expect(line).not.toBeNull();
    expect(Sortie.griefLine(g, kin)).toBeNull(); // 一度だけ
  });

  test('柵の外に倒れたまま翌日の昼に斃れても、家族はその日のうちに言う。同じ夜に二人亡くしても、先の言葉は消えない', () => {
    const g = newGame();
    const s = night(g);
    const [a, b, kin] = g.rOf(s).filter((o) => o.id !== g.heroRid && o.age >= 15);
    const night0 = g.clock.day;
    for (const r of [a, b]) { g.sortieWent.set(r.id, { name: 'x', hero: g.heroRid, day: night0 }); r.parents = [kin.id, null]; }
    kin.children = [a.id, b.id];
    const o = at(s, 0, 60);
    a.x = o.x; a.y = o.y;
    Residents.die(g, a, '屍者に襲われた');
    const first = kin.sortieWord!.text;
    b.x = o.x; b.y = o.y;
    b.down = { t: 60, by: 'zombie', raise: 0, since: 0, pool: { x: b.x, y: b.y, t: 0, lie: 0 }, cryT: 5 };
    jumpToDawn(g);
    b.x = o.x; b.y = o.y;
    Residents.die(g, b, '屍者に襲われた');
    expect(kin.sortieWord!.text).toBe(first);
    expect(Sortie.griefLine(g, kin)).toBe(first); // 翌日（その日のうち）に言える
  });

  test('柵の内まで戻ってから斃れた者は、連れ帰れたとして記録しない', () => {
    const g = newGame();
    const s = night(g);
    for (const r of g.rOf(s)) fit(r);
    const { pin } = horde(g, s, 0);
    goOut(g, s, 0, pin);
    const r = g.resident([...g.sorties.get(s.id)!.members][0])!;
    const kin = g.rOf(s).find((o) => o !== r && o.id !== g.heroRid && o.age >= 15)!;
    r.spouseId = kin.id; kin.spouseId = r.id;
    r.x = s.x; r.y = s.y;
    Residents.die(g, r, '屍者に襲われた');
    expect(kin.sortieWord).toBeUndefined();
  });
});

describe('連れ帰れた後（§45）', () => {
  test('一度柵の内まで戻った者は、その後に柵の外で斃れても、打って出て斃れたとは書かない', () => {
    const g = newGame();
    const s = night(g);
    for (const r of g.rOf(s)) fit(r);
    const { pin } = horde(g, s, 0);
    goOut(g, s, 0, pin);
    const r = g.resident([...g.sorties.get(s.id)!.members][0])!;
    // 主人公が戻り、ついて行った者も柵の内まで戻る。
    const inn = at(s, 0, -40);
    g.body.x = inn.x; g.body.y = inn.y;
    run(g, 0.1, { each: pin });
    r.x = s.x; r.y = s.y;
    run(g, 0.1, { each: pin });
    // また外へ出て斃れる。
    const o = at(s, 0, 60);
    r.x = o.x; r.y = o.y;
    Residents.die(g, r, '屍者に襲われた');
    expect(r.record.some((n) => n.text.includes('打って出て'))).toBe(false);
  });
});

describe('夜明けと先頭（§45）', () => {
  test('柵の外に倒れたまま夜が明け、朝に斃れても、打って出て斃れたと書く', () => {
    const g = newGame();
    const s = night(g);
    for (const r of g.rOf(s)) fit(r);
    const { pin } = horde(g, s, 0);
    goOut(g, s, 0, pin);
    const r = g.resident([...g.sorties.get(s.id)!.members][0])!;
    const o = at(s, 0, 60);
    r.x = o.x; r.y = o.y;
    r.down = { t: 60, by: 'zombie', raise: 0, since: 0, pool: { x: r.x, y: r.y, t: 0, lie: 0 }, cryT: 5 };
    Sortie.onDawn(g);
    expect(g.sortieWent.has(r.id)).toBe(true);
    Residents.die(g, r, '屍者に襲われた');
    expect(r.record.some((n) => n.text.includes('打って出て、柵の外で斃れた'))).toBe(true);
  });

  test('柵の外に残った者の記録は、集落が数字で進むようになったら消える', () => {
    const g = newGame();
    const s = night(g);
    const r = g.rOf(s).find((o) => o.id !== g.heroRid && o.age >= 15)!;
    g.sortieWent.set(r.id, { name: 'x', hero: g.heroRid, day: g.clock.day });
    const o = at(s, 0, 60);
    r.x = o.x; r.y = o.y;
    g.detailed.delete(s.id);
    try { Sortie.update(g, 0.05); } finally { g.detailed.add(s.id); }
    expect(g.sortieWent.has(r.id)).toBe(false);
  });

  test('柵の外で立ったまま夜が明けた者は、もう打って出た者として数えない', () => {
    const g = newGame();
    const s = night(g);
    for (const r of g.rOf(s)) fit(r);
    const { pin } = horde(g, s, 0);
    goOut(g, s, 0, pin);
    const r = g.resident([...g.sorties.get(s.id)!.members][0])!;
    const o = at(s, 0, 60);
    r.x = o.x; r.y = o.y;
    Sortie.onDawn(g);
    expect(g.sortieWent.has(r.id)).toBe(false);
  });

  test('騎士が先に立って斃れた時は、家族は主人公を「あんた」と責めない（名前が主人公と同じでも）', () => {
    const g = newGame();
    const s = night(g);
    const r = g.rOf(s).find((o) => o.id !== g.heroRid && o.age >= 15)!;
    const kin = g.rOf(s).find((o) => o !== r && o.id !== g.heroRid && o.age >= 15)!;
    r.spouseId = kin.id; kin.spouseId = r.id;
    g.sortieWent.set(r.id, { name: g.resident(g.heroRid)!.name, hero: null, day: g.clock.day });
    const o = at(s, 0, 60);
    r.x = o.x; r.y = o.y;
    Residents.die(g, r, '屍者に襲われた');
    expect(kin.sortieWord?.text ?? '').not.toContain('あんた');
  });
});

describe('家族の言葉の呼び方と、新しい夜（§45）', () => {
  test('「あんた」と呼ぶのは、言う時の主人公が先に立った本人の時だけ', () => {
    const g = newGame();
    const s = night(g);
    const kin = g.rOf(s).find((o) => o.id !== g.heroRid && o.age >= 15)!;
    jumpToDawn(g);
    kin.sortieWord = { text: '{lead}が連れ出した', day: g.clock.day - 1, lead: 'ハンス', rid: g.heroRid };
    expect(Sortie.griefLine(g, kin)).toBe('あんたが連れ出した');
    kin.sortieWord = { text: '{lead}が連れ出した', day: g.clock.day - 1, lead: 'ハンス', rid: g.heroRid + 999 };
    expect(Sortie.griefLine(g, kin)).toBe('ハンスが連れ出した');
  });

  test('前の夜の言わずにいた言葉は、新しい夜に亡くした者の言葉に替わる', () => {
    const g = newGame();
    const s = night(g);
    const [r, kin] = g.rOf(s).filter((o) => o.id !== g.heroRid && o.age >= 15);
    r.spouseId = kin.id; kin.spouseId = r.id;
    kin.sortieWord = { text: '昔の言葉', day: g.clock.day - 10, lead: 'x' };
    g.sortieWent.set(r.id, { name: 'x', hero: null, day: g.clock.day });
    const o = at(s, 0, 60);
    r.x = o.x; r.y = o.y;
    Residents.die(g, r, '屍者に襲われた');
    expect(kin.sortieWord?.text).not.toBe('昔の言葉');
    expect(kin.sortieWord?.day).toBe(g.clock.day);
  });
});

describe('門（§45 で §31 を直した）', () => {
  test('打って出てついて来る者が出終えるまでは、主人公が離れても門を閉めない', () => {
    const g = newGame();
    const s = night(g);
    const b = g.bOf(s).find((o) => o.type === 'palisade_gate' || o.type === 'stonewall_gate')!;
    b.open = true;
    b.heroOpen = true; // 主人公が夜に開けた
    const r = g.resident(g.watchDuty.get(s.id)!.rids[0])!; // 今夜の夜番（夜番でない者は一団から外れる）
    g.sorties.set(s.id, { leader: Sortie.HERO, name: '', members: new Set([r.id]) });
    g.sortieOut.add(r.id);
    r.x = s.x; r.y = s.y; r.moving = true; // まだ輪の内を、門へ歩いている
    // 主人公は門から離れて外にいる（ついて行く遠さの内）。群れの前線もある。
    const a = Math.atan2(b.y - s.y, b.x - s.x);
    g.watchFront.set(s.id, { a, wave: 0, x: b.x, y: b.y });
    g.body.x = s.x + Math.cos(a) * (ringR(s) + 100); g.body.y = s.y + Math.sin(a) * (ringR(s) + 100);
    Sortie.update(g, 1);
    expect(g.sorties.has(s.id)).toBe(true);
    expect(b.open).toBe(true);
    const reopen = () => { b.open = true; b.heroOpen = true; };
    // 倒れた者は出て来ないので待たない。
    r.down = { t: 30, by: 'zombie', raise: 0, since: 0, pool: { x: r.x, y: r.y, t: 0, lie: 0 }, cryT: 5 };
    Sortie.update(g, 0.05);
    expect(b.open).toBe(false);
    r.down = undefined;
    // 柵を越えて立ち止まった者は、出終えた（輪の外とみなす遠さの手前でも）。
    reopen();
    const past = { x: s.x + Math.cos(a) * (ringR(s) + 6), y: s.y + Math.sin(a) * (ringR(s) + 6) };
    r.x = past.x; r.y = past.y; r.moving = false;
    Sortie.update(g, 0.05);
    expect(b.open).toBe(false);
    // 輪の内で立ち止まった（歩けない）者も待たない。
    reopen();
    r.x = s.x; r.y = s.y; r.moving = false;
    Sortie.update(g, 0.05);
    expect(b.open).toBe(false);
    // 柵の内で戦っている者は、片付けば出て来るので待つ。
    reopen();
    r.state = 'fight';
    Sortie.update(g, 0.05);
    expect(b.open).toBe(true);
    r.state = 'walk';
    // 歩いて来る者を、長くは待たない。
    reopen();
    r.moving = true;
    Sortie.update(g, 1);
    expect(b.open).toBe(true);
    // 出て来ない者は長くは待たない。
    Sortie.update(g, Sortie.SORTIE.gateWait);
    expect(b.open).toBe(false);
  });
});

describe('先頭と出た時（§45）', () => {
  test('柵のそば（門の中など）で初めて見た主人公も、群れの来る側へ出れば打って出る', () => {
    const g = newGame();
    const s = night(g);
    for (const r of g.rOf(s)) fit(r);
    const { pin } = horde(g, s, 0);
    run(g, 1, { each: pin });
    g.sortieSide.clear(); // 柵のそばで読み込み直したのと同じ（まだ記録がない）
    const gateway = at(s, 0, 0), out = at(s, 0, 40);
    g.body.x = gateway.x; g.body.y = gateway.y;
    Sortie.update(g, 0.05);
    g.body.x = out.x; g.body.y = out.y;
    const spy = vi.spyOn(g.rng, 'chance').mockReturnValue(true);
    Sortie.update(g, 0.05);
    spy.mockRestore();
    expect(g.sorties.has(s.id)).toBe(true);
  });

  test('誰もついて来なければ一団を作らず、ほかの者が打って出るのを妨げない', () => {
    const g = newGame();
    const s = night(g);
    for (const r of g.rOf(s)) r.hp = Sortie.SORTIE.hurt - 10; // 皆、打って出るには深い傷
    const { pin } = horde(g, s, 0);
    goOut(g, s, 0, pin);
    expect(g.sorties.has(s.id)).toBe(false);
  });

  test('群れが柵に着いている間に出た主人公は、それが止んでも、外にいる間は打って出たとみなさない', () => {
    const g = newGame();
    const s = night(g);
    for (const r of g.rOf(s)) fit(r);
    const { pin } = horde(g, s, 0);
    const b = g.bOf(s).find((o) => o.type === 'palisade' && !o.broken)!;
    run(g, 1, { each: pin });
    const inn = at(s, 0, -40), out = at(s, 0, 40);
    g.body.x = inn.x; g.body.y = inn.y;
    run(g, 0.1, { each: pin });
    g.body.x = out.x; g.body.y = out.y;
    g.watchStruck.set(s.id, [{ bid: b.id, t: 5, recheck: 0 } as never]);
    Sortie.update(g, 0.05);
    expect(g.sorties.has(s.id)).toBe(false);
    g.watchStruck.delete(s.id);
    Sortie.update(g, 0.05);
    expect(g.sorties.has(s.id)).toBe(false);
    expect(g.sortieWent.size).toBe(0);
  });

  test('ついて行った者が皆いなくなった一団は解き、ほかの先頭が打って出られる', () => {
    const g = newGame();
    const s = night(g);
    for (const r of g.rOf(s)) fit(r);
    const { pin } = horde(g, s, 0);
    goOut(g, s, 0, pin);
    const so = g.sorties.get(s.id)!;
    for (const id of [...so.members]) Sortie.drop(g, g.resident(id)!);
    expect(g.sorties.has(s.id)).toBe(false);
  });
});

describe('柵の外の人を射手が守る（§45）', () => {
  test('打って出ていない住民（家へ戻る・逃げ込む人）に迫る敵も、柵から遠くても射る', () => {
    const g = newGame();
    const s = night(g, 2);
    const tower = g.bOf(s).find((b) => b.type === 'watchtower' && !b.broken)!;
    const r = g.rOf(s).find((o) => Watch.canWatch(g, o))!;
    g.watchDuty.set(s.id, { day: g.clock.day, rids: [r.id] });
    s.arrows = 40;
    expect(run(g, 40, { until: () => Watch.perchOf(g, r) != null })).toBe(true);
    const a = Math.atan2(tower.y - s.y, tower.x - s.x), d = ringR(s) + Watch.VOLLEY.hold + 40;
    const far = { x: s.x + Math.cos(a) * d, y: s.y + Math.sin(a) * d };
    const u = g.spawnUndead('zombie', far.x, far.y, -1);
    u.hp = 1e6;
    const walker = g.rOf(s).find((o) => o !== r && o.id !== g.heroRid && o.age >= 15)!;
    const n0 = s.arrows!;
    run(g, 6, { each: () => { u.x = far.x; u.y = far.y; walker.inside = null; walker.x = far.x - 20; walker.y = far.y; walker.hp = 100; } });
    expect(s.arrows).toBeLessThan(n0);
  });
});

describe('輪を広げている間（§45）', () => {
  test('外に新しい柵が建っていれば、柵の外かは一番外の柵で測り、二つの柵の間に出ても打って出たとはみなさない', () => {
    const g = newGame();
    const s = night(g);
    for (const r of g.rOf(s)) fit(r);
    const r0 = ringR(s);
    // 一段外の輪の柵が一枚建っている（輪を広げている途中）。
    const wall = g.bOf(s).find((o) => o.type === 'palisade' && !o.broken)!;
    const lv0 = s.ringLv, keep = wall.ringLv;
    expect(lv0 + 1).toBeLessThan(3); // テストの村は、まだ外へ広げられる
    s.ringRadii.push(ringR(s) + 65); // 外に一回り大きな柵（ここでは丸い輪で試す）
    try {
      wall.ringLv = lv0 + 1;
      g.world.navVersion++;
      const R = Sortie.fenceR(g, s, s.x + 1, s.y);
      expect(R).toBeGreaterThan(r0);
      const { pin } = horde(g, s, 0);
      run(g, 1, { each: pin });
      const inn = at(s, 0, -40), between = { x: s.x + (r0 + R) / 2, y: s.y };
      g.body.x = inn.x; g.body.y = inn.y;
      Sortie.update(g, 0.05);
      g.body.x = between.x; g.body.y = between.y;
      const spy = vi.spyOn(g.rng, 'chance').mockReturnValue(true);
      Sortie.update(g, 0.05);
      spy.mockRestore();
      expect(g.sorties.has(s.id)).toBe(false);
    } finally { wall.ringLv = keep; s.ringRadii.pop(); g.world.navVersion++; }
  });
});

describe('主人公の開けた門だけを閉める（§45）', () => {
  test('夜に主人公が開けた門は、読み込み直しても、離れれば閉まる', () => {
    const g0 = newGame();
    const s0 = night(g0);
    const b0 = g0.bOf(s0).find((o) => o.type === 'palisade_gate' || o.type === 'stonewall_gate')!;
    b0.open = true; b0.heroOpen = true;
    const g = reload(g0);
    const b = g.building(b0.id)!;
    expect(b.heroOpen).toBe(true);
    expect(g.night).toBe(true);
    run(g, 0.2, { each: () => { g.body.x = b.x + 500; g.body.y = b.y; } }); // 読み込み直した後の 1 フレーム目に、門のマスを記録し直す
    expect(b.open).toBe(false);
  });

  test('門のそばで主人公が倒れたら、見張りが門を閉める', () => {
    const g = newGame();
    const s = night(g);
    const b = g.bOf(s).find((o) => o.type === 'palisade_gate' || o.type === 'stonewall_gate')!;
    b.open = true; b.heroOpen = true;
    g.body.x = b.x - 20; g.body.y = b.y;
    Sortie.update(g, 0.05);
    expect(b.open).toBe(true);
    g.body.down = { t: 30, by: 'zombie', raise: 0, since: 0, pool: { x: g.body.x, y: g.body.y, t: 0, lie: 0 }, callT: 0 };
    Sortie.update(g, 0.05);
    expect(b.open).toBe(false);
    g.body.down = undefined;
  });

  test('主人公が開けたのでない門（住民のいない集落の日暮れに開けたままの門など）は閉めない', () => {
    const g = newGame();
    const s = night(g);
    const b = g.bOf(s).find((o) => o.type === 'palisade_gate' || o.type === 'stonewall_gate')!;
    b.open = true;
    g.body.x = b.x + 500; g.body.y = b.y;
    Sortie.update(g, Sortie.SORTIE.gateWait + 1);
    expect(b.open).toBe(true);
  });
});

describe('高い所の射手は引きつけて射る（§45）', () => {
  /** 見張り台に上がった夜番と、その台。 */
  function archer(g: Game, s: Settlement) {
    const tower = g.bOf(s).find((b) => b.type === 'watchtower' && !b.broken)!;
    const r = g.rOf(s).find((o) => Watch.canWatch(g, o))!;
    g.watchDuty.set(s.id, { day: g.clock.day, rids: [r.id] });
    s.arrows = 40;
    const p = Watch.perchAt(g, s, tower.doorX, tower.doorY) ?? Watch.perchAt(g, s, tower.x, tower.y);
    expect(run(g, 40, { until: () => Watch.perchOf(g, r) != null })).toBe(true);
    return { tower, r, p: p! };
  }
  const outFrom = (s: Settlement, b: { x: number; y: number }, d: number) => {
    const a = Math.atan2(b.y - s.y, b.x - s.x);
    return { x: s.x + Math.cos(a) * (ringR(s) + d), y: s.y + Math.sin(a) * (ringR(s) + d) };
  };

  test('届く遠さを延ばしても、同じ遠さの当たりやすさは前のまま（測るのは延ばす前の遠さ）', () => {
    const g = newGame();
    const s = night(g, 2);
    const tower = g.bOf(s).find((b) => b.type === 'watchtower' && !b.broken)!;
    const r = g.rOf(s).find((o) => Watch.canWatch(g, o))!;
    g.watchDuty.set(s.id, { day: g.clock.day, rids: [r.id] });
    expect(run(g, 40, { until: () => Watch.perchOf(g, r) != null })).toBe(true);
    const p = Watch.perchOf(g, r)!;
    expect(p.reach).toBeGreaterThan(p.aim);
    expect(p.aim).toBe(tower.type === 'watchtower' ? Watch.TOWER_AIM : Watch.WALL_AIM);
    const foe = { x: g.body.x, y: g.body.y };
    expect(Residents.arrowMiss(g, 'farmer', 100, p.aim, foe)).toBeCloseTo(Residents.arrowMiss(g, 'farmer', 100, 130, foe), 9);
  });

  test('柵の外で戦う騎士に迫る敵は、柵から遠くても射る', () => {
    const g = newGame();
    const s = night(g, 2);
    const { tower } = archer(g, s);
    const far = outFrom(s, tower, Watch.VOLLEY.hold + 40);
    const u = g.spawnUndead('zombie', far.x, far.y, -1);
    u.hp = 1e6;
    const k = Npc.create(g, s);
    const n0 = s.arrows!;
    run(g, 6, { each: () => { u.x = far.x; u.y = far.y; k.x = far.x - 20; k.y = far.y; k.hp = k.maxHp; } });
    expect(s.arrows).toBeLessThan(n0);
  });

  test('柵から遠い敵には矢を使わない', () => {
    const g = newGame();
    const s = night(g, 2);
    const { tower } = archer(g, s);
    const far = outFrom(s, tower, Watch.VOLLEY.hold + 40);
    const u = g.spawnUndead('zombie', far.x, far.y, -1);
    u.hp = 1e6;
    const n0 = s.arrows!;
    const r = g.rOf(s).find((o) => Watch.perchOf(g, o) != null)!;
    run(g, 6, { each: () => { u.x = far.x; u.y = far.y; } });
    expect(s.arrows).toBe(n0);
    expect(Watch.perchOf(g, r)).not.toBeNull(); // 引きつけて待つ間も、上に留まる

  });

  test('柵の外の主人公に迫る敵は、柵から遠くても射る', () => {
    const g = newGame();
    const s = night(g, 2);
    const { tower } = archer(g, s);
    const far = outFrom(s, tower, Watch.VOLLEY.hold + 40);
    const u = g.spawnUndead('zombie', far.x, far.y, -1);
    u.hp = 1e6;
    const n0 = s.arrows!;
    run(g, 6, { each: () => { u.x = far.x; u.y = far.y; g.body.x = far.x - 20; g.body.y = far.y; g.body.hp = g.body.maxHp; } });
    expect(s.arrows).toBeLessThan(n0);
  });
});

describe('高い所に登ったら引いて見渡す（§45）', () => {
  test('登っている間は寄せ具合が引いた所へ移り、降りれば戻る', () => {
    const c = new Camera();
    c.fit(900);
    const z0 = c.zoom;
    for (let i = 0; i < 120; i++) c.liftTo(true, 1 / 30, 900);
    expect(c.zoom).toBeCloseTo((FRAME_PERCH * 900) / 30, 3);
    expect(c.frame).toBe(FRAME_STD); // ホイールで決めた寄せ具合は変えない
    for (let i = 0; i < 120; i++) c.liftTo(false, 1 / 30, 900);
    expect(c.zoom).toBeCloseTo(z0, 3);
  });
});
