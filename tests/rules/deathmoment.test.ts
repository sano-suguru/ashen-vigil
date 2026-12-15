// 主人公が死んだ瞬間の見せ方（設計書 §26 C）：時が遅くなり、亡骸へ寄り、色が抜ける。
import { describe, expect, test } from 'vitest';
import * as DeathMoment from '../../src/game/deathmoment';
import * as Residents from '../../src/game/residents';
import * as Hero from '../../src/game/hero';
import * as Body from '../../src/game/body';
import { Camera } from '../../src/render/camera';
import { newGame } from '../helpers/game';

describe('主人公が死んだ瞬間の見せ方', () => {
  test('倒れた瞬間に時がぐっと遅くなり、少し戻るが普段の速さには戻らない', () => {
    const start = DeathMoment.at(0), end = DeathMoment.at(DeathMoment.DEATH_HOLD);
    expect(start.scale).toBeLessThan(0.5);
    expect(end.scale).toBeGreaterThan(start.scale);
    expect(end.scale).toBeLessThan(1);
  });

  test('寄せと色抜きは 0 から始まり、振り返りが開くまでに強まりきり、その後もそのまま', () => {
    expect(DeathMoment.at(0).close).toBe(0);
    expect(DeathMoment.at(0).grey).toBe(0);
    let prev = DeathMoment.at(0);
    for (let t = 0.1; t <= DeathMoment.DEATH_HOLD; t += 0.1) {
      const m = DeathMoment.at(t);
      expect(m.close).toBeGreaterThanOrEqual(prev.close);
      expect(m.grey).toBeGreaterThanOrEqual(prev.grey);
      prev = m;
    }
    expect(DeathMoment.at(DeathMoment.DEATH_HOLD * 3)).toEqual(DeathMoment.at(DeathMoment.DEATH_HOLD));
    expect(prev.grey).toBeGreaterThan(0.5);
    expect(prev.grey).toBeLessThanOrEqual(1);
  });

  test('生きている間は普段どおり', () => {
    const g = newGame();
    expect(DeathMoment.now(g)).toEqual({ scale: 1, close: 0, grey: 0 });
  });

  test('敵に倒された時も、老衰でも、同じように見せる', () => {
    for (const kill of [(g: ReturnType<typeof newGame>) => Body.heroDies(g, '屍者に襲われた'), (g: ReturnType<typeof newGame>) => Residents.die(g, Hero.heroOf(g)!, '老衰')]) {
      const g = newGame();
      kill(g);
      expect(g.lifeOver).toBeTruthy();
      g.lifeOverT = DeathMoment.DEATH_HOLD;
      expect(DeathMoment.now(g)).toEqual(DeathMoment.at(DeathMoment.DEATH_HOLD));
    }
  });

  test('人生と人生の間の時を流し始めたら、普段の見え方に戻す', () => {
    const g = newGame();
    Body.heroDies(g, '屍者に襲われた');
    g.lifeOverT = DeathMoment.DEATH_HOLD;
    g.life.interlude = { years: 4 };
    expect(DeathMoment.now(g)).toEqual({ scale: 1, close: 0, grey: 0 });
  });

  test('寄せはホイールで決めた寄せ具合を変えず、戻せば元の大きさに戻る', () => {
    const cam = new Camera();
    cam.fit(800);
    const zoom = cam.zoom, frame = cam.frame;
    cam.closeTo(DeathMoment.at(DeathMoment.DEATH_HOLD).close, 800);
    expect(cam.zoom).toBeGreaterThan(zoom);
    expect(cam.frame).toBe(frame);
    cam.closeTo(0, 800);
    expect(cam.zoom).toBeCloseTo(zoom);
  });
});

describe('遅くした間の「〇〇は死んだ」の帯', () => {
  test('帯は実時間で進み、振り返りが開く前に出きる', () => {
    const g = newGame();
    Body.heroDies(g, '屍者に襲われた');
    expect(g.banner).toBeTruthy();
    const STEP = 1 / 60;
    let real = 0;
    while (real < 1) {
      g.update(STEP * DeathMoment.now(g).scale, null);
      g.lifeOverT += STEP;
      real += STEP;
    }
    expect(g.banner!.t).toBeGreaterThan(0.9);
  });
});
