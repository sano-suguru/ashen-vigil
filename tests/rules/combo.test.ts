// 武器ごとの連撃とパリィ（設計書 §44）：剣は三連撃で三段目が広く重い、槍は二連の突き、棒は二連打の二打目でよろめかせ、
// 仕事道具は連撃のない重い一振り。盾を構えた瞬間に受けた一撃は弾き、スタミナも体力も減らず、打った敵がよろめく。
import { describe, expect, test } from 'vitest';
import { Game } from '../../src/game/game';
import * as Hero from '../../src/game/hero';
import type { BodyInput } from '../../src/game/body';
import { BODY, COMBO, PARRY, hurtBody } from '../../src/game/body';
import { ARMOR, FINISH, damageUndead, parried, strikeArmor, strikeByHero } from '../../src/game/undead';
import { noRaids, toDay } from '../helpers/game';

/** 務め job（と剣）を持つ大人の主人公。敵は除く。 */
function hero(job: 'watchman' | 'farmer' | 'priest', sword = false): Game {
  const g = new Game(12345, undefined, { birth: 'farmer' });
  noRaids(g);
  toDay(g);
  const r = Hero.heroOf(g)!;
  r.age = 25; r.job = job; Hero.refreshBody(g);
  if (sword) g.body.gear.sword = 1;
  g.undead.length = 0;
  g.npcs.length = 0; // そばの騎士が、テストの敵を斬らないように
  return g;
}

const STEP = 1 / 30;
const still = (g: Game, o: Partial<BodyInput> = {}): BodyInput => ({ mx: 0, my: 0, aimX: g.body.x + 1, aimY: g.body.y, attack: false, block: false, dodge: false, swap: false, ...o });

/** 攻撃を押し続けて（フレームごとに押し直して）、振り出した段を順に返す。 */
function swings(g: Game, sec: number): number[] {
  const k = g.body, out: number[] = [];
  let was = false;
  for (let t = 0; t < sec; t += STEP) {
    k.stamina = 100;
    g.update(STEP, still(g, { attack: true }));
    const now = k.action === 'attack' && k.actionT < 0.05;
    if (now && !was) out.push(k.combo ?? 0);
    was = now;
  }
  return out;
}

describe('振りの音', () => {
  test('主人公の風を切る音は、溜めの後に振り出す瞬間に鳴る（押した瞬間ではない）', () => {
    for (const [job, sword] of [['farmer', true], ['watchman', false]] as const) {
      const g = hero(job, sword);
      const k = g.body;
      g.sfx.length = 0;
      g.update(1 / 60, still(g, { attack: true }));
      expect(k.action).toBe('attack');
      let at = -1;
      for (let i = 0; i < 60 && k.action === 'attack'; i++) {
        const t = k.actionT;
        if (g.sfx.some((e) => e.name === 'swing' || e.name === 'thrust')) { at = t; break; }
        g.update(1 / 60, still(g));
      }
      expect(at).toBeGreaterThanOrEqual(BODY.attackWind);
      expect(at).toBeLessThanOrEqual(BODY.attackHit);
    }
  });
});

