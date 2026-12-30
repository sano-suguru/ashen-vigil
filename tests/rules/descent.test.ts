import { expect, test } from 'vitest';
import { Game } from '../../src/game/game';
import { circle, foeStrike, kill, strike } from '../../src/game/combat';
import { spotLook, spotShown, useSpot, usablePortal } from '../../src/game/spots';
import { starChart } from '../../src/game/paths/descent';
import { mechOf } from '../../src/game/mechanisms';
import { angle, dist, flag, forward, mark, spot } from '../../src/game/paths/wayside';
import { saveGame, loadGame } from '../../src/game/save';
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
const hidden = (g: Game, id: string) => !spotShown(g, spot(g, id));
const look = (g: Game, id: string) => spotLook(g, spot(g, id));
const guard = (g: Game) => g.foes.find(f => f.hp > 0 && f.name && g.zone.packs[f.pack - 1]?.name);

const stairs = (g: Game) => usablePortal(g, g.zone.portals.find(p => p.to.endsWith('deep'))!);
const reload = (g: Game) => loadGame(JSON.parse(JSON.stringify(saveGame(g))))!;

function finish(g: Game) {
  const f = guard(g)!;
  kill(g, f, { type: 'cut', dmg: 10000 }, 0);
  if (f.traits.includes('unquiet')) {
    expect(stairs(g)).not.toBe('');
    run(g, 106);
    const again = guard(g)!;
    expect(again.cds.risen).toBeGreaterThan(0);
    kill(g, again, { type: 'cut', dmg: 10000 }, 0);
  }
}
test('横穴の端は待ち伏せを起こさず通れる。真ん中の穴に踏み込むと背後も塞がる', () => {
  const g = enter('gallowsmid');
  for (const id of ['a', 'd', 'y', 'z']) { here(g, id); run(g, 3); }
  expect(stairs(g)).toBe(''); expect(guard(g)).toBeUndefined();
  here(g, 'edge'); run(g, 3);
  expect(guard(g)?.rank).toBe(2);
  const ambush = (h: Game) => new Set(h.foes.filter(f => h.zone.packs[f.pack - 1]?.wake === 'pit').map(q => q.pack));
  expect(ambush(g).size).toBe(3);
  expect(ambush(reload(g)).size).toBe(3);
});

test('水牢では水が引く時を待つ、鎖を絡ませる、番人を討つのいずれでも階段が現れる', () => {
  const g = enter('fortmid');
  here(g, 'reach'); run(g, 80);
  expect(g.mechState.high).toBe(1); expect(stairs(g)).toContain('水');
  g.mechState.t = 9; here(g, 'reach'); run(g, 1);
  expect(stairs(g)).toBe(''); expect(stairs(reload(g))).toBe('');
  const dam = enter('fortmid', 11); tap(dam, 'plug'); expect(stairs(dam)).toBe('');
  const f = enter('fortmid', 17); finish(f); expect(stairs(f)).toBe('');
  for (const k of [dam, g, f]) expect(hidden(k, 'plug')).toBe(true);
  expect(look(g, 'plug')).toEqual(spot(g, 'plug').look);
  expect(look(dam, 'plug')).not.toEqual(look(g, 'plug'));
});

test('従軍の旗を裂くと部隊の違う者だけが斬り合う。番人の一団を倒すまでは下りられない', () => {
  const g = enter('swordsmid'), captain = guard(g)!, other = g.foes.find(q => q.pack !== captain.pack)!;
  const p = mark(g, 'c');
  g.foes = [captain, other];
  const together = () => {
    captain.x = p.x; captain.y = p.y; other.x = p.x + 35; other.y = p.y;
  };
  together(); tap(g, 'seam');
  expect(stairs(g)).toContain(captain.name);
  const before = other.hp;
  g.tick = 29; mechOf('swordsmid')!.tick!(g, 0.01);
  expect(other.hp).toBeLessThan(before); expect(captain.hp).toBeLessThan(captain.max);
  finish(g); expect(stairs(g)).toBe('');
});

