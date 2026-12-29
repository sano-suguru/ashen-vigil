import { expect, test } from 'vitest';
import { arena, foe, run, wear, learn } from '../helpers/game';
import { heirloom } from '../helpers/heirloom';
import { SOLID, WALLED, WATERY, GATED } from '../../src/world/zone';
import { aftermath } from '../../src/game/weapon-tech';
import { hitFoe } from '../../src/game/combat';

const target = { hp: 1e6, still: true };
const cast = (i: number) => ({ skills: i === 0 ? 1 : 0 });

test('構えを崩した敵への薙ぎ払いは一撃で倍になる。表示・計上と残り体力が合う', () => {
  const d = (stagger: boolean) => {
    const g = arena(), f = foe(g, 'zombie', 21, 0, target);
    if (!stagger) f.state = 'chase';
    const damage = hitFoe(g, f, { type: 'cut', skill: 'sweep', dmg: 52, far: true }, 2048, 2048);
    expect(f.max - f.hp).toBeCloseTo(damage);
    expect(g.tally.dealt).toBeCloseTo(damage);
    expect(g.takeFx().filter(e => e.k === 'hit').map(e => e.n)).toEqual([damage]);
    return damage;
  };
  expect(d(true)).toBeCloseTo(d(false) * 2);
});

test('首切り役人は先に崩した列だけ後ろへ抜く。巻き込んだ後衛へ重ねては斬れない', () => {
  for (const open of [true, false]) {
    const g = heirloom('great', 'headsman');
    for (const dx of [28, 39, 55]) {
      const f = foe(g, 'zombie', dx, 0, { hp: target.hp });
      f.speed = 0; f.delays.recover = 99;
      if (open) { f.state = 'stagger'; f.stateT = 3; }
    }
    const rear = foe(g, 'armor', 155, 1, target), off = foe(g, 'armor', 164, -84, target);
    const back = foe(g, 'zombie', -33, 0, { hp: target.hp });
    back.delays.recover = 99;
    run(g, 44, cast);
    expect(back.hp).toBeLessThan(back.max);
    expect(rear.hp === rear.max).toBe(!open);
    expect(off.hp).toBe(off.max);
    expect(g.takeFx().filter(e => e.k === 'hit' && e.id === rear.id)).toHaveLength(open ? 1 : 0);
  }
});

test.each([SOLID, WALLED])('地走りは壁（%i）の手前で止まり、壁の向こうで再発しない', tile => {
  const g = arena();
  wear(g, 'great'); learn(g, 'wave');
  const wall = g.zone.cellOf(2142, 2048);
  g.zone.nav[wall] = tile;
  const near = foe(g, 'zombie', 44, 0, target), beyond = foe(g, 'zombie', 151, 0, target);
  run(g, 51, cast);
  expect(near.hp).toBeLessThan(near.max);
  expect(beyond.hp).toBe(beyond.max);
  expect(g.takeFx().filter(e => e.art === 'wave').every(e => e.x < 2142)).toBe(true);
});

test('大地裂きで一度掘ると油が残り、畝を切り直すとそこから火が走る。近距離で三倍にはならない', () => {
  const g = heirloom('great', 'furrow');
  const f = foe(g, 'zombie', 32, 0, target);
  run(g, 49, cast);
  expect(g.patches.every(p => p.kind === 'oil')).toBe(true);
  expect(g.patches.filter(p => p.x >= g.hero.x + 150)).toHaveLength(3);
  expect(g.takeFx().filter(e => e.k === 'hit' && e.id === f.id)).toHaveLength(1);
  run(g, 72, cast);
  expect(g.takeFx().some(e => e.k === 'flint')).toBe(true);
  expect(g.patches.filter(p => p.kind === 'fire' && p.x >= g.hero.x + 150)).toHaveLength(3);
  run(g, 440);
  expect(g.patches).toHaveLength(0);
});