describe('武器ごとの連撃（§44）', () => {
  test('剣は三連撃で、三段目は広く重い。三段の後は初めに戻る', () => {
    const g = hero('farmer', true);
    expect(Hero.weaponOf(g).kind).toBe('sword');
    expect(swings(g, 3.2).slice(0, 4)).toEqual([0, 1, 2, 0]);
    const last = COMBO.sword[2];
    expect(last.heavy).toBe(true);
    expect(last.arc).toBeGreaterThan(COMBO.sword[0].arc);
    expect(last.dmg).toBeGreaterThan(COMBO.sword[0].dmg);
  });

  test('槍は二連、棒は二連、仕事道具は連撃のない重い一振り', () => {
    expect(COMBO.spear).toHaveLength(2);
    expect(COMBO.stick).toHaveLength(2);
    expect(COMBO.tool).toHaveLength(1);
    expect(COMBO.tool[0].heavy).toBe(true);
    expect(COMBO.tool[0].dmg).toBeGreaterThan(1);
    expect(swings(hero('watchman'), 2.4).slice(0, 3)).toEqual([0, 1, 0]);
    expect(swings(hero('farmer'), 2.4).every((c) => c === 0)).toBe(true);
  });

  test('振りの途中で次の段を押してから回避すると、回避の後に何も押さずに振り出さない', () => {
    const g = hero('farmer', true);
    const k = g.body;
    k.stamina = 100;
    g.update(STEP, still(g, { attack: true }));
    while (k.actionT <= BODY.attackHit + 0.06) g.update(STEP, still(g, { attack: true })); // 振っている間に押し直す（次の段を溜める）
    expect(k.comboQ).toBe(true);
    g.update(STEP, still(g, { dodge: true, mx: -1 }));
    expect(k.action).toBe('dodge');
    let swung = false;
    for (let t = 0; t < 1; t += STEP) { g.update(STEP, still(g)); if (k.action === 'attack') swung = true; }
    expect(swung).toBe(false);
  });

  test('溜めた次の段の出る時に回避を押すと、回避が勝つ', () => {
    const g = hero('farmer', true);
    const k = g.body;
    k.stamina = 100;
    g.update(STEP, still(g, { attack: true }));
    g.update(STEP, still(g));
    g.update(STEP, still(g, { attack: true })); // 次の段を溜める
    while (k.action === 'attack' && k.actionT + STEP < BODY.attackEnd) g.update(STEP, still(g));
    g.update(STEP, still(g, { dodge: true, mx: -1 })); // 振り終わるフレームで回避
    expect(k.action).toBe('dodge');
  });

  test('振ってすぐ建物に入り、しばらくして出てから振っても、一段目から', () => {
    const g = hero('farmer', true);
    const k = g.body;
    swings(g, 0.4);
    while (k.action === 'attack') g.update(STEP, still(g));
    k.inside = -1; // 建物の中（体は動かない）
    for (let t = 0; t < 1.2; t += STEP) g.update(STEP, still(g));
    k.inside = null;
    expect(swings(g, 0.2)).toEqual([0]);
  });

  test('振りの途中で建物に入れられても、溜めた次の段と弾ける間は残らない', () => {
    const g = hero('farmer', true);
    const k = g.body;
    k.comboQ = true; k.combo = 1; k.parryT = 0.1; k.action = 'none';
    k.inside = -1;
    g.update(STEP, still(g));
    k.inside = null;
    expect(k.comboQ).toBe(false);
    expect(k.parryT ?? 0).toBe(0);
    let swung = false;
    for (let t = 0; t < 0.5; t += STEP) { g.update(STEP, still(g)); if ((k.action as string) === 'attack') swung = true; }
    expect(swung).toBe(false);
  });

  test('振り始めてすぐの二度押しも、次の段につなぐ', () => {
    const g = hero('farmer', true);
    const k = g.body;
    k.stamina = 100;
    g.update(STEP, still(g, { attack: true }));
    g.update(STEP, still(g));
    g.update(STEP, still(g, { attack: true })); // 溜めの間に押す
    expect(k.actionT).toBeLessThan(BODY.attackWind);
    let next = -1;
    for (let t = 0; t < 1.2 && next < 0; t += STEP) { g.update(STEP, still(g)); if (k.action === 'attack' && k.combo === 1) next = 1; }
    expect(next).toBe(1);
  });

  test('振り終えてすぐ武器を持ち替えたら、新しい武器の一段目から', () => {
    const g = hero('priest'); // 棒
    const k = g.body;
    k.stamina = 100;
    g.update(STEP, still(g, { attack: true }));
    for (let t = 0; t < 1.2 && k.action === 'attack'; t += STEP) g.update(STEP, still(g));
    expect(k.comboGapT ?? 0).toBeGreaterThan(0);
    k.gear.sword = 1; // 剣に持ち替える
    g.update(STEP, still(g, { attack: true }));
    expect(k.action).toBe('attack');
    expect(k.combo).toBe(0);
  });

  test('間を置いてから振ると、一段目から', () => {
    const g = hero('farmer', true);
    swings(g, 0.4);
    for (let t = 0; t < 1.2; t += STEP) g.update(STEP, still(g));
    expect(swings(g, 0.2)).toEqual([0]);
  });

  test('棒の二打目は、構えのない屍者を短くよろめかせる', () => {
    const g = hero('priest');
    expect(Hero.weaponOf(g).kind).toBe('stick');
    const k = g.body;
    k.facing = 0;
    const u = g.spawnUndead('zombie', k.x + 20, k.y, -1);
    u.hp = 1e5;
    k.combo = 1; k.action = 'attack'; k.actionT = BODY.attackHit - 0.01; k.hitDone = false;
    g.update(STEP, null);
    expect(u.staggerT).toBeGreaterThan(0);
  });

  test('棒の二打目は、跳びかかる途中の屍犬の跳びを打ち切る。重い屍馬はよろめかない', () => {
    const g = hero('priest');
    const k = g.body;
    k.facing = 0;
    const dog = g.spawnUndead('dog', k.x + 18, k.y, -1);
    dog.hp = 1e5; dog.leapT = 0.3;
    const horse = g.spawnUndead('horse', k.x + 20, k.y + 4, -1);
    horse.hp = 1e5;
    k.combo = 1; k.action = 'attack'; k.actionT = BODY.attackHit - 0.01; k.hitDone = false;
    g.update(STEP, null);
    expect(dog.staggerT).toBeGreaterThan(0);
    expect(dog.leapT ?? 0).toBe(0);
    expect(dog.cooldown).toBeGreaterThan(dog.staggerT); // 打ち切られた跳びは、よろめきが解けてすぐには跳び直さない
    expect(horse.staggerT).toBe(0);
    // 祭壇の主も、棒の二打目では止まらない。
    g.undead.length = 0;
    const lord = g.spawnUndead('sourcelord', k.x + 18, k.y, -1);
    lord.hp = 1e5; lord.winding = true; lord.attackT = 0.5;
    k.combo = 1; k.action = 'attack'; k.actionT = BODY.attackHit - 0.01; k.hitDone = false;
    g.update(STEP, null);
    expect(lord.hp).toBeLessThan(1e5);
    expect(lord.staggerT).toBe(0);
  });
});