test('二軍を分けるのは所属。矢は相手の兵ひとりで止まり、味方や獣には当たらない', () => {
  const g = enter('swordsmid', 42), owner = guard(g)!;
  const companion = g.foes.find(f => f.pack === owner.pack && f !== owner)!;
  const beasts = g.foes.filter(f => f.kind === 'rat');
  expect(beasts.length).toBeGreaterThan(0);
  const [a, b] = g.foes.filter(f => f.kind === 'skeleton' && f.pack !== owner.pack);
  tap(g, 'seam');
  expect(owner.regiment).toBe('post');
  expect(companion.regiment).toBe(owner.regiment);
  expect(a.regiment).toBe('column');
  expect(b.regiment).toBe(a.regiment);
  const mark = { x: owner.x + 64, y: owner.y + 92 };
  for (const f of [a, b, companion, ...beasts]) Object.assign(f, mark);
  const q = circle(mark.x, mark.y, 6);
  expect(foeStrike(g, owner, q, 9, 'pierce', { incoming: 0 })).toBe(true);
  expect([a, b].filter(f => f.hp < f.max)).toHaveLength(1);
  expect(companion.hp).toBe(companion.max);
  for (const f of beasts) {
    expect(f.regiment).toBeUndefined(); expect(f.bait).toBeUndefined(); expect(f.hp).toBe(f.max);
  }
  // 上で移した敵を、次の操作の当たり判定に使う区画に登録する。
  run(g, 1);
  const struck = strike(g, q, { type: 'blunt', dmg: 1 });
  expect(struck).toContain(a); expect(struck).toContain(b);
  expect(a.cds.bait).toBe(0); expect(b.cds.bait).toBe(0);
  mechOf('swordsmid')!.tick!(g, 0.2);
  expect(a.cds.bait).toBe(0);
  mechOf('swordsmid')!.tick!(g, 18);
  expect(owner.regiment).toBeUndefined();
  expect(foeStrike(g, owner, q, 9, 'pierce', { incoming: 0 })).toBe(false);
});

test('橋の塔は左右から射かける。火の攻撃は遠くから火薬樽に届き、次の射撃が止まる', () => {
  const g = enter('bridgemid'), p = spot(g, 'oil');
  here(g, 'c'); run(g, 76); expect(g.tells.some(t => t.omen === 'track')).toBe(true);
  const s = circle(p.x, p.y, 12);
  strike(g, s, { type: 'blunt', dmg: 6 }); expect(hidden(g, 'oil')).toBe(false);
  strike(g, s, { type: 'fire', dmg: 6 }); expect(hidden(g, 'oil')).toBe(true);
  const n = g.mechState.turn; g.foes = []; run(g, 108);
  expect(look(g, 'oil')).toEqual(p.look);
  run(g, 4);
  expect(look(g, 'oil')).toBeTruthy(); expect(look(g, 'oil')).not.toEqual(p.look);
  expect(look(reload(g), 'oil')).toEqual(look(g, 'oil'));
  run(g, 148);
  expect(g.mechState.turn).toBe(n); expect(g.tells).toHaveLength(0);
});

test('樽を点火して半秒後から徒歩で導火線の横へ抜けられる。樽の前で立ち尽くせば一度だけ爆風に当たる', () => {
  const g = enter('bridgemid'), h = g.hero;
  g.foes = []; tap(g, 'oil');
  const full = h.ward;
  run(g, 30); run(g, 92, { my: -1 }); run(g, 119);
  expect(h.ward).toBe(full);
  const k = enter('bridgemid');
  k.foes = []; tap(k, 'oil');
  run(k, 113);
  const left = k.hero.ward;
  expect(left).toBeLessThan(full);
  run(k, 127);
  expect(k.hero.ward).toBe(left);
});

test('耳栓で鐘の打撃を防げる。外すとまた水の波が来る', () => {
  const g = enter('abbeymid'); g.foes = [];
  tap(g, 'wax'); here(g, 'c'); run(g, 65);
  expect(g.tells.some(t => t.omen === 'safe')).toBe(true);
  run(g, 220);
  const a = g.hero.ward;
  tap(g, 'bare'); const c = here(g, 'c'); g.hero.x = c.x + 93;
  g.mechState.bell = 0; run(g, 15); expect(g.tells.some(t => t.omen === 'water')).toBe(true);
  run(g, 58); expect(g.hero.ward).toBeLessThan(a);
});

