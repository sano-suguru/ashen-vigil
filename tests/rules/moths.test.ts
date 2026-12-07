// 灯りに寄る蛾（設計書 §10「灯りに寄る蛾」）：夕暮れから夜、据え置きの火と人の住む家の灯りに寄る。数は季節・天気・土地・亡者の近さで決まる。描画の側の決まりだが、数の決め方だけを確かめる。
import { describe, expect, test } from 'vitest';
import { mothSky, mothCount } from '../../src/render/moths';
import type { LightSource } from '../../src/game/light';

const fire = (x: number, y: number): LightSource => ({ x, y, z: 10, r: 120, flicker: 1, warm: 1, power: 1, fire: true });
const night = { season: 1, weather: 'clear' as const, dk: 0.8, threat: 0 };

describe('灯りに寄る蛾', () => {
  test('夏の晴れた夜に出て、昼・冬・雨の夜・亡者が近い時は出ない', () => {
    expect(mothSky(night)).toBeGreaterThan(0);
    expect(mothSky({ ...night, dk: 0 })).toBe(0);
    expect(mothSky({ ...night, season: 3 })).toBe(0);
    expect(mothSky({ ...night, weather: 'rain' })).toBe(0);
    expect(mothSky({ ...night, threat: 0.7 })).toBe(0);
    expect(mothSky(night)).toBeGreaterThan(mothSky({ ...night, season: 0 }));
  });

  test('据え置きの火には寄り、人の持つ松明と灰の荒野には寄らない。沼は多い', () => {
    const sky = mothSky(night);
    let field = 0, swamp = 0;
    for (let i = 0; i < 40; i++) {
      const l = fire(100 + i * 53, 200 + i * 31);
      field += mothCount(l, sky, 1);
      swamp += mothCount(l, sky, 1.6);
      expect(mothCount(l, sky, 0)).toBe(0);
      expect(mothCount({ ...l, person: true }, sky, 1)).toBe(0);
    }
    expect(field).toBeGreaterThan(0);
    expect(swamp).toBeGreaterThan(field);
  });

  test('人の住む家の灯りにも寄るが火より少なく、祈りの灯りや色ガラスには寄らない', () => {
    const sky = mothSky(night);
    let fires = 0, homes = 0;
    for (let i = 0; i < 40; i++) {
      const l = fire(100 + i * 53, 200 + i * 31);
      fires += mothCount(l, sky, 1);
      const home: LightSource = { ...l, fire: false, home: true, flicker: 0.3, warm: 0.9, power: 0.35 };
      homes += mothCount(home, sky, 1);
      expect(mothCount({ ...l, fire: false, color: [1, 0.8, 0.42], night: true }, sky, 1)).toBe(0);
      expect(mothCount({ ...l, fire: false, pane: { x: l.x, y: l.y, z: 8, nx: 0, ny: 1 } }, sky, 1)).toBe(0);
    }
    expect(homes).toBeGreaterThan(0);
    expect(fires).toBeGreaterThan(homes);
  });
});
