import { expect, test } from 'vitest';
import { addStruct } from '../../src/game/base';
import { BUILDS } from '../../src/game/builds';
import { footprint } from '../../src/game/footprint';
import { rollMill } from '../../src/game/mill';
import { handling } from '../../src/game/handling';
import { swing } from '../../src/game/swing';
import { SOLID, WATERY } from '../../src/world/zone';
import { foe, run } from '../helpers/game';
import { heirloom } from '../helpers/heirloom';

const x = 2048, y = 2048;
const still = { still:true, hp:99999 };

function yard() {
  const g = heirloom('mace', 'pestle');
  g.homeZone = g.zone;
  const roll = (angle = 0) => {
    g.hero.aim = angle;
    swing(g, handling('mace').swings[2], 2);
  };
  return { g, roll, iron:g.relics.iron };
}

test('同じ場所から同じ三打目。斜めの板塀で曲げた時だけ横道の兵に届く', () => {
  for (const wall of [true,false]) {
    const { g, iron } = yard();
    if (wall) addStruct(g, 'palisade', x + 94, y, Math.PI / 4, 2);
    const side = foe(g, 'armor', 78, 62, still);
    const past = foe(g, 'armor', 143, 0, still);
    g.hero.combo = 2; g.hero.comboT = 2;
    run(g, 133, i => ({ attack:i === 0 }));
    expect(iron.mill?.banks).toBe(wall ? 1 : 0);
    expect(side.hp < side.max).toBe(wall);
    expect(past.hp < past.max).toBe(!wall);
  }
});

test('往復だけでは二度轢けない。自分が打った時だけ二度まで攻め直せる', () => {
  const { g, iron, roll } = yard();
  addStruct(g, 'wall', x + 98, y, Math.PI / 2, 2);
  const f = foe(g, 'skeleton', 41, 0, still);
  run(g, 1); roll();
  const p = iron.mill!;
  const hp = f.hp;
  run(g, 19);
  expect(f.hp).toBeLessThan(hp);
  const first = f.hp;
  run(g, 80);
  expect(p.banks).toBe(1);
  expect(f.hp).toBe(first);
  for (const i of [0,1,2]) {
    p.x = x + 27; p.y = y; p.speed = 0;
    g.hero.aim = 0;
    swing(g, handling('mace').swings[0], 0);
    const before = f.hp;
    // 初撃で壁際に飛ばされている。押し出した分も転がってから判定する。
    run(g, 24);
    expect(f.hp < before).toBe(i < 2);
  }
  expect(p.taps).toBe(2);
  run(g, 180);
  expect(iron.mill).toBeNull();
});

test('水中に沈み、飛ぶ敵を通り抜け、壁をまたいで打ち直せない', () => {
  const { g, iron, roll } = yard();
  for (let i = -32; i < 32; i += 4) g.zone.nav[g.zone.cellOf(x + 105, y + i)] = WATERY;
  const crow = foe(g, 'crow', 77, 0, still); crow.z = 32;
  run(g, 1); roll(); run(g, 60);
  expect(iron.mill).toBeNull();
  expect(crow.hp).toBe(crow.max);
  roll();
  const q = iron.mill!;
  q.x = x + 36;
  g.zone.nav[g.zone.cellOf(x + 21, y)] = SOLID;
  swing(g, handling('mace').swings[0], 0);
  expect(q.taps).toBe(0);
});

test.each(['wall','palisade'] as const)('浅い角度で%sに入る時も臼の外縁から反射する', kind => {
  const { g, roll, iron } = yard();
  const b = addStruct(g, kind, x + 76, y, Math.PI / 6, 2);
  const d = BUILDS[kind], shape = footprint(`${d.model}:${d.variant}`)!;
  const half = shape.d * shape.s / 2;
  roll();
  const p = iron.mill!;
  let near = Infinity;
  for (let i = 0; i < 90; i++) {
    rollMill(g, p, 1 / 60);
    near = Math.min(near, Math.abs((p.y-b.y)*Math.cos(b.rot) - (p.x-b.x)*Math.sin(b.rot)));
  }
  expect(p.banks).toBe(1);
  expect(p.a).toBeCloseTo(Math.PI/3);
  expect(near).toBeGreaterThanOrEqual(half + 9 - 1e-6);
  expect(near).toBeLessThan(half + 12);
});

test('足元に戻った瞬間に振り始めたら、踏み込みでまたいでも横の敵へ打てる', () => {
  for (const tap of [true, false]) {
    const { g, iron } = yard();
    addStruct(g, 'wall', x + 102, y, Math.PI / 2, 2);
    foe(g, 'skeleton', 56, 5, still);
    const side = foe(g, 'zombie', 13, -92, still);
    g.hero.combo = 2; g.hero.comboT = 2;
    run(g, 115, i => ({
      attack: i === 1 || (tap && i === 72),
      ax: i >= 64 ? x + 11 : x + 160, ay: i >= 64 ? y - 140 : y,
    }));
    expect(iron.mill?.taps).toBe(tap ? 1 : 0);
    expect(side.hp < side.max).toBe(tap);
  }
});
