// 人生の節目と小さな出来事（設計書 §26 K）。
import { describe, expect, test } from 'vitest';
import { Game } from '../../src/game/game';
import type { Resident } from '../../src/game/types';
import * as Hero from '../../src/game/hero';
import * as Events from '../../src/game/events';
import * as Milestones from '../../src/game/milestones';
import * as Funeral from '../../src/game/funeral';
import * as Residents from '../../src/game/residents';
import * as Flow from '../../src/game/flow';
import * as Skills from '../../src/game/skills';
import * as Review from '../../src/game/review';
import { noRaids, toDay, jumpToDawn, run } from '../helpers/game';
import { inRing, chapelOf } from '../../src/game/settlement';
import { PROWLING } from '../../src/game/constants';
import { AGE_DAYS } from '../../src/game/time';

function commoner(birth: 'farmer' | 'apprentice' = 'farmer'): Game {
  const g = new Game(12345, undefined, { birth });
  noRaids(g);
  toDay(g);
  return g;
}

/** 主人公の生きている親（大人で始まる人生では親がもう亡くなっていることがあるので、いなければ同じ家に加える）。 */
function livingParent(g: Game): Resident {
  const r = Hero.heroOf(g)!;
  const p = r.parents.map((id) => g.resident(id)).find((o) => o?.alive);
  if (p) return p;
  const m = g.makeResident(r.sid, 'f', Math.min(39, Math.floor(r.age) + 18), 'farmer', 'founder', r.x, r.y);
  m.children.push(r.id);
  r.parents = [r.parents[0], m.id];
  m.homeId = r.homeId;
  g.residentsChanged();
  return m;
}