test.each(['harrow', 'keel', 'kiln', 'shrinebearer'])('陥没は地上の敵を底へ運ぶ。飛行中の敵、巨体（%s）、壁の裏には引力が届かない', kind => {
  const g = heirloom('great', 'abyss');
  run(g, 23, cast);
  const p = g.relics.earth.pit!, dx = p.x - g.hero.x, dy = p.y - g.hero.y;
  const onFoot = foe(g, 'zombie', dx + 84, dy, target);
  const flying = foe(g, 'wraith', dx, dy + 25, target);
  const large = foe(g, kind, dx - 86, dy, target);
  const hidden = foe(g, 'zombie', dx, dy - 72, target);
  g.zone.nav[g.zone.cellOf(p.x, p.y - 31)] = SOLID;
  const start = [flying.y, large.x, hidden.y];
  run(g, 86);
  expect(onFoot.x - p.x).toBeLessThan(51);
  expect([flying.y, large.x, hidden.y]).toEqual(start);
  run(g, 34);
  expect(g.relics.earth.pit).toBeNull();
  expect(onFoot.hp).toBeLessThan(onFoot.max);
  expect([flying, large, hidden].every(f => f.hp === f.max)).toBe(true);
  expect(g.takeFx().filter(e => e.k === 'pitfall')).toHaveLength(1);
});

test.each([false, true])('油の畝と、酒蔵から漏れた油を両方燃やす。設置順（罠が先 %s）で火傷は消えない', first => {
  const g = arena(), x = g.hero.x, y = g.hero.y;
  const pour = (hazard: boolean) => {
    const p = g.patch('oil', x, y, 31, 6, { type: 'fire', dmg: 0, oil: 4, far: true, skill: hazard ? undefined : 'wave', hazard }, 0.5);
    if (!hazard) p.furrow = 0;
  };
  pour(first); pour(!first);
  expect(g.patches).toHaveLength(2);
  g.igniteAt(x, y, 10);
  expect(g.patches.filter(p => p.kind === 'fire' && p.hit.hazard)).toHaveLength(1);
  expect(g.patches.filter(p => p.kind === 'fire' && p.furrow === 0 && p.hit.skill === 'oil')).toHaveLength(1);
  expect(g.takeFx().filter(e => e.k === 'blast')).toHaveLength(1);
  run(g, 13);
  expect(g.hero.hp).toBeLessThan(g.stats.hp);
});

test('隣り合う油でも石壁をまたいでは燃え移らない', () => {
  const g = arena(), x = g.hero.x, y = g.hero.y;
  const q = g.patch('oil', x + 56, y, 34, 5, { type: 'fire', dmg: 0, oil: 4 }, 0.5);
  g.zone.nav[g.zone.cellOf(x + 27, y)] = SOLID;
  g.igniteAt(x, y, 48);
  expect(q.kind).toBe('oil');
});

test('援軍なき角笛で前を横切る二人。盾を失うのは両翼から挟まれた時だけ', () => {
  for (const blocked of ['none', 'left', 'front']) for (const reverse of [1, -1]) {
    const g = heirloom('great', 'hoarse'), { x, y } = g.hero;
    const f = foe(g, 'deadknight', 85 * reverse, 0, target), behind = foe(g, 'zombie', -67 * reverse, 0, target);
    f.state = 'chase'; f.guard = 0.8; f.delays.recover = 20; f.heading = reverse === 1 ? Math.PI : 0;
    for (let i = -240; i <= 240; i += 4) {
      if (blocked === 'left') g.zone.nav[g.zone.cellOf(x + i, y - 35)] = SOLID;
      if (blocked === 'front') g.zone.nav[g.zone.cellOf(x + 56 * reverse, y + i)] = WALLED;
    }
    run(g, 21, i => ({ ...cast(i), ax: x + 230 * reverse, ay: y }));
    expect(g.relics.horn.ranks).toHaveLength(blocked === 'left' ? 1 : 2);
    expect(f.cds.shatter > 0).toBe(false);
    // 雄叫びそのものの一撃はこの時点で済んでいる。
    g.takeFx();
    run(g, 39);
    const hits = g.takeFx().filter(e => e.k === 'hit');
    expect(hits.some(e => e.id === behind.id)).toBe(false);
    expect(hits.filter(e => e.id === f.id)).toHaveLength(blocked === 'none' ? 2 : blocked === 'left' ? 1 : 0);
    expect(f.cds.shatter > 0).toBe(blocked === 'none');
    expect(g.relics.horn.ranks).toHaveLength(0);
    run(g, 184);
    expect(f.cds.shatter > 0).toBe(false);
  }
});