test('階段に重なった寝台に手が届く。署名で現れたり、横へ引く途中に保存すると元へ戻ったりしない', () => {
  const g = enter('innmid');
  const bed = look(g, 'lift');
  expect(bed).toBeTruthy(); tap(g, 'sign'); expect(look(g, 'lift')).toEqual(bed);
  here(g, 'z'); run(g, 1, { use: true });
  expect(flag(g, 'eleventh')).toBe(1); expect(look(g, 'lift')).toBeUndefined();
  const a = spot(g, 'lift'), b = mark(g, 'tucked');
  run(g, 26);
  expect(g.movingProps[0].x).toBeGreaterThan(b.x + 20); expect(g.movingProps[0].x).toBeLessThan(a.x - 20);
  const midway = reload(g), shortcut = enter('innmid');
  tap(shortcut, 'hook');
  run(g, 52); run(shortcut, 77);
  for (const k of [g, midway, shortcut, reload(shortcut)]) {
    expect(k.movingProps).toHaveLength(1); expect(dist(k.movingProps[0], b)).toBeLessThan(1);
    expect(hidden(k, 'sign')).toBe(true); expect(look(k, 'lift')).toBeUndefined();
    expect(look(k, 'sign')).toBeTruthy(); expect(look(k, 'hook')).toBeTruthy();
  }
});

test('帳場を通す経路と裏口の経路で請求が違う。署名だけでは下りられない', () => {
  const g = enter('innmid');
  expect(hidden(g, 'lift')).toBe(true); tap(g, 'sign'); expect(stairs(g)).toContain('寝台');
  tap(g, 'lift'); expect(stairs(g)).toBe(''); expect(guard(g)).toBeTruthy();
  const k = enter('innmid', 23);
  tap(k, 'hook'); expect(guard(k)).toBeUndefined();
  expect(stairs(reload(k))).toBe(''); expect(hidden(k, 'lift')).toBe(true);
});

test('吊り枝は武器でも切れる。端の細い結び目だけ荷があり、何度撃っても一つ', () => {
  const g = enter('treemid');
  const shot = (i: number) => { const p = spot(g, 'knot' + i); strike(g, circle(p.x, p.y, 8), { type: 'pierce', dmg: 1 }); };
  shot(0); expect(g.tells.some(t => t.omen === 'root')).toBe(true);
  shot(2); shot(2);
  expect(g.drops.filter(q => q.item)).toHaveLength(1); expect(hidden(g, 'knot2')).toBe(true);
});

test('曲げた枝は扇の手前から奥へ一度ずつ薙ぐ。縄の後ろへ抜けた者と振り切った側を巻き込まない', () => {
  const g = enter('treemid'), knot = spot(g, 'knot1'), d = angle(knot, mark(g, 'c'));
  g.foes = [];
  tap(g, 'knot1');
  expect(g.tells.some(t => t.shape === 'arc')).toBe(true);
  const post = (a: number) => foe(g, 'zombie', Math.cos(a + d) * 111, Math.sin(a + d) * 111, { hp: 1e5, still: true });
  const line = [-0.72, 0, 0.72, 1.53].map(post);
  g.placeHero(forward(knot, d, -58));
  const ward = g.hero.ward, hits: number[][] = line.map(() => []);
  for (let i = 0; i < 94; i++) {
    const before = line.map(f => f.hp);
    run(g, 1);
    for (const [j, f] of line.entries()) if (f.hp < before[j]) hits[j].push(i);
  }
  expect(hits.map(a => a.length)).toEqual([1, 1, 1, 0]);
  expect(hits[0][0]).toBeLessThan(hits[1][0]); expect(hits[1][0]).toBeLessThan(hits[2][0]);
  expect(g.hero.ward).toBe(ward); expect(g.movingProps).toHaveLength(0);
  expect(look(reload(g), 'knot1')).toEqual(knot.after);
});

