import { expect, test } from 'vitest';
import { Game } from '../../src/game/game';
import { canSave, loadGame, saveGame } from '../../src/game/save';
import { circle, hurtHero, strike } from '../../src/game/combat';
import { spotLook, spotShown, useSpot } from '../../src/game/spots';
import { mechOf } from '../../src/game/mechanisms';
import { angle, dist, forward, flag, mark, spot } from '../../src/game/paths/wayside';
import { foe, run } from '../helpers/game';

function enter(id: string, seed = 42) {
  const g = new Game({ seed });
  g.enter(id); g.hero.ghost = 0; g.time = 120;
  // 一撃で倒れないようにし、敵と時間は通常通り動かす。
  g.hero.ward = 100000; g.hero.wardT = 600;
  return g;
}
function here(g: Game, id: string) {
  const p = mark(g, id);
  g.hero.x = p.x; g.hero.y = p.y;
  return p;
}
function tap(g: Game, id: string) {
  const p = spot(g, id);
  expect(p, id).toBeTruthy();
  expect(spotShown(g, p), id).toBe(true);
  g.hero.x = p.x; g.hero.y = p.y; useSpot(g, p);
}
const look = (g: Game, id: string) => spotLook(g, spot(g, id));
function hit(g: Game, p: { x: number; y: number }, type: 'fire' | 'blunt' | 'cut' = 'cut') {
  strike(g, circle(p.x, p.y, 13), { type, dmg: 1 });
}
test('縄蔵で線に触れると足が止まる。切ると重しの下だけ危ない', () => {
  const g = enter('gallowsdeep'), p = spot(g, 'loom2'), q = mark(g, 'post2');
  g.foes = [];
  const a = forward(p, angle(p, q), dist(p, q) / 2);
  g.hero.x = a.x; g.hero.y = a.y;
  run(g, 1); expect(g.hero.statuses.root).toBeGreaterThan(0);
  expect(g.tells.some(t => t.omen === 'noose')).toBe(true);
  hit(g, a); expect(flag(g, 'loom2')).toBe(1);
  expect(g.tells.some(t => t.omen === 'shadow' && dist(t, q) < 1)).toBe(true);
  const trapped = foe(g, 'zombie', q.x + 48 - a.x, q.y - a.y, { hp: 5000, still: true });
  const untouched = g.hero.ward;
  expect(g.hero.statuses.root).toBe(0);
  run(g, 35); expect(trapped.hp).toBe(5000);
  const load = (k: Game) => k.zone.props.find(p => p.tag === 'load2')!;
  expect(load(g).low).toBeFalsy(); expect(g.tells.some(t => t.omen === 'noose')).toBe(false);
  run(g, 8); expect(trapped.hp).toBeLessThan(5000);
  run(g, 147); expect(g.hero.statuses.root).toBe(0); expect(g.hero.ward).toBe(untouched);
  for (const k of [g, loadGame(saveGame(g))!]) {
    expect(load(k).low).toBe(true); expect(load(k).hidden).toBe(false);
    expect(look(k, 'loom2')).toBeTruthy(); expect(look(k, 'loom2')).not.toEqual(p.look);
  }
});

test('剣塚は抜け穴で往復できる。巣の宝を取って初めて鼠が湧く', () => {
  const g = enter('swordsdeep'); tap(g, 'slit'); run(g, 43);
  expect(dist(g.hero, mark(g, 'c'))).toBeLessThan(130);
  const box = g.zone.spots.find(s => s.kind === 'chest' && dist(s, g.hero) < 262)!;
  expect(flag(g, 'stirred:theft')).toBe(0); useSpot(g, box); run(g, 1);
  expect(g.foes.filter(f => f.kind === 'rat' && f.pose === 'emerge')).toHaveLength(8);
  g.foes = []; tap(g, 'crawl'); run(g, 49); expect(dist(g.hero, mark(g, 'a'))).toBeLessThan(160);
});

