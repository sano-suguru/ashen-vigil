// 住民の矢・石（設計書 §36）：当たり外れは放つ時に決め、傷・倒れる・逃げるは矢・石が着いた時に出す（矢より先に獲物が倒れて見えないように）。
import { describe, expect, test } from 'vitest';
import type { Game } from '../../src/game/game';
import type { Animal } from '../../src/game/types';
import { newGame, STEP, teleport, toDay, noRaids, standSpot } from '../helpers/game';
import * as Residents from '../../src/game/residents';
import * as Motion from '../../src/game/motion';

function deer(g: Game, x: number, y: number, hp = 40): Animal {
  const an: Animal = { id: g.id(), kind: 'deer', x, y, dir: 0, heading: 0, hp, vx: 0, vy: 0, state: 'idle', t: 999, anim: 0, homeX: x, homeY: y };
  g.animals.push(an);
  return an;
}

describe('住民の矢・石', () => {
  test('狩人の矢は、放った時ではなく着いた時に獲物を傷つける（倒れる・驚いて逃げるも着いてから）', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    const s = g.home;
    teleport(g, s.x, s.y);
    const r = g.rOf(s).find((o) => o.age >= 18 && o.age < 50 && o.id !== g.heroRid)!;
    r.job = 'hunter'; r.inside = null;
    const at = standSpot(g, s.x, s.y, 200, (x, y) => standSpot(g, x + 60, y, 4) != null)!;
    r.x = at.x; r.y = at.y;
    const sp = standSpot(g, at.x + 60, at.y, 4)!;
    const an = deer(g, sp.x, sp.y);
    r.task = { kind: 'hunt', phase: 0, t: 0, n: 0, targetId: an.id, x: an.x, y: an.y };
    let shot = false;
    for (let i = 0; i < 10 / STEP && !shot; i++) {
      r.satiety = 100;
      g.update(STEP, null);
      shot = g.shots.some((sh) => sh.aid === an.id);
    }
    expect(shot, '矢を放った').toBe(true);
    // 放った直後：矢は飛んでいる。獲物はまだ傷つかず、立ったまま。
    expect(an.hp).toBe(40);
    expect(an.state).toBe('idle');
    const sh = g.shots.find((o) => o.aid === an.id)!;
    const hit = sh.hit;
    for (let i = 0; i < 2 / STEP && g.shots.includes(sh); i++) { r.satiety = 100; g.update(STEP, null); }
    expect(g.shots.includes(sh)).toBe(false);
    if (hit) { expect(an.hp).toBe(40 - Residents.HUNT_DMG); expect(an.state).toBe('down'); }
    else expect(an.state).toBe('run');
  });

  test('狩人が射た後に立ち止まっている間に、一番遠い矢も着く（狩人が獲物の様子を見るのは着いた後）', () => {
    expect(0.12 + Residents.HUNT_REACH / 420).toBeLessThan(Motion.HUNT_FOLLOW);
  });

  test('先の矢で倒れた獲物は、後から着いた矢で起き上がらない（外れ矢で逃げ出さない）', () => {
    const g = newGame();
    const an = deer(g, g.home.x + 900, g.home.y + 900);
    g.shots.push({ t: 0.1, aid: an.id, hit: true, dmg: 40, style: 'pierce', fx: an.x - 50, fy: an.y });
    g.shots.push({ t: 0.2, aid: an.id, hit: false, dmg: 40, style: 'pierce', fx: an.x - 50, fy: an.y });
    Residents.landShots(g, 0.05);
    expect(an.hp).toBe(40);
    Residents.landShots(g, 0.1);
    expect(an.state).toBe('down');
    Residents.landShots(g, 0.1);
    expect(an.state).toBe('down');
    expect(g.shots.length).toBe(0);
    g.animals = g.animals.filter((a) => a !== an);
  });

  test('当たる矢は、飛んでいる間に動いた的へ着く', () => {
    const g = newGame();
    const an = deer(g, g.home.x + 900, g.home.y + 900);
    g.addFx({ kind: 'arrow', x: g.body.x, y: g.body.y, z: 14, tx: an.x, ty: an.y, tz: 5, life: 1, fly: 0.8 });
    const f = g.fx[g.fx.length - 1];
    g.shots.push({ t: 0.5, aid: an.id, hit: true, dmg: 10, style: 'pierce', fx: 0, fy: 0, fly: f });
    an.x += 7; an.y -= 3;
    Residents.landShots(g, 0.1);
    expect(f.tx).toBe(an.x);
    expect(f.ty).toBe(an.y);
    g.shots = [];
    g.animals = g.animals.filter((a) => a !== an);
  });

  test('見張り・鴉を射る矢と落とす石は、着いた時に敵を傷つけ、着く前に倒れた敵は打たない', () => {
    const g = newGame();
    const u = g.spawnUndead('zombie', g.home.x + 900, g.home.y + 900, -1);
    const hp = u.hp;
    g.shots.push({ t: 0.3, uid: u.id, hit: true, dmg: 5, style: 'pierce', fx: u.x - 40, fy: u.y });
    Residents.landShots(g, 0.2);
    expect(u.hp).toBe(hp);
    Residents.landShots(g, 0.2);
    expect(u.hp).toBeLessThan(hp);
    const before = u.hp;
    u.deadT = 1;
    g.shots.push({ t: 0.1, uid: u.id, hit: true, dmg: 5, style: 'blunt', fx: u.x - 40, fy: u.y });
    Residents.landShots(g, 0.2);
    expect(u.hp).toBe(before);
    g.undead = g.undead.filter((o) => o !== u);
  });
});
