// 第6段階で足した職業（設計書 §26 G）：墓守・薬師・行商人・鐘つき・祓い手。
import { describe, expect, test } from 'vitest';
import { Game } from '../../src/game/game';
import type { Settlement } from '../../src/game/types';
import { setChapelTier, WOOD_CHAPEL } from '../../src/game/buildings';
import { chapelOf } from '../../src/game/settlement';
import * as Jobs from '../../src/game/jobs';
import * as Funeral from '../../src/game/funeral';
import * as Residents from '../../src/game/residents';
import * as Miasma from '../../src/game/miasma';
import * as Travel from '../../src/game/travel';
import * as Ex from '../../src/game/expedition';
import * as Hero from '../../src/game/hero';
import { canDeliverAt } from '../../src/game/marks';
import { rollRaid } from '../../src/game/undead';
import { dayLen } from '../../src/game/time';
import { newGame, run, toDay, jumpToDusk, noRaids, adultOf, addAdults, slayLord, fencedOf, knightOf, campOf } from '../helpers/game';
import * as Life from '../../src/game/life';
import * as Village from '../../src/game/village';
import { B_ASH } from '../../src/world/terrain';
import type { Job } from '../../src/art/kinds';
import { RING_R } from '../../src/game/constants';

function withJob(g: Game, job: Job, s = g.home) {
  const r = adultOf(g, s)!;
  r.job = job;
  r.look = { ...r.look, job };
  return r;
}

describe('墓守', () => {
  test('夕暮れに、今夜起き上がるはずの亡骸を見守って一晩遅らせる（一人一度）', () => {
    const g = newGame();
    noRaids(g);
    withJob(g, 'gravekeeper');
    const victim = g.rOf(g.home).find((r) => r.job !== 'gravekeeper' && r.job !== 'priest')!;
    Residents.die(g, victim, '確かめのため');
    const c = g.corpses.find((x) => x.rid === victim.id)!;
    c.riseDay = g.clock.day;
    c.staged = false;
    // 弔いを止める（司祭を外す）。
    for (const p of g.rOf(g.home).filter((r) => r.job === 'priest')) p.job = 'farmer';
    jumpToDusk(g);
    expect(c.kept).toBe(true);
    expect(g.corpses.includes(c)).toBe(true);
    expect(c.riseDay).toBe(g.clock.day + 1);
  });

});

describe('薬師', () => {
  test('薬師のいる集落では、薬草一つで二人の感染を治せる', () => {
    const g = newGame();
    const s = g.home;
    const [a, b] = g.rOf(s).filter((r) => r.age >= 15);
    Funeral.infect(g, a); Funeral.infect(g, b);
    s.stock.herb = 1;
    expect(Jobs.herbCost(g, s)).toBe(1);
    withJob(g, 'herbalist');
    expect(Jobs.herbCost(g, s)).toBe(0.5);
    expect(Funeral.treatInfection(g, s, a, null)).toBe('cured');
    expect(Funeral.treatInfection(g, s, b, null)).toBe('cured');
    expect(s.stock.herb).toBe(0);
  });
});