test('橋脚が順に撓む。石工の賃金を送り届けると次の荷は来ない', () => {
  const g = enter('bridgedeep'); g.foes = [];
  here(g, 'c'); run(g, 68);
  const shadows = g.tells.filter(t => t.omen === 'shadow');
  expect(shadows.length).toBeGreaterThanOrEqual(2);
  expect(Math.abs(shadows[1].x - shadows[0].x)).toBeCloseTo(193);
  tap(g, 'wage'); here(g, 'c'); run(g, 450);
  expect(look(g, 'wage')).toBeTruthy(); expect(look(g, 'wage')).not.toEqual(spot(g, 'wage').look);
  expect(g.tells).toHaveLength(0);
});

test('火皿から両端まで延焼する。火の武器なら途中から点火でき、油は一度ずつしか燃えない', () => {
  for (const weapon of [false, true]) {
    const g = enter('chapeldeep'); g.foes = []; const p = mark(g, 'oil3');
    hit(g, p); expect(flag(g, 'ash3')).toBe(0);
    if (weapon) { hit(g, p, 'fire'); expect(flag(g, 'ash3')).toBe(1); }
    else tap(g, 'spark');
    here(g, 'oil5'); const ward = g.hero.ward; run(g, 360);
    for (let i = 0; i < 11; i++) expect(flag(g, 'ash' + i), '油' + i).toBe(1);
    expect(g.hero.ward).toBeLessThan(ward);
    run(g, 245); hit(g, p, 'fire'); expect(g.patches).toHaveLength(0); expect(g.tells).toHaveLength(0);
    for (const k of [g, loadGame(saveGame(g))!]) {
      const pan = spot(k, 'spark');
      expect(spotShown(k, pan)).toBe(false); expect(look(k, 'spark')).toEqual(pan.after);
      expect(k.zone.lights.find(l => dist(l, pan) < 3)?.k).toBe(0);
    }
  }
});

test('巨人の胸は二拍と長い休みを刻む。間を置かず二度入ると傷を負う', () => {
  const g = enter('valleydeep'); g.foes = []; here(g, 'breast');
  const ward = g.hero.ward; run(g, 63); const next = g.hero.ward;
  expect(next).toBeLessThan(ward);
  here(g, 'breast'); run(g, 90); const last = g.hero.ward;
  expect(last).toBeLessThan(next); run(g, 180); expect(g.hero.ward).toBe(last);
  expect(g.tells.length).toBe(0); run(g, 29);
  expect(g.tells.filter(t => t.omen === 'bone')).toHaveLength(2);
});

test('水の要らない牢を見抜くと、囚人が加勢してくれる', () => {
  const g = enter('fortdeep'), n = g.foes.length;
  tap(g, 'cell0'); expect(g.foes.length).toBeGreaterThan(n); expect(g.allies).toHaveLength(0);
  tap(g, 'cell2'); expect(g.allies).toHaveLength(2);
  expect(g.zone.spots.some(s => s.when === 'prison' && spotShown(g, s))).toBe(true);
  g.enter('home'); g.enter('fortdeep');
  expect(spotShown(g, spot(g, 'cell2'))).toBe(false); expect(g.allies).toHaveLength(0);
});

test('夜番の房を番号で決め打ちできない。選んだ格子だけが開き、他の二つは閉じている', () => {
  const positions = new Set<string>();
  for (const seed of [42, 1, 2, 17, 9377, 123456]) {
    const g = enter('fortdeep', seed), ids = ['cell0', 'cell1', 'cell2'];
    const order = ids.map(id => spot(g, id)).sort((a, b) => a.x - b.x);
    expect(order.map(p => p.label)).toEqual(['一番牢を開ける', '二番牢を開ける', '三番牢を開ける']);
    positions.add(spot(g, 'cell2').label);
    const old = ids.map(id => look(g, id));
    expect(new Set(old.map(v => v?.[1])).size).toBe(3);
    const id = ids[seed % 3];
    tap(g, id);
    for (const [i, key] of ids.entries()) {
      expect(look(g, key)).toBeTruthy();
      if (id !== key) expect(look(g, key)).toEqual(old[i]);
      else expect(look(g, key)).not.toEqual(old[i]);
    }
    if (id === 'cell2') expect(g.allies).toHaveLength(2);
    else {
      const pack = g.foes.filter(f => g.zone.packs[f.pack - 1]?.wake === id);
      expect(pack.length).toBeGreaterThan(2);
      expect(pack.every(f => g.zone.passes(f.x, f.y, 3))).toBe(true);
    }
  }
  expect(positions.size).toBe(3);
});

