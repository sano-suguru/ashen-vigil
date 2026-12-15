// 主人公の呼び方（設計書 §31）：住民の言葉と案内の文は、主人公が騎士かどうかで呼び方を変える。
// 集落の騎士の言葉はその集落に騎士がいる時だけ、主人公が戦える前提の言葉は戦える時だけ言う。
import * as Miasma from '../../src/game/miasma';
import { describe, expect, test } from 'vitest';
import type { Game } from '../../src/game/game';
import type { Resident } from '../../src/game/types';
import { Rng } from '../../src/core/rng';
import { pickLine, type LineContext } from '../../src/game/lines';
import * as Hero from '../../src/game/hero';
import * as Oath from '../../src/game/oath';
import * as Npc from '../../src/game/npc';
import * as Funeral from '../../src/game/funeral';
import * as Records from '../../src/game/records';
import * as Residents from '../../src/game/residents';
import { follow, startTrip } from '../../src/game/travel';
import { canReach } from '../../src/game/settlement';
import { damageUndead, strikeByHero } from '../../src/game/undead';
import { newGame, teleport, toDay, addAdults, adultOf, nearestRuin, slayLord } from '../helpers/game';

const KNIGHT_HERE = '騎士様がいなければ、とうに終わっていた。';
const SPEAR = '槍はあんたほど上手くは振れないがね。';

/** 大人を足した集落で、昼から始める。主人公は騎士でなく（農夫）、集落に NPC の騎士もいない。 */
function village(): Game {
  const g = newGame();
  addAdults(g, g.home, 8);
  teleport(g, g.home.x, g.home.y + 40);
  toDay(g);
  const r = Hero.heroOf(g)!;
  r.job = 'farmer';
  r.sid = g.home.id;
  Hero.refreshBody(g);
  for (const n of Oath.knightsOf(g, g.home)) Npc.fall(g, n, '確かめのため');
  g.residentsChanged();
  return g;
}

/** 主人公を、自分の集落の聖堂に誓った騎士にする。 */
function knight(g: Game): Resident {
  const r = Hero.heroOf(g)!;
  r.job = 'knight';
  Hero.refreshBody(g);
  g.residentsChanged();
  return r;
}

/** 多くのシードで言葉を引き、出た物をすべて集める。 */
function lines(c: LineContext): Set<string> {
  const out = new Set<string>();
  for (let seed = 1; seed <= 3000; seed++) out.add(pickLine(new Rng(seed), c));
  return out;
}

describe('住民のつぶやき（§31）', () => {
  const base: LineContext = { job: 'watchman', age: 30, night: false, hungry: false, hurt: false, grieving: false };

  test('集落の騎士の言葉は、その集落に騎士がいる時だけ言う', () => {
    expect(lines({ ...base, knightHere: false })).not.toContain(KNIGHT_HERE);
    expect(lines({ ...base, knightHere: true })).toContain(KNIGHT_HERE);
  });

  test('見張りの「槍はあんたほど」は、主人公が見張りより戦える時だけ言う', () => {
    expect(lines({ ...base, hero: { call: 'ハインツ', outfights: false } })).not.toContain(SPEAR);
    expect(lines({ ...base })).not.toContain(SPEAR);
    expect(lines({ ...base, hero: { call: 'ハインツ', outfights: true } })).toContain(SPEAR);
  });

  test('白髪の人だけが最期の季節を思う言葉を言う。体の衰え（「膝が痛む」）は誰も語らない（§33 の 18）', () => {
    const GREY = '髪が白くなった。この季節が、最後の季節になるだろう。';
    expect(lines({ ...base })).not.toContain(GREY);
    expect(lines({ ...base, grey: true })).toContain(GREY);
    for (const c of [base, { ...base, job: 'none' as const, age: 8 }, { ...base, job: 'none' as const, age: 30, grey: true }]) {
      expect([...lines(c)].some((l) => l.includes('膝が痛む'))).toBe(false);
    }
  });

  test('子どもは主人公に合わせて呼ぶ（騎士なら「騎士様」、そうでなければ名前）', () => {
    const child = { ...base, job: 'none' as const, age: 8 };
    const plain = lines({ ...child, hero: { call: 'ハインツ', outfights: false } });
    expect(plain).toContain('ハインツ、外の話を聞かせて。');
    expect([...plain].some((l) => l.startsWith('騎士様、'))).toBe(false);
    expect(lines({ ...child, hero: { call: '騎士様', outfights: true } })).toContain('騎士様、外の話を聞かせて。');
  });

  test('住民の一言：騎士のいない集落で、騎士でない弱い主人公には、騎士の前提の言葉を言わない', () => {
    const g = village();
    const hr = Hero.heroOf(g)!;
    hr.skills = { ...hr.skills, fight: 0 };
    const watch = adultOf(g, g.home)!;
    watch.job = 'watchman';
    watch.skills = { ...watch.skills, fight: 50 };
    const kid = g.rOf(g.home).find((r) => r.age < 15 && r !== hr) ?? addAdults(g, g.home, 1)[0];
    kid.age = Math.min(kid.age, 9);
    const heard = new Set<string>();
    for (let i = 0; i < 400; i++) {
      g.lineBag.length = 0;
      heard.add(Residents.lineFor(g, watch));
      heard.add(Residents.lineFor(g, kid));
    }
    expect(heard).not.toContain(SPEAR);
    expect([...heard].some((l) => l.includes('騎士様'))).toBe(false);
    expect(heard).toContain(`${hr.name}、外の話を聞かせて。`);
  });

  test('住民の一言：主人公が騎士なら、騎士の言葉も見張りの言葉も言う', () => {
    const g = village();
    knight(g);
    const watch = adultOf(g, g.home)!;
    watch.job = 'watchman';
    watch.skills = { ...watch.skills, fight: 90 };
    const heard = new Set<string>();
    for (let i = 0; i < 600; i++) {
      g.lineBag.length = 0;
      heard.add(Residents.lineFor(g, watch));
    }
    expect(heard).toContain(SPEAR);
    expect(heard).toContain(KNIGHT_HERE);
  });
});