test('岩盤砕きの二筋が重なる足元でも初撃は一度。その後、両岸の敵は亀裂の中へ滑る', () => {
  for (const side of [-1, 1]) {
    const g = heirloom('great', 'thirdswing'), { x, y } = g.hero;
    const near = foe(g, 'zombie', 28, 0, target);
    const bank = foe(g, 'zombie', 113, side * 26, target);
    const out = foe(g, 'zombie', 130, side * 95, target);
    run(g, 39, cast);
    const early = g.takeFx();
    expect(early.filter(e => e.k === 'hit' && e.id === near.id)).toHaveLength(1);
    expect(early.filter(e => e.art === 'riftLip')).toHaveLength(14);
    expect(bank.hp).toBeLessThan(bank.max);
    const cut = bank.hp;
    run(g, 56);
    expect(bank.hp).toBeLessThan(cut);
    expect(Math.abs(bank.y - y)).toBeLessThan(6);
    expect(bank.x - x).toBeGreaterThan(104);
    expect(out.hp).toBe(out.max);
    const late = g.takeFx();
    expect(late.filter(e => e.k === 'hit' && e.id === near.id)).toHaveLength(1);
    expect(late.filter(e => e.art === 'subsidence')).toHaveLength(7);
  }
});

test.each([SOLID, WALLED])('地走りと細工の地割れ、岩盤砕きの崩落は柵や壁（%i）で止まる', tile => {
  for (const art of ['wave', 'rift', 'thirdswing']) {
    const g = art === 'thirdswing' ? heirloom('great', 'thirdswing') : arena();
    if (art !== 'thirdswing') {
      wear(g, 'great', 'weapon', { virtues: art === 'rift' ? ['rift'] : [] });
      learn(g, 'wave');
    }
    // 両手武器の三打目は41踏み込んでから34先に最初の一枚が立つ。
    const { x, y } = g.hero, wall = art === 'rift' ? 80 : 56;
    for (let dy = -160; dy <= 160; dy += 4) g.zone.nav[g.zone.cellOf(x + wall, y + dy)] = tile;
    const rear = foe(g, 'zombie', wall + 36, 0, target), far = foe(g, 'zombie', 172, -25, target);
    if (art === 'rift') {
      g.hero.combo = 2; g.hero.comboT = 0.5;
      run(g, 75, i => ({ attack: i === 0 }));
    } else run(g, 75, cast);
    const all = g.takeFx();
    const fx = all.filter(e => e.art === (art === 'rift' ? 'hewn' : art === 'thirdswing' ? 'subsidence' : 'wave'));
    expect(fx.length, art).toBeGreaterThan(0);
    expect(fx.every(e => e.x < x + wall)).toBe(true);
    // WALLED は本拠の柵。三打目の斧の先が届くが、後発の地割れは越せない。
    const direct = art === 'rift' && tile === WALLED;
    const hits = all.filter(e => e.k === 'hit' && e.id === rear.id);
    expect(hits, art).toHaveLength(direct ? 1 : 0);
    if (direct) {
      expect(all.indexOf(hits[0])).toBeLessThan(all.indexOf(fx[0]));
      expect(rear.hp).toBeCloseTo(rear.max - hits[0].n!);
    } else expect(rear.hp).toBe(rear.max);
    expect(far.hp).toBe(far.max);
  }
});