describe('生まれの問い（§26 K）', () => {
  test('始めた人は二つの問いを待つ。古い記憶が先、答えると何のために生きるか', () => {
    const g = commoner();
    const r = Hero.heroOf(g)!;
    r.answers = [];
    r.purpose = undefined;
    expect(Milestones.pendingQuestion(g)).toBe('memory');
    Milestones.answer(g, r, Milestones.memoryQuestion(g, r), 1);
    expect(Milestones.pendingQuestion(g)).toBe('purpose');
    const q = Milestones.purposeQuestion(g, r);
    expect(q.choices.some((c) => c.label.includes(g.settlement(r.sid)!.name))).toBe(true);
    Milestones.answer(g, r, q, 1);
    expect(Milestones.pendingQuestion(g)).toBeNull();
    expect(r.values?.duty).toBe(2);
    expect(r.record.some((n) => n.text.includes('何のために生きる？'))).toBe(true);
  });

  test('古い記憶は向き一つに一つで、答えた技が伸びやすくなる', () => {
    const g = commoner();
    const r = Hero.heroOf(g)!;
    const q = Milestones.memoryQuestion(g, r);
    expect(q.choices.map((c) => c.lean).sort()).toEqual(['carry', 'fight', 'rite', 'tend']);
    const i = q.choices.findIndex((c) => c.lean === 'rite');
    const before = Skills.aptitude(r, 'rite');
    Milestones.answer(g, r, q, i);
    expect(Skills.aptitude(r, 'rite')).toBeCloseTo(before * 1.5);
  });

  test('村を育てる向きの記憶は、親の仕事から作る', () => {
    const g = commoner();
    const r = Hero.heroOf(g)!;
    const mom = r.parents.map((id) => g.resident(id)).find((p) => p?.sex === 'f')!;
    const dad = r.parents.map((id) => g.resident(id)).find((p) => p?.sex === 'm')!;
    const tend = Milestones.memoryQuestion(g, r).choices.find((c) => c.lean === 'tend')!;
    expect(tend.label.includes(mom.name) || tend.label.includes(dad.name)).toBe(true);
  });

  test('守るためなら補強した盾、祈りのためなら薬草を持って始める', () => {
    const g = commoner();
    const r = Hero.heroOf(g)!;
    g.body.gear.shield = 0;
    const q = Milestones.purposeQuestion(g, r);
    Milestones.answer(g, r, q, q.choices.findIndex((c) => c.gift === 'shield'));
    expect(g.body.gear.shield).toBe(1);
    const herb = g.body.carrying.herb ?? 0;
    Milestones.answer(g, r, q, q.choices.findIndex((c) => c.gift === 'herb'));
    expect(g.body.carrying.herb).toBe(herb + Milestones.GIFT_HERBS);
  });

  test('家族のためなら、別の集落に暮らす年の近い人と縁ができ、続ける人の一覧に出る', () => {
    const g = commoner();
    const r = Hero.heroOf(g)!;
    const other = g.settlements.find((s) => s.id !== r.sid && !s.fallen && !s.holy)!;
    const friend = g.makeResident(other.id, 'f', Math.floor(r.age), 'gatherer', 'founder', other.x, other.y);
    for (const o of g.residents) if (o !== friend && o.sid !== r.sid) o.age = Math.max(o.age, r.age + 10);
    const q = Milestones.purposeQuestion(g, r);
    Milestones.answer(g, r, q, q.choices.findIndex((c) => c.gift === 'kinBond'));
    expect(r.bondId).toBe(friend.id);
    expect(friend.record.some((n) => n.text.includes(r.name))).toBe(true);
    Residents.die(g, r, '老衰');
    expect(Review.successors(g, r).some((c) => c.kind === 'bond' && c.rid === friend.id)).toBe(true);
  });

  test('まだ見ぬ土地のためなら、行商人も流れ者もいない世界の一日目でも、落ちた町から逃げ延びてきた人と縁ができる', () => {
    const g = commoner();
    const r = Hero.heroOf(g)!;
    const q = Milestones.purposeQuestion(g, r);
    const i = q.choices.findIndex((c) => c.gift === 'farBond');
    expect(Milestones.giftNote(g, r, 'farBond')).toContain('縁がある');
    Milestones.answer(g, r, q, i);
    const o = g.resident(r.bondId ?? null)!;
    expect(o).toBeDefined();
    expect(o.job === 'peddler' || o.origin === 'wanderer' || o.record.some((n) => /生き延びた|逃げ延び/.test(n.text))).toBe(true);
  });

  test('縁にできる人がいなければ、代わりの持ち物で始める', () => {
    const g = commoner();
    const r = Hero.heroOf(g)!;
    for (const o of g.residents) if (o !== r) { o.job = o.job === 'peddler' ? 'farmer' : o.job; o.origin = 'founder'; o.record = o.record.filter((n) => !/生き延びた|逃げ延び/.test(n.text)); }
    const food = g.body.carrying.food ?? 0;
    const q = Milestones.purposeQuestion(g, r);
    Milestones.answer(g, r, q, q.choices.findIndex((c) => c.gift === 'farBond'));
    expect(r.bondId).toBeUndefined();
    expect(g.body.carrying.food).toBe(food + Milestones.GIFT_FOOD);
  });

  test('答えの行も、記録の上限を超えない（最初の行は残す）', () => {
    const g = commoner();
    const r = Hero.heroOf(g)!;
    const first = r.record[0];
    while (r.record.length < 60) r.record.push({ day: g.clock.day, age: Math.floor(r.age), text: '暮らした。' });
    Milestones.answer(g, r, Milestones.memoryQuestion(g, r), 0);
    expect(r.record.length).toBe(60);
    expect(r.record[0]).toBe(first);
  });

  test('これまでを記した後に答えた古い記憶も、記録では年の順に並ぶ', () => {
    const g = commoner();
    const r = Hero.heroOf(g)!;
    expect(r.record.some((n) => (n.age ?? 0) > 5)).toBe(true);
    Milestones.answer(g, r, Milestones.memoryQuestion(g, r), 0);
    const ages = r.record.map((n) => n.age ?? 0);
    expect(ages).toEqual(ages.slice().sort((a, b) => a - b));
  });
});