describe('主人公のした事を語る言葉（§31）', () => {
  /** 亡骸を担いで墓地まで運び、弔わせる。 */
  function carryHome(g: Game): Resident {
    g.home.stock.wood = 40;
    const v = adultOf(g, g.home)!;
    Residents.die(g, v, '旅の夜に屍者に襲われた');
    const c = g.corpses.find((o) => o.rid === v.id)!;
    teleport(g, c.x, c.y);
    expect(Funeral.shoulder(g, c)).toBeNull();
    const gp = Funeral.graveplots(g, g.home)[0];
    teleport(g, gp.x, gp.y + gp.d / 2 + 14);
    Funeral.lowerCorpse(g, g.home);
    for (let i = 0; i < 8000 && v.rest == null; i++) g.update(1 / 20, null);
    expect(v.rest === 'buried' || v.rest === 'burned').toBe(true);
    return v;
  }

  test('騎士でない主人公が担いで帰れば「あんた」、騎士なら「騎士様」と言う', () => {
    const g = village();
    const v = carryHome(g);
    const said = Records.memoryLines(g, g.home).filter((l) => l.includes(v.name) && l.includes('担いで'));
    expect(said.some((l) => l.startsWith('あんたが'))).toBe(true);
    expect(said.some((l) => l.includes('騎士'))).toBe(false);

    const g2 = village();
    knight(g2);
    const v2 = carryHome(g2);
    expect(Records.memoryLines(g2, g2.home).some((l) => l.includes(v2.name) && l.startsWith('騎士様が'))).toBe(true);
  });

  test('前の主人公がした事は、その人の名前で語る', () => {
    const g = village();
    const v = adultOf(g, g.home)!;
    g.deeds.push({ kind: 'buried', day: g.clock.day, rid: v.id, sid: g.home.id, hero: { rid: -5, name: 'ベルント', knight: false } });
    g.deeds.push({ kind: 'buried', day: g.clock.day, rid: v.id, sid: g.home.id, hero: { rid: -6, name: 'オットー', knight: true } });
    const said = Records.memoryLines(g, g.home);
    expect(said).toContain(`ベルントが${v.name}を担いで帰ってきてくれた。これで、あの人も眠れる。`);
    expect(said).toContain(`騎士オットー様が${v.name}を担いで帰ってきてくれた。これで、あの人も眠れる。`);
  });

  test('起き上がった者を主人公が斬れば、その時の主人公の呼び方で語る', () => {
    const g = village();
    const hr = Hero.heroOf(g)!;
    const v = adultOf(g, g.home)!;
    Residents.die(g, v, '屍者に襲われた');
    const c = g.corpses.find((o) => o.rid === v.id)!;
    Funeral.rise(g, c);
    const u = g.undead.find((o) => o.rid === v.id)!;
    strikeByHero(g, true);
    damageUndead(g, u, 999, 0, 0);
    strikeByHero(g, false);
    expect(v.rest).toBe('slain');
    expect(Funeral.restText(g, v)).toBe(`屍者となり、${hr.name}に討たれた。`);
    const said = Records.memoryLines(g, g.home).filter((l) => l.includes(`起き上がった${v.name}`));
    expect(said).toEqual([`起き上がった${v.name}を、あんたが斬ってくれた。……ありがとう、とは言えなかった。`]);
  });

  test('流れ者の噂では、騎士でない主人公を「○○という人」と語る', () => {
    const g = village();
    g.deeds.length = 0;
    g.deeds.push({ kind: 'slain', day: 1, rid: adultOf(g, g.home)!.id, hero: { rid: 1, name: 'ベルント', knight: false } });
    const story = Records.eventStory(g);
    expect(story).toContain('ベルントという人が斬ったと聞いた');
    expect(story).not.toContain('騎士');
  });

  test('流れ者の噂では、討たれた騎士を屍騎士と語る（騎士は屍騎士として起き上がる。§29）', () => {
    const g = village();
    const v = adultOf(g, g.home)!;
    v.job = 'knight';
    g.deeds.length = 0;
    g.deeds.push({ kind: 'slain', day: 1, rid: v.id, hero: { rid: 1, name: 'ベルント', knight: false } });
    expect(Records.eventStory(g)).toContain(`屍騎士になった${v.name}`);
  });

  test('騎士でない主人公が主を討てば、噂でも騎士とは言わない', () => {
    const g = village();
    const hr = Hero.heroOf(g)!;
    const site = nearestRuin(g);
    g.deeds.length = 0;
    slayLord(g, site);
    const d = g.deeds.find((o) => o.kind === 'altar')!;
    expect(d.hero).toEqual({ rid: hr.id, name: hr.name, knight: false });
    g.lineBag.length = 0;
    // 主を討つと「鎮まった」噂も生まれ、どれを語るかは乱数で選ぶので、語れる噂を全部引き出して確かめる。
    const stories: string[] = [];
    for (let st = Records.eventStory(g); st != null && stories.length < 50; st = Records.eventStory(g)) stories.push(st);
    expect(stories).toContain(`${hr.name}という人が${Miasma.sourceTitle(site)}を${Miasma.quell(site).did}と聞いた。`);
    for (const st of stories) expect(st).not.toContain('騎士');
  });
});

