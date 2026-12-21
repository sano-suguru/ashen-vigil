// 主人公が住民の仕事をする（設計書 §26 E）。手を動かす作業で、技が育つ。
import { describe, expect, test } from 'vitest';
import { Game } from '../../src/game/game';
import * as Hero from '../../src/game/hero';
import * as Work from '../../src/game/work';
import * as Skills from '../../src/game/skills';
import * as Funeral from '../../src/game/funeral';
import * as Residents from '../../src/game/residents';
import * as Miasma from '../../src/game/miasma';
import * as Ex from '../../src/game/expedition';
import * as Body from '../../src/game/body';
import { lightSources, nextLightFrame } from '../../src/game/light';
import { findSpot, findHouseSpot } from '../../src/game/village';
import { noRaids, run, toDay, slayLord, workOff } from '../helpers/game';
import { findTarget, promptText } from '../../src/interact';

function adult(job: Parameters<Game['makeResident']>[3] = 'farmer', birth: 'farmer' | 'knight' = 'farmer'): Game {
  const g = new Game(12345, undefined, { birth });
  noRaids(g);
  toDay(g);
  const r = Hero.heroOf(g)!;
  if (birth !== 'knight') { r.age = 25; r.job = job; Hero.refreshBody(g); }
  return g;
}

/** 集落の近くの、場所の外で、東に立てる岩。 */
function nearRock(g: Game, s: { x: number; y: number }): number {
  const i = g.world.props.findIndex((p) => p.kind === 'rock' && p.amount > 0 && !p.hidden && Math.hypot(p.x - s.x, p.y - s.y) < 1200
    && !g.world.sites.some((o) => Math.hypot(o.x - p.x, o.y - p.y) < o.r + 40) && Residents.canStand(g, p.x + 10, p.y));
  expect(i).toBeGreaterThanOrEqual(0);
  return i;
}

/** 作業を終わるまで進める（動かずに）。 */
function finish(g: Game): void {
  workOff(g);
}