describe('15 歳の分かれ道（§26 K2）', () => {
  test('家の仕事を継ぐ・旅に出る・修道の誓い', () => {
    const g = commoner('apprentice');
    const r = Hero.heroOf(g)!;
    r.age = 15;
    const cs = Events.pathChoices(g, r);
    expect(cs[0]).toMatchObject({ path: 'inherit', job: 'blacksmith' });
    Events.choosePath(g, r, cs[0]);
    expect(r.job).toBe('blacksmith');
    Events.choosePath(g, r, cs.find((c) => c.path === 'travel')!);
    expect(r.job).toBe('peddler');
    Events.choosePath(g, r, cs.find((c) => c.path === 'abbey')!);
    expect(r.job).toBe('priest');
    expect(r.vow).toBe(true);
    // 誓いを立てた者は結ばれない。
    const o = g.rOf(g.settlement(r.sid)!).find((x) => x.sex !== r.sex && x.age >= 17)!;
    r.age = 20;
    expect(Flow.canPropose(g, r, o)).toBe(false);
  });
});

describe('感染した家族を匿うか（§26 K2）', () => {
  test('薬草のない集落の感染者は、外へ出されるか匿われる。主人公の家族なら、主人公が決める', () => {
    const g = commoner();
    const r = Hero.heroOf(g)!;
    const s = g.settlement(r.sid)!;
    s.stock.herb = 0;
    const mom = livingParent(g);
    Funeral.infect(g, mom);
    const other = g.rOf(s).find((o) => o !== r && o !== mom && !Events.isFamilyOf(g, r, o) && o.age >= 15)!;
    Funeral.infect(g, other);
    const ask = Events.demands(g);
    expect(ask).toContain(mom);
    expect(other.exiled != null || other.hidden).toBe(true);
    Events.hide(g, mom, true);
    expect(mom.hidden).toBe(true);
    expect(r.stigmaUntil!).toBeGreaterThan(g.clock.day);
  });

  test('外へ出された者は夜も家に入らず、匿われた者は同じ家の誰かに移すことがある', () => {
    const g = commoner();
    const r = Hero.heroOf(g)!;
    const s = g.settlement(r.sid)!;
    const mom = livingParent(g);
    Funeral.infect(g, mom);
    Events.exile(g, mom);
    run(g, 0.1);
    g.clock.t = 1e9;
    jumpToDawn(g);
    expect(mom.alive ? mom.exiled : 1).not.toBeUndefined();
    // 匿う：何日かのうちに、同じ家の誰かに移る。
    const g2 = commoner();
    const m2 = livingParent(g2);
    Funeral.infect(g2, m2);
    m2.hidden = true;
    let spread = false;
    for (let d = 0; d < 40 && !spread; d++) {
      g2.clock.day++;
      Events.onDawn(g2);
      m2.infectedDay = g2.clock.day;
      spread = g2.residents.some((o) => o !== m2 && o.alive && o.homeId === m2.homeId && o.infectedDay != null);
    }
    expect(spread).toBe(true);
    void s;
  });

  test('匿われた感染者から移るのは、同じ屋根の下で夜を明かした人だけ。家に籠もらない主人公や旅の途中の人には移らない', () => {
    const g = commoner();
    const hero = Hero.heroOf(g)!;
    const s = g.settlement(hero.sid)!;
    const m = livingParent(g);
    Funeral.infect(g, m);
    m.hidden = true;
    // 主人公とだけ同じ家にする（ほかの人に移って、主人公が選ばれないことがないように）。
    for (const o of g.residents) if (o !== m && o !== hero && o.homeId === m.homeId) o.homeId = -1;
    hero.homeId = m.homeId;
    const dawns = (n: number): boolean => {
      for (let d = 0; d < n; d++) {
        g.clock.day++;
        Events.onDawn(g);
        m.infectedDay = g.clock.day;
        if (hero.infectedDay != null) return true;
      }
      return false;
    };
    // 家から遠い：何十日たっても移らない。
    g.body.x = s.x + 2000; g.body.y = s.y;
    expect(inRing(s, g.body.x, g.body.y)).toBe(false);
    expect(dawns(60)).toBe(false);
    // 旅の途中の住民にも移らない。
    const mate = g.makeResident(s.id, 'm', 30, 'farmer', 'born', s.x, s.y);
    mate.homeId = m.homeId;
    mate.trip = { kind: 'peddler', from: s.id, to: -1, tx: s.x + 2000, ty: s.y } as Resident['trip'];
    expect(dawns(60) || mate.infectedDay != null).toBe(false);
    // 自分の集落の中にいても、家に籠もらなければ移らない（夜も籠もらず守りに立つ騎士の主人公と同じ形）。
    g.body.x = s.x; g.body.y = s.y;
    expect(inRing(s, g.body.x, g.body.y)).toBe(true);
    expect(dawns(60)).toBe(false);
    // 時が流れる間は、家に籠もっていても移らない（flow.ts）。
    g.body.inside = hero.homeId;
    g.flowing = {} as Game['flowing'];
    expect(dawns(60)).toBe(false);
    g.flowing = null;
    // 家に籠もって夜を明かせば、いずれ移る。
    expect(dawns(60)).toBe(true);
  });

  test('よその家でも、匿われた感染者と同じ屋根の下に籠もれば移る。夜に守りに立つ見張りと騎士には移らない', () => {
    const g = commoner();
    const hero = Hero.heroOf(g)!;
    const s = g.settlement(hero.sid)!;
    const sick = g.makeResident(s.id, 'f', 40, 'farmer', 'born', s.x, s.y);
    const other = g.buildings.find((b) => b.sid === s.id && b.type === 'house' && b.id !== hero.homeId)!;
    sick.homeId = other.id;
    for (const o of g.residents) if (o !== sick && o !== hero && o.homeId === other.id) o.homeId = -1;
    Funeral.infect(g, sick);
    sick.hidden = true;
    const watch = g.makeResident(s.id, 'm', 30, 'watchman', 'born', s.x, s.y);
    const knight = g.makeResident(s.id, 'm', 30, 'knight', 'born', s.x, s.y);
    watch.homeId = knight.homeId = other.id;
    const dawns = (n: number): boolean => {
      for (let d = 0; d < n; d++) {
        g.clock.day++;
        Events.onDawn(g);
        sick.infectedDay = g.clock.day;
        if (hero.infectedDay != null) return true;
      }
      return false;
    };
    // 見張りと騎士しかいない家：何十日たっても移らない（主人公は自分の家にいる）。
    expect(hero.homeId).not.toBe(other.id);
    expect(dawns(60)).toBe(false);
    expect(watch.infectedDay ?? knight.infectedDay).toBeUndefined();
    // 主人公がその家に籠もれば、いずれ移る。
    g.body.inside = other.id;
    expect(dawns(60)).toBe(true);
  });
});

