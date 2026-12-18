// 行き先の印（設計書 §31）：運んでいる資源・担いでいる亡骸・連れている人の届け先・画面端の矢印・F の表示・初めて拾った時の助言。
import { describe, expect, test } from 'vitest';
import * as Marks from '../../src/game/marks';
import * as Funeral from '../../src/game/funeral';
import * as Residents from '../../src/game/residents';
import * as Travel from '../../src/game/travel';
import { findTarget, promptText } from '../../src/interact';
import { inRing } from '../../src/game/settlement';
import { ringR } from '../../src/game/ring';
import { isGate, bodyRect } from '../../src/game/buildings';
import type { Settlement } from '../../src/game/types';
import type { Game } from '../../src/game/game';
import { newGame, run, teleport, place, toDay, fieldSpot, fencedOf, adultOf, addAdults, clearFallen } from '../helpers/game';

/** 柵と門のある集落（始まりの柵の村）を主人公の集落にする（印のテストだけのため。時を進めると戻る）。 */
function fenced(g: Game): Settlement {
  const s = fencedOf(g);
  g.homeSid = s.id;
  return s;
}

/** 集落の柵のすぐ外に置く（時を進めると主人公の集落が戻るので、置くだけ）。 */
function outside(g: Game, s: Settlement): void {
  place(g, s.x + ringR(s) + 90, s.y);
}

/** 主人公の集落の外の野に立たせる。 */
function inField(g: Game): void {
  const spot = fieldSpot(g, g.home, 600);
  teleport(g, spot.x, spot.y);
}

describe('資源の届け先', () => {
  test('何も運んでいなければ印は出ない', () => {
    const g = newGame();
    inField(g);
    expect(Marks.destinations(g)).toEqual({ marks: [], arrow: null });
  });

  test('鉄を運んでいれば、自分の集落の門に鉄のアイコンが出て、矢印もそこへ向く', () => {
    const g = newGame();
    const home = fenced(g);
    outside(g, home);
    g.body.carrying = { iron: 4 };
    const { marks, arrow } = Marks.destinations(g);
    const gate = marks.find((m) => m.sid === home.id && m.what === 'gate')!;
    expect(gate.icons).toEqual(['iron']);
    expect(g.bOf(home).some((b) => isGate(b.type) && b.x === gate.x && b.y === gate.y)).toBe(true);
    expect(arrow).toBe(gate);
    // 自分の集落の倉庫・聖堂には出ない（柵に入れば納まるため）。
    expect(marks.some((m) => m.sid === home.id && m.what === 'store')).toBe(false);
  });

  test('門の印は、門のうち主人公に近い方に出る', () => {
    const g = newGame();
    const home = fenced(g);
    g.body.carrying = { wood: 2 };
    const gates = g.bOf(home).filter((b) => isGate(b.type) && b.progress >= 1);
    expect(gates.length).toBeGreaterThan(1);
    for (const gt of gates) {
      place(g, home.x + (gt.x - home.x) * 1.8, home.y + (gt.y - home.y) * 1.8);
      const m = Marks.destinations(g).marks.find((o) => o.what === 'gate')!;
      expect([m.x, m.y]).toEqual([gt.x, gt.y]);
    }
  });

  test('柵のない集落では、門の代わりに聖堂の上に出る', () => {
    const g = newGame();
    inField(g);
    expect(g.bOf(g.home).some((b) => isGate(b.type))).toBe(false);
    g.body.carrying = { iron: 1 };
    const ch = g.bOf(g.home).find((b) => b.type === 'chapel')!;
    const m = Marks.destinations(g).arrow!;
    expect([m.x, m.y, m.icons]).toEqual([ch.x, ch.y, ['iron']]);
  });

  test('食料だけなら門には出ず、倉庫か聖堂に出る', () => {
    const g = newGame();
    inField(g);
    g.body.carrying = { food: 3 };
    const { marks } = Marks.destinations(g);
    expect(marks.some((m) => m.what === 'gate')).toBe(false);
    const own = marks.filter((m) => m.sid === g.home.id);
    expect(own.length).toBeGreaterThan(0);
    for (const m of own) {
      expect(m.what).toBe('store');
      expect(m.icons).toEqual(['food']);
      const b = g.bOf(g.home).find((o) => o.x === m.x && o.y === m.y)!;
      expect(['chapel', 'storehouse']).toContain(b.type);
    }
  });

  test('鉄と食料を運んでいれば、門には鉄だけ、自分の倉庫・聖堂には食料だけが出る', () => {
    const g = newGame();
    const home = fenced(g);
    outside(g, home);
    g.body.carrying = { iron: 2, food: 2 };
    const { marks } = Marks.destinations(g);
    expect(marks.find((m) => m.what === 'gate')?.icons).toEqual(['iron']);
    const stores = marks.filter((o) => o.sid === home.id && o.what === 'store');
    expect(stores.length).toBeGreaterThan(0);
    for (const m of stores) expect(m.icons).toEqual(['food']);
  });

  test('ほかの集落は、訪れて知るまでは印が出ず、知れば聖堂・倉庫に運んでいる物すべてのアイコンが出る', () => {
    const g = newGame();
    const vs = fencedOf(g);
    inField(g);
    g.body.carrying = { iron: 2, herb: 1 };
    expect(Marks.destinations(g).marks.some((m) => m.sid === vs.id)).toBe(false);
    teleport(g, vs.x, vs.y + 40);
    run(g, 1);
    expect(vs.seen).toBeTruthy();
    const ms = Marks.destinations(g).marks.filter((m) => m.sid === vs.id);
    expect(ms.length).toBeGreaterThan(0);
    for (const m of ms) {
      expect(m.what).toBe('store');
      expect(m.icons).toEqual(['iron', 'herb']);
    }
  });

  test('食料だけなら、矢印は自分の集落かほかの知っている集落の、一番近い倉庫・聖堂へ向く', () => {
    const g = newGame();
    const vs = fencedOf(g);
    vs.seen = { day: 1, pop: 1, stage: 0, watch: 0, knight: false, fallen: false } as typeof vs.seen;
    g.body.carrying = { food: 3 };
    place(g, g.home.x + 300, g.home.y);
    expect(Marks.destinations(g).arrow?.sid).toBe(g.home.id);
    place(g, vs.x + 300, vs.y);
    expect(Marks.destinations(g).arrow?.sid).toBe(vs.id);
  });

  test('落ちた集落には印が出ない', () => {
    const g = newGame();
    inField(g);
    g.body.carrying = { iron: 1 };
    g.home.fallen = true;
    expect(Marks.destinations(g).marks.some((m) => m.sid === g.home.id)).toBe(false);
  });

  test('柵に入って納めれば、印は消える', () => {
    const g = newGame();
    g.body.carrying = { stone: 3 };
    teleport(g, g.home.x, g.home.y + 20);
    expect(inRing(g.home, g.body.x, g.body.y, -8)).toBe(true);
    run(g, 0.2);
    expect(Marks.destinations(g).marks).toEqual([]);
  });
});

