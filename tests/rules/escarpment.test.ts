import { expect, test } from 'vitest';
import { Game } from '../../src/game/game';
import { FOES } from '../../src/game/foes';
import { mechOf } from '../../src/game/mechanisms';
import { spot } from '../../src/game/paths/wayside';
import { circle } from '../../src/game/combat';
import { spotShown, useSpot } from '../../src/game/spots';
import { rollMats } from '../../src/game/death';
import { arena, foe, run } from '../helpers/game';

test('殻を持つ虫を含め、どの敵を瓦礫で潰しても素材を抽選できる', () => {
  const g = arena();
  for (const kind of Object.keys(FOES)) {
    const f = foe(g, kind, 24);
    const count = g.drops.length;
    rollMats(g, f, 3);
    const pile = g.drops.slice(count);
    expect(pile, kind).toHaveLength(3);
    for (const d of pile) {
      expect(d.mat, kind).toBeTruthy();
      expect(d.n, kind).toBeGreaterThan(0);
      if (kind === 'beetle') expect(['iron', 'stone']).toContain(d.mat);
    }
  }
});

function at(id: string, seed = 42) { const g = new Game({ seed }); g.enter('home'); g.enter(id); return g; }
function back(g: Game) { const id = g.zone.id; g.enter('home'); g.enter(id); }
const press = (g: Game, id: string) => useSpot(g, spot(g, id));

test('石切り場では落ちる一枚の形が違う。弓でも支えが外れ、一枚で奥へ行ける', () => {
  const g = at('quarry'), shapes = [];
  for (const id of ['prop0', 'prop1', 'prop2']) {
    const s = spot(g, id);
    expect(g.zone.props.some(p => p.tag === 'stone:' + id)).toBe(true);
    g.landHit(circle(s.x, s.y - 29, 3), { dmg: 14, type: 'pierce' });
    const t = g.tells.find(q => q.omen === 'shadow')!;
    expect(t.dur).toBeGreaterThan(1.4);
    shapes.push([t.shape, t.w, t.dir]);
    if (id === 'prop0') expect(g.flags['quarry/open']).toBeUndefined();
    run(g, 111);
    expect(g.flags['quarry/open']).toBe(1);
    expect(g.zone.props.find(p => p.tag === 'stone:' + id)?.low).toBe(true);
    expect(spotShown(g, s)).toBe(false);
    back(g);
    expect(g.zone.props.find(p => p.tag === 'stone:' + id)?.low).toBe(true);
  }
  expect(new Set(shapes.map(q => q.join('/'))).size).toBe(3);
});

test('崩れる前に離れても、支えだけが消えて道が閉ざされることがない', () => {
  const g = at('quarry', 17);
  press(g, 'prop1'); back(g);
  expect(g.flags['quarry/open']).toBe(1);
  const p = g.zone.mark('bossgate'); expect(g.zone.free(p.x, p.y)).toBe(true);
});

test('王の招集に呼び旗が反映される。骨を奪えば旗は蘇生できない', () => {
  const g = at('valley');
  expect(g.zone.marks.has('bossgate')).toBe(false);
  const flag = g.foes.find(f => g.zone.packs[f.pack - 1]?.guard === 'valley/flag0')!;
  flag.state = 'chase'; const body = { kind: 'archer', id: 28022, x: flag.x, y: flag.y, t: 4, rank: 0, heading: 0, dir: 0, scale: 1, tint: 0, used: false };
  g.bodies.push(body); g.takeCorpse(body);
  const n = g.foes.length; g.tick = 60;
  mechOf('valley')!.tick!(g, 1 / 60); expect(g.foes.length).toBe(n);
  g.bodies.push({ ...body, used: false }); mechOf('valley')!.tick!(g, 1 / 60);
  const f = g.foes[n]; expect(f.kind).toBe('archer'); expect(f.noLoot).toBe(true);
  flag.state = 'dead'; flag.hp = 0; g.onFoeDead(flag); expect(f.hp).toBe(0);
  const king = g.foes.find(q => q.boss === 'bones')!;
  const call = FOES.bones.moves.find(q => q.id === 'muster')!;
  const start = g.foes.length;
  for (const _ of call.run(g, king)) { /* 最後まで */ }
  expect(g.foes.length).toBeGreaterThan(start);
  expect(g.foes.slice(start).some(q => q.kind === 'archer')).toBe(false);
});