test('聖歌隊席は静かに通り抜けられる。攻撃には席を横切る一度の反響が返る', () => {
  const g = enter('abbeydeep');
  const c = here(g, 'c'); run(g, 284); expect(flag(g, 'stirred:chord')).toBe(0);
  expect(g.tells).toHaveLength(0); hit(g, c); hit(g, c);
  expect(g.tells.filter(t => t.shape === 'line' && t.omen === 'water')).toHaveLength(1);
  expect(flag(g, 'stirred:chord')).toBe(1);
});

test('渡し舟は一度同じ岸に戻る。乗客に水死者は寄らず、飛び込むと起きる', () => {
  const g = enter('inndeep'); tap(g, 'pass'); run(g, 128);
  expect(g.movingProps.length).toBe(1); expect(dist(g.hero, mark(g, 'c'))).toBeLessThan(172);
  expect(g.zone.wade(g.hero.x, g.hero.y)).toBeGreaterThan(0.7);
  expect(g.hero.wet).toBe(0); expect(g.hero.z).toBeGreaterThan(0);
  run(g, 245); expect(flag(g, 'returned')).toBe(1);
  expect(dist(g.hero, mark(g, 'a'))).toBeLessThan(151); expect(dist(g.hero, spot(g, 'pass'))).toBeLessThan(30); tap(g, 'pass'); run(g, 387);
  expect(flag(g, 'crossed')).toBe(1); expect(dist(g.hero, mark(g, 'y'))).toBeLessThan(80);
  expect(flag(g, 'stirred:wade')).toBe(0);
  here(g, 'c'); run(g, 1); expect(flag(g, 'stirred:wade')).toBe(1);
});
test('舟の上で倒れても荷は乗った岸に残る。保存して戻っても、拾う操作が乗船に取られない', () => {
  for (const dock of ['pass', 'back', 'pier', 'lock']) {
    const zone = dock === 'pier' || dock === 'lock' ? 'marsh' : 'inndeep';
    const g = enter(zone); g.foes = [];
    g.bag.iron = 9; g.xp = 9;
    const p = spot(g, dock);
    tap(g, dock); run(g, 105);
    expect(g.mechState.aboard).toBeGreaterThan(0);
    expect(dist(g.hero, p)).toBeGreaterThan(240);
    g.hero.ward = g.hero.wardT = g.hero.ghost = 0;
    hurtHero(g, 9900, 'blunt', g.hero.x + 12, g.hero.y);
    expect(g.lost?.dock).toBe(true);
    expect(g.lost?.mats.iron).toBe(9);
    expect(dist(g.lost!, p)).toBeLessThan(1);
    run(g, 220);
    expect(g.zone.id).toBe('home'); expect(canSave(g)).toBe(true);
    const q = loadGame(JSON.parse(JSON.stringify(saveGame(g))))!;
    q.enter(zone); q.foes = [];
    expect(q.gear.weapon).toEqual(g.gear.weapon); expect(q.xp).toBe(9);
    expect(q.zone.pass(p.x, p.y)).toBe(true);
    q.hero.x = p.x; q.hero.y = p.y; run(q, 3);
    expect(q.near?.drop?.key).toBe('lost');
    run(q, 1, { use: true }); run(q, 1);
    expect(q.lost).toBeNull(); expect(q.bag.iron).toBe(9);
    expect(q.mechState.aboard).toBeFalsy();
    expect(q.near?.spot?.id).toBe(dock);
    run(q, 1, { use: true }); expect(q.mechState.aboard).toBeGreaterThan(0);
  }
});

test('水門の押し波の合間を縫えば初期装備で遡れる。係留杭の脇は流れが弱い', () => {
  const g = enter('inndeep'), h = g.hero, c = here(g, 'c'), my = Math.sign(mark(g, 'y').y - c.y);
  g.flags['inndeep/stirred:wade'] = 1;
  g.foes = [];
  const swim = (x: number) => {
    g.tick = 0; h.y = c.y; h.x = c.x + x;
    run(g, 324, { my });
    return my * (h.y - c.y);
  };
  const centre = swim(0);
  expect(centre).toBeGreaterThan(73);
  expect(swim(82)).toBeGreaterThan(centre + 73);
});