test('寮の四灯目は気配を隠し、五灯目は椅子の主を起こす。消した灯は戻らない', () => {
  const g = enter('chapelmid');
  expect(guard(g)).toBeUndefined(); tap(g, 'wick3'); run(g, 15);
  expect(g.foes.some(f => f.cds.unseen > 0)).toBe(true); tap(g, 'wick4');
  const h = reload(g), p = spot(h, 'wick4');
  expect(guard(h)).toBeTruthy();
  expect(h.zone.lights.filter(l => dist(l, p) < 3 && l.k > 0)).toHaveLength(0);
});

test('石の橇は坂の上から下まで実際に走る。滑車に杭を打つと止まる', () => {
  const g = enter('quarrymid'); here(g, 'c'); g.foes = [];
  run(g, 142); expect(g.movingProps).toHaveLength(1); const p = g.movingProps[0];
  const from = { ...p }; run(g, 310);
  expect(dist(p, from)).toBeGreaterThan(1500); expect(dist(p, mark(g, 'b'))).toBeLessThan(30);
  tap(g, 'brake'); here(g, 'c'); run(g, 249); expect(g.movingProps).toHaveLength(0);
});

test('骨は距離を空けると庇い合えない', () => {
  const g = enter('valleymid'), p = here(g, 'spine');
  const [a, b] = g.foes.filter(f => f.kind === 'skeleton'); g.foes = [a,b];
  a.x = p.x - 51; a.y = b.y = p.y; b.x = a.x - 38; run(g, 11);
  expect(a.cds.shelter).toBeGreaterThan(0);
  b.x -= 328; run(g, 36);
  expect(a.cds.shelter).toBeLessThanOrEqual(0);
});

test('鏡は操作時の照準で光が反射する。星図は階段を使う条件ではない', () => {
  const g = enter('towermid');
  const d = angle(spot(g, 'aim'), mark(g, 'star'));
  g.hero.aim = d + 1; tap(g, 'aim'); expect(flag(g, 'sky')).toBe(0); expect(stairs(g)).toBe('');
  g.hero.aim = d - 0.2; tap(g, 'aim'); expect(flag(g, 'sky')).toBe(1);
  expect(hidden(g, 'aim')).toBe(true);
  expect(look(g, 'aim')?.[2]).toBeCloseTo(d - Math.PI / 2);
  expect(look(reload(g), 'aim')).toEqual(look(g, 'aim'));
});

test('書架を巡る道と死霊を抜ける道があり、青い花から通路の端まで光を遮る物がない', () => {
  for (const seed of [42, 9377, 123456, 77119]) {
    const g = enter('towermid', seed);
    expect(stairs(g)).toBe('');
    const p = starChart(g), z = g.zone;
    expect(z.sees(p.x, p.y, mark(g, 'c').x, mark(g, 'c').y)).toBe(true);
    for (const v of [-p.w, 0, p.w]) {
      for (let t = 0; t <= p.r; t += 6) {
        const q = forward(p, p.dir, t, v);
        if (!z.fits(q.x, q.y, 6)) throw new Error(`${seed} の星図が ${t},${v} で途切れる`);
      }
    }
    const at = (room: string) => z.packs.filter(group => dist(group, mark(g, room)) < 180);
    expect(at('e').map(q => q.name)).toContain('頁を破った写字生');
    expect(at('d').flatMap(p => p.foes).some(q => q.startsWith('wraith'))).toBe(true);
    expect(z.spots.filter(q => q.kind === 'chest' && spotShown(g, q))).toHaveLength(2);
    expect(z.spots.filter(q => q.kind === 'chest' && q.when === 'sky')).toHaveLength(1);
  }
});