test('像は彫像自体が回り、正しい方角と開いた扉が再入場後も残る。扉前の隊はその場で待つ', () => {
  const g = at('tower');
  const look = (k: string) => g.zone.props.find(q => q.tag === 'statue:' + k)!;
  const faces = { king: 2, knight: 1, child: 3 };
  for (const [k, n] of Object.entries(faces)) {
    expect(look(k).rot).toBe(0);
    for (let i = 0; i < n; i++) press(g, k);
    expect(look(k).rot).toBeCloseTo(Math.PI / 2 * n);
    expect(spot(g, k).label).toContain(['門', '火', '墓', '空'][n]);
  }
  expect(g.flags['tower/open']).toBe(1); back(g);
  for (const [k, n] of Object.entries(faces)) {
    expect(look(k).rot).toBeCloseTo(Math.PI / 2 * n);
    expect(spotShown(g, spot(g, k))).toBe(false);
  }
  const guard = g.foes.filter(q => g.zone.packs[q.pack - 1]?.wake === 'aligned');
  expect(guard).toHaveLength(5); expect(guard.every(q => q.state === 'sleep')).toBe(true);
});

test('水はそれぞれの棟だけに流れる。犬舎の水で犬が減り、書庫の箱には厨房の水が要る', () => {
  const g = at('manor'), coffer = spot(g, 'letters');
  const flames = [g.zone.mark('kitchens'), g.zone.mark('chapel')];
  for (const p of flames) g.foePatch('fire', p.x, p.y, 30, 4, 15);
  expect(g.zone.marks.has('bossgate')).toBe(false);
  press(g, 'well1');
  expect(spotShown(g, coffer)).toBe(false);
  expect(g.patches.map(p => p.x)).toEqual([flames[0].x]);
  const m = FOES.manor.moves.find(q => q.id === 'hounds')!, f = g.foes.find(q => q.boss === 'manor')!, n = g.foes.length;
  for (const _ of m.run(g, f)) { /* 犬を放す */ }
  expect(g.foes.slice(n).map(q => q.kind)).toEqual(['dog']);
  press(g, 'well0');
  expect(g.patches).toHaveLength(0); expect(spotShown(g, coffer)).toBe(true);
});

test('三本の旗が王に貸す兵を、谷でも先に見られる。旗手や鎧を何人も重ねない', () => {
  const g = at('valley');
  for (const flag of g.foes.filter(q => q.kind === 'boneflag')) {
    const i = Number(g.zone.packs[flag.pack-1].guard!.slice(-1));
    expect(flag.tint).toBe(i);
    expect(flag.traits).toEqual([]);
    flag.state = 'chase';
    for (let j=0; j<3; j++) {
      flag.cds.lift = 0;
      g.bodies.push({ kind:'skeleton', id:g.nextId(), x:flag.x, y:flag.y, t:5, rank:0, heading:0, dir:0, scale:1, tint:0, used:false });
      g.tick += 60;
      const n = g.foes.length;
      mechOf('valley')!.tick!(g,1/60);
      expect(g.foes[n]?.kind).toBe(j < (i===0 ? 2 : 1) ? ['archer','banner','armor'][i] : 'skeleton');
      expect(g.foes[n].noLoot).toBe(true);
    }
    g.onFoeDead(flag);
    expect(g.foes.some(q => q.pack === flag.pack && q.noLoot && q.hp > 0)).toBe(false);
    flag.state = 'dead'; flag.hp = 0;
  }
});