describe('匿われた感染者から移らない人（§26 K2・§40）', () => {
  /** 主人公の集落の、主人公の家でない家に、匿われた感染者を一人。 */
  function hiddenSick() {
    const g = commoner();
    const hero = Hero.heroOf(g)!;
    const s = g.settlement(hero.sid)!;
    expect(g.detailed.has(s.id)).toBe(true);
    expect(chapelOf(g, s)).toBeDefined();
    const sick = g.makeResident(s.id, 'f', 40, 'farmer', 'born', s.x, s.y);
    const other = g.buildings.find((b) => b.sid === s.id && b.type === 'house' && b.id !== hero.homeId)!;
    sick.homeId = other.id;
    for (const o of g.residents) if (o !== sick && o.homeId === other.id) o.homeId = -1;
    Funeral.infect(g, sick);
    sick.hidden = true;
    /** 夜明けを n 回。each は毎晩の手当て、until が真になれば止めて true。 */
    const dawns = (n: number, each: () => void, until: () => boolean): boolean => {
      for (let d = 0; d < n; d++) {
        each();
        g.clock.day++;
        Events.onDawn(g);
        sick.infectedDay = g.clock.day;
        if (until()) return true;
      }
      return false;
    };
    return { g, s, sick, other, dawns };
  }

  test('夜を聖堂で明かした司祭と、持ち場にいた昨夜の夜番には移らない。同じ家で眠った人には移る', () => {
    const { g, s, other, dawns } = hiddenSick();
    const ch = chapelOf(g, s)!;
    const priest = g.makeResident(s.id, 'm', 30, 'priest', 'born', s.x, s.y);
    const watcher = g.makeResident(s.id, 'm', 30, 'carpenter', 'born', s.x, s.y);
    priest.homeId = watcher.homeId = other.id;
    priest.inside = ch.id;
    watcher.inside = null;
    // 毎晩、夜番に立った（夜明けで日付が進むので、昨夜の夜番になる）。
    const night = () => g.watchServed.set(watcher.id, { n: 1, last: g.clock.day });
    expect(dawns(60, night, () => priest.infectedDay != null || watcher.infectedDay != null)).toBe(false);
    // 同じ家で眠った人には、いずれ移る（テストが空回りしていない）。
    const mate = g.makeResident(s.id, 'f', 30, 'farmer', 'born', s.x, s.y);
    mate.homeId = other.id;
    expect(dawns(60, night, () => mate.infectedDay != null)).toBe(true);
    expect(priest.infectedDay ?? watcher.infectedDay).toBeUndefined();
  });

  test('傷を負って家へ退いた夜番には移る', () => {
    const { g, s, other, dawns } = hiddenSick();
    const watcher = g.makeResident(s.id, 'm', 30, 'carpenter', 'born', s.x, s.y);
    watcher.homeId = other.id;
    watcher.inside = other.id;
    expect(dawns(60, () => g.watchServed.set(watcher.id, { n: 1, last: g.clock.day }), () => watcher.infectedDay != null)).toBe(true);
  });

  test('聖堂が壊れて家に籠もった司祭には移る', () => {
    const { g, s, other, dawns } = hiddenSick();
    chapelOf(g, s)!.broken = true;
    const priest = g.makeResident(s.id, 'm', 30, 'priest', 'born', s.x, s.y);
    priest.homeId = other.id;
    priest.inside = other.id;
    expect(dawns(60, () => {}, () => priest.infectedDay != null)).toBe(true);
  });

  test('警鐘で聖堂へ移された子と、夜明けに務めの変わった司祭（夜は聖堂にいた）には移らない', () => {
    const { g, s, other, dawns } = hiddenSick();
    const ch = chapelOf(g, s)!;
    const child = g.makeResident(s.id, 'f', 8, 'none', 'born', s.x, s.y);
    const was = g.makeResident(s.id, 'm', 30, 'farmer', 'born', s.x, s.y);
    child.homeId = was.homeId = other.id;
    child.inside = was.inside = ch.id;
    expect(dawns(60, () => {}, () => child.infectedDay != null || was.infectedDay != null)).toBe(false);
  });

  test('数字で進める集落：聖堂の立っている集落の司祭には移らず、夜番に選ばれた人は家で眠ったので移る', () => {
    const { g, s, other, dawns } = hiddenSick();
    const priest = g.makeResident(s.id, 'm', 30, 'priest', 'born', s.x, s.y);
    const watcher = g.makeResident(s.id, 'm', 30, 'carpenter', 'born', s.x, s.y);
    priest.homeId = watcher.homeId = other.id;
    // 夕方に夜番を選んだ後、主人公が離れて数字で進める集落になった。
    g.detailed.delete(s.id);
    expect(dawns(60, () => g.watchServed.set(watcher.id, { n: 1, last: g.clock.day }), () => watcher.infectedDay != null)).toBe(true);
    expect(priest.infectedDay).toBeUndefined();
  });
});