describe('行商人', () => {
  test('余っている物を足りない集落へ運び、礼の物を持ち帰る。家を空けている間は集落の人数に数えない', () => {
    const g = newGame();
    noRaids(g);
    const s = g.home;
    addAdults(g, s, 3);
    const p = withJob(g, 'peddler');
    s.stock.wood = 200;
    const other = g.settlements.find((o) => o !== s && !o.fallen)!;
    other.stock.wood = 0;
    other.stock.food = 400;
    const plan = Jobs.tradePlan(g, s);
    expect(plan?.res).toBe('wood');
    Travel.peddle(g);
    for (let i = 0; i < 5 && !p.trip; i++) { g.clock.day++; Travel.peddle(g); }
    expect(p.trip?.kind).toBe('peddler');
    expect(g.rOf(s)).not.toContain(p);
    // 着くまで進める（遠くの旅は数字で歩く）。
    run(g, 2000, { until: () => !!p.trip?.back || !p.alive, step: 0.5 });
    expect(other.stock.wood).toBeGreaterThan(0);
    run(g, 3000, { until: () => !p.trip || !p.alive, step: 0.5 });
    if (p.alive) {
      expect(p.sid).toBe(s.id);
      expect(p.trip).toBeNull();
    }
  });

  test('届けそびれた荷を担いだまま行商に出ても、その荷は集落の蓄えに戻る', () => {
    const g = newGame();
    noRaids(g);
    const s = g.home;
    addAdults(g, s, 3);
    const p = withJob(g, 'peddler');
    s.stock.wood = 200;
    const other = g.settlements.find((o) => o !== s && !o.fallen)!;
    other.stock.wood = 0;
    other.stock.food = 400;
    s.stock.stone = 50;
    p.carrying = { res: 'stone', amt: 7 };
    for (let i = 0; i < 6 && !p.trip; i++) { g.clock.day++; Travel.peddle(g); }
    expect(p.trip?.kind).toBe('peddler');
    expect(p.carrying?.res).toBe('wood');
    // ほかの行商人が石材を運び出していれば、その分は差し引く。
    const out = g.residents.filter((o) => o.trip?.kind === 'peddler' && o.trip.from === s.id && o.carrying?.res === 'stone')
      .reduce((n, o) => n + o.carrying!.amt, 0);
    expect(s.stock.stone).toBe(57 - out);
  });

  test('着いた集落で礼の荷を担ぎ直しても、届けた荷はその集落の蓄えに残る', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    const p = withJob(g, 'peddler');
    const other = g.settlements.find((o) => o !== g.home && !o.fallen)!;
    other.stock.wood = 0;
    other.stock.food = 400;
    Travel.startTrip(g, p, 'peddler', other, other.x, other.y);
    p.carrying = { res: 'wood', amt: 10 };
    // 行き先の中に置いて、1 フレームで着かせる（道中の世界の成り行きを待たない）。
    p.x = other.x;
    p.y = other.y;
    p.path = [];
    Travel.update(g, 0.1);
    expect(p.trip?.back).toBe(true);
    expect(other.stock.wood).toBe(10);
    expect(p.carrying?.res).toBe('food');
  });
});

