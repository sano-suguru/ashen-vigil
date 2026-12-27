// 高地と灰の荒野の主の間：立っている物を主の技に当てると、主の方が崩れる（src/world/gen/arena/high.ts と各主の技）。
import { expect, test } from 'vitest';
import { Game } from '../../src/game/game';
import { FOES } from '../../src/game/foes';
import '../../src/game/deep-bosses';
import { HIGHHOLD as H } from '../../src/world/land/highhold';
import type { Foe } from '../../src/game/types';
import type { Prop } from '../../src/world/zone';
import { act, arena, foe, run } from '../helpers/game';

/** 主を、型 v の物の gap だけ手前に置き、主人公をその物の far だけ向こうに立たせて、技を一つ出させる。 */
function use(boss: string, place: string, v: number, move: string, gap: number, far: number, secs: number, phase = 0, wet = false): { g: Game; f: Foe; left: number; before: number; fell: number } {
  const g = new Game({ seed: 5 }); g.enter(place); g.level = 40; g.refresh(); g.foes = []; const f = g.spawnPack(g.zone.packs.findIndex((p) => p.boss === boss)).find((q) => q.boss)!; g.foes = [f];
  const all = (): Prop[] => g.zone.posts.filter((p) => p.variant === v), before = all().length; expect(before, `${boss} の間に ${v} が立っている`).toBeGreaterThan(0);
  // 両側とも立てる向きを探す。
  let set = false; for (const p of all()) for (let k = 0; k < 24 && !set; k++) { const a = k * 0.2618, c = Math.cos(a), s = Math.sin(a), h = { x: p.x + c * far, y: p.y + s * far }, b = { x: p.x - c * gap, y: p.y - s * gap }; if (!g.zone.fits(h.x, h.y, 8) || (gap > 0 && !g.zone.fits(b.x, b.y, 8))) continue; f.x = b.x; f.y = b.y; g.hero.x = h.x; g.hero.y = h.y; f.heading = a; set = true; }
  expect(set, `${boss} の間で ${v} をはさめる`).toBe(true); const hx = g.hero.x, hy = g.hero.y;
  if (wet) g.flags['manor/well2'] = 1;
  f.phase = phase; f.state = 'act'; f.script = FOES[boss].moves.find((m) => m.id === move)!.run(g, f); f.wait = 0; let fell = -1;
  for (let i = 0; i < secs * 60; i++) { g.hero.hp = g.stats.hp; g.hero.x = hx; g.hero.y = hy; g.update(act({}, g)); if ((f.state as string) === 'stagger') { fell = i / 60; break; } }
  return { g, f, left: all().length, before, fell };
}

test.each([
  ['蟲は、床を割って出る所の櫓に吊り石を落とされる', 'quarry', 'quarry', H.DERRICK, 'burrow', 90, 36, 6],
  ['谷の王は、骨の束を殴り割ると膝をつく', 'bones', 'valley', H.BUNDLE, 'fist', 44, 40, 3],
  ['星読みは、近くの立て鏡に光を返される', 'stargazer', 'tower', H.LENS, 'rays', 90, 60, 5],
  ['館の主は、飛び込んだ長机に足を取られる', 'manor', 'manor', H.TABLE, 'pounce', 130, 48, 3],
  ['館の主の鎖に燭台を引かせると、足元に火が走って手が止まる', 'manor', 'manor', H.CANDLES, 'chain', 158, 40, 3],
  ['坑頭は、折った坑木の上の天井に埋まる', 'foreman', 'quarrydeep', H.PROP, 'rhythm', 44, 44, 6],
  ['落ちて来た光は、自分の殻に落ちると光を吸われる', 'fallenstar', 'towerdeep', H.SHARD, 'again', 130, 44, 4],
  ['ドロテは、寝台を焼くと駆け寄って手を止める', 'nurse', 'manordeep', H.BED, 'hush', 60, 50, 3],
  ['胸の番は、太鼓を割ると拍を失う', 'heartward', 'valleydeep', H.DRUM, 'rib', 60, 44, 3],
] as const)('%s', (_name, boss, place, v, move, gap, far, secs) => {
  const r = use(boss, place, v, move, gap, far, secs, boss === 'stargazer' ? 1 : 0); expect(r.fell).toBeGreaterThan(0); expect(r.left).toBeLessThan(r.before);
  // 崩れは技の終わりに取り消されず、反撃できる長さだけ続く。
  for (let i = 0; i < 60; i++) { r.g.hero.hp = r.g.stats.hp; r.g.update(act({}, r.g)); } expect(r.f.state).toBe('stagger');
});