describe('初めての出来事と小さな日常（§26 K3）', () => {
  test('住民も、初めて歩いた・言葉を話した・大人になった日が記録に残る', () => {
    const g = commoner();
    const s = g.settlement(Hero.heroOf(g)!.sid)!;
    const baby = g.makeResident(s.id, 'f', 0, 'none', 'born', s.x, s.y);
    Residents.ageUp(g);
    Residents.ageUp(g);
    expect(baby.record.some((n) => n.text === '初めて歩いた。' && n.age === 1)).toBe(true);
    expect(baby.record.some((n) => n.text.startsWith('初めての言葉'))).toBe(true);
  });

  test('昼の集落の中で、本当にいる家族や場所から小さな出来事が起きる。大事にしてきたものほど出やすい', () => {
    const g = commoner();
    const r = Hero.heroOf(g)!;
    const s = g.settlement(r.sid)!;
    g.body.x = s.x; g.body.y = s.y + 20;
    const ms = Events.moments(g, r);
    expect(ms.some((m) => m.value === 'family')).toBe(true);
    let n = 0;
    for (let d = 0; d < 12; d++) {
      g.clock.t = 200;
      Events.daily(g);
      g.clock.day++;
      n = r.record.filter((x) => ms.some((m) => m.text === x.text)).length;
    }
    expect(n).toBeGreaterThan(2);
  });

  test('小さな出来事は、その場にいる家族や見張りが主人公のそばで台詞にする。できごとには出さない（§41）', () => {
    const g = commoner();
    const r = Hero.heroOf(g)!;
    const s = g.settlement(r.sid)!;
    g.body.x = s.x; g.body.y = s.y + 20;
    // 台詞のある出来事の人を、みな主人公のそばへ。
    const ms = Events.moments(g, r).filter((m) => m.who && m.say);
    expect(ms.length).toBeGreaterThan(0);
    for (const m of ms) { m.who!.inside = null; m.who!.x = g.body.x + 20; m.who!.y = g.body.y; m.who!.sayText = null; }
    const logs = g.log.length;
    let spoke = false;
    for (let d = 0; d < 20 && !spoke; d++) {
      g.clock.t = 200;
      Events.daily(g);
      g.clock.day++;
      spoke = ms.some((m) => m.who!.sayText === m.say);
    }
    expect(spoke).toBe(true);
    expect(g.log.length).toBe(logs);
  });
});