describe('行商人の主人公', () => {
  // 主人公を行商人にし、ほかの集落を「鉄が余り、木材が足りない」形にする。
  function peddlerHero() {
    const g = newGame();
    noRaids(g);
    const hr = Hero.heroOf(g)!;
    hr.job = 'peddler';
    const vs = fencedOf(g);
    vs.stock.iron = 500;
    vs.stock.wood = 0;
    vs.stock.stone = 0;
    vs.stock.herb = 0;
    const store = g.bOf(vs).find((b) => (b.type === 'chapel' || b.type === 'storehouse') && b.hp > 0)!;
    return { g, hr, vs, store };
  }

  test('ほかの集落に納めると礼の物を受け取り、その礼はくれた集落には納め直せない（礼・技の伸び・記録も付かない）', () => {
    const { g, hr, vs, store } = peddlerHero();
    g.body.carrying = { wood: 6 };
    Ex.deliver(g, vs);
    const got = g.body.carrying.iron ?? 0;
    expect(got).toBeGreaterThan(0);
    expect(Ex.giftedFrom(g, vs.id, 'iron')).toBe(got);
    // 表示は出ず、納めても何も起こらない。
    expect(canDeliverAt(g, store)).toBe(false);
    const iron0 = vs.stock.iron;
    const skills0 = { ...hr.skills };
    const deeds0 = Hero.marked(hr, 'deliver');
    expect(Ex.deliver(g, vs)).toMatch(/納め直せない/);
    expect(g.body.carrying.iron).toBe(got);
    expect(vs.stock.iron).toBe(iron0);
    expect(hr.skills).toEqual(skills0);
    expect(Hero.marked(hr, 'deliver')).toBe(deeds0);
  });

  test('礼の物と一緒に別の物を運んできたら、別の物だけを納めて礼を受け取る。礼の物は手に残る', () => {
    const { g, vs, store } = peddlerHero();
    g.body.carrying = { wood: 6 };
    Ex.deliver(g, vs);
    const got = g.body.carrying.iron ?? 0;
    g.body.carrying.stone = 5;
    expect(canDeliverAt(g, store)).toBe(true);
    const stone0 = vs.stock.stone;
    Ex.deliver(g, vs);
    expect(vs.stock.stone).toBe(stone0 + 5);
    expect(g.body.carrying.stone ?? 0).toBe(0);
    // 二度目の礼も鉄。前の礼の分は残り、新しい礼の分が足される。
    expect(g.body.carrying.iron!).toBeGreaterThan(got);
    expect(Ex.giftedFrom(g, vs.id, 'iron')).toBe(g.body.carrying.iron);
  });

  test('礼の物は、ほかの集落には納められる。納めたら記録は消える', () => {
    const { g, vs } = peddlerHero();
    g.body.carrying = { wood: 6 };
    Ex.deliver(g, vs);
    const got = g.body.carrying.iron ?? 0;
    const other = g.settlements.find((o) => o !== vs && o !== g.home && !o.fallen)!;
    other.stock.iron = 0; // 鉄は礼に出てこない
    expect(Ex.deliverable(g, other.id, 'iron')).toBe(got);
    Ex.deliver(g, other);
    expect(other.stock.iron).toBe(got);
    expect(g.body.gifts?.some((e) => e.sid === vs.id) ?? false).toBe(false);
  });

  test('納める表示の文には、くれた集落にもらった物を出さない', () => {
    const { g, vs } = peddlerHero();
    g.body.carrying = { wood: 6 };
    Ex.deliver(g, vs);
    g.body.carrying.stone = 5;
    expect(Ex.deliverText(g, vs.id)).toBe('石 5');
  });

  test('倒れて落とした礼の物は、拾い直しても、くれた集落には納め直せない', () => {
    const { g, vs, store } = peddlerHero();
    g.body.carrying = { wood: 6 };
    Ex.deliver(g, vs);
    const got = g.body.carrying.iron ?? 0;
    Ex.dropCarried(g);
    expect(g.body.gifts).toBeUndefined();
    const d = g.drops[g.drops.length - 1];
    expect(d.load.iron).toBe(got);
    expect(d.gifts).toEqual([{ sid: vs.id, res: 'iron', n: got }]);
    Ex.pickDrop(g, d.id);
    expect(g.body.carrying.iron).toBe(got);
    expect(Ex.giftedFrom(g, vs.id, 'iron')).toBe(got);
    expect(canDeliverAt(g, store)).toBe(false);
  });

  test('礼の物が手から減れば（薬草を煎じたなど）、その分の記録も減る', () => {
    const { g, vs } = peddlerHero();
    g.body.carrying = { herb: 3 };
    g.body.gifts = [{ sid: vs.id, res: 'herb', n: 3 }];
    g.body.carrying.herb = 1;
    Ex.trimGifts(g);
    expect(g.body.gifts).toEqual([{ sid: vs.id, res: 'herb', n: 1 }]);
    g.body.carrying.herb = 0;
    Ex.trimGifts(g);
    expect(g.body.gifts).toBeUndefined();
  });
});

describe('鐘つき', () => {
  test('鐘が鳴っても日暮れの70秒前までは昼の仕事を続け、過ぎると籠もる', () => {
    const g = newGame();
    toDay(g);
    const r = withJob(g, 'farmer');
    const hall = chapelOf(g, g.home)!;
    g.home.belledDay = g.clock.day;
    g.clock.t = dayLen(g.cal, g.clock.day) - 70;
    r.inside = hall.id;
    Residents.update(g, 1 / 60);
    expect(r.inside).toBeNull();
    g.clock.t += 1 / 60;
    r.inside = hall.id;
    Residents.update(g, 1 / 60);
    expect(r.inside).toBe(hall.id);
  });

  test('夕方に鐘を鳴らし、皆が早く籠もる。鐘の音は死者を寄せる（その夜の襲撃が少し強い）', () => {
    const g = newGame();
    const s = g.home;
    withJob(g, 'bellringer');
    toDay(g);
    g.clock.t = dayLen(g.cal, g.clock.day) - 74;
    run(g, 2);
    expect(s.belledDay).toBe(g.clock.day);
    // 襲撃の強さ（同じ乱数で比べる）。
    const st = g.rng.state;
    const loud = rollRaid(g, s).budget;
    g.rng.state = st;
    s.belledDay = -1;
    const quiet = rollRaid(g, s).budget;
    expect(loud).toBeGreaterThanOrEqual(quiet);
  });
});