describe('F の表示', () => {
  /** 建物の前に立たせて、表示の言葉を返す。 */
  function promptAt(g: Game, type: 'storehouse' | 'chapel', sid = g.home.id): string {
    const b = g.buildings.find((o) => o.sid === sid && o.type === type && o.progress >= 1)!;
    teleport(g, b.x, bodyRect(b).y1 + 4); // 触る距離は体（壁と軒）の縁から測る
    // 話しかけられる人が近くにいれば表示がそちらに取られるので、離しておく。
    for (const r of g.residents) if (Math.hypot(r.x - b.x, r.y - b.y) < 120) { r.x += 400; r.y += 400; }
    for (const n of g.npcs) if (Math.hypot(n.x - b.x, n.y - b.y) < 120) { n.x += 400; n.y += 400; }
    const t = findTarget(g);
    expect(t?.kind).toBe('building');
    return promptText(t!, g).text;
  }

  test('ほかの集落の聖堂では「F：（格の名前）に納める」になる', () => {
    const g = newGame();
    const vs = fencedOf(g);
    g.body.carrying = { iron: 2 };
    expect(promptAt(g, 'chapel', vs.id)).toBe('F：木の礼拝堂に納める');
  });

  test('自分の集落では、食料を運んでいる時だけ「納める」になり、運んでいなければ「調べる」', () => {
    const g = newGame();
    expect(promptAt(g, 'chapel')).toBe('F：聖堂を調べる');
    g.body.carrying = { food: 2 };
    expect(promptAt(g, 'chapel')).toBe('F：聖堂に納める');
  });
});

describe('亡骸の届け先', () => {
  function shouldered(g: Game): ReturnType<typeof Funeral.corpseOf> {
    addAdults(g, g.home, 4);
    const v = adultOf(g, g.home)!;
    Residents.die(g, v, '旅の夜に屍者に襲われた');
    const c = g.corpses.find((o) => o.rid === v.id)!;
    const spot = fieldSpot(g, g.home, 600);
    c.x = spot.x; c.y = spot.y;
    teleport(g, c.x, c.y);
    expect(Funeral.shoulder(g, c)).toBeNull();
    return c;
  }

  test('担いでいれば墓地の入り口に亡骸のアイコンが出て、矢印はその人の集落へ向く', () => {
    const g = newGame();
    toDay(g);
    shouldered(g);
    const { marks, arrow } = Marks.destinations(g);
    const gp = Funeral.graveplots(g, g.home)[0];
    const m = marks.find((o) => o.sid === g.home.id && o.what === 'rite')!;
    expect([m.x, m.y]).toEqual([gp.x, gp.y + gp.d / 2]);
    expect(m.icons).toEqual(['corpse']);
    expect(arrow?.sid).toBe(g.home.id);
    expect(marks.every((o) => o.what === 'rite')).toBe(true);
  });

  test('墓地も灰の碑もない集落では、聖堂の上に出る', () => {
    const g = newGame();
    toDay(g);
    shouldered(g);
    for (const b of g.bOf(g.home).filter((o) => o.type === 'graveplot' || o.type === 'ashstele')) g.removeBuilding(b);
    const ch = g.bOf(g.home).find((b) => b.type === 'chapel')!;
    const own = Marks.destinations(g).marks.filter((o) => o.sid === g.home.id);
    expect(own.map((o) => [o.x, o.y])).toEqual([[ch.x, ch.y]]);
  });

  test('下ろせば印は消える', () => {
    const g = newGame();
    toDay(g);
    shouldered(g);
    Funeral.lowerCorpse(g);
    expect(Marks.destinations(g).marks).toEqual([]);
  });
});