describe('主人公の仕事（§26 E）', () => {
  test('畑の世話で実りが進み、刈り入れると集落の蓄えが増え、「耕す」が育つ', () => {
    const g = adult();
    const r = Hero.heroOf(g)!;
    const s = g.settlement(r.sid)!;
    const farm = g.bOf(s).find((b) => b.type === 'farm' && b.progress >= 1)!;
    farm.growth = 0.2;
    const v = Skills.skill(r, 'farm');
    expect(Work.startFarm(g, farm)).toBeNull();
    finish(g);
    expect(farm.growth!).toBeGreaterThan(0.25);
    farm.growth = 1;
    // 住民の農夫に同じ畑を先に刈り入れられないように、ほかの住民は手を空けておく。
    for (const o of g.rOf(s)) if (o.id !== r.id) { o.job = 'none'; o.task = null; }
    const food = s.stock.food;
    Work.startFarm(g, farm);
    finish(g);
    expect(s.stock.food).toBeGreaterThan(food + 4);
    expect(Skills.skill(r, 'farm')).toBeGreaterThan(v);
    expect(r.firsts).toContain('harvest');
  });

  test('木を伐ると木材を運び、自分の集落に入ると蓄えに納める', () => {
    const g = adult('gatherer');
    const r = Hero.heroOf(g)!;
    const s = g.settlement(r.sid)!;
    // 場所（墓所・町の跡など）の外の、そばに立てる木。
    const i = g.world.props.findIndex((p) => p.kind === 'tree' && p.amount > 0 && !p.hidden && Math.hypot(p.x - s.x, p.y - s.y) < 600
      && !g.world.sites.some((o) => Math.hypot(o.x - p.x, o.y - p.y) < o.r + 40) && Residents.canStand(g, p.x, p.y + 10));
    g.body.x = g.world.props[i].x; g.body.y = g.world.props[i].y + 10;
    expect(Work.startGather(g, i)).toBeNull();
    finish(g);
    expect(g.body.carrying.wood).toBeGreaterThan(0);
    const wood = s.stock.wood;
    g.body.x = s.x; g.body.y = s.y + 30;
    run(g, 0.5);
    expect(s.stock.wood).toBeGreaterThan(wood);
    expect(g.body.carrying.wood ?? 0).toBe(0);
  });

  test('持ちきれない分は置いていき、木は一振り分減る。満ちていれば伐る前の言葉に出て、伐れない', () => {
    const g = adult('gatherer');
    const s = g.settlement(Hero.heroOf(g)!.sid)!;
    const i = g.world.props.findIndex((p) => p.kind === 'tree' && p.amount > 0 && !p.hidden && Math.hypot(p.x - s.x, p.y - s.y) < 600
      && !g.world.sites.some((o) => Math.hypot(o.x - p.x, o.y - p.y) < o.r + 40) && Residents.canStand(g, p.x, p.y + 10));
    const tree = g.world.props[i];
    g.body.x = tree.x; g.body.y = tree.y + 10;
    g.body.carrying = { iron: Ex.carryMax(g) / 2 - 1 };
    const before = tree.amount;
    expect(Work.startGather(g, i)).toBeNull();
    finish(g);
    expect(g.body.carrying.wood).toBe(1);
    expect(tree.amount).toBe(before - 1);
    expect(g.drops.length).toBe(0);
    const t = findTarget(g)!;
    expect(t.kind).toBe('gather');
    expect(promptText(t, g).text).toBe('F：木を伐る（これ以上は持てない）');
    expect(Work.startGather(g, i)).toMatch(/^これ以上は持てない/);
    g.body.carrying = {};
    expect(promptText(t, g).text).toBe('F：木を伐る');
  });

  test('亡骸を担いでいても伐れるので、伐る前の言葉には何も添えない。満ちていれば、摘む・漁る前の言葉にも出る', () => {
    const g = adult('gatherer');
    const s = g.settlement(Hero.heroOf(g)!.sid)!;
    const i = g.world.props.findIndex((p) => p.kind === 'tree' && p.amount > 0 && !p.hidden && Math.hypot(p.x - s.x, p.y - s.y) < 600
      && !g.world.sites.some((o) => Math.hypot(o.x - p.x, o.y - p.y) < o.r + 40) && Residents.canStand(g, p.x, p.y + 10));
    const tree = g.world.props[i];
    g.body.x = tree.x; g.body.y = tree.y + 10;
    g.body.corpse = 1;
    const t = findTarget(g)!;
    expect(t.kind).toBe('gather');
    expect(promptText(t, g).text).toBe('F：木を伐る');
    expect(Work.startGather(g, i)).toBeNull();
    finish(g);
    expect(g.body.carrying.wood).toBeGreaterThan(0);
    g.body.corpse = null;
    g.body.carrying = { iron: Ex.carryMax(g) / 2 };
    expect(promptText({ kind: 'herb', i: 0, x: 0, y: 0 }, g).text).toBe('F：薬草を摘む（これ以上は持てない）');
    expect(promptText({ kind: 'pile', i: 0, x: 0, y: 0 }, g).text).toMatch(/を漁る（これ以上は持てない）$/);
    // 倒れて落とした薬草も、名前で出る。
    g.body.carrying = {};
    expect(promptText({ kind: 'drop', d: { id: 0, x: 0, y: 0, load: { herb: 2 } } }, g).text).toBe('F：落とした薬草を拾う（2）');
  });

  test('木を伐る間は、幹の方を向き、住民と同じ拍子で一振りごとに斧の音と木屑を出す', () => {
    const g = adult('gatherer');
    const s = g.settlement(Hero.heroOf(g)!.sid)!;
    const i = g.world.props.findIndex((p) => p.kind === 'tree' && p.amount > 0 && !p.hidden && Math.hypot(p.x - s.x, p.y - s.y) < 600
      && !g.world.sites.some((o) => Math.hypot(o.x - p.x, o.y - p.y) < o.r + 40) && Residents.canStand(g, p.x + 10, p.y));
    expect(i).toBeGreaterThanOrEqual(0);
    const tree = g.world.props[i];
    g.body.x = tree.x + 10; g.body.y = tree.y; g.body.facing = Math.PI / 2;
    // 同じ木を住民が伐ると、音と木屑が混ざるので、住民はこの木に近づけない。
    const keepOff = () => { for (const o of g.residents) if (o.task?.targetId === i && (o.task.kind === 'chop' || o.task.kind === 'mine')) o.task = null; };
    expect(Work.startGather(g, i)).toBeNull();
    expect(Math.cos(g.body.facing)).toBeLessThan(-0.99); // 西の幹の方へ向き直る
    g.sfx.length = 0;
    const chips = new Set<object>();
    for (let n = 0; n < 30 * 4 && g.body.channel; n++) {
      keepOff();
      g.update(1 / 30, null);
      for (const f of g.fx) if (f.kind === 'chips' && f.x === tree.x && f.y === tree.y) chips.add(f);
    }
    const chops = g.sfx.filter((e) => e.name === 'chop' && e.x === tree.x && e.y === tree.y).length;
    expect(chops).toBeGreaterThanOrEqual(4); // 0.8 秒に一振り
    expect(chops).toBeLessThanOrEqual(6);
    expect(chips.size).toBe(chops);
    expect(g.sfx.some((e) => e.name === 'build')).toBe(false); // 金槌の音の使い回しではない
  });

  test('伐っている間に住民が先に木を伐り尽くしたら、主人公は手を止める', () => {
    const g = adult('gatherer');
    const s = g.settlement(Hero.heroOf(g)!.sid)!;
    const i = g.world.props.findIndex((p) => p.kind === 'tree' && p.amount > 0 && !p.hidden && Math.hypot(p.x - s.x, p.y - s.y) < 600
      && !g.world.sites.some((o) => Math.hypot(o.x - p.x, o.y - p.y) < o.r + 40) && Residents.canStand(g, p.x + 10, p.y));
    expect(i).toBeGreaterThanOrEqual(0);
    const tree = g.world.props[i];
    g.body.x = tree.x + 10; g.body.y = tree.y;
    expect(Work.startGather(g, i)).toBeNull();
    run(g, 1);
    expect(g.body.channel?.kind).toBe('chop');
    tree.amount = 0; tree.kind = 'stump';
    g.sfx.length = 0;
    run(g, 1);
    expect(g.body.channel).toBeNull();
    expect(g.sfx.some((e) => e.name === 'chop' && e.x === tree.x && e.y === tree.y)).toBe(false);
  });

  test('石を割る間は、岩の方を向き、住民と同じ拍子で一振りごとにつるはしの音と石片を出す（金槌の音は鳴らさない）', () => {
    const g = adult('gatherer');
    const s = g.settlement(Hero.heroOf(g)!.sid)!;
    const i = nearRock(g, s);
    const rock = g.world.props[i];
    g.body.x = rock.x + 10; g.body.y = rock.y; g.body.facing = Math.PI / 2;
    const keepOff = () => { for (const o of g.residents) if (o.task?.targetId === i) o.task = null; };
    expect(Work.startGather(g, i)).toBeNull();
    expect(g.body.channel?.kind).toBe('mine');
    expect(Math.cos(g.body.facing)).toBeLessThan(-0.99); // 西の岩の方へ向き直る
    g.sfx.length = 0;
    const chips = new Set<object>();
    for (let n = 0; n < 30 * 12 && g.body.channel; n++) {
      keepOff();
      g.update(1 / 30, null);
      for (const f of g.fx) if (f.kind === 'chips' && f.x === rock.x && f.y === rock.y) chips.add(f);
    }
    expect(g.body.channel).toBeNull();
    expect(g.body.carrying.stone).toBeGreaterThan(0);
    const hits = g.sfx.filter((e) => e.name === 'mine' && e.x === rock.x && e.y === rock.y).length;
    expect(hits).toBeGreaterThanOrEqual(3);
    expect(chips.size).toBe(hits);
    for (const f of g.fx) if (f.kind === 'chips' && f.x === rock.x) expect(f.color).toBe('stone');
    expect(g.sfx.some((e) => e.name === 'build')).toBe(false); // 割り終わりにも鳴らさない
  });

  test('割っている間に住民が先に岩を割り尽くしたら、主人公は手を止める', () => {
    const g = adult('gatherer');
    const s = g.settlement(Hero.heroOf(g)!.sid)!;
    const i = nearRock(g, s);
    const rock = g.world.props[i];
    g.body.x = rock.x + 10; g.body.y = rock.y;
    expect(Work.startGather(g, i)).toBeNull();
    run(g, 1);
    expect(g.body.channel?.kind).toBe('mine');
    rock.amount = 0;
    g.sfx.length = 0;
    run(g, 1);
    expect(g.body.channel).toBeNull();
    expect(g.sfx.some((e) => e.name === 'mine' && e.x === rock.x && e.y === rock.y)).toBe(false);
  });

  test('松明を持って木を伐る間は、松明を足元の脇に立て、灯りはそこから出る。手を止めると手に戻る', () => {
    const g = adult('gatherer');
    const s = g.settlement(Hero.heroOf(g)!.sid)!;
    const i = g.world.props.findIndex((p) => p.kind === 'tree' && p.amount > 0 && !p.hidden && Math.hypot(p.x - s.x, p.y - s.y) < 600
      && !g.world.sites.some((o) => Math.hypot(o.x - p.x, o.y - p.y) < o.r + 40) && Residents.canStand(g, p.x + 10, p.y));
    const tree = g.world.props[i];
    g.body.x = tree.x + 10; g.body.y = tree.y;
    g.body.offhand = 'torch';
    g.weather = 'clear'; // 雨では松明の灯りが縮むので、晴れで比べる
    const heroLight = () => { nextLightFrame(g, true); return lightSources(g).find((o) => o.hero)!; };
    expect(Body.plantedTorch(g.body)).toBeNull();
    expect(Work.startGather(g, i)).toBeNull();
    const pt = Body.plantedTorch(g.body)!;
    expect(pt).not.toBeNull();
    const d = Math.hypot(pt.x - g.body.x, pt.y - g.body.y);
    expect(d).toBeGreaterThan(5);
    expect(d).toBeLessThan(12);
    expect(Math.hypot(pt.x - tree.x, pt.y - tree.y)).toBeGreaterThan(d); // 幹とは反対の側寄り（幹に重ねない）
    const l = heroLight();
    expect(l.x).toBe(pt.x); expect(l.y).toBe(pt.y);
    expect(l.r).toBe(Body.lightRadius(g.body)); // 明るさと、死霊を弱らせる力はそのまま
    expect(l.fire).toBe(true);
    g.body.channel = null;
    expect(Body.plantedTorch(g.body)).toBeNull();
    const back = heroLight();
    expect(back.x).toBe(g.body.x); expect(back.y).toBe(g.body.y);
    // 盾の時は立てる物がない。
    g.body.offhand = 'shield';
    Work.startGather(g, i);
    expect(Body.plantedTorch(g.body)).toBeNull();
  });

  test('仕留めた獲物を捌くと食料になり、「狩る」が育つ', () => {
    const g = adult('hunter');
    const r = Hero.heroOf(g)!;
    const a = g.animals[0];
    a.state = 'down';
    expect(Work.startButcher(g, a.id)).toBeNull();
    finish(g);
    expect(g.body.carrying.food).toBeGreaterThan(0);
    expect(Skills.skill(r, 'hunt')).toBeGreaterThan(0);
    expect(g.animals.includes(a)).toBe(false);
  });

  test('捌き終えて食料を持つのは、小刀が当たった刻み（振り上げた姿のまま、獲物が消えない）', () => {
    const g = adult('hunter');
    const a = g.animals[0];
    a.state = 'down';
    g.body.x = a.x + 8; g.body.y = a.y; // 音が届く所で
    expect(Work.startButcher(g, a.id)).toBeNull();
    const total = g.body.channel!.total;
    let t = 0;
    for (let n = 0; n < 60 * 8 && g.body.channel; n++) {
      g.sfx.length = 0;
      g.update(1 / 60, null);
      t += 1 / 60;
    }
    expect(g.body.channel).toBeNull();
    expect(g.body.carrying.food).toBeGreaterThan(0);
    expect(g.sfx.some((e) => e.name === 'whittle')).toBe(true); // 仕上がった刻みに、小刀の当たる音
    expect(t).toBeGreaterThanOrEqual(total);
    expect(t).toBeLessThan(total + 1.3); // 長さを越えた後の、最初の一振り
  });

  test('長さを越えて最後の一振りを待つ間に手を止めても、仕事は失わずに仕上がる', () => {
    const g = adult('hunter');
    const a = g.animals[0];
    a.state = 'down';
    g.body.x = a.x + 8; g.body.y = a.y;
    expect(Work.startButcher(g, a.id)).toBeNull();
    const c = g.body.channel!;
    for (let n = 0; n < 60 * 8 && g.body.channel && c.t < c.total; n++) g.update(1 / 60, null);
    expect(g.body.channel).toBe(c); // 長さは越えたが、まだ小刀が当たっていない
    Ex.updateChannel(g, 1 / 60, true); // 動いて手を止める
    expect(g.body.channel).toBeNull();
    expect(g.body.carrying.food).toBeGreaterThan(0);
  });

  test('捌いた獲物の、持ちきれない食料は置いていく', () => {
    const g = adult('hunter');
    const a = g.animals[0];
    a.state = 'down';
    // 柵の内でも納まらない食料で袋を埋める（鉄は柵の内で蓄えに納まってしまう）。
    const room = Ex.roomFor(g, 'food'); // 狩り弓と矢も運んでいる。
    g.body.carrying = { food: room - 1 };
    expect(Work.startButcher(g, a.id)).toBeNull();
    finish(g);
    expect(g.body.carrying.food).toBe(room);
    expect(Ex.load(g)).toBe(Ex.carryMax(g));
    expect(g.drops.length).toBe(0);
  });

  test('満ちている時は、拾えない落とし物を狙わない（倉庫・戸口・人を隠さない）', () => {
    const g = adult('gatherer');
    // 倉庫の戸口に立つ（満ちていても、ここで食料を納められる）。
    const st = g.bOf(g.home).find((b) => b.type === 'storehouse' && b.progress >= 1)!;
    g.body.x = st.doorX; g.body.y = st.doorY;
    // 戸口に居合わせた住民は退かせる（話しかける相手が先に狙われる）。
    for (const o of g.residents) if (o.alive && o.id !== g.heroRid && Math.hypot(o.x - st.doorX, o.y - st.doorY) < 80) { o.x = g.home.x + 200; o.y = g.home.y; }
    g.body.carrying = { food: Ex.carryMax(g) };
    const behind = findTarget(g);
    expect(behind?.kind).toBe('building');
    g.drops.push({ id: g.id(), x: g.body.x, y: g.body.y, load: { iron: 3 } });
    expect(findTarget(g)).toEqual(behind);
    g.body.carrying = {};
    expect(findTarget(g)?.kind).toBe('drop');
  });

  test('建てるのを手伝うと建設が進み、壊れた建物も直せる', () => {
    const g = adult('carpenter');
    const r = Hero.heroOf(g)!;
    const s = g.settlement(r.sid)!;
    s.stock.wood += 100; s.stock.stone += 100;
    const spot = findHouseSpot(g, s)!;
    const b = g.addBuilding(s, 'house', spot.x, spot.y, 0, false, undefined, spot.variant);
    expect(Work.startBuild(g, b)).toBeNull();
    finish(g);
    expect(b.progress).toBeGreaterThan(0);
    const w = g.bOf(s).find((o) => o.type === 'house' && o.progress >= 1)!;
    w.hp = 1; w.broken = true;
    for (let i = 0; i < 20 && w.broken; i++) { Work.startBuild(g, w); finish(g); }
    expect(w.broken).toBe(false);
  });

  test('「建てる」が 60 に届くと、一度の手伝いで進む量が 30 の時より増える', () => {
    const step = (lv: number) => {
      const g = adult('carpenter');
      const r = Hero.heroOf(g)!;
      r.skills = { ...r.skills, build: lv };
      const s = g.settlement(r.sid)!;
      s.stock.wood += 100; s.stock.stone += 100;
      const spot = findHouseSpot(g, s)!;
      const b = g.addBuilding(s, 'house', spot.x, spot.y, 0, false, undefined, spot.variant);
      Work.startBuild(g, b);
      finish(g);
      return b.progress;
    };
    expect(step(60)).toBeGreaterThan(step(30));
  });

  test('建てる間は、建物の方を向き、住民と同じ拍子で一振りごとに槌の音を鳴らす（終わりに重ねない）', () => {
    const g = adult('carpenter');
    const s = g.settlement(Hero.heroOf(g)!.sid)!;
    s.stock.wood += 100; s.stock.stone += 100;
    const spot = findHouseSpot(g, s)!;
    const b = g.addBuilding(s, 'house', spot.x, spot.y, 0, false, undefined, spot.variant);
    g.body.x = b.x + 30; g.body.y = b.y;
    g.body.offhand = 'torch';
    expect(Work.startBuild(g, b)).toBeNull();
    expect(Math.cos(g.body.facing)).toBeLessThan(-0.99); // 西の建物の方を向く
    expect(Body.plantedTorch(g.body)).not.toBeNull(); // 槌を振る間も松明は地面に立てる
    g.sfx.length = 0;
    finish(g);
    const hits = g.sfx.filter((e) => e.name === 'hammer' && e.x === b.x && e.y === b.y).length;
    expect(hits).toBeGreaterThanOrEqual(3);
    expect(g.sfx.some((e) => e.name === 'build')).toBe(false);
  });

  test('「鍛える」30 で、鍛冶場で自分で武具を打てる（「鍛える」60 なら鉄が少なくて済む）', () => {
    const g = adult();
    const r = Hero.heroOf(g)!;
    const s = g.settlement(r.sid)!;
    const spot = findSpot(g, s, 'smithy')!;
    const b = g.addBuilding(s, 'smithy', spot.x, spot.y, 0, true);
    Residents.completed(g, b, null);
    s.stock.iron = 20;
    expect(Work.selfForgeBlocker(g, s, 'sword', 1)).toContain('鍛える');
    r.skills = { ...r.skills, smith: 35 };
    expect(Work.startForge(g, s, 'sword', 1)).toBeNull();
    finish(g);
    expect(g.body.gear.sword).toBe(1);
    expect(s.stock.iron).toBe(20 - Ex.forgeIron(s, 'sword', 1));
    r.skills.smith = 65;
    expect(Work.selfIron(g, s, 'armor', 1)).toBeLessThan(Ex.forgeIron(s, 'armor', 1));
  });

  test('「治す」30 で傷を手当てでき、60 なら薬草で感染を治せる', () => {
    const g = adult();
    const r = Hero.heroOf(g)!;
    const s = g.settlement(r.sid)!;
    const o = g.rOf(s).find((x) => x !== r && x.age >= 15)!;
    o.hp = 30;
    expect(Work.tendBlocker(g, o)).toContain('治す');
    r.skills = { ...r.skills, heal: 35 };
    // 手当ては相手のそばで（話しかけられる隔たり）。相手は手当ての間その場にいる。
    const stay = () => { o.task = null; o.x = g.body.x - 10; o.y = g.body.y; };
    stay();
    Work.startTend(g, o);
    run(g, (g.body.channel?.total ?? 0) + 0.3, { each: stay });
    expect(o.hp).toBeGreaterThan(45);
    Funeral.infect(g, o);
    s.stock.herb = 1;
    expect(Work.tendBlocker(g, o)).toContain('60');
    r.skills.heal = 61;
    stay();
    Work.startTend(g, o);
    run(g, (g.body.channel?.total ?? 0) + 0.3, { each: stay });
    expect(o.infectedDay).toBeUndefined();
  });

  test('「弔う」30 で、担いできた亡骸を自分で弔える', () => {
    const g = adult();
    const r = Hero.heroOf(g)!;
    const s = g.settlement(r.sid)!;
    const o = g.rOf(s).find((x) => x !== r && x.age >= 15 && x.job !== 'priest')!;
    Residents.die(g, o, '確かめのため');
    const c = g.corpses.find((x) => x.rid === o.id)!;
    Funeral.shoulder(g, c);
    expect(Work.buryBlocker(g, s)).toContain('弔う');
    r.skills = { ...r.skills, rite: 31 };
    expect(Work.startBury(g, s)).toBeNull();
    finish(g);
    expect(o.rest === 'buried' || o.rest === 'burned').toBe(true);
    expect(Skills.skill(r, 'rite')).toBeGreaterThan(31);
  });

  test('「弔う」60 で、祭壇のない地を清められる', () => {
    const g = adult();
    const r = Hero.heroOf(g)!;
    const site = g.world.sites.find((s) => s.kind === 'graveyard')!;
    slayLord(g, site);
    const m = Miasma.miasma(g, site);
    expect(Work.cleanseBlocker(g, site)).toContain('弔う');
    r.skills = { ...r.skills, rite: 61 };
    expect(Work.startCleanse(g, site)).toBeNull();
    finish(g);
    expect(Miasma.miasma(g, site)).toBeLessThan(m);
  });

  test('「運ぶ」で運べる量と連れていける人数が増える', () => {
    const g = adult();
    const r = Hero.heroOf(g)!;
    r.skills = { ...r.skills, carry: 0 }; // 生まれた時の技の振れ（世界の乱数）によらず、育つ前から見る
    expect(Ex.carryMax(g)).toBe(20);
    r.skills = { ...r.skills, carry: 31 };
    expect(Ex.carryMax(g)).toBe(24);
    r.skills.carry = 61;
    expect(Ex.carryMax(g)).toBe(30);
  });

  test('戦えば「戦う」が育ち、攻撃が強くなる', () => {
    const g = adult('watchman');
    const r = Hero.heroOf(g)!;
    r.skills = { ...r.skills, fight: 0 };
    const weak = Hero.attackMul(g);
    r.skills.fight = 80;
    expect(Hero.attackMul(g)).toBeGreaterThan(weak * 1.3);
    expect(Hero.weaponOf(g).kind).toBe('spear');
    expect(g.body.maxHp).toBe(70);
  });
});

