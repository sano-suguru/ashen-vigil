// 敵に気づく（設計書 §10）：物の裏や闇の亡者は、主人公か見張りが気づいた時だけ赤い輪郭で見せる。
// 気づく距離は明るさ・天気・木の茂り・向き・敵の種類・動きで変わり、その中でも乱数で早い遅いが出る。
import { describe, expect, test } from 'vitest';
import * as Downed from '../../src/game/downed';
import type { Game } from '../../src/game/game';
import type { Undead } from '../../src/game/types';
import type { UndeadKind } from '../../src/art/kinds';
import * as Notice from '../../src/game/notice';
import * as UndeadSys from '../../src/game/undead';
import { dayLen } from '../../src/game/time';
import { nextLightFrame } from '../../src/game/light';
import { newGame, noRaids } from '../helpers/game';

/** 集落から離れた所に主人公を立たせ、まわりの木を切り株にし、亡者を消す。昼か夜（灯りなし）を選ぶ。 */
function field(night: boolean): { g: Game; x: number; y: number } {
  const g = newGame();
  noRaids(g);
  const x = g.home.x + 900, y = g.home.y;
  g.world.eachPropNear(x - 300, y - 300, x + 300, y + 300, (i) => { const p = g.world.props[i]; if (p.kind === 'tree') p.amount = 0; });
  g.undead.length = 0;
  g.body.x = x; g.body.y = y; g.body.offhand = 'shield'; g.body.facing = 0; // 東を向く
  g.weather = 'clear';
  g.clock.t = night ? dayLen(g.cal, g.clock.day) + 60 : 120;
  nextLightFrame(g, true);
  return { g, x, y };
}

/** 主人公から見て向き a（0 が前）・距離 d に、歩いている亡者を置く。 */
function foe(g: Game, kind: UndeadKind, a: number, d: number): Undead {
  const u = UndeadSys.spawn(g, kind, g.body.x + Math.cos(a) * d, g.body.y + Math.sin(a) * d, 0);
  u.moving = true;
  return u;
}

/** 動かさずに、気づきだけを sec 秒進める。 */
function look(g: Game, sec: number): void {
  for (let t = 0; t < sec; t += 0.25) Notice.update(g, 0.25);
}

