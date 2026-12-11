// 文の代わりに見せる物（設計書 §41）：倒した屍者の跡・揺れる鐘・刈り入れ・荒らされた畑。
import { describe, expect, test } from 'vitest';
import * as Undead from '../../src/game/undead';
import * as Places from '../../src/game/settlement';
import { dayLen } from '../../src/game/time';
import * as Residents from '../../src/game/residents';
import * as Ex from '../../src/game/expedition';
import { newGame, noRaids, run, toDay, jumpToDusk, jumpToDawn } from '../helpers/game';

describe('倒した屍者の跡（§41）', () => {
  test('手で倒した屍者は骨を残し、次の日のうちに片付いて消える', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    const u = Undead.spawn(g, 'skeleton', g.body.x + 40, g.body.y, 0);
    Undead.damageUndead(g, u, 9999, g.body.x, g.body.y);
    expect(g.debris.length).toBe(1);
    const d = g.debris[0];
    expect(d.bone).toBe(true);
    // 片付く時刻は次の日の朝のうち。
    expect(d.clear).toBeGreaterThan(0);
    expect(d.clear).toBeLessThan(dayLen(g.cal, g.clock.day + 1) * 0.5);
    // 二度目の夜明けには、記録からも消える。
    jumpToDusk(g); jumpToDawn(g);
    jumpToDusk(g); jumpToDawn(g);
    expect(g.debris.length).toBe(0);
  });

  test('跡は、打たれた亡骸が滑り終えて止まる所に残る（滑り去った後ろの地面に先に出ない）', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    const u = Undead.spawn(g, 'zombie', g.body.x + 40, g.body.y, 0);
    const x0 = u.x;
    Undead.damageUndead(g, u, 9999, 20, 0); // 東へ押し戻す
    expect(u.kbX ?? 0).toBeGreaterThan(2); // 打たれた向き（東）へ滑る
    const d = g.debris[0];
    run(g, 0.6, { step: 1 / 60 });
    expect(u.x).toBeGreaterThan(x0 + 2);
    expect(Math.hypot(d.x - u.x, d.y - u.y)).toBeLessThan(1);
  });

  test('主人公のとどめで倒した空の鎧の鉄くずは、とどめで遠くへ滑った鎧の止まる所に残る', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    const u = Undead.spawn(g, 'armor', g.body.x - 40, g.body.y, 0);
    u.guard = 0;
    Undead.strikeByHero(g, true, false, true);
    Undead.damageUndead(g, u, 9999, -20, 0); // 西へ（壁のない向き）
    Undead.strikeByHero(g, false);
    const x0 = u.x;
    const drop = g.drops[g.drops.length - 1];
    expect(drop.load.iron).toBeGreaterThan(0);
    run(g, 0.6, { step: 1 / 60 });
    expect(u.x).toBeLessThan(x0 - 30); // とどめで、ふつうの押し戻し（20）より遠くへ滑る
    expect(Math.hypot(drop.x - u.x, drop.y - 2 - u.y)).toBeLessThan(1);
  });

  test('討った屍騎士は、残した騎士の亡骸と結んでおく（倒れた姿と亡骸が二人に見えないよう、描く側が隠す）', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    const u = Undead.spawn(g, 'deadknight', g.body.x - 40, g.body.y, 0);
    u.guard = 0;
    Undead.damageUndead(g, u, 99999, -20, 0);
    expect(g.corpses.some((c) => c.knight)).toBe(true);
    expect(u.corpse).toBe(true);
    // 亡骸がもうある時に倒れた屍騎士は、亡骸を残さないので結ばない。
    const v = Undead.spawn(g, 'deadknight', g.body.x - 40, g.body.y + 30, 0);
    v.guard = 0;
    Undead.damageUndead(g, v, 99999, -20, 0);
    expect(v.corpse).toBeUndefined();
  });

  test('焼け崩れた屍者は、焼けて薄れた濃さから消えていく（倒れた時に濃く戻らない）', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    const u = Undead.spawn(g, 'zombie', g.body.x + 40, g.body.y, 0);
    u.burnT = 0.01;
    let last = Undead.undeadAlpha(u);
    for (let i = 0; i < 60 * 6 && g.undead.includes(u); i++) {
      g.update(1 / 60, null);
      const a = Undead.undeadAlpha(u);
      expect(a).toBeLessThanOrEqual(last + 1e-9);
      last = a;
    }
    expect(u.deadT).toBeGreaterThan(0);
  });

  test('跡を残しても、ゲームのくじは進まない（同じシードなら同じ成り行き）', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    const u = Undead.spawn(g, 'zombie', g.body.x + 40, g.body.y, 0);
    const before = g.rng.state;
    Undead.damageUndead(g, u, 9999, g.body.x, g.body.y);
    expect(g.debris.length).toBe(1);
    expect(g.rng.state).toEqual(before);
  });
});

