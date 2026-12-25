// 探索場所ごとの仕掛け。動かした物の印から、扉・水・床の様子を決める（入り直しても同じ様子になる）。
import type { Game } from './game';
import type { Foe, Wound } from './types';
import type { Spot } from '../world/zone';
import { FREE, SHUT } from '../world/zone';
import { BYWAY_LIST, type Trick } from '../world/gen/sites/byway';
import { DEEP_LIST, MID_LIST } from '../world/gen/sites/deep';
import { circle, foeStrike, strike } from './combat';
import { dmgOf } from './foes';
import { foeDmg } from './scale';

export interface Mech {
  enter?(g: Game): void;
  tick?(g: Game, dt: number): void;
  use?(g: Game, s: Spot): void;
  boss?(g: Game, f: Foe): void;
  /** 番の付いた群れ（pack.guard）を倒した。 */
  won?(g: Game, guard: string): void;
  /** まだ触れても進まない物か（順のある仕掛け）。自動プレイが、手がかりを読んだ人のように順を守るのに使う。 */
  wait?(g: Game, id: string): boolean;
}
const done = (g: Game, ids: readonly string[]): number => ids.filter((i) => g.flags[`${g.zone.id}/${i}`]).length;
/** 主の間の扉を開ける。 */
export function openGate(g: Game, quiet = false): void {
  const z = g.zone, m = z.marks.get('bossgate');
  z.open('bossgate');
  for (let k = 0; k < z.nav.length; k++) if (z.nav[k] === SHUT) z.nav[k] = FREE;
  z.navStamp++;
  g.flags[`${z.id}/open`] = 1;
  if (!quiet) { g.fx({ k: 'gateopen', x: m?.x ?? g.hero.x, y: m?.y ?? g.hero.y }); g.note('奥の門が開いた。', 'place'); }
}
/** 決まった数だけ動かすと奥が開く仕掛け。 */
const all = (ids: readonly string[]): Mech => ({
  enter(g) { if (done(g, ids) >= ids.length) openGate(g, true); },
  use(g, s) { if (!ids.includes(s.id)) return; const n = done(g, ids); if (n >= ids.length) openGate(g); else g.note(`あと ${ids.length - n}。`, 'info'); },
});
const flagged = (g: Game, id: string): boolean => !!g.flags[`${g.zone.id}/${id}`];
/** 波を起こす。途中で離れて回し直した時は、経験も物も持たない（出入りで稼げるのを無くす）。 */
const wave = (g: Game, id: string): void => { const key = `${g.zone.id}/came:${id}`, again = !!g.flags[key], from = g.foes.length; g.flags[key] = 1; spawnWake(g, id); if (again) for (const f of g.foes.slice(from)) f.noLoot = true; };
const spawnWake = (g: Game, id: string): void => { g.zone.packs.forEach((p, i) => { if (p.wake === id && !(p.boss && g.flags[`slain:${p.boss}`])) g.spawnPack(i, true); }); };
/** 巻上機：回し始めてから橋が下りるまで、寄せる群れをしのぐ。途中で離れると、回し直しになる。 */
const CRANK = 26;
const BRIDGE: Mech = {
  enter(g) { if (done(g, ['crank0', 'crank1']) >= 2) openGate(g, true); },
  use(g, s) { delete g.flags[`${g.zone.id}/${s.id}`]; if (g.mechState.on) return; g.mechState = { on: 1 + +s.id.slice(5), t: 0, x: s.x, y: s.y, wave: 0 }; g.note('橋が下りるまで、ここを離れるな。', 'warn'); },
  tick(g, dt) {
    const crank = g.mechState;
    if (!crank.on) return;
    const id = `crank${crank.on - 1}`;
    const h = g.hero, near = Math.hypot(h.x - crank.x, h.y - crank.y) < 230;
    if (h.dead > 0) { g.mechState = {}; return; }
    if (near) crank.t += dt;
    if (g.tick % 60 === 0) g.fx({ k: 'crank', x: crank.x, y: crank.y, n: crank.t / CRANK });
    if (crank.wave < 3 && crank.t >= [0.5, 8, 16][crank.wave]) { wave(g, `${id}w${crank.wave}`); crank.wave++; }
    if (crank.t < CRANK) return;
    g.flags[`${g.zone.id}/${id}`] = 1; g.mechState = {};
    const n = done(g, ['crank0', 'crank1']);
    if (n >= 2) openGate(g); else { g.fx({ k: 'gateopen', x: h.x, y: h.y }); g.note('片側が下りた。もう一つある。', 'place'); }
  },
};
/** 剣の塚：三本とも抜くと、塚が起き上がる。 */
const SWORDS = ['sword0', 'sword1', 'sword2'];
const BELLS = ['belllow', 'bellcrack', 'bellthin'], LAMPS = ['lamp0', 'lamp1', 'lamp2', 'lamp3', 'lamp4'], SNUFFS = ['snuff0', 'snuff1', 'snuff2', 'snuff3', 'snuff4'], PROPS = ['prop0', 'prop1', 'prop2'], WELLS = ['well0', 'well1', 'well2'];
const RELICS_ = ['relic0', 'relic1', 'relic2'], ALTARS = ['altar0', 'altar1', 'altar2'];
/** 像の向き（回すたびに一つ進む）と、書き置きの答え。 */
const FACES = ['門', '火', '墓', '空'] as const, STATUES: Record<string, number> = { king: 2, knight: 1, child: 3 };
const turn = (g: Game, s: Spot): void => { if (s.look) s.look = [s.look[0], s.look[1], (g.flags[`tower/${s.id}v`] ?? 0) * 1.5708]; };
const lantern = (g: Game, s: Spot): void => { g.zone.lights.push({ x: s.x, y: s.y, r: 320, z: 20, rgb: [1, 0.72, 0.4], k: 1.2, flicker: 0.6, fire: true }); };
const shade = (g: Game): void => { const n = done(g, SNUFFS); g.zone.dark = 0.35 + n * 0.12; for (let i = 0; i < SNUFFS.length; i++) if (flagged(g, SNUFFS[i])) { const s = g.zone.spots.find((q) => q.id === SNUFFS[i])!, l = g.zone.lights.findIndex((q) => Math.hypot(q.x - s.x, q.y - s.y) < 40); if (l >= 0) g.zone.lights.splice(l, 1); } };
/** 番の群れを決まった数だけ倒すと奥が開く。 */
const guards = (ids: readonly string[], tick: (g: Game) => void): Mech => {
  const n = (g: Game): number => ids.filter((i) => g.flags[`won:${g.zone.id}/${i}`]).length;
  return { enter(g) { if (n(g) >= ids.length) openGate(g, true); }, tick, won(g, id) { if (!ids.some((i) => id === `${g.zone.id}/${i}`)) return; g.flags[id] = 1; if (n(g) >= ids.length) openGate(g); else g.note(`あと ${ids.length - n(g)}。`, 'info'); } };
};
const MECHS: Record<string, Mech> = {
  gallows: all(['hang0', 'hang1', 'hang2']),
  fort: all(['fire0', 'fire1', 'fire2']),
  swords: {
    // 入り直した時は、近づくまで眠らせておく。起こして置くと、入口で主の戦いが始まってしまう。
    enter(g) { if (done(g, SWORDS) >= 3) g.zone.packs.forEach((p, i) => { if (p.wake === 'all' && g.cleared[g.zone.id]?.[i] === undefined) g.spawnPack(i); }); },
    use(g, s) { if (!SWORDS.includes(s.id)) return; const n = done(g, SWORDS); if (n < 3) { g.note(`あと ${3 - n} 本。`, 'info'); return; } g.note('野の真ん中で、剣が鳴っている。', 'warn'); const m = g.zone.mark('heap'); g.fx({ k: 'gateopen', x: m.x, y: m.y }); spawnWake(g, 'all'); },
  },
  bridge: BRIDGE,
  // 三つの鐘を、決まった順に鳴らす。順は床の銘にある。違えれば、沈んだ者が起きる。
  abbey: {
    enter(g) { if (done(g, BELLS) >= 3) openGate(g, true); },
    use(g, s) {
      const n = BELLS.indexOf(s.id); if (n < 0) return;
      g.fx({ k: 'bell', x: s.x, y: s.y, r: 260 });
      if (n === done(g, BELLS) - 1) { if (n === 2) { openGate(g); g.note('水が引き、沈んだ堂へ下りられる。', 'place'); } else g.note('水が、一段引いた。', 'info'); return; }
      for (const b of BELLS) delete g.flags[`${g.zone.id}/${b}`];
      g.note('音が濁った。水の中で、何かが数え直している。', 'warn');
      for (let i = 0; i < 6; i++) { const a = i * 1.047; g.rise(i % 2 ? 'hanged' : 'zombie', s.x + Math.cos(a) * 90, s.y + Math.sin(a) * 90, g.zoneLevel(), undefined, true).noLoot = true; }
    },
    wait: (g, id) => BELLS.includes(id) && BELLS[done(g, BELLS)] !== id,
  },
  // 吊り灯の外は、霧が毒を含む。灯をつなぎながら奥へ進む。
  inn: {
    enter(g) { for (const s of g.zone.spots) if (s.kind === 'light' && flagged(g, s.id)) lantern(g, s); if (done(g, LAMPS) >= 4) openGate(g, true); },
    use(g, s) { if (!LAMPS.includes(s.id)) return; lantern(g, s); g.mechState.t = 0; const n = done(g, LAMPS); if (n === 4) openGate(g); else if (n < 4) g.note(`吊り灯がともった。あと ${4 - n}。`, 'info'); },
    tick(g, dt) {
      const m = g.mechState, h = g.hero, e = g.zone.mark('in');
      if (h.dead > 0 || g.boss) { m.t = 0; return; }
      const safe = Math.hypot(h.x - e.x, h.y - e.y) < 330 || g.zone.spots.some((s) => (s.kind === 'light' && flagged(g, s.id) || s.kind === 'post') && Math.hypot(h.x - s.x, h.y - s.y) < 310);
      if (safe) { m.t = 0; return; }
      m.t = (m.t ?? 0) + dt;
      if (m.t < 5) return; // 息を止めていられる間に、次の灯へ走れる
      if (!m.said) { m.said = 1; g.note('灯の外の霧は、毒を含む。吊り灯をともして進む。', 'warn'); }
      h.statuses.rot = Math.max(h.statuses.rot, 0.6); h.statuses.rotDps = Math.max(h.statuses.rotDps, g.stats.hp * 0.024);
    },
  },
  // 根の心は、近くを歩く者の足元へ根を伸ばし続ける。三つ断つと、巨木への道が緩む。
  tree: guards(['heart0', 'heart1', 'heart2'], (g) => {
    if (g.tick % 132) return;
    const h = g.hero, f = g.foes.find((q) => q.kind === 'rootheart' && q.state !== 'dead' && q.state !== 'sleep' && Math.hypot(q.x - h.x, q.y - h.y) < 420);
    if (!f || h.dead > 0) return;
    const c = circle(h.x + h.wx * 0.3, h.y + h.wy * 0.3, 30); g.tell(f, c, 0.8, true);
    g.after(0.8, () => { if (f.state === 'dead') return; foeStrike(g, f, c, dmgOf(f) * 0.9, 'pierce', { root: 0.5 }); g.fx({ k: 'rootring', x: c.x, y: c.y, r: 30 }); });
  }),
  // 灯を消すほど暗くなり、死者が強くなる。三つで奥が開く。すべて消せば、隠した櫃が見つかる。
  chapel: {
    enter(g) { shade(g); for (const f of g.foes) if (!f.boss) f.dmgK *= 1.1 ** done(g, SNUFFS); if (done(g, SNUFFS) >= 3) openGate(g, true); },
    use(g, s) {
      if (!SNUFFS.includes(s.id)) return;
      const n = done(g, SNUFFS); shade(g); g.fx({ k: 'snuff', x: s.x, y: s.y });
      for (const f of g.foes) if (!f.boss) f.dmgK *= 1.1;
      if (n === 3) openGate(g); else if (n < 3) g.note(`灯が消えた。あと ${3 - n}。`, 'info'); else if (n === 5) { g.flags['chapel/dark'] = 1; g.note('灯のない所で、床の継ぎ目が一つだけ冷たい。', 'place'); }
    },
  },
  // 支えを外すと、上の段が崩れる。下にいる者はみな潰れるので、離れるか、おびき寄せる。
  quarry: {
    ...all(PROPS),
    use(g, s) {
      if (!PROPS.includes(s.id)) return;
      g.fx({ k: 'quake', x: s.x, y: s.y }); g.note('支えが鳴った。離れろ。', 'warn');
      for (let i = 0; i < 16; i++) { const a = i * 2.4, d = 18 * Math.sqrt(i) * 2.2, c = circle(s.x + Math.cos(a) * d, s.y + Math.sin(a) * d, 44); g.tell(null, c, 1.7 + i * 0.05, false, false, 'shadow'); g.after(1.7 + i * 0.05, () => { g.fx({ k: 'rock', x: c.x, y: c.y, r: 44, type: 'blunt' }); strike(g, c, { dmg: 60 + g.stats.wpn * 9, type: 'blunt', push: 80, poise: 90, stop: 0 }); foeStrike(g, null, c, 26 * foeDmg(g.zoneLevel()), 'blunt', { push: 160 }); }); }
      const n = done(g, PROPS); g.after(3.2, () => { if (n >= PROPS.length) openGate(g); else g.note(`段が一つ落ちた。あと ${PROPS.length - n}。`, 'info'); });
    },
  },
  // 呼び旗が立っている間、まわりの骨は何度でも起きる。旗から先に折る。
  valley: guards(['flag0', 'flag1', 'flag2'], (g) => {
    if (g.tick % 60) return;
    for (const f of g.foes) if (f.kind === 'boneflag' && f.state !== 'dead' && f.state !== 'sleep') {
      const b = g.bodies.find((q) => !q.used && q.t > 3 && q.kind !== 'boneflag' && Math.hypot(q.x - f.x, q.y - f.y) < 340);
      if (b && g.foes.length < 60) { g.takeCorpse(b); g.rise(b.kind === 'archer' ? 'archer' : 'skeleton', b.x, b.y, f.level, f, true); g.fx({ k: 'rally', x: b.x, y: b.y }); }
    }
  }),
  // 三つの像を、書き置きのとおりの方へ向ける。
  tower: {
    enter(g) { for (const s of g.zone.spots) if (s.kind === 'statue') turn(g, s); if (g.flags['tower/open']) openGate(g, true); },
    use(g, s) {
      if (s.kind !== 'statue' || g.flags['tower/open']) return;
      const k = `tower/${s.id}v`; g.flags[k] = ((g.flags[k] ?? 0) + 1) % 4; turn(g, s);
      g.note(`${s.data}の像は、いま「${FACES[g.flags[k]]}」を見ている。`, 'info');
      if (Object.entries(STATUES).every(([id, v]) => (g.flags[`tower/${id}v`] ?? 0) === v)) { openGate(g); spawnWake(g, 'aligned'); }
    },
    wait: (g, id) => id in STATUES && (!!g.flags['tower/open'] || (g.flags[`tower/${id}v`] ?? 0) === STATUES[id]),
  },
  // 火が部屋から部屋へ回る。井戸の水を流した所は、もう燃えない。
  manor: {
    ...all(WELLS),
    use(g, s) { if (!WELLS.includes(s.id)) return; g.fx({ k: 'douse', x: s.x, y: s.y, r: 300 }); g.patches = g.patches.filter((p) => p.team === 'hero' || Math.hypot(p.x - s.x, p.y - s.y) > 420); const n = done(g, WELLS); if (n >= WELLS.length) { openGate(g); g.note('広間の扉の火が消えた。', 'place'); } else g.note(`火が引いた。あと ${WELLS.length - n}。`, 'info'); },
    tick(g) {
      if (g.tick % 50 || g.boss) return;
      const h = g.hero, z = g.zone;
      if (h.dead > 0 || done(g, WELLS) >= WELLS.length) return;
      const w = z.spots.filter((s) => WELLS.includes(s.id)).sort((a, b) => Math.hypot(a.x - h.x, a.y - h.y) - Math.hypot(b.x - h.x, b.y - h.y))[0], e = z.mark('in');
      if (!w || flagged(g, w.id) || Math.hypot(h.x - e.x, h.y - e.y) < 360) return;
      const a = g.rng.range(0, 6.283), d = g.rng.range(70, 240), p = z.near(h.x + Math.cos(a) * d, h.y + Math.sin(a) * d, 6), c = circle(p.x, p.y, 30);
      g.tell(null, c, 1, false, false, 'ember'); g.after(1, () => { g.foePatch('fire', p.x, p.y, 30, 5, 5 * foeDmg(g.zoneLevel())); g.fx({ k: 'blast', x: p.x, y: p.y, r: 24, type: 'fire' }); });
    },
  },
  // 散らされた三つの遺品を拾い、台に納める。
  crypt: {
    enter(g) { if (done(g, ALTARS) >= 3) openGate(g, true); },
    use(g, s) {
      if (s.kind === 'relic') { g.note('遺品を拾った。空いた台に納める。', 'info'); return; }
      const n = done(g, ALTARS); if (!ALTARS.includes(s.id)) return;
      if (n > done(g, RELICS_)) { delete g.flags[`crypt/${s.id}`]; g.note('納める遺品がない。', 'info'); return; }
      g.fx({ k: 'bury', x: s.x, y: s.y }); if (n >= 3) openGate(g); else g.note(`名が一つ、元の所へ戻った。あと ${3 - n}。`, 'info');
    },
    wait: (g, id) => ALTARS.includes(id) && done(g, RELICS_) <= done(g, ALTARS),
  },
  // 大司教が倒れると、番人の間が開く。
  cathedral: {
    enter(g) { if (g.flags['slain:bishop']) openGate(g, true); },
    boss(g, f) { if (f.boss === 'bishop') openGate(g); if (f.boss === 'firstkeeper') g.note('すべてが静かになった。門へ戻る。', 'place'); },
  },
};
/** 道中の寄り道の仕掛け。奥の間を開ける決まりだけが違い、どれも key0〜 の印で数える。 */
const KEYS3 = ['key0', 'key1', 'key2'], KEYS4 = [...KEYS3, 'key3'], CALL = 24, RACE = 40;
const ORDER: Record<string, readonly number[] | undefined> = Object.fromEntries([...BYWAY_LIST, ...MID_LIST, ...DEEP_LIST].map((o) => [o.id, o.order]));
const WAYS: Record<Trick, Mech> = {
  pulls: { ...all(KEYS3), use(g, s) { if (!KEYS3.includes(s.id)) return; const n = done(g, KEYS3); g.fx({ k: 'quake', x: s.x, y: s.y }); if (n >= 3) openGate(g); else g.note(`奥で、木の軋む音がした。あと ${3 - n}。`, 'info'); } },
  // 継いだ灯に、死者が寄ってくる。
  lamps: {
    enter(g) { for (const s of g.zone.spots) if (KEYS4.includes(s.id) && flagged(g, s.id)) lantern(g, s); if (done(g, KEYS4) >= 4) openGate(g, true); },
    use(g, s) { if (!KEYS4.includes(s.id)) return; lantern(g, s); const n = done(g, KEYS4); if (n >= 4) openGate(g); else g.note(`灯がついた。あと ${4 - n}。`, 'info'); },
  },
  wards: guards(KEYS3, () => undefined),
  // 四つの墓の一つに、奥の鍵がある。どれかは区画の種で決まり、違う墓の者は怒って起きる。
  graves: {
    enter(g) { if (flagged(g, `key${g.zone.seed % 4}`)) openGate(g, true); },
    use(g, s) { if (!KEYS4.includes(s.id)) return; if (s.id === `key${g.zone.seed % 4}`) { g.note('棺の底に、鍵があった。', 'info'); openGate(g); } else { g.note('違う。……中の者が、目を開けた。', 'warn'); } },
    wait: (g, id) => KEYS4.includes(id) && flagged(g, 'open'),
  },
  // 書き置きに出てくる順に触れる。違えると、まわりの者が起きて初めからになる。
  order: {
    enter(g) { if (done(g, KEYS4) >= 4) openGate(g, true); },
    use(g, s) {
      const o = ORDER[g.zone.id], n = done(g, KEYS4); if (!KEYS4.includes(s.id) || !o) return;
      if (s.id === `key${o[n - 1]}`) { g.fx({ k: 'bell', x: s.x, y: s.y, r: 160 }); if (n >= 4) openGate(g); else g.note(`石が、低く鳴った。あと ${4 - n}。`, 'info'); return; }
      for (const k of KEYS4) delete g.flags[`${g.zone.id}/${k}`];
      g.note('順が違う。……誰かが、土を掻いている。', 'warn');
      for (let i = 0; i < 6; i++) { const a = i * 1.047; g.rise(i % 2 ? 'skeleton' : 'zombie', s.x + Math.cos(a) * 95, s.y + Math.sin(a) * 95, g.zoneLevel(), undefined, true).noLoot = true; }
    },
    wait: (g, id) => { const o = ORDER[g.zone.id]; return KEYS4.includes(id) && id !== `key${o?.[done(g, KEYS4)]}`; },
  },
  // 火は、つけてから RACE 秒で消える。先に道の敵を片づけ、近い順を決めてから走る。
  race: {
    enter(g) { if (flagged(g, 'open')) openGate(g, true); else for (const k of KEYS3) delete g.flags[`${g.zone.id}/${k}`]; },
    use(g, s) {
      const i = KEYS3.indexOf(s.id); if (i < 0) return;
      if (flagged(g, 'open')) return;
      lantern(g, s); g.mechState[s.id] = RACE; const n = done(g, KEYS3);
      if (n >= 3) { openGate(g); return; }
      g.note(`火がついた。${RACE}秒ほどで消える。あと ${3 - n}。`, 'info');
    },
    tick(g, dt) {
      if (flagged(g, 'open')) return;
      const m = g.mechState;
      for (const k of KEYS3) if (m[k] > 0 && (m[k] -= dt) <= 0) {
        const s = g.zone.spots.find((q) => q.id === k)!, l = g.zone.lights.findIndex((q) => q.r === 320 && Math.hypot(q.x - s.x, q.y - s.y) < 10);
        delete g.flags[`${g.zone.id}/${k}`]; if (l >= 0) g.zone.lights.splice(l, 1); g.fx({ k: 'snuff', x: s.x, y: s.y }); g.note('火が一つ、消えた。', 'warn');
      }
    },
  },
  // 鐘のそばに留まり、集まる者を凌ぎ切ると、奥の閂が落ちる。
  call: {
    enter(g) { if (flagged(g, 'key0')) openGate(g, true); },
    use(g, s) { if (s.id !== 'key0') return; delete g.flags[`${g.zone.id}/key0`]; if (g.mechState.on) return; g.mechState = { on: 1, t: 0, x: s.x, y: s.y, wave: 0 }; g.fx({ k: 'bell', x: s.x, y: s.y, r: 260 }); g.note('鐘が鳴り終わるまで、ここを離れない。', 'warn'); },
    tick(g, dt) {
      const m = g.mechState, h = g.hero; if (!m.on) return;
      if (h.dead > 0) { g.mechState = {}; return; }
      if (Math.hypot(h.x - m.x, h.y - m.y) < 230) m.t += dt;
      if (g.tick % 180 === 0) g.fx({ k: 'bell', x: m.x, y: m.y, r: 200 });
      if (g.tick % 60 === 0) g.fx({ k: 'crank', x: m.x, y: m.y, n: m.t / CALL });
      if (m.wave < 3 && m.t >= [0.5, 7, 14][m.wave]) { wave(g, `call${m.wave}`); m.wave++; }
      if (m.t < CALL) return;
      g.mechState = {}; g.flags[`${g.zone.id}/key0`] = 1; openGate(g);
    },
  },
};
/** 奥の階を歩く間、足元へ来る危うさ：[起きる間, 遅れ, 一度の数, 広さ, 傷の種類, 跡, 見た目]。近い灯の下でも止まらないので、立ち止まる所を選べない。 */
const HAZARDS: Record<string, readonly [number, number, number, number, Wound, '' | 'fire' | 'rot', string]> = {
  gallowsdeep: [4.6, 0.95, 1, 36, 'blunt', '', 'thud'], swordsdeep: [3.4, 0.8, 2, 28, 'pierce', '', 'thrust'], bridgedeep: [5, 1.2, 3, 42, 'blunt', '', 'slam'], chapeldeep: [4.6, 1, 2, 34, 'fire', 'fire', 'blast'], valleydeep: [3.2, 0.9, 1, 54, 'blunt', '', 'ring'],
  fortdeep: [4.2, 0.9, 1, 46, 'pierce', '', 'thrust'], abbeydeep: [5, 1.1, 3, 44, 'taint', '', 'gore'], inndeep: [5.5, 1.1, 2, 40, 'taint', 'rot', 'gore'], treedeep: [3.6, 0.8, 1, 30, 'pierce', '', 'roots'],
  quarrydeep: [4, 1, 3, 38, 'blunt', '', 'slam'], towerdeep: [4.4, 0.95, 3, 32, 'holy', '', 'star'], manordeep: [4.8, 1, 2, 34, 'fire', 'fire', 'blast'], cryptdeep: [3.8, 0.85, 2, 40, 'taint', '', 'ring'],
};
function hazard(g: Game): void {
  const z = HAZARDS[g.zone.id], h = g.hero; if (!z) return;
  const [every, wind, n, r, type, leave, fx] = z;
  if (g.boss || h.dead > 0 || g.tick % Math.round(every * 60)) return;
  const e = g.zone.mark('in'); if (Math.hypot(h.x - e.x, h.y - e.y) < 260) return;
  for (let i = 0; i < n; i++) {
    const a = g.rng.range(0, 6.283), d = i ? g.rng.range(60, 130) : 0, c = circle(h.x + h.wx * 0.4 + Math.cos(a) * d, h.y + h.wy * 0.4 + Math.sin(a) * d, r);
    if (!g.zone.free(c.x, c.y)) continue;
    g.tell(null, c, wind, true, false, type === 'fire' ? 'ember' : type === 'holy' ? 'holy' : type === 'taint' ? 'rot' : 'shadow');
    g.after(wind, () => { foeStrike(g, null, c, 15 * foeDmg(g.zoneLevel()), type, { push: 90 }); g.fx({ k: fx, x: c.x, y: c.y, r, type }); if (leave) g.foePatch(leave, c.x, c.y, r * 0.8, 4, 4 * foeDmg(g.zoneLevel())); });
  }
}
const DEEPS: Record<string, Mech> = Object.fromEntries([...BYWAY_LIST, ...MID_LIST, ...DEEP_LIST].map((o) => { const m = WAYS[o.trick]; return [o.id, HAZARDS[o.id] ? { ...m, tick(g: Game, dt: number) { m.tick?.(g, dt); hazard(g); } } : m]; }));
export const mechOf = (id: string): Mech | undefined => MECHS[id] ?? DEEPS[id];