test('星図は横切る死霊の火だけを消す。外れた照準、弓、通路の脇、主人公の攻撃は光に吸われない', () => {
  const g = enter('towermid'), at = spot(g, 'aim');
  const d = angle(at, mark(g, 'star'));
  const cross = (g: Game) => {
    const p = starChart(g), a = p.dir + Math.PI / 2;
    const launch = (v: number, look: string, team: 'hero' | 'foe') => g.shoot({
      ...forward(p, p.dir, p.r * 0.55, v), vx: 150 * Math.cos(a), vy: 150 * Math.sin(a), z: 13, r: 5,
      team, look, hit: { type: 'taint', dmg: 5 }, home: look === 'wisp' ? 1.6 : 0,
      ret: false, life: 2, pierce: 0, chain: 0,
    });
    g.takeFx();
    const arrow = launch(-31, 'foearrow', 'foe'), own = launch(-31, 'wisp', 'hero');
    const ghost = launch(-31, 'wisp', 'foe'), far = launch(34, 'wisp', 'foe');
    run(g, 4);
    for (const s of [arrow, own, far]) expect(g.shots.includes(s)).toBe(true);
    const lost = !g.shots.includes(ghost);
    expect(g.takeFx().filter(e => e.k === 'pinhole')).toHaveLength(lost ? 1 : 0);
    g.shots = [];
    return lost;
  };
  g.hero.aim = d - 1; tap(g, 'aim'); expect(cross(g)).toBe(false);
  const dark = g.zone.lights.length;
  g.hero.aim = d; tap(g, 'aim'); expect(cross(g)).toBe(true);
  expect(g.zone.lights.length).toBeGreaterThan(dark);
  expect(g.zone.spots.filter(q => q.kind === 'chest' && spotShown(g, q))).toHaveLength(3);
  const loaded = reload(g);
  expect(loaded.zone.lights).toEqual(g.zone.lights);
  expect(cross(loaded)).toBe(true);
});

test('肉を置くと虫は裏口を目指す。空の手では先に置けない', () => {
  const g = enter('manormid');
  const laden = look(g, 'platter'), door = look(g, 'serve');
  expect(door).toBeTruthy(); expect(laden).toBeTruthy();
  expect(hidden(g, 'serve')).toBe(true); tap(g, 'platter'); run(g, 25);
  expect(look(g, 'platter')).toBeTruthy(); expect(look(g, 'platter')).not.toEqual(laden);
  expect(look(g, 'serve')).toEqual(door);
  for (const k of [g, reload(g)]) {
    const p = k.movingProps.find(p => p.carried)!;
    expect(p).toBeTruthy(); here(k, 'd'); run(k, 1);
    expect(dist(p, k.hero)).toBeLessThan(16);
  }
  const b = g.foes.find(f => f.kind === 'beetle' && f.bait)!;
  expect(b).toBeDefined(); tap(g, 'serve');
  expect(look(g, 'serve')).toBeTruthy(); expect(look(g, 'serve')).not.toEqual(door);
  for (const k of [g, reload(g)]) {
    expect(k.movingProps.some(p => p.carried)).toBe(false);
    expect(look(k, 'serve')).toEqual(look(g, 'serve'));
  }
  expect(dist(b.bait!, spot(g, 'serve'))).toBeLessThan(1); expect(g.drops.some(d => d.item)).toBe(true);
});

test('札を持ち出すと戻しても別の札は選べない。どちらも階下には入れる', () => {
  for (const i of ['draw', 'protest']) {
    const g = enter('cryptmid');
    const box = look(g, 'protest');
    expect(stairs(g)).toContain('札'); tap(g, i);
    const h = reload(g); expect(stairs(h)).toBe('');
    expect(hidden(h, 'draw') && hidden(h, 'protest')).toBe(true);
    expect(!!guard(h)).toBe(i === 'protest');
    expect(look(h, 'draw')).toBeTruthy(); expect(look(h, 'protest')).toBeTruthy();
    if (i === 'draw') { expect(look(h, 'protest')).toEqual(box); continue; }
    expect(look(h, 'protest')).not.toEqual(box);
    for (const k of [g, h]) {
      const patrol = k.foes.filter(f => k.zone.packs[f.pack - 1]?.wake === 'protest');
      expect(patrol.length).toBeGreaterThan(2);
      for (const f of patrol) {
        if (f.kind === 'wraith') expect(f.leash).toBeGreaterThan(2500);
        else expect(dist(f.bait!, mark(k, 'e'))).toBeLessThan(1);
      }
    }
  }
});