describe('祓い手', () => {
  test('祓い手のいる集落の騎士は、主を弱らせて挑める。清めは司祭より強い', () => {
    const g = newGame();
    const village = fencedOf(g);
    const n = knightOf(g, village)!;
    const before = Miasma.npcPower(g, village, n.gear);
    withJob(g, 'exorcist', village);
    expect(Miasma.npcPower(g, village, n.gear)).toBeGreaterThan(before);
    const site = g.world.sites.find((o) => o.kind === 'graveyard')!;
    slayLord(g, site);
    const m = Miasma.miasma(g, site);
    for (const p of g.rOf(village).filter((r) => r.job === 'priest')) p.job = 'farmer';
    village.cleanseDay = -1;
    (site as { x: number }).x = village.x + RING_R + 120; (site as { y: number }).y = village.y; // 集落の土地のすぐ外
    g.clock.t = 80;
    Miasma.abstractCleanse(g, village);
    expect(m - Miasma.miasma(g, site)).toBeGreaterThanOrEqual(Miasma.CLEANSE_SUB * 2);
  });
});

describe('務めの割り当て', () => {
  test('出来上がった畑があるのに農夫がいなければ、採集人を農夫に回す（狩人は回さない。主人公は数えない）', () => {
    const g = newGame();
    const s = g.home, hero = g.resident(g.heroRid)!;
    const farms = g.bOf(s).filter((b) => b.type === 'farm');
    expect(farms.some((b) => b.progress >= 1 && !b.broken && !g.world.blightSpot(b.x, b.y)), '始まりの集落に実る畑がある').toBe(true);
    const others = () => g.rOf(s).filter((r) => r !== hero);
    const reset = () => { hero.job = 'farmer'; for (const r of others()) if (r.job === 'farmer' || r.job === 'hunter') r.job = 'gatherer'; };
    addAdults(g, s, 4); // 見張りの埋め合わせも採集人から回すので、採集人を多めに置く
    reset();
    expect(others().filter((r) => r.age >= 15 && r.job === 'gatherer').length, '採集人が二人いる（一人を狩人にしても回せる）').toBeGreaterThanOrEqual(2);
    Residents.assignJobs(g, s);
    expect(others().filter((r) => r.job === 'farmer').length).toBe(1);
    expect(hero.job).toBe('farmer');
    // 農夫が感染していれば（畑に出ない）、いないものとして回す。
    reset();
    const sick = others().find((r) => r.age >= 15 && r.job === 'gatherer')!;
    sick.job = 'farmer'; sick.infectedDay = g.clock.day;
    try {
      Residents.assignJobs(g, s);
      expect(others().filter((r) => r.job === 'farmer' && r.infectedDay == null).length).toBe(1);
    } finally {
      sick.infectedDay = undefined;
    }
    // 狩人がいても回す（狩人一人では養えない）。狩人そのものは回さない。
    reset();
    const hunter = others().find((r) => r.age >= 15 && r.job === 'gatherer')!;
    hunter.job = 'hunter';
    Residents.assignJobs(g, s);
    expect(others().filter((r) => r.job === 'farmer').length).toBe(1);
    expect(hunter.job).toBe('hunter');
    // 畑がまだ縄張りだけなら回さない（刈る畑がない）。
    reset();
    const was = farms.map((b) => b.progress);
    try {
      for (const b of farms) b.progress = 0;
      Residents.assignJobs(g, s);
      expect(others().filter((r) => r.job === 'farmer').length).toBe(0);
    } finally {
      farms.forEach((b, k) => { b.progress = was[k]; });
    }
  });

  test('見張りが欠けたら、夜明けに一人ずつ採集人を見張りに回す（見張りを採集人には戻さない）', () => {
    const g = newGame();
    const s = g.home, hero = g.resident(g.heroRid)!;
    addAdults(g, s, 8);
    const others = () => g.rOf(s).filter((r) => r !== hero && r.age >= 15);
    // 司祭と大工のほかは採集人にする（農夫の埋め合わせに一人取られても、見張りに回す人が足りる）。
    const keep = new Set<number>();
    for (const j of ['priest', 'carpenter']) { const k = others().find((r) => r.job === j); if (k) keep.add(k.id); }
    for (const r of others()) if (!keep.has(r.id)) r.job = 'gatherer';
    const watch = () => others().filter((r) => r.job === 'watchman');
    const want = Math.floor(g.rOf(s).filter((r) => r.age >= 15).length / 4);
    expect(want, '見張りを置く大きさ').toBeGreaterThanOrEqual(2);
    // 夜明けの割り振りでないと回さない（人が来た時などに、昼のうちに持ち場へ回さない）。
    Residents.assignJobs(g, s);
    expect(watch().length).toBe(0);
    Residents.assignJobs(g, s, true);
    expect(watch().length, '一度に一人').toBe(1);
    for (let i = 0; i < want + 2; i++) Residents.assignJobs(g, s, true);
    expect(watch().length).toBe(want);
    // 感染した見張りは治るまで立たないので、代わりを回す。治っても見張りは採集人に戻さない（目安より一人多くなるだけ）。
    const sick = watch()[0];
    sick.infectedDay = g.clock.day;
    Residents.assignJobs(g, s, true);
    expect(watch().filter((r) => r.infectedDay == null).length).toBe(want);
    sick.infectedDay = undefined;
    Residents.assignJobs(g, s, true);
    expect(watch().length).toBe(want + 1);
    // 眠っている・倒れている見張りは、すぐ戻るので数える（夜明けごとに回しては戻さない）。
    const sleepy = watch()[0];
    sleepy.down = { t: 0 } as NonNullable<typeof sleepy.down>;
    try {
      Residents.assignJobs(g, s, true);
      expect(watch().length).toBe(want + 1);
    } finally {
      sleepy.down = undefined;
    }
    // 採集人は一人は残す。
    for (let i = 0; i < 20; i++) { for (const r of watch()) r.job = 'farmer'; Residents.assignJobs(g, s, true); }
    expect(others().filter((r) => r.job === 'gatherer').length).toBeGreaterThanOrEqual(1);
  });

  test('回せる採集人がいなければ、畑の数より多い農夫、狩人の順に見張りへ回す（司祭・大工・鍛冶屋・最後の農夫は回さない）', () => {
    const g = newGame();
    const s = g.home, hero = g.resident(g.heroRid)!;
    addAdults(g, s, 8);
    const others = () => g.rOf(s).filter((r) => r !== hero && r.age >= 15);
    const keep = new Set<number>();
    for (const j of ['priest', 'carpenter']) { const k = others().find((r) => r.job === j); if (k) keep.add(k.id); }
    const rest = others().filter((r) => !keep.has(r.id));
    const farms = g.bOf(s).filter((b) => b.type === 'farm').length;
    const need = Math.max(1, Math.ceil(farms * 0.75));
    // 採集人は一人だけ（残す一人なので回せない）。農夫は畑の目安より一人多く、狩人と鍛冶屋が一人ずつ、残りは司祭・大工。
    rest.forEach((r, i) => { r.job = i === 0 ? 'gatherer' : i === 1 ? 'hunter' : i === 2 ? 'blacksmith' : i <= 3 + need ? 'farmer' : 'priest'; });
    expect(others().filter((r) => r.job === 'farmer').length).toBe(need + 1);
    const watch = () => others().filter((r) => r.job === 'watchman');
    const want = Residents.watchWant(g.rOf(s).filter((r) => r.age >= 15).length);
    expect(want, '見張りを置く大きさ').toBeGreaterThanOrEqual(2);
    Residents.assignJobs(g, s, true);
    expect(watch().length).toBe(1);
    expect(others().filter((r) => r.job === 'farmer').length, '余った農夫から').toBe(need);
    Residents.assignJobs(g, s, true);
    expect(watch().length).toBe(2);
    expect(others().some((r) => r.job === 'hunter'), '次は狩人').toBe(false);
    // それより先は回さない：採集人一人・最後の農夫たち・鍛冶屋・司祭・大工は残る。
    for (const r of watch()) r.infectedDay = g.clock.day;
    for (let i = 0; i < 5; i++) Residents.assignJobs(g, s, true);
    expect(others().filter((r) => r.job === 'farmer').length).toBe(need);
    expect(others().filter((r) => r.job === 'gatherer').length).toBe(1);
    expect(others().some((r) => r.job === 'blacksmith' || r.job === 'priest')).toBe(true);
  });

  test('採集人も狩人もいない村（開拓者の顔ぶれ）でも、欠けた大工と司祭をほかの務めから埋める', () => {
    const g = newGame();
    const s = campOf(g);
    expect(g.bOf(s).some((b) => b.type === 'smithy'), '鍛冶場のない村').toBe(false);
    const adults = () => g.rOf(s).filter((r) => r.age >= 15 && r.id !== g.heroRid);
    while (adults().length < 3) addAdults(g, s, 1);
    // 農夫・司祭・鍛冶屋で開いた村：鍛冶場がないので、鍛冶屋が大工になる。
    adults().forEach((r, i) => { r.job = (['farmer', 'priest', 'blacksmith'] as Job[])[i] ?? 'farmer'; });
    Residents.assignJobs(g, s);
    expect(adults().filter((r) => r.job === 'carpenter').length).toBe(1);
    expect(adults().some((r) => r.job === 'blacksmith')).toBe(false);
    expect(adults().filter((r) => r.job === 'farmer').length, '一人だけの農夫は回さない').toBeGreaterThanOrEqual(1);
    // 見張りだけで開いた村：見張りから司祭と大工を埋める。
    adults().forEach((r) => { r.job = 'watchman'; });
    Residents.assignJobs(g, s);
    expect(adults().filter((r) => r.job === 'priest').length).toBe(1);
    expect(adults().filter((r) => r.job === 'carpenter').length).toBe(1);
  });

  test('鍛冶場のない村の鍛冶屋は、数字の暮らしでも採集に出る', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    const s = campOf(g);
    expect(g.bOf(s).some((b) => b.type === 'smithy')).toBe(false);
    for (const r of g.rOf(s)) if (r.age >= 15 && r.id !== g.heroRid) r.job = 'blacksmith';
    const before = s.stock.wood + s.stock.stone;
    Life.abstractTick(g, s, 60);
    expect(s.stock.wood + s.stock.stone).toBeGreaterThan(before);
  });

  test('数字の暮らしでも、鍛冶場が壊れている間は頼まれた武具を打たず、鍛冶屋は採集に出る', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    const s = campOf(g);
    const sm = g.addBuilding(s, 'smithy', s.x + 120, s.y + 40, 0, true);
    for (const r of g.rOf(s)) if (r.age >= 15 && r.id !== g.heroRid) r.job = 'blacksmith';
    s.forge = { slot: 'sword', level: 1, t: 0, total: 100 };
    sm.broken = true;
    const before = s.stock.wood + s.stock.stone;
    Life.abstractTick(g, s, 60);
    expect(s.forge?.t ?? 0, '打ち進めない').toBe(0);
    expect(s.stock.wood + s.stock.stone, '採集に出る').toBeGreaterThan(before);
    sm.broken = false;
    Life.abstractTick(g, s, 60);
    expect(s.forge === null || s.forge.t > 0, '直れば打つ').toBe(true);
  });

  test('蓄えが細り、畑に対して農夫が足りなければ、夜明けに採集人を一人農夫に回す（採集人は一人残す）', () => {
    const g = newGame();
    const s = campOf(g);
    holdBlight(g, s);
    const adults = () => g.rOf(s).filter((r) => r.age >= 15 && r.id !== g.heroRid);
    while (adults().length < 6) addAdults(g, s, 1);
    // 畑を四面にして、農夫一人・採集人三人。
    while (g.bOf(s).filter((b) => b.type === 'farm').length < 4) { const at = Village.findSpot(g, s, 'farm')!; g.addBuilding(s, 'farm', at.x, at.y, 0, true); }
    adults().forEach((r, i) => { r.job = (['priest', 'carpenter', 'farmer', 'gatherer', 'gatherer', 'gatherer'] as Job[])[i] ?? 'gatherer'; });
    const farmers = () => adults().filter((r) => r.job === 'farmer').length;
    s.stock.food = 999;
    Residents.assignJobs(g, s, true);
    expect(farmers(), '蓄えがあれば回さない').toBe(1);
    s.stock.food = 0;
    Residents.assignJobs(g, s, false);
    expect(farmers(), '夜明けのほかは回さない').toBe(1);
    Residents.assignJobs(g, s, true);
    expect(farmers()).toBe(2);
    for (let i = 0; i < 5; i++) Residents.assignJobs(g, s, true);
    expect(adults().filter((r) => r.job === 'gatherer').length).toBe(1);
  });

  test('見張りが欠けている夜明けは、蓄えが細っていても、採集人を先に見張りへ回す', () => {
    const g = newGame();
    const s = campOf(g);
    const adults = () => g.rOf(s).filter((r) => r.age >= 15 && r.id !== g.heroRid);
    while (adults().length < 5) addAdults(g, s, 1);
    while (g.bOf(s).filter((b) => b.type === 'farm').length < 4) g.addBuilding(s, 'farm', s.x + 300 + g.bOf(s).length * 60, s.y + 260, 0, true);
    adults().forEach((r, i) => { r.job = (['priest', 'carpenter', 'farmer', 'gatherer', 'gatherer'] as Job[])[i] ?? 'farmer'; });
    expect(Residents.watchWant(g.rOf(s).filter((r) => r.age >= 15).length)).toBeGreaterThanOrEqual(1);
    s.stock.food = 0;
    Residents.assignJobs(g, s, true);
    expect(adults().filter((r) => r.job === 'watchman').length).toBe(1);
    expect(adults().filter((r) => r.job === 'gatherer').length, '採集人は一人残す').toBe(1);
  });

  test('一人しか回せない開拓者の村では、司祭より先に大工を埋める（畑が作れないと飢える）', () => {
    const g = newGame();
    const s = campOf(g);
    const adults = () => g.rOf(s).filter((r) => r.age >= 15 && r.id !== g.heroRid);
    for (const r of adults().slice(2)) Residents.die(g, r, '確かめのため');
    while (adults().length < 2) addAdults(g, s, 1);
    adults().forEach((r, i) => { r.job = i === 0 ? 'farmer' : 'blacksmith'; });
    Residents.assignJobs(g, s);
    expect(adults().map((r) => r.job).sort()).toEqual(['carpenter', 'farmer']);
  });

  test('大きくなった集落では、新しい大人に新しい務めが回ってくる', () => {
    const g = newGame();
    const s = g.home;
    addAdults(g, s, 8);
    for (const r of g.rOf(s)) if (r.job === 'gatherer') r.job = 'none';
    s.stock.wood += 999;
    const kid = g.makeResident(s.id, 'm', 15, 'none', 'born', s.x, s.y);
    Residents.assignJobs(g, s);
    expect(kid.job).not.toBe('none');
    // 基本の務めが満ちた大きな集落なら、新しい務めを置く（行商人・鐘つき）。
    const none = () => 0;
    expect(Jobs.wantSpecial(g, s, 10, none)).not.toBeNull();
    expect(Jobs.wantSpecial(g, s, 3, none)).toBeNull();
    const all = () => 1;
    expect(Jobs.wantSpecial(g, s, 10, all)).toBeNull();
  });
});