describe('案内の文と助言（§31）', () => {
  test('人を連れていく文は、騎士なら「騎士」、そうでなければ主人公の名前で書く', () => {
    const g = village();
    const hr = Hero.heroOf(g)!;
    const r = g.rOf(g.home).find((o) => o.age >= 15 && o !== hr)!;
    const other = g.settlements.find((s) => s.id !== g.home.id && !s.fallen && !s.holy && canReach(g, r.x, r.y, s))!;
    startTrip(g, r, 'migrant', other, other.x, other.y);
    const msg = follow(g, r, true);
    expect(msg).toContain(`${hr.name}の後についてくる`);
    expect(msg).not.toContain('騎士');

    const g2 = village();
    knight(g2);
    const other2 = g2.settlements.find((s) => s.id !== g2.home.id && !s.fallen)!;
    const r2 = g2.rOf(g2.home).find((o) => o.age >= 15 && o.id !== g2.body.rid)!;
    startTrip(g2, r2, 'migrant', other2, other2.x, other2.y);
    expect(follow(g2, r2, true)).toContain('騎士の後についてくる');
  });

  test('助言とつぶやきの呼び方は、同じ物（誓いを立てたか）で分ける', () => {
    const g = village();
    expect(Hero.youCall(g)).toBe('あんた');
    expect(Hero.heroCall(g)).toBe(Hero.heroOf(g)!.name);
    knight(g);
    expect(Hero.youCall(g)).toBe('騎士様');
    expect(Hero.heroCall(g)).toBe('騎士');
  });
});