test('黒い石の陰には、回る光が届かない', () => {
  const hurt = (stone: boolean): boolean => {
    const g = new Game({ seed: 5 }); g.enter('towerdeep'); g.level = 40; g.refresh(); g.foes = []; const f = g.spawnPack(g.zone.packs.findIndex((p) => p.boss === 'fallenstar')).find((q) => q.boss)!; g.foes = [f];
    const p = g.zone.posts.find((q) => q.variant === H.SHARD)!; let a = 0; for (; a < 6.28; a += 0.26) if (g.zone.fits(p.x + Math.cos(a) * 44, p.y + Math.sin(a) * 44, 8)) break;
    const h = { x: p.x + Math.cos(a) * 44, y: p.y + Math.sin(a) * 44 }; f.x = p.x - Math.cos(a) * 90; f.y = p.y - Math.sin(a) * 90; g.hero.x = h.x; g.hero.y = h.y; if (!stone) g.zone.fell(p);
    f.state = 'act'; f.script = FOES.fallenstar.moves.find((m) => m.id === 'ray')!.run(g, f); f.wait = 0; let hit = false;
    for (let i = 0; i < 170; i++) { g.hero.hp = g.stats.hp; g.hero.x = h.x; g.hero.y = h.y; f.x = p.x - Math.cos(a) * 90; f.y = p.y - Math.sin(a) * 90; g.tells = g.tells.filter((t) => t.foe === f.id); g.update(act({}, g)); g.patches = []; hit ||= g.hero.hp < g.stats.hp - 1; }
    return hit;
  };
  expect(hurt(false)).toBe(true); expect(hurt(true)).toBe(false);
});

test('消火した敷物へ燭台を引き倒しても火は広がらない。鎖は脚に絡む', () => {
  for (const wet of [false, true]) {
    const { g, fell } = use('manor','manor',H.CANDLES,'chain',158,40,3,0,wet);
    expect(fell).toBeGreaterThan(0.8);
    expect(g.patches.some(p => p.kind === 'fire')).toBe(!wet);
  }
});

test('館の主が一口食べた後でも、死体を奪えば残りを食べられない。犬番がいなければ最初から狙わない', () => {
  for (const take of [false, true]) {
    const g = arena(), f = foe(g, 'manor', 152, 0, { rank: 3, hp: 10000 });
    f.hp = 5200;
    const b = { id: 80, kind: 'dog', x: f.x + 48, y: f.y, t: 2, rank: 0, used: false, heading: 1, dir: 1, scale: 1, tint: 0 };
    g.bodies.push(b);
    const chew = FOES.manor.moves.find(m => m.id === 'feed')!;
    g.flags['won:test/wing'] = 1;
    expect(chew.when!(g, f)).toBe(false);
    delete g.flags['won:test/wing'];
    expect(chew.when!(g, f)).toBe(true);
    f.state = 'act'; f.script = chew.run(g, f); f.wait = 0;
    run(g, 95);
    expect(f.hp).toBe(5290);
    if (take) g.takeCorpse(b);
    run(g, take ? 55 : 107);
    expect(f.hp).toBe(take ? 5290 : 5470);
    expect(f.state === ('stagger' as Foe['state'])).toBe(take);
    expect(g.bodies.includes(b)).toBe(false);
  }
});

test.each(['二枚をかすめる','同じ鏡を照らし続ける','木の櫓に当てる'])('星読みの反射は、一枚の立て鏡だけで光を受けた長さで決まる（%s）', condition => {
  const g=arena(), f=foe(g,'stargazer',-235,0,{rank:3});
  const pair=condition==='二枚をかすめる', lens=condition!=='木の櫓に当てる';
  for (const d of pair ? [-23.8,23.8] : [0]) {
    g.zone.put('highhold',lens?H.LENS:H.DERRICK,f.x+(pair?167:90),f.y+d,0,{r:22,breaks:lens?H.LENS_DOWN:H.DERRICK_DOWN});
  }
  f.phase=1; f.tgt=g.hero; f.state='act'; f.wait=0;
  f.script=FOES.stargazer.moves.find(m=>m.id==='rays')!.run(g,f);
  run(g,170);
  const reflect = !pair && lens;
  expect(g.zone.posts.length).toBe(pair?2:reflect?0:1);
  expect(g.foes.some(p=>p.state==='stagger')).toBe(reflect);
  expect(g.hero.hp).toBe(g.stats.hp);
});