/** 祈りの場の村には穢れが入る（§55）。畑の実りを確かめるため、木の礼拝堂にして穢れを退ける。 */
function holdBlight(g: Game, s: Settlement): void {
  setChapelTier(chapelOf(g, s)!, WOOD_CHAPEL);
  Funeral.updateBlight(g);
}

describe('畑の数', () => {
  /** 置き場所の要る物を、選ばれなくなるまで建てたことにして、畑の数を返す。 */
  function farmsBuilt(ash: boolean): { farms: number; alive: number } {
    const g = newGame();
    noRaids(g);
    const s = campOf(g);
    while (g.rOf(s).length < 9) addAdults(g, s, 1);
    if (ash) s.biome = B_ASH;
    s.stock.wood = s.stock.stone = s.stock.food = 9999;
    for (let n = 0; n < 200; n++) {
      const b = Village.chooseConstruction(g, s);
      if (!b) break;
      if (b.upgrade) { Residents.tierUp(g, b); continue; } // 聖堂の建て替え（§55）は済んだことにする
      b.progress = 1; b.hp = b.maxHp;
    }
    return { farms: g.bOf(s).filter((b) => b.type === 'farm').length, alive: g.rOf(s).length };
  }

  test('取れ高の低い土地（灰の荒野）の村は、食べる量を賄えるだけ畑を広げる', () => {
    const rich = farmsBuilt(false), poor = farmsBuilt(true);
    expect(poor.farms).toBeGreaterThan(rich.farms);
    expect(poor.farms).toBeGreaterThanOrEqual(Math.ceil(poor.alive / 1.5));
  });
});