describe('連れている人の届け先', () => {
  test('移り住む人を連れていれば、行き先の集落の門に人のアイコンが出て、矢印もそこへ向く', () => {
    const g = newGame();
    const vs = fencedOf(g);
    const r = g.rOf(g.home).find((o) => o.age >= 15)!;
    Travel.startTrip(g, r, 'migrant', vs, vs.x, vs.y);
    Travel.follow(g, r, true);
    const { marks, arrow } = Marks.destinations(g);
    expect(marks).toHaveLength(1);
    expect(marks[0].sid).toBe(vs.id);
    expect(marks[0].what).toBe('gate');
    expect(marks[0].icons).toEqual(['people']);
    expect(arrow).toBe(marks[0]);
  });

  test('連れている人と資源の門が同じなら、一つの印にアイコンが並び、矢印は連れている人を先にする', () => {
    const g = newGame();
    inField(g);
    const r = g.rOf(g.home).find((o) => o.age >= 15)!;
    Travel.startTrip(g, r, 'migrant', g.home, g.home.x, g.home.y, { follow: true });
    const vs = fencedOf(g);
    g.body.carrying = { iron: 1 };
    vs.seen = { day: 1, pop: 1, stage: 0, watch: 0, knight: false, fallen: false } as typeof vs.seen;
    const { marks, arrow } = Marks.destinations(g);
    const gate = marks.filter((m) => m.what === 'gate');
    expect(gate).toHaveLength(1);
    expect(gate[0].icons).toEqual(['people', 'iron']);
    expect(arrow).toBe(gate[0]);
  });

  test('開拓者を連れていれば、新しい集落を開く地点に人のアイコンが出る', () => {
    const g = newGame();
    inField(g);
    const r = g.rOf(g.home).find((o) => o.age >= 15)!;
    Travel.startTrip(g, r, 'pioneer', undefined, g.body.x + 900, g.body.y, { follow: true });
    const { marks, arrow } = Marks.destinations(g);
    expect(marks).toHaveLength(1);
    expect([marks[0].x, marks[0].y, marks[0].icons]).toEqual([g.body.x + 900, g.body.y, ['people']]);
    expect(arrow).toBe(marks[0]);
  });

  test('行き先の集落が落ちた旅には、行き先の印を出さない（主人公は行き先を変えられない）', () => {
    const g = newGame();
    const vs = fencedOf(g);
    const r = g.rOf(g.home).find((o) => o.age >= 15)!;
    Travel.startTrip(g, r, 'migrant', vs, vs.x, vs.y, { follow: true });
    expect(Marks.followerDest(g, r.id)?.id).toBe(vs.id);
    vs.fallen = true;
    expect(Marks.followerDest(g, r.id)).toBeUndefined();
  });
});

describe('初めて資源を拾った時の助言', () => {
  test('野で拾った物を運んでいれば、近くの住民が一度だけ納め方を教える', () => {
    const g = newGame();
    clearFallen(g);
    toDay(g);
    g.tipsSeen = ['dusk', 'corpse', 'bite', 'wound', 'ruin', 'altar', 'town', 'work'];
    g.body.carrying = { wood: 2 };
    // 村の中では柵で納まってしまうので、柵のすぐ外で、住民を一人そばに立たせる。
    const gt = g.home.gates[0];
    const dx = gt.x - g.home.x, dy = gt.y - g.home.y, len = Math.hypot(dx, dy);
    teleport(g, gt.x + (dx / len) * 60, gt.y + (dy / len) * 60);
    const r = adultOf(g, g.home)!;
    r.x = g.body.x + 20; r.y = g.body.y; r.inside = null;
    run(g, 1, { until: () => g.tipsSeen.includes('carry') });
    expect(g.tipsSeen).toContain('carry');
    expect(g.log.some((l) => l.text.includes('柵の内に入れば'))).toBe(true);
  });

  test('蓄えから受け取った食料だけでは言わない', () => {
    const g = newGame();
    toDay(g);
    g.body.carrying = { food: 5 };
    run(g, 2);
    expect(g.tipsPending).not.toContain('carry');
    expect(g.tipsSeen).not.toContain('carry');
  });

  test('家のない主人公（自分の集落が落ちた）には言わない', () => {
    const g = newGame();
    toDay(g);
    g.home.fallen = true;
    g.body.carrying = { wood: 2 };
    run(g, 2);
    expect(g.tipsPending).not.toContain('carry');
    expect(g.tipsSeen).not.toContain('carry');
  });
});