describe('パリィ（§44）', () => {
  /** 主人公の正面に骸骨兵を置き、盾を構えた何秒後かに、その骸骨兵の一撃を受ける。 */
  function block(after: number) {
    const g = hero('farmer');
    const k = g.body;
    k.facing = 0; k.offhand = 'shield'; k.stamina = 100;
    const u = g.spawnUndead('skeleton', k.x + 16, k.y, -1);
    const hold = () => { u.cooldown = 99; u.winding = false; }; // 骸骨兵は自分からは振らない（一撃はこちらで与える）
    for (let t = 0; t < 0.7; t += STEP) { hold(); g.update(STEP, still(g)); } // 前に構えていた分の待ちを抜く
    k.stamina = 100;
    hold();
    g.update(STEP, still(g, { block: true }));
    for (let t = 0; t < after; t += STEP) { hold(); g.update(STEP, still(g, { block: true })); }
    const hp = k.hp, st = k.stamina;
    hurtBody(g, 16, u.x, u.y, 1, 'skeleton');
    return { g, u, hpLost: hp - k.hp, staminaLost: st - k.stamina };
  }

  test('構えた瞬間に受けると弾く：体力もスタミナも減らず、骸骨兵はよろめいて構えが崩れる', () => {
    const { u, hpLost, staminaLost } = block(0);
    expect(hpLost).toBe(0);
    expect(staminaLost).toBeLessThanOrEqual(0);
    expect(u.staggerT).toBeGreaterThan(0);
    expect(u.guard).toBe(0);
  });

  test('主人公が弾いた時だけ、盾の縁に閃光と大きな火花を出す（住民・騎士の弾きは小さな火花のまま）', () => {
    const { g, u } = block(0);
    const fx = g.fx.filter((f) => f.kind === 'parry');
    expect(fx).toHaveLength(1);
    expect(fx[0].angle).toBeCloseTo(Math.atan2(u.y - g.body.y, u.x - g.body.x)); // 打った者の方へ
    g.fx.length = 0;
    parried(g, u, u.x - 10, u.y); // 住民・騎士の弾き
    expect(g.fx.some((f) => f.kind === 'parry')).toBe(false);
    expect(g.fx.some((f) => f.kind === 'spark')).toBe(true);
  });

  test('弾いてよろめくのは打った者（打った所のそばの、ほかの種類の者ではない）', () => {
    const { g, u } = block(0);
    expect(u.staggerT).toBeGreaterThan(0);
    const g2 = hero('farmer');
    const k = g2.body;
    k.facing = 0; k.offhand = 'shield'; k.stamina = 100;
    const dog = g2.spawnUndead('dog', k.x + 16, k.y, -1);
    for (let t = 0; t < 0.7; t += STEP) { dog.cooldown = 99; g2.update(STEP, still(g2)); }
    g2.update(STEP, still(g2, { block: true }));
    hurtBody(g2, 16, dog.x, dog.y, 1, 'zombie'); // 屍者の一撃（そばにいるのは屍犬だけ）
    expect(dog.staggerT).toBe(0);
    void g;
  });

  test('弾かれた骸骨兵は、立ち直ると弾かれる前の構えに戻る（削った構えが満ちて戻らない）', () => {
    const g = hero('farmer');
    const k = g.body;
    k.facing = 0; k.offhand = 'shield'; k.stamina = 100;
    const u = g.spawnUndead('skeleton', k.x + 16, k.y, -1);
    const hold = () => { u.cooldown = 99; u.winding = false; };
    for (let t = 0; t < 0.7; t += STEP) { hold(); g.update(STEP, still(g)); }
    u.guard = 10;
    hold();
    g.update(STEP, still(g, { block: true }));
    hurtBody(g, 16, u.x, u.y, 1, 'skeleton');
    expect(u.guard).toBe(0);
    for (let t = 0; t < PARRY.stagger + 0.3; t += STEP) { hold(); g.update(STEP, still(g)); }
    expect(u.staggerT).toBeLessThanOrEqual(0);
    expect(u.guard).toBeGreaterThanOrEqual(10);
    expect(u.guard).toBeLessThan(u.maxGuard * 0.5);
  });

  test('弾かれてよろめく間に旗持ちが倒れて構えが崩れたら、立ち直っても弾かれる前の構えに戻らない', () => {
    const { g, u } = block(0);
    const k = g.body;
    u.parryGuard = u.maxGuard; // 弾かれる前は構えが満ちていた
    u.rally = true;
    const flag = g.spawnUndead('banner', u.x + 10, u.y, -1);
    flag.hp = 1;
    damageUndead(g, flag, 10, 0, 0);
    const hold = () => { u.cooldown = 99; u.winding = false; };
    for (let t = 0; t < 10 && u.staggerT > 0; t += STEP) { hold(); g.update(STEP, still(g)); }
    expect(u.staggerT).toBeLessThanOrEqual(0);
    expect(u.guard).toBeLessThanOrEqual(u.maxGuard * 0.5 + 1); // 崩れた時の戻り（弾かれる前の満ちた構えではない）
    void k;
  });

  test('弾かれた空の鎧はよろめくだけで、膝はつかない（構えのまま受け、構えを削り切るまで傷はほとんど通らない）', () => {
    const g = hero('farmer');
    const k = g.body;
    k.facing = 0; k.offhand = 'shield'; k.stamina = 100;
    const u = g.spawnUndead('armor', k.x + 16, k.y, -1);
    const hold = () => { u.cooldown = 99; u.winding = false; };
    for (let t = 0; t < 0.7; t += STEP) { hold(); g.update(STEP, still(g)); }
    const guard = u.guard;
    hold();
    g.update(STEP, still(g, { block: true }));
    hurtBody(g, 16, u.x, u.y, 1, 'armor');
    expect(u.staggerT).toBeGreaterThan(0);
    expect(u.guard).toBe(guard);
    const hp = u.hp;
    strikeArmor(g, u, 10);
    expect(hp - u.hp).toBeCloseTo(10 * ARMOR.through, 5);
  });

  test('構えてしばらく経ってから受けると、ふつうに盾で受ける（スタミナが減る）', () => {
    const { u, staminaLost } = block(PARRY.window + 0.1);
    expect(staminaLost).toBeGreaterThan(0);
    expect(u.staggerT).toBe(0);
  });

  test('構え直しを連打しても、続けては弾けない', () => {
    const g = hero('farmer');
    const k = g.body;
    k.offhand = 'shield';
    g.update(STEP, still(g, { block: true }));
    expect(k.parryT).toBeGreaterThan(0);
    for (let t = 0; t < PARRY.window + 0.05; t += STEP) g.update(STEP, still(g)); // 離して弾ける間が過ぎる
    expect(k.parryT ?? 0).toBe(0);
    g.update(STEP, still(g, { block: true }));
    expect(k.parryT ?? 0).toBe(0);
    for (let t = 0; t < 0.3; t += STEP) g.update(STEP, still(g, { block: true })); // 押し直した分も保持しない
    expect(k.parryT ?? 0).toBe(0);
  });

  test('振っている途中に構えを押せば、振り終えて盾を構えられた時に弾ける（早すぎれば弾けない）', () => {
    const g = hero('farmer');
    const k = g.body;
    k.offhand = 'shield'; k.stamina = 100;
    g.update(STEP, still(g, { attack: true }));
    while (k.action === 'attack' && k.actionT + 0.05 < BODY.attackEnd) g.update(STEP, still(g));
    g.update(STEP, still(g, { block: true })); // 振り終わる少し前に押す
    expect(k.parryT ?? 0).toBe(0);
    let opened = false;
    for (let t = 0; t < 0.3; t += STEP) { g.update(STEP, still(g, { block: true })); if ((k.parryT ?? 0) > 0) opened = true; }
    expect(opened).toBe(true);
    // 振り始めてすぐ押したまま振り終えても、弾けない。
    const g2 = hero('farmer');
    const k2 = g2.body;
    k2.offhand = 'shield'; k2.stamina = 100;
    for (let t = 0; t < 1.5 && (k2.parryCd ?? 0) <= 0; t += STEP) g2.update(STEP, still(g2, { attack: t === 0, block: t > 0 }));
    expect(k2.parryCd ?? 0).toBe(0);
  });

  test('自分の一撃が当たって止まっている間に構えを押して離しても、振り終えた時に弾ける間が開く', () => {
    const g = hero('farmer', true);
    const k = g.body;
    k.facing = 0; k.offhand = 'shield'; k.stamina = 100;
    const u = g.spawnUndead('zombie', k.x + 14, k.y, -1);
    u.hp = 1e5;
    g.update(STEP, still(g, { attack: true }));
    while (!k.hitDone && k.action === 'attack') { u.cooldown = 99; g.update(STEP, still(g)); }
    expect(g.hitStop).toBeGreaterThan(0); // 当たって止まった
    u.cooldown = 99;
    g.update(STEP, still(g, { blockTap: true })); // 止まりの間に押して離した構えを、動き出したフレームで渡す
    expect(k.action).toBe('attack');
    let opened = false;
    for (let t = 0; t < 1 && !opened; t += STEP) { u.cooldown = 99; g.update(STEP, still(g)); if ((k.parryT ?? 0) > 0) opened = true; }
    expect(opened).toBe(true);
  });

  test('次の段を溜めていても、止まりの間に押した構えは振り終えた時に弾ける（溜めた段で打ち消さない）', () => {
    const g = hero('farmer', true);
    const k = g.body;
    k.facing = 0; k.offhand = 'shield'; k.stamina = 100;
    const u = g.spawnUndead('zombie', k.x + 14, k.y, -1);
    u.hp = 1e5;
    g.update(STEP, still(g, { attack: true }));
    g.update(STEP, still(g));
    g.update(STEP, still(g, { attack: true })); // 次の段を溜める
    while (!k.hitDone && k.action === 'attack') { u.cooldown = 99; g.update(STEP, still(g)); }
    u.cooldown = 99;
    g.update(STEP, still(g, { blockTap: true }));
    let opened = false, swung = false;
    for (let t = 0; t < 1 && !opened; t += STEP) { u.cooldown = 99; g.update(STEP, still(g)); if ((k.parryT ?? 0) > 0) opened = true; if (k.combo === 1) swung = true; }
    expect(opened).toBe(true);
    expect(swung).toBe(false);
  });

  test('振っている途中に構えを押してから攻撃を押し直せば、次の段が出る（後から押した方が勝つ）', () => {
    const g = hero('farmer', true);
    const k = g.body;
    k.offhand = 'shield'; k.stamina = 100;
    g.update(STEP, still(g, { attack: true }));
    while (k.action === 'attack' && k.actionT < BODY.attackHit + 0.05) g.update(STEP, still(g));
    g.update(STEP, still(g, { blockTap: true }));
    g.update(STEP, still(g, { attack: true }));
    let swung = false;
    for (let t = 0; t < 1 && !swung; t += STEP) { g.update(STEP, still(g)); if (k.action === 'attack' && k.combo === 1) swung = true; }
    expect(swung).toBe(true);
  });

  test('構えと攻撃を同じフレームに押して振り出したら、続けて弾けない間は残らない', () => {
    const g = hero('farmer');
    const k = g.body;
    k.offhand = 'shield'; k.stamina = 100;
    g.update(STEP, still(g, { attack: true, block: true }));
    expect(k.action).toBe('attack');
    expect(k.parryCd ?? 0).toBe(0);
  });

  test('当たりの止まりの間に構えを押して離しても、動き出した時に弾ける間が開き、正面の一撃を弾く', () => {
    const g = hero('farmer');
    const k = g.body;
    k.facing = 0; k.offhand = 'shield'; k.stamina = 100;
    const u = g.spawnUndead('skeleton', k.x + 16, k.y, -1);
    for (let t = 0; t < 0.7; t += STEP) { u.cooldown = 99; u.winding = false; g.update(STEP, still(g)); }
    u.cooldown = 99; u.winding = false;
    g.update(STEP, still(g, { blockTap: true })); // 止まりの間に押して離した（ボタンはもう押していない）
    expect(k.parryT).toBeGreaterThan(0);
    const hp = k.hp;
    hurtBody(g, 16, u.x, u.y, 1, 'skeleton');
    expect(k.hp).toBe(hp);
    expect(u.staggerT).toBeGreaterThan(0);
  });

  test('構えを押したまま振り終えて構えが戻っても、弾けない（弾けるのは押した瞬間だけ）', () => {
    const g = hero('farmer');
    const k = g.body;
    k.offhand = 'shield'; k.stamina = 100;
    g.update(STEP, still(g, { block: true, attack: true }));
    expect(k.action).toBe('attack');
    for (let t = 0; t < 1.2 && k.action === 'attack'; t += STEP) g.update(STEP, still(g, { block: true }));
    g.update(STEP, still(g, { block: true }));
    expect(k.blocking).toBe(true);
    expect(k.parryT ?? 0).toBe(0);
  });

  test('松明では弾けない（盾がないので受けもしない）', () => {
    const g = hero('farmer');
    const k = g.body;
    k.offhand = 'torch';
    g.update(STEP, still(g, { block: true }));
    expect(k.parryT ?? 0).toBe(0);
  });
});