test.each([SOLID, WALLED])('初めの地割れの位置が壁（%i）より奥なら、その手前にも後にも走らない', tile => {
  const g = arena();
  wear(g, 'great', 'weapon', { virtues: ['rift'] });
  const { x, y } = g.hero;
  for (let dy = -180; dy <= 180; dy += 4) g.zone.nav[g.zone.cellOf(x + 56, y + dy)] = tile;
  const beyond = foe(g, 'zombie', 121, 0, target);
  g.hero.combo = 2; g.hero.comboT = 0.5;
  run(g, 75, i => ({ attack: i === 0 }));
  const fx = g.takeFx();
  expect(fx.some(e => e.k === 'swing' && e.n === 2)).toBe(true);
  expect(fx.some(e => e.art === 'hewn')).toBe(false);
  expect(beyond.hp).toBe(beyond.max);
});

test('要石の鎧の杭は大地裂きの畝に続き、岩盤砕きのときは陥没を待ち受ける', () => {
  for (const blade of ['furrow', 'thirdswing']) for (const lit of [false, true]) {
    const g = heirloom('great', blade, 'keystone');
    if (lit) { g.gear.weapon!.virtues = ['flame']; g.refresh(); }
    const { x, y } = g.hero;
    const foot = foe(g, 'zombie', 206, 45, target), inside = foe(g, 'zombie', 152, 24, target);
    run(g, 69, i => ({ skills: +!i, ax: x+246, ay: y }));
    const row = g.relics.walls[0];
    expect(row.kind).toBe('piles');
    expect(row.x - x).toBeCloseTo(206);
    expect(foot.root).toBeGreaterThan(0);
    if (blade === 'furrow') {
      const furrows = g.patches.filter(p => p.furrow !== undefined);
      expect(furrows.some(p => p.y < y - 28)).toBe(true);
      expect(furrows.some(p => p.y > y + 28)).toBe(true);
      expect(furrows.some(p => Math.abs(p.y-y) < 1)).toBe(true);
      expect(furrows.every(p => p.kind === (lit ? 'fire' : 'oil'))).toBe(true);
    } else {
      expect(Math.abs(inside.y-y)).toBeLessThan(7);
      expect(g.takeFx().filter(e => e.art === 'subsidence')).toHaveLength(7);
    }
  }
});

test('炎の軌跡は次に振るった側から戻る。木柵や深い水の向こうの油や敵に火を移さず、開いた門を通る', () => {
  for (const block of [SOLID,WALLED,WATERY,GATED]) {
    const g = arena(), { x, y } = g.hero;
    wear(g,'great','weapon',{ virtues:['trail'] });
    const f = foe(g,'rat',55,0,target);
    g.zone.nav[g.zone.cellOf(x+64,y)] = block;
    aftermath(g,0,0,120);
    expect(g.patches).toHaveLength(0);
    const oil = g.patch('oil',x+48,y,22,5,{type:'fire',dmg:0,oil:4},0.5);
    run(g,5);
    g.hero.x += 125;
    aftermath(g,1,0,120);
    const front = g.patches.filter(p => p !== oil);
    expect(front[0].x).toBe(x+125);
    expect(front.every(p => p.x>x+64)).toBe(block!==GATED);
    expect(oil.kind).toBe(block===GATED ? 'fire' : 'oil');
    run(g,14);
    expect(f.hp < f.max).toBe(block===GATED);
  }
});

test('離れて振り直しても炎が途切れず、重なる所でも二重に焼かず、持ち替えや時間切れで次の起点になる', () => {
  for (const mode of ['long','swap','late']) {
    const g = arena(), { x } = g.hero;
    const axe = wear(g,'great','weapon',{virtues:['trail']});
    const row = [25,75,125,175,225,275,325].map(d=>foe(g,'rat',d,12,target));
    aftermath(g,0,0,170);
    run(g,mode==='late' ? 124 : 2);
    if (mode==='swap') {
      const next = {...axe,id:8};
      g.items.push(next); g.equip(next); g.equip(axe);
    }
    g.hero.x += 348;
    aftermath(g,1,0,170);
    expect(g.works.coalX).toBe(x+348);
    const hits = row.map(()=>0);
    g.probe = (f,hit) => { if (hit?.type==='fire') hits[row.indexOf(f)]++; };
    run(g,11);
    expect(hits).toEqual(row.map(()=>mode==='long' ? 1 : 0));
  }
});