test('殻の鈴は種で場所が変わる。耳を当てれば割らずに判る', () => {
  const ids = new Set<number>();
  for (const seed of [1, 2, 3, 11, 42, 89, 231]) {
    const g = enter('treedeep', seed), n = g.foes.length;
    let bell = -1;
    for (const i of [0, 1, 2]) {
      tap(g, 'shell' + i);
      if (g.takeFx().some(e => e.k === 'bell')) bell = i;
    }
    expect(bell).not.toBe(-1); ids.add(bell);
    expect(g.foes).toHaveLength(n); hit(g, mark(g, 'brood' + bell));
    expect(flag(g, 'sheep')).toBe(1); expect(g.foes).toHaveLength(n);
    expect(look(g, 'shell' + bell)).toBeTruthy();
    expect(look(g, 'shell' + bell)).not.toEqual(spot(g, 'shell' + bell).look);
    hit(g, mark(g, 'brood' + (bell + 1) % 3));
    expect(g.foes.length).toBeGreaterThan(n);
  }
  expect(ids).toEqual(new Set([0, 1, 2]));
});

test('坑口は石を砕く攻撃か鶴嘴で広げる。小さな攻撃の連打では崩れない', () => {
  const g = enter('quarrydeep'), p = spot(g, 'mine');
  hit(g, p); expect(g.mechState.digs).toBeUndefined();
  hit(g, p, 'blunt'); hit(g, p, 'blunt'); expect(g.mechState.digs).toBe(1);
  run(g, 89); tap(g, 'mine'); expect(flag(g, 'stirred:crack')).toBe(1);
  expect(g.tells.some(t => t.shape === 'ring')).toBe(true);
  run(g, 89); tap(g, 'mine'); expect(flag(g, 'vein')).toBe(1);
  expect(g.tells.filter(t => t.omen === 'shadow')).toHaveLength(3);
  const coffer = spot(g, 'inrock');
  expect(dist(coffer, p)).toBeLessThan(42);
  expect(spotShown(g, coffer)).toBe(false);
  g.foes = []; run(g, 98);
  expect(spotShown(g, coffer)).toBe(false);
  expect(look(g, 'mine')).toBeTruthy();
  const cleft = look(g, 'mine');
  g.summon('decoy', p.x - 20, p.y, 4, { dmg: 1, type: 'cut' }, 1e6);
  const f = foe(g, 'zombie', 15, 0, { still: true, hp: 1e6 });
  g.takeFx(); run(g, 5);
  const fx = g.takeFx();
  expect(fx.filter(q => q.k === 'ward')).toHaveLength(1);
  expect(fx.filter(q => q.k === 'allyhit')).toHaveLength(1);
  expect(fx.filter(q => q.k === 'hit' && q.id === f.id)).toHaveLength(1);
  expect(spotShown(g, coffer)).toBe(true);
  expect(look(g, 'mine')).toBeTruthy(); expect(look(g, 'mine')).not.toEqual(cleft);
  tap(g, 'inrock');
  g.enter('home'); g.enter('quarrydeep');
  expect(spotShown(g, spot(g, 'inrock'))).toBe(false);
});

test('割れ目は掘るごとに広がる。離れている間に落盤が済んでも坑口の先の櫃は残る', () => {
  let g = enter('quarrydeep');
  const views = new Set([look(g, 'mine')?.[1]]);
  for (let i = 1; i <= 3; i++) {
    tap(g, 'mine');
    expect(canSave(g)).toBe(true);
    g = loadGame(JSON.parse(JSON.stringify(saveGame(g))))!;
    expect(g.mechState.digs).toBe(i);
    expect(spotShown(g, spot(g, 'inrock'))).toBe(i === 3);
    expect(spotShown(g, spot(g, 'mine'))).toBe(i < 3);
    expect(look(g, 'mine')).toBeTruthy();
    views.add(look(g, 'mine')?.[1]);
  }
  expect(views.size).toBe(4);
});