describe('敵に気づく', () => {
  test('昼の開けた所で、前から来る敵には遠くから気づく', () => {
    const { g } = field(false);
    const u = foe(g, 'zombie', 0, 70);
    look(g, 5);
    expect(Notice.known(g, u)).toBe(true);
    expect(g.startleT).toBe(0); // 遠くで気づいたので、はっとしない
  });

  test('夜の闇で背後から来る敵には、同じ距離では気づかない', () => {
    const { g } = field(true);
    const u = foe(g, 'zombie', Math.PI, 70);
    look(g, 20);
    expect(Notice.known(g, u)).toBe(false);
  });

  test('骨の音のする骸骨兵には、静かな死霊より遠くから気づく', () => {
    const { g } = field(true);
    const sk = foe(g, 'skeleton', -0.4, 42);
    const wr = foe(g, 'wraith', 0.4, 42);
    look(g, 20);
    expect(Notice.known(g, sk)).toBe(true);
    expect(Notice.known(g, wr)).toBe(false);
  });

  test('木の茂った所の敵には、開けた所より気づきにくい', () => {
    const g = newGame();
    noRaids(g);
    g.undead.length = 0;
    g.weather = 'clear';
    g.clock.t = 120;
    // 世界でいちばん木の込んだ所（集落から離れた所）に敵を置き、主人公はその西 70 に東を向いて立つ。
    const trees = g.world.props.filter((p) => p.kind === 'tree' && !p.hidden && p.amount > 0);
    let best = trees[0], bn = 0;
    for (const t of trees) {
      if (Math.hypot(t.x - g.home.x, t.y - g.home.y) < 400) continue;
      let n = 0;
      for (const o of trees) if (Math.abs(o.x - t.x) < 24 && Math.hypot(o.x - t.x, o.y - t.y) < 24) n++;
      if (n > bn) { bn = n; best = t; }
    }
    expect(bn).toBeGreaterThanOrEqual(5);
    g.body.x = best.x - 70; g.body.y = best.y; g.body.facing = 0; g.body.offhand = 'shield';
    nextLightFrame(g, true);
    const u = foe(g, 'zombie', 0, 70);
    look(g, 20);
    expect(Notice.known(g, u)).toBe(false);
  });

  test('気づく距離は毎回同じではない（乱数で早い遅いが出る）', () => {
    const dists: number[] = [];
    for (let i = 0; i < 12; i++) {
      const { g } = field(false);
      for (let k = 0; k < i * 3; k++) g.noticeRng.next(); // 乱数の並びをずらす
      const u = foe(g, 'zombie', 0, 130);
      while (!Notice.known(g, u) && Math.hypot(u.x - g.body.x, u.y - g.body.y) > 5) {
        u.x -= 2; // 毎秒 8 の歩み
        Notice.update(g, 0.25);
      }
      dists.push(Math.hypot(u.x - g.body.x, u.y - g.body.y));
    }
    expect(Math.max(...dists) - Math.min(...dists)).toBeGreaterThan(15);
  });

  test('すぐそばで初めて気づくと、はっとする（音も鳴る）', () => {
    const { g } = field(true);
    const u = foe(g, 'wraith', Math.PI, 10);
    const sounds: string[] = [];
    const play = g.play.bind(g);
    g.play = (name, ...rest) => { sounds.push(name); play(name, ...rest); };
    look(g, 0.25);
    expect(Notice.known(g, u)).toBe(true);
    expect(g.startleT).toBeGreaterThan(0);
    expect(sounds).toContain('startle');
  });

  test('攻めている最中にすぐそばで気づいても、はっとせず音も鳴らない（姿を変えない時は音も出さない）', () => {
    const { g } = field(true);
    const u = foe(g, 'wraith', Math.PI, 10);
    g.body.action = 'attack';
    const sounds: string[] = [];
    const play = g.play.bind(g);
    g.play = (name, ...rest) => { sounds.push(name); play(name, ...rest); };
    look(g, 0.25);
    expect(Notice.known(g, u)).toBe(true); // 気づきはする
    expect(g.startleT).toBe(0);
    expect(sounds).not.toContain('startle');
  });

  test('倒れ伏している間にすぐそばで気づいても、はっとせず音も鳴らない（もがく体を振り向かせない）', () => {
    const { g } = field(true);
    const u = foe(g, 'wraith', Math.PI, 10);
    Downed.bodyFall(g, 'zombie');
    expect(g.body.down).toBeTruthy();
    const sounds: string[] = [];
    const play = g.play.bind(g);
    g.play = (name, ...rest) => { sounds.push(name); play(name, ...rest); };
    look(g, 0.25);
    expect(Notice.known(g, u)).toBe(true);
    expect(g.startleT).toBe(0);
    expect(sounds).not.toContain('startle');
  });

  test('潜む枝絡みは、すぐそばでも気づかせない（待ち伏せを明かさない）', () => {
    const { g } = field(false);
    const u = foe(g, 'zombie', 0, 10);
    u.lurk = true;
    look(g, 5);
    expect(Notice.known(g, u)).toBe(false);
  });

  test('見張り台の上の見張りが気づけば、主人公が遠くても赤く見える', () => {
    const { g, x, y } = field(false);
    const u = foe(g, 'zombie', 0, 600);
    g.watchPerch.set(-1, { at: { x: u.x - 40, y: u.y }, perch: {} as never, h: 1 });
    look(g, 5);
    g.watchPerch.delete(-1);
    expect(Notice.known(g, u)).toBe(true);
    expect(Math.hypot(u.x - x, u.y - y)).toBeGreaterThan(500);
  });

  test('見失うと、少しして赤が消える', () => {
    const { g } = field(false);
    const u = foe(g, 'zombie', 0, 40);
    look(g, 3);
    expect(Notice.known(g, u)).toBe(true);
    u.x += 400;
    look(g, Notice.HOLD + 1);
    expect(Notice.known(g, u)).toBe(false);
  });

  test('打たれた敵は、その場で居場所が知れる', () => {
    const { g } = field(true);
    const u = foe(g, 'zombie', Math.PI, 60);
    UndeadSys.damageUndead(g, u, 1, g.body.x, g.body.y);
    expect(Notice.known(g, u)).toBe(true);
  });

  test('祭壇の主はいつも見える', () => {
    const { g } = field(true);
    const u = foe(g, 'sourcelord', Math.PI, 300);
    expect(Notice.known(g, u)).toBe(true);
  });

  test('気づきの乱数は世界の乱数を動かさない', () => {
    const { g } = field(false);
    foe(g, 'zombie', 0, 80);
    foe(g, 'skeleton', 1, 60);
    const before = g.rng.state;
    look(g, 10);
    expect(g.rng.state).toBe(before);
  });
});
