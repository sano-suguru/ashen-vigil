// 住民の矢・石（設計書 §36）：当たり外れは放つ時に決め、傷・倒れる・逃げるは矢・石が着いた時に出す（矢より先に獲物が倒れて見えないように）。
// 敵が飛ぶ間に届かない所へ移れば、当たる矢・石も効かない（狙う時と同じ届くかの問い）。
import { describe, expect, test } from 'vitest';
import type { Game, Fx } from '../../src/game/game';
import type { Animal } from '../../src/game/types';
import { newGame, STEP, teleport, toDay, noRaids, standSpot, clearFallen } from '../helpers/game';
import * as Residents from '../../src/game/residents';
import * as Motion from '../../src/game/motion';
import { W_BOW, W_HUNT } from '../../src/game/height';

function deer(g: Game, x: number, y: number, hp = 40): Animal {
  const an: Animal = { id: g.id(), kind: 'deer', x, y, heading: 0, hp, vx: 0, vy: 0, state: 'idle', t: 999, anim: 0, homeX: x, homeY: y };
  g.animals.push(an);
  return an;
}

describe('住民の矢・石', () => {
  test('狩人の矢は、放った時ではなく着いた時に獲物を傷つける（倒れる・驚いて逃げるも着いてから）', () => {
    const g = newGame();
    clearFallen(g);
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
    g.shots.push({ t: 0.3, uid: u.id, w: W_BOW, hit: true, dmg: 5, style: 'pierce', fx: u.x - 40, fy: u.y });
    Residents.landShots(g, 0.2);
    expect(u.hp).toBe(hp);
    Residents.landShots(g, 0.2);
    expect(u.hp).toBeLessThan(hp);
    const before = u.hp;
    u.deadT = 1;
    g.shots.push({ t: 0.1, uid: u.id, w: W_BOW, hit: true, dmg: 5, style: 'blunt', fx: u.x - 40, fy: u.y });
    Residents.landShots(g, 0.2);
    expect(u.hp).toBe(before);
    g.undead = g.undead.filter((o) => o !== u);
  });

  test('飛んでいる間に届かなくなった敵（弓の届かない高さへ上がった鴉・潜んだ敵・吊られた屍）には、着いても当たらない', () => {
    const g = newGame();
    const x = g.home.x + 900, y = g.home.y + 900;
    const crow = g.spawnUndead('crow', x, y, -1);
    const hp = crow.hp;
    crow.fly = 5; // 見張りの矢が届く低さで射られる
    const f: Fx = { kind: 'arrow', x: x - 40, y, z: 14, tx: x, ty: y, tz: 8, life: 1, fly: 0.3, t: 0 }; // 主人公から遠く、addFx では置かれないので手で作る
    g.shots.push({ t: 0.3, uid: crow.id, w: W_BOW, hit: true, dmg: 5, style: 'pierce', fx: x - 40, fy: y, fly: f });
    crow.fly = 20; // 矢が飛ぶ間に、台の上の弓の届かない高さへ上がる
    crow.x += 6;
    Residents.landShots(g, 0.1);
    expect(f.tx, '届かなくなった的を矢は追わない').toBe(x);
    Residents.landShots(g, 0.3);
    expect(crow.hp, '高く上がった鴉').toBe(hp);
    // 狩人の弓（地上から鴉を射る）はもっと高くまで届く：同じ高さなら当たり、それより上がれば当たらない。
    g.shots.push({ t: 0.3, uid: crow.id, w: W_HUNT, hit: true, dmg: 5, style: 'pierce', fx: x - 40, fy: y });
    Residents.landShots(g, 0.4);
    expect(crow.hp, '狩人の矢は届く').toBeLessThan(hp);
    const h1 = crow.hp;
    g.shots.push({ t: 0.3, uid: crow.id, w: W_HUNT, hit: true, dmg: 5, style: 'pierce', fx: x - 40, fy: y });
    crow.fly = 60;
    Residents.landShots(g, 0.4);
    expect(crow.hp, '狩人の矢も届かない高さ').toBe(h1);
    // 潜んだ敵・吊られた屍にも当たらない（石も同じ）。
    const z = g.spawnUndead('zombie', x + 30, y, -1);
    const zh = z.hp;
    g.shots.push({ t: 0.3, uid: z.id, w: W_BOW, hit: true, dmg: 5, style: 'blunt', fx: x - 40, fy: y });
    z.lurk = true;
    Residents.landShots(g, 0.4);
    expect(z.hp, '潜んだ敵').toBe(zh);
    z.lurk = false;
    g.shots.push({ t: 0.3, uid: z.id, w: W_BOW, hit: true, dmg: 5, style: 'blunt', fx: x - 40, fy: y });
    z.hang = true;
    Residents.landShots(g, 0.4);
    expect(z.hp, '吊られた屍').toBe(zh);
    expect(g.shots.length).toBe(0);
    g.undead = g.undead.filter((o) => o !== crow && o !== z);
  });

  test('届かなくなって当たらなかった矢は、外れた矢と同じく地面に刺さって残る', () => {
    const g = newGame();
    const x = g.body.x + 40, y = g.body.y; // addFx が置く、主人公のそば
    const crow = g.spawnUndead('crow', x, y, -1);
    crow.fly = 5;
    g.addFx({ kind: 'arrow', x: x - 40, y, z: 14, tx: x, ty: y, tz: 8, life: 0.45, fly: 0.3 });
    const f = g.fx[g.fx.length - 1];
    g.shots.push({ t: 0.3, uid: crow.id, w: W_BOW, hit: true, dmg: 5, style: 'pierce', fx: x - 40, fy: y, fly: f });
    crow.fly = 20;
    f.t = 0.3;
    Residents.landShots(g, 0.4);
    expect(f.life, '飛んでいた矢はそこで消える').toBe(f.t);
    const stuck = g.fx.find((o) => o.kind === 'arrow' && o !== f && o.life === Residents.ARROW_STUCK);
    expect(stuck, '刺さった矢').toBeDefined();
    expect(stuck!.tz).toBe(0);
    expect([stuck!.tx, stuck!.ty]).toEqual([x, y]);
    g.undead = g.undead.filter((o) => o !== crow);
  });

  test('飛んでいる当たり矢の的が届かない所へ移れば、その矢で倒れる見込みには数えない（ほかの射手がまた狙える）', () => {
    const g = newGame();
    const crow = g.spawnUndead('crow', g.home.x + 900, g.home.y + 900, -1);
    crow.fly = 5;
    g.shots.push({ t: 1, uid: crow.id, w: W_BOW, hit: true, dmg: crow.hp, style: 'pierce', fx: crow.x - 40, fy: crow.y });
    g.frame++;
    expect(Residents.doomed(g, crow)).toBe(true);
    crow.fly = 20;
    g.frame++;
    expect(Residents.doomed(g, crow), '台の弓は届かない').toBe(false);
    g.shots = [];
    g.undead = g.undead.filter((o) => o !== crow);
  });

  test('着く前に的が倒れた当たり矢も、地面に刺さって残る', () => {
    const g = newGame();
    const x = g.body.x + 40, y = g.body.y;
    const z = g.spawnUndead('zombie', x, y, -1);
    g.addFx({ kind: 'arrow', x: x - 40, y, z: 14, tx: x, ty: y, tz: 8, life: 0.45, fly: 0.3 });
    const f = g.fx[g.fx.length - 1];
    g.shots.push({ t: 0.3, uid: z.id, w: W_BOW, hit: true, dmg: 5, style: 'pierce', fx: x - 40, fy: y, fly: f });
    z.deadT = 1;
    f.t = 0.3;
    Residents.landShots(g, 0.4);
    expect(f.life).toBe(f.t);
    expect(g.fx.some((o) => o.kind === 'arrow' && o !== f && o.life === Residents.ARROW_STUCK && o.tz === 0)).toBe(true);
    g.undead = g.undead.filter((o) => o !== z);
  });

  test('飛ぶ間に一度届かない所へ上がり、着く前に戻った鴉には、矢がその高さで当たる（地面に落ちるスプライトにしない）', () => {
    const g = newGame();
    const x = g.body.x + 40, y = g.body.y;
    const crow = g.spawnUndead('crow', x, y, -1);
    crow.fly = 5;
    const hp = crow.hp;
    g.addFx({ kind: 'arrow', x: x - 40, y, z: 14, tx: x, ty: y, tz: 8, life: 0.45, fly: 0.3 });
    const f = g.fx[g.fx.length - 1];
    g.shots.push({ t: 0.3, uid: crow.id, w: W_BOW, hit: true, dmg: 1, style: 'pierce', fx: x - 40, fy: y, fly: f });
    crow.fly = 20;
    Residents.landShots(g, 0.1);
    crow.fly = 5;
    Residents.landShots(g, 0.3);
    expect(crow.hp).toBeLessThan(hp);
    expect(f.tz).toBe(8);
    g.undead = g.undead.filter((o) => o !== crow);
  });

  test('着く前に倒れた獣へ飛んだ当たり矢も、地面に刺さって残る', () => {
    const g = newGame();
    const an = deer(g, g.body.x + 40, g.body.y);
    an.state = 'down'; an.hp = 0;
    g.addFx({ kind: 'arrow', x: an.x - 40, y: an.y, z: 14, tx: an.x, ty: an.y, tz: 5, life: 0.45, fly: 0.3 });
    const f = g.fx[g.fx.length - 1];
    g.shots.push({ t: 0.3, aid: an.id, hit: true, dmg: 40, style: 'pierce', fx: an.x - 40, fy: an.y, fly: f });
    f.t = 0.3;
    Residents.landShots(g, 0.4);
    expect(f.life).toBe(f.t);
    expect(g.fx.some((o) => o.kind === 'arrow' && o !== f && o.life === Residents.ARROW_STUCK && o.tz === 0)).toBe(true);
    g.animals = g.animals.filter((a) => a !== an);
  });
});