test('星に近づくと両軍の矢が同じ角度で曲がる。耳栓で声だけは防げる', () => {
  const g = enter('towerdeep'); tap(g, 'cover'); const p = here(g, 'mass');
  expect(look(g, 'cover')).toBeTruthy(); expect(look(g, 'cover')).not.toEqual(spot(g, 'cover').look);
  const shots = (['hero', 'foe'] as const).map(team => g.shoot({
    team, x: p.x + 229, y: p.y, z: 5, vx: 0, vy: 229, r: 3, hit: { type: 'pierce', dmg: 8 },
    life: 1.4, pierce: 1, chain: 0, ret: false, look: 'arrow', home: 0,
  }));
  mechOf('towerdeep')!.tick!(g, 1 / 60);
  expect(flag(g, 'stirred:callstar')).toBe(0);
  expect(shots[0].vx).toBeLessThan(-12); expect(shots[1].vx).toBeCloseTo(shots[0].vx);
  for (const q of shots) expect(Math.hypot(q.vx, q.vy)).toBeCloseTo(229);
  const k = enter('towerdeep'); here(k, 'mass'); run(k, 3);
  expect(flag(k, 'stirred:callstar')).toBe(1);
});

test('木馬は主人公に見られている間止まり、目を離すと近づく。寝台まで誘導できる', () => {
  const g = enter('manordeep'), p = g.movingProps[0];
  const end = here(g, 'stable'), tick = mechOf('manordeep')!.tick!, before = dist(end, p);
  g.hero.aim = angle(end, p);
  for (let i = 0; i < 120; i++) tick(g, 1 / 60);
  expect(dist(end, p)).toBe(before);
  g.hero.aim += Math.PI;
  for (let i = 0; i < 420; i++) tick(g, 1 / 60);
  expect(dist(end, p)).toBeLessThan(74); expect(flag(g, 'bed')).toBe(1);
  expect(flag(g, 'stirred:noise')).toBe(0);
});

test('札の選択は階下の兵と影に続く。主が現れている間は追加の写しが生まれない', () => {
  for (const path of ['draw', 'protest']) {
    const g = enter('cryptmid'); tap(g, path); g.enter('cryptdeep'); g.hero.ghost = 0;
    const c = here(g, 'c'); expect(!!flag(g, 'stirred:warrant')).toBe(path === 'protest');
    tap(g, 'print'); expect(flag(g, 'record')).toBe(1);
    expect(look(g, 'print')).toBeTruthy(); expect(look(g, 'print')).not.toEqual(spot(g, 'print').look);
    expect(look(loadGame(saveGame(g))!, 'print')).toEqual(look(g, 'print'));
    run(g, 3, { attack: true, ax: c.x + 67, ay: c.y });
    expect(g.tells.some(t => t.omen === 'shadow')).toBe(true);
    g.tells = []; g.boss = g.foes.find(f => !!f.boss)!; g.mechState.mirror = 0;
    mechOf('cryptdeep')!.tick!(g, 1 / 60);
    expect(g.tells).toHaveLength(0);
  }
});

test('剣塚の櫃は置き場所が変わっても、巣の一つだけが鼠を呼ぶ', () => {
  const g = enter('swordsdeep', 104), nest = spot(g, 'nest');
  expect(nest.kind).toBe('chest');
  expect(nest.data).toBe('3');
  for (const box of g.zone.spots.filter(s => s.kind === 'chest' && s !== nest)) {
    useSpot(g, box);
    run(g, 2);
    expect(flag(g, 'stirred:theft')).toBe(0);
  }
  // 巣の櫃を別の物入れの真横へ移す。中心からの距離ではどの櫃を開けたかは分からない。
  const side = g.zone.mark('y');
  const p = g.zone.near(side.x, side.y, 14);
  nest.x = p.x; nest.y = p.y;
  expect(dist(nest, mark(g, 'c'))).toBeGreaterThan(321);
  tap(g, 'nest'); run(g, 2);
  expect(flag(g, 'stirred:theft')).toBe(1);
});