describe('とどめの一撃と、向きのある揺れ（§44）', () => {
  /** 主人公の正面の屍者に一撃を当てる（体力 hp）。 */
  function strike(hp: number) {
    const g = hero('farmer', true);
    const k = g.body;
    k.facing = 0;
    const u = g.spawnUndead('zombie', k.x + 16, k.y, -1);
    u.hp = hp;
    k.combo = 0; k.action = 'attack'; k.actionT = BODY.attackHit - 0.01; k.hitDone = false;
    g.update(STEP, null);
    return { g, u };
  }

  test('倒し切った一撃は、止めが長く、火の粉と血が多く、倒れた所に血の溜まりが残る', () => {
    const { g, u } = strike(1);
    expect(u.deadT).toBeGreaterThan(0);
    expect(g.hitStop).toBeGreaterThan(0.1);
    expect(g.fx.some((f) => f.kind === 'impact' && f.big)).toBe(true);
    expect(g.fx.some((f) => f.kind === 'stain' && f.big)).toBe(true);
    expect(g.sfx.some((e) => e.name === 'finish')).toBe(true);
  });

  test('矢・石で倒した時は、とどめの見せ方にしない（手の武器で倒した時だけ）', () => {
    const g = hero('farmer', true);
    const u = g.spawnUndead('zombie', g.body.x + 60, g.body.y, -1);
    u.hp = 1;
    strikeByHero(g, true);
    damageUndead(g, u, 10, 4, 0);
    strikeByHero(g, false);
    expect(u.deadT).toBeGreaterThan(0);
    expect(g.fx.some((f) => f.big)).toBe(false);
    expect(g.hitStop).toBeLessThan(FINISH.stop);
  });

  test('倒し切らない一撃は、ふつうの当たり', () => {
    const { g, u } = strike(1e5);
    expect(u.deadT).toBe(0);
    expect(g.hitStop).toBeLessThan(FINISH.stop);
    expect(g.fx.some((f) => f.big)).toBe(false);
  });

  test('強い揺れの最中の弱い一撃は、揺れに向きを付けない。向きのない強い揺れが来たら、古い向きは捨てる', () => {
    const g = hero('farmer');
    g.shake = 0.4;
    g.kick(0.15, 0);
    expect(g.shakeA).toBeNull();
    g.shake = 0;
    g.kick(0.15, 0);
    expect(g.shakeA).toBe(0);
    g.update(STEP, null);
    g.shake = 0.14; // 向きのない揺れ（残りの向きの揺れより強い）
    g.update(STEP, null);
    expect(g.shakeA).toBeNull();
  });

  test('画面は、打った向きへ押され、打たれた時は打った者から離れる向きへ押される', () => {
    const { g } = strike(1e5);
    expect(g.shake).toBeGreaterThan(0);
    expect(Math.cos(g.shakeA!)).toBeCloseTo(1, 5); // 東を向いて振った
    const h = hero('farmer');
    hurtBody(h, 5, h.body.x, h.body.y - 10); // 北から打たれる
    expect(Math.sin(h.shakeA!)).toBeCloseTo(1, 5); // 南へ押される
  });
});