describe('狩りの矢の当たり外れ（§15・§36）', () => {
  test('遠いほど・闇と悪い天気・小さな兎ほど外れ、狩りの腕が育つほど当たる。晴れた昼に並の腕なら約 6 割当たる', () => {
    const g = adult('hunter');
    const r = Hero.heroOf(g)!;
    g.weather = 'clear';
    r.skills = { ...(r.skills ?? {}), hunt: 25 };
    const deer = { x: 0, y: 0, kind: 'deer' };
    const at = (d: number, an = deer) => Residents.huntMiss(g, r, d, an);
    expect(at(30)).toBeLessThan(at(70));
    expect(at(65, { ...deer, kind: 'rabbit' })).toBeGreaterThan(at(65));
    expect(at(65, { ...deer, kind: 'boar' })).toBeLessThan(at(65));
    // 並の腕・晴れた昼・ふだん射る遠さ（60〜70）で、外れは 4 割ほど。
    const mean = [60, 65, 70].reduce((a, d) => a + at(d), 0) / 3;
    expect(mean).toBeGreaterThan(0.33);
    expect(mean).toBeLessThan(0.47);
    const clear = at(65);
    g.weather = 'storm';
    expect(at(65)).toBeGreaterThan(clear);
    g.weather = 'clear';
    r.skills!.hunt = 80;
    expect(at(65)).toBeLessThan(clear);
  });
});