describe('揺れる鐘（§41）', () => {
  test('自分の集落の聖堂の鐘が鳴ると、鐘が左右へ揺れ、打ち終えたら収まって外れる', () => {
    const g = newGame();
    const s = g.home;
    Places.swingBell(g, s, 'dusk');
    const frames = new Set<number>();
    for (let i = 0; i < 200 && g.bells.has(s.id); i++) { Places.stepBells(g, 0.05); frames.add(Places.bellFrame(g, s.id)); }
    // 両側へ大きく傾く（1・2 が片側、3・4 が反対側）。
    expect(frames.has(2) && frames.has(4)).toBe(true);
    expect(g.bells.has(s.id)).toBe(false);
    expect(Places.bellFrame(g, s.id)).toBe(0);
  });

  test('鐘の音は、揺れる鐘が端に振れるたびに一打ずつ鳴る（打つ数も揺れと同じ）', () => {
    for (const ring of ['dusk', 'dawn', 'ring', 'alarm', 'quiet'] as const) {
      const g = newGame();
      const s = g.home;
      g.body.x = s.x; g.body.y = s.y; // 鐘のそばの音も届く所で
      g.sfx.length = 0;
      Places.ringBell(g, s, ring);
      expect(g.sfx.filter((e) => e.name.startsWith('bell')), ring).toHaveLength(0); // 鳴らし始めは、まっすぐ吊られた鐘で音はまだない
      let strikes = 0;
      for (let i = 0; i < 1000 && g.bells.has(s.id); i++) {
        g.sfx.length = 0;
        Places.stepBells(g, 1 / 60);
        if (!g.sfx.some((e) => e.name === 'bell_strike' || e.name === 'bell_strike_dawn')) continue;
        strikes++;
        expect([2, 4, 1, 3], ring).toContain(Places.bellFrame(g, s.id)); // 端に振れている
      }
      expect(strikes, ring).toBe(Places.RINGS[ring].strikes);
    }
  });

  test('休む・籠もる間に鳴った鐘は揺らさず、まとめた音を一度だけ鳴らす（休む間は一打の音が鳴らないため）', () => {
    const g = newGame();
    const s = g.home;
    g.resting = 'dusk';
    g.sfx.length = 0;
    Places.ringBell(g, s, 'dusk');
    expect(g.bells.has(s.id)).toBe(false);
    expect(g.sfx.map((e) => e.name)).toEqual(['bell_dusk']);
  });

  test('休む間に鳴ったほかの集落の鐘のまとめた音は、その聖堂のそばでだけ聞こえる', () => {
    const g = newGame();
    const other = g.settlements.find((o) => o.id !== g.homeSid && g.bOf(o).some((b) => b.type === 'chapel'))!;
    g.body.x = other.x; g.body.y = other.y;
    g.resting = 'dusk';
    g.sfx.length = 0;
    Places.ringBell(g, other, 'ring');
    expect(g.sfx).toHaveLength(1);
    expect(g.sfx[0].x).not.toBeNull();
  });

  test('ほかの集落の鐘の一打は、その聖堂のそばでだけ聞こえる（自分の集落の鐘はどこでも）', () => {
    const g = newGame();
    const s = g.home;
    Places.ringBell(g, s, 'ring');
    const other = g.settlements.find((o) => o.id !== s.id)!;
    g.sfx.length = 0;
    for (let i = 0; i < 300 && g.bells.has(s.id); i++) Places.stepBells(g, 1 / 60);
    expect(g.sfx.find((e) => e.name === 'bell_strike')?.x).toBeNull();
    g.homeSid = other.id; // 自分の集落でなくなった鐘
    g.sfx.length = 0;
    g.body.x = s.x; g.body.y = s.y;
    Places.ringBell(g, s, 'ring');
    for (let i = 0; i < 300 && g.bells.has(s.id); i++) Places.stepBells(g, 1 / 60);
    expect(g.sfx.find((e) => e.name === 'bell_strike')?.x).not.toBeNull();
  });

  test('まだ一打も打っていない鐘を鳴らし直すと、その鐘の音はまとめて鳴る（夜を一度に飛ばすと日暮れの鐘が消えない）', () => {
    const g = newGame();
    const s = g.home;
    g.sfx.length = 0;
    Places.ringBell(g, s, 'dusk');
    Places.ringBell(g, s, 'dawn');
    expect(g.sfx.map((e) => e.name)).toEqual(['bell_dusk']);
    expect(g.bells.get(s.id)?.ring).toBe('dawn');
  });

  test('打ち始めた鐘を鳴らし直すと、打ち終えてから次の鐘を鳴らす（打ち残りを切らない）', () => {
    const g = newGame();
    const s = g.home;
    Places.ringBell(g, s, 'ring');
    g.sfx.length = 0;
    for (let i = 0; i < 120; i++) Places.stepBells(g, 1 / 60); // 一打目の後
    Places.ringBell(g, s, 'dusk');
    expect(g.bells.get(s.id)?.ring).toBe('ring');
    let saw = false;
    for (let i = 0; i < 1500 && g.bells.has(s.id); i++) { Places.stepBells(g, 1 / 60); if (g.bells.get(s.id)?.ring === 'dusk') saw = true; }
    expect(g.sfx.filter((e) => e.name === 'bell_strike')).toHaveLength(Places.RINGS.ring.strikes + Places.RINGS.dusk.strikes);
    expect(saw).toBe(true);
  });

  test('後に回してある鐘があれば、ひとりでに鳴る鐘はそれを消さず、まとめた音で鳴る', () => {
    const g = newGame();
    const s = g.home;
    g.body.x = s.x; g.body.y = s.y;
    Places.ringBell(g, s, 'ring');
    for (let i = 0; i < 120; i++) Places.stepBells(g, 1 / 60);
    Places.ringBell(g, s, 'dusk'); // 打ち終えてから
    g.sfx.length = 0;
    Places.ringBell(g, s, 'quiet');
    expect(g.bells.get(s.id)?.next).toBe('dusk');
    expect(g.sfx.map((e) => e.name)).toEqual(['bell_dusk']);
  });

  test('後に回してあった鐘が休む間に回ってきたら、揺らさずまとめた音で鳴らす', () => {
    const g = newGame();
    const s = g.home;
    Places.ringBell(g, s, 'ring');
    for (let i = 0; i < 120; i++) Places.stepBells(g, 1 / 60);
    Places.ringBell(g, s, 'dusk');
    g.resting = 'dawn';
    g.sfx.length = 0;
    for (let i = 0; i < 1200 && g.bells.has(s.id); i++) Places.stepBells(g, 1 / 60);
    expect(g.sfx.map((e) => e.name)).toEqual(['bell_dusk']);
  });

  test('鳴らし直す鐘の後に回してあった、ひとりでに鳴る鐘の音も消えない', () => {
    const g = newGame();
    const s = g.home;
    g.body.x = s.x; g.body.y = s.y;
    Places.ringBell(g, s, 'dusk');
    Places.ringBell(g, s, 'quiet'); // 揺れが収まってから揺らす
    g.sfx.length = 0;
    Places.ringBell(g, s, 'dawn');
    expect(g.sfx.map((e) => e.name)).toEqual(['bell_dusk', 'bell_dusk']); // 日暮れの鐘と、ひとりでに鳴る鐘
  });

  test('聖堂のない集落でも、日暮れの合図の鐘の音は鳴る（揺らす鐘がない時は、まとめた音を一度に）', () => {
    const g = newGame();
    const s = g.home;
    for (const b of g.bOf(s).filter((o) => o.type === 'chapel')) b.broken = true;
    g.sfx.length = 0;
    Places.ringBell(g, s, 'dusk');
    expect(g.sfx.map((e) => e.name)).toEqual(['bell_dusk']);
    expect(g.bells.has(s.id)).toBe(false);
  });

  test('人が鳴らした鐘の揺れの最中に、ひとりでに鳴る鐘が来たら、揺れが収まってから揺らす', () => {
    const g = newGame();
    const s = g.home;
    Places.swingBell(g, s, 'dusk');
    Places.swingBell(g, s, 'quiet');
    expect(g.bells.get(s.id)!.ring).toBe('dusk');
    let sawCold = false;
    for (let i = 0; i < 400 && g.bells.has(s.id); i++) { Places.stepBells(g, 0.05); if (g.bells.get(s.id)?.ring === 'quiet') sawCold = true; }
    expect(sawCold).toBe(true);
  });

  test('ひとりでに鳴る鐘は、小さく揺れる（大きく傾かない）', () => {
    const g = newGame();
    const s = g.home;
    Places.swingBell(g, s, 'restless');
    const frames = new Set<number>();
    for (let i = 0; i < 300 && g.bells.has(s.id); i++) { Places.stepBells(g, 0.05); frames.add(Places.bellFrame(g, s.id)); }
    expect(frames.has(1) || frames.has(3)).toBe(true);
    expect(frames.has(2) || frames.has(4)).toBe(false);
  });
});

describe('刈り入れ・荒らされた畑（§41）', () => {
  test('刈り入れた瞬間に、刈った穂が舞う', () => {
    const g = newGame();
    const n = g.fx.length;
    Residents.harvestFx(g, g.home.x, g.home.y);
    expect(g.fx.slice(n).some((f) => f.kind === 'chips' && f.color === 'straw')).toBe(true);
  });

  test('柵の外の畑が荒らされると足跡の日が残り、できごとは一晩に一行だけ', () => {
    const g = newGame();
    const s = g.home;
    const farms = [0, 1, 2, 3, 4, 5].map((i) => g.addBuilding(s, 'farm', s.x + 600 + i * 50, s.y + 600, 0, true));
    for (const b of farms) { b.progress = 1; b.growth = 1; }
    const before = g.log.length;
    // 荒らされるのは三割の確率なので、何晩か重ねる。
    for (let i = 0; i < 8; i++) Ex.trampleOutsideFarms(g, s, 10);
    expect(farms.some((b) => b.trampledDay === g.clock.day)).toBe(true);
    expect(g.log.length - before).toBeLessThanOrEqual(8);
  });
});