describe('同じ季節の子（§26 K4）', () => {
  test('同じ季節に生まれた者と出会うと、互いの記録に残る', () => {
    const g = commoner();
    const r = Hero.heroOf(g)!;
    const p = g.resident(g.life.peers.find((id) => g.resident(id)!.sid !== r.sid)!)!;
    const ps = g.settlement(p.sid)!;
    g.body.x = ps.x; g.body.y = ps.y;
    run(g, 1.5);
    p.task = null; p.path = [];
    g.body.x = p.x; g.body.y = p.y + 10;
    run(g, 1.2);
    expect(Hero.marked(r, 'peers')).toBe(1);
    expect(p.record.some((n) => n.text.includes(r.name))).toBe(true);
  });

  test('獣の姿で出ている者には、変わった所へ行っても出会わない（人の体はどこにもいない。§28）', () => {
    const g = commoner();
    const r = Hero.heroOf(g)!;
    const p = g.resident(g.life.peers.find((id) => g.resident(id)!.sid !== r.sid)!)!;
    const ps = g.settlement(p.sid)!;
    if (p.inside != null) Residents.leave(g, p);
    const prowl = () => { p.inside = PROWLING; p.task = null; p.path = []; }; // 獣の姿で出ている（記録の位置は変わった所のまま）
    g.body.x = ps.x; g.body.y = ps.y;
    run(g, 1.5, { each: prowl });
    expect(Hero.marked(r, 'peers')).toBe(0);
    g.body.x = p.x; g.body.y = p.y + 10;
    run(g, 1.2, { each: prowl });
    expect(Hero.marked(r, 'peers')).toBe(0);
  });
});

describe('生まれの問い：レビューで見つかったこと', () => {
  test('古い記憶の弔いの鐘は、五つの年までに亡くした親だけを名指す', () => {
    const g = new Game(12345, undefined, { birth: 'orphan' });
    const r = Hero.heroOf(g)!;
    const late = r.parents.map((id) => g.resident(id)).filter((p) => p && !p.alive && (p.deathDay ?? 0) > (r.bornDay ?? 0) + 5 * AGE_DAYS);
    expect(late.length).toBeGreaterThan(0);
    const rite = Milestones.memoryQuestion(g, r).choices.find((c) => c.lean === 'rite')!;
    for (const p of late) expect(rite.label).not.toContain(p!.name);
  });

  test('まだ見ぬ土地の縁は、自分の家族には結ばない', () => {
    const g = commoner();
    const r = Hero.heroOf(g)!;
    const mom = livingParent(g);
    for (const o of g.residents) if (o !== r) { o.job = o.job === 'peddler' ? 'farmer' : o.job; o.origin = 'founder'; o.record = o.record.filter((n) => !/生き延びた|逃げ延び/.test(n.text)); }
    mom.record.push({ day: 1, age: 20, text: '灰原が落ちた夜を生き延びた。' });
    const q = Milestones.purposeQuestion(g, r);
    Milestones.answer(g, r, q, q.choices.findIndex((c) => c.gift === 'farBond'));
    expect(r.bondId).not.toBe(mom.id);
  });
});
