import { ringShelter } from './base';
import { boltDoor, relicCast } from './relics';
// 主人公：能力の計算、入力から動作まで。操作の決まり（回避は次の更新で出る・先行入力・押し続け）はここに集める。
import type { Game } from './game';
import type { Act, Hero, Hit, Intent, Stats, StatKey, Wound, Family, Power } from './types';
import { WEAPONS, type Swing } from './weapons';
import { SKILLS, baseParams, hitOf, type Cast, type Params, type Skill, type Tag } from './skills';
import { UNIQUES } from './uniques';
import { TAINTS } from './taints';
import { TALENTS } from './talents';
import { BASES, baseStats, familyOf } from './gear';
import { arc, circle, line, strike } from './combat';
import { canPawn, temperOf, virtueDodge, virtueHit, virtueParams, virtueSkill, virtueSwing, virtueTick } from './virtues';
import { beginCast, bloodCost, dodgeStart, wornTick } from './accessories';
import { readyBlow, aftermath } from './weapon-tech';
import { fireWeapon } from './ballistics';
import { hypot } from '../core/math';

/** 足の速さと、回避の速さ・長さ・無敵の間（秒）。 */
export const WALK = 108, DODGE_SPEED = 330, DODGE_LEN = 0.3, DODGE_GHOST = 0.22, DODGE_GAP = 0.12;
/** 先行入力を覚えておく秒。 */
export const BUFFER = 0.2;

const KEYS: readonly StatKey[] = ['dmg', 'cut', 'pierce', 'blunt', 'fire', 'holy', 'taint', 'melee', 'shot', 'far', 'sword', 'great', 'spear', 'mace', 'bow', 'rite', 'prayer', 'crit', 'critDmg', 'speed', 'hp', 'hpPct', 'regen', 'spirit', 'spiritRegen', 'spiritHit', 'armor', 'resist', 'move', 'leech', 'cdr', 'area', 'dur', 'ally', 'thorns', 'heal', 'flask', 'poise', 'poiseDmg', 'cost', 'burn', 'bleed', 'rot', 'dodge', 'luck', 'taken', 'wpn'];
export const emptyStats = (): Stats => Object.fromEntries(KEYS.map((k) => [k, 0])) as Stats;

export function newHero(x: number, y: number): Hero {
  return { x, y, vx: 0, vy: 0, wx: 0, wy: 0, z: 0, heading: 1.57, aim: 1.57, r: 6, hp: 1, spirit: 1, ward: 0, wardT: 0, act: null, buffer: null, combo: 0, comboT: 0, stop: 0, ghost: 0, dodgeCd: 0, dodges: 1, cds: {}, flasks: 3, buffs: {}, statuses: { slow: 0, burn: 0, burnDps: 0, rot: 0, rotDps: 0, root: 0 }, moving: false, walk: 0, hurtT: 0, lastHitT: 9, dead: 0, wet: 0 };
}

/** 装備・能力・弔いから能力を計算し直す。 */
export function computeStats(g: Game): void {
  const s = emptyStats(), flags: Record<string, number> = {};
  const add = (list: readonly (readonly [StatKey, number])[], n = 1): void => { for (const [k, v] of list) s[k] += v * n; };
  const flag = (o: Record<string, number> | undefined, n = 1): void => { if (o) for (const k in o) flags[k] = (flags[k] ?? 0) + o[k] * n; };
  const unique = new Set<string>();
  for (const it of Object.values(g.gear)) {
    if (!it) continue;
    add(baseStats(it)); add(it.affixes);
    if (it.unique && !unique.has(it.unique)) { unique.add(it.unique); flag(UNIQUES[it.unique].flags); }
    for (const id of it.virtues) flags[`v.${id}`] = 1;
    if (it.taint) { add(TAINTS[it.taint].stats); flag(TAINTS[it.taint].flags); }
  }
  for (const id in g.talents) { const t = TALENTS[id], n = g.talents[id]; if (!t || !n) continue; if (t.stats) add(t.stats, n); flag(t.flags, n); }
  add(g.rites);
  if (!s.wpn) s.wpn = 5;
  s.hp = (100 + 13 * (g.level - 1) + s.hp) * (1 + s.hpPct / 100);
  s.spirit += 60 + g.level * 0.8;
  s.armor *= 1 + ((flags.armorpct ?? 0) + (flags.heavyarmor ?? 0) * 60) / 100;
  // 薬草台：薬の数が一つ増え、鍛えるほど効きも伸びる。
  const bench = g.structs.find((b) => b.kind === 'herbs' && b.hp > 0);
  if (bench) { s.flask += bench.level >= 4 ? 2 : 1; s.heal += 10 * (bench.level - 1); }
  s.crit += 5; s.flask += 3; s.dodge = Math.min(3, 1 + s.dodge);
  s.cdr = Math.min(50, s.cdr); s.cost = Math.min(50, s.cost); s.move = Math.min(45, s.move); s.speed = Math.min(60, s.speed); s.leech = Math.min(5, s.leech);
  g.stats = s; g.statFlags = flags;
  const h = g.hero;
  h.hp = Math.min(h.hp, s.hp); h.spirit = Math.min(h.spirit, s.spirit); h.flasks = Math.min(h.flasks, s.flask);
  g.params = g.skillBar.map((q) => (q ? paramsOf(g, q.id) : null));
}

export function paramsOf(g: Game, id: string): Params {
  const s = SKILLS[id], P = baseParams(s), st = g.stats;
  const unique = new Set<string>();
  for (const it of Object.values(g.gear)) if (it?.unique && !unique.has(it.unique) && UNIQUES[it.unique].skill === id) {
    unique.add(it.unique);
    UNIQUES[it.unique].tweak?.(P);
  }
  virtueParams(g, P, s, s.fam in WEAPONS);
  P.area *= 1 + st.area / 100; P.dur *= 1 + st.dur / 100;
  P.cost *= 1 - st.cost / 100; P.cd *= 1 - st.cdr / 100;
  if (g.statFlags.hpcost) P.hp *= 0.7;
  if (g.statFlags.pierceall && s.tags.includes('shot')) P.pierce += 1;
  return P;
}

/** 一打の元になる強さ。 */
export function powerOf(g: Game, type: Wound, fam: Family | Power, tags: readonly Tag[]): number {
  const s = g.stats, f = g.statFlags;
  let p = s.dmg + s[type];
  // 火矢にも矢柄の鋭さは残る。敵の耐性は変換後の属性だけで判定する。
  if (fam in WEAPONS && type === temperOf(g)) {
    const native = WEAPONS[fam as Family].type;
    if (native !== type) p += s[native];
  }
  if (fam !== 'fire' && fam !== 'taint') p += s[fam];
  if (tags.includes('melee')) p += s.melee;
  if (tags.includes('shot')) p += s.shot;
  if (tags.includes('ally') || tags.includes('patch')) p += s.ally + s.far; else p -= 15 * (f.voices ?? 0);
  let k = 1 + p / 100;
  const h = g.hero;
  if (h.buffs.warcry > 0) k *= 1.25;
  if (h.buffs.rush > 0) k *= 1.12;
  if (h.buffs.spite > 0) k *= 1.2;
  if (f.warddmg && h.ward > 0) k *= 1.15;
  if (f.lowdmg && h.hp < s.hp * 0.5) k *= 1.3;
  return s.wpn * Math.max(0.2, k);
}

const act = (o: Partial<Act> & Pick<Act, 'kind' | 'dur'>): Act => ({ t: 0, hitAt: 0, fired: false, freeAt: o.dur, dir: 0, pose: 'idle', step: 0, lunge: 0, lungeT: 0, ...o });
const wrap = (a: number): number => a - Math.round(a / 6.283185) * 6.283185;

export function updateHero(g: Game, it: Intent, dt: number): void {
  const h = g.hero, st = g.stats, prev = g.lastIntent;
  if (h.dead > 0) { h.wx = h.wy = 0; if ((h.dead -= dt) <= 0) g.revive(); return; }
  // 押した瞬間を覚える。
  const press = (kind: 'attack' | 'dodge' | 'flask', slot = 0): void => { h.buffer = { kind, slot, t: BUFFER }; };
  if (it.attack && !prev.attack) press('attack');
  for (let i = 0; i < 6; i++) if (it.skills & (1 << i) && !(prev.skills & (1 << i))) h.buffer = { kind: 'skill', slot: i, t: BUFFER };
  if (it.flask && !prev.flask) press('flask');
  if (it.dodge && !prev.dodge) press('dodge');
  g.lastIntent = { ...it };

  timers(g, dt);
  if (h.dead > 0) return;
  const ax = it.ax - h.x, ay = it.ay - h.y;
  if (ax || ay) h.aim = Math.atan2(ay, ax);
  const ml = hypot(it.mx, it.my), moving = ml > 0.01, md = moving ? Math.atan2(it.my, it.mx) : h.aim;

  // 回避は、止め・攻撃・技の途中でも、次の更新で出る。のけぞりと跳躍の間だけは待つ。
  if (h.buffer?.kind === 'dodge' && canDodge(h, !!g.flag('v.slip'))) { h.buffer = null; startDodge(g, moving ? md : h.aim); }
  if (h.stop > 0) { h.stop--; if (h.buffer) h.buffer.t -= dt; push(g, dt); return; }

  let a = h.act;
  if (!a || cancels(a, 'skill')) {
    const q = h.buffer;
    if (q?.kind === 'flask') { h.buffer = null; g.drink(); }
    else if (q?.kind === 'skill') { if (useSkill(g, q.slot, it)) h.buffer = null; }
    // 技のボタンは押し続けている間、使えるようになるたびに出る。
    else if (!q && it.skills) for (let i = 0; i < 6; i++) if (it.skills & (1 << i) && useSkill(g, i, it, true)) break;
    a = h.act;
  }
  if ((!a || cancels(a, 'attack')) && (h.buffer?.kind === 'attack' || (!h.buffer && it.attack))) { if (h.buffer?.kind === 'attack') h.buffer = null; startSwing(g); a = h.act; }
  // 歩き出したら、終わりかけの動作を捨てる（攻撃を押し続けている間は、続く一振りを待つ）。
  if (a && moving && a.fired && a.t >= a.freeAt && !it.attack && a.kind !== 'stagger' && a.kind !== 'dodge') { h.act = null; a = null; }

  let speed = WALK * (1 + st.move / 100) * (h.statuses.slow > 0 ? 0.6 : 1) * (1 - h.wet * 0.35) * (h.buffs.rush > 0 ? 1.12 : 1);
  if (h.statuses.root > 0) speed = 0;
  if (a) {
    speed *= a.kind === 'attack' ? 0.35 : a.kind === 'drink' ? 0.6 : a.walk ?? (a.kind === 'skill' ? 0.2 : 0);
    const rate = a.kind === 'attack' || (a.kind === 'skill' && a.skill && SKILLS[a.skill].tags.some((t) => t === 'melee' || t === 'shot')) ? 1 + st.speed / 100 : 1;
    const step = dt * rate;
    // 当たる前の一振りは、狙いを追う。
    if ((a.kind === 'attack' || a.kind === 'skill') && !a.fired) a.dir = h.aim;
    a.t += step;
    a.tick?.(dt, a.t);
    if (a.kind === 'attack' && a.t < a.hitAt && g.family() !== 'bow' && g.family() !== 'rite') lunge(g, a, dt, it);
    if (!a.fired && a.t >= a.hitAt - 1e-6) { a.fired = true; a.fire?.(); }
    if (h.act === a && a.t >= a.dur) h.act = null;
    h.heading = a.dir;
  }
  if (moving && speed > 1) {
    const k = Math.min(1, ml) * speed;
    h.wx = Math.cos(md) * k; h.wy = Math.sin(md) * k;
    const ox = h.x, oy = h.y;
    g.heroMove(h.wx * dt, h.wy * dt);
    const moved = hypot(h.x - ox, h.y - oy);
    h.walk += moved / 30; h.moving = moved > 0.1;
    if (!h.act) h.heading = md;
  } else { h.moving = false; h.wx = h.wy = 0; if (!h.act) h.heading += wrap(h.aim - h.heading) * Math.min(1, dt * 14); }
  if (!h.act && g.family() === 'sword') h.heading = h.aim;
  push(g, dt);
  if (h.buffer && (h.buffer.t -= dt) <= 0) h.buffer = null;
}

const canDodge = (h: Hero, slip: boolean): boolean => h.dodges > 0 && h.dodgeCd <= 0 && (slip || h.statuses.root <= 0) && h.act?.kind !== 'stagger' && h.act?.kind !== 'rise' && h.z <= 0;
/** いまの動作を、次の攻撃や技で断ってよいか。 */
function cancels(a: Act, by: 'attack' | 'skill'): boolean {
  if (a.kind === 'stagger' || a.kind === 'rise') return false;
  if (a.kind === 'dodge') return a.t >= DODGE_LEN * 0.75;
  if (a.kind === 'drink') return a.fired;
  if (a.kind === 'attack') return a.fired && (by === 'skill' || a.t >= a.freeAt + a.step * 0);
  return a.fired && a.t >= a.freeAt;
}

function push(g: Game, dt: number): void {
  const h = g.hero;
  if (Math.abs(h.vx) + Math.abs(h.vy) < 3) { h.vx = h.vy = 0; return; }
  g.heroMove(h.vx * dt, h.vy * dt);
  const e = Math.exp(-dt * 9); h.vx *= e; h.vy *= e;
}

function timers(g: Game, dt: number): void {
  const h = g.hero, st = g.stats, s = h.statuses;
  for (const k in h.cds) if (h.cds[k] > 0) h.cds[k] -= dt;
  for (const k in h.buffs) if (h.buffs[k] > 0) h.buffs[k] -= dt;
  if (h.ghost > 0) h.ghost -= dt;
  if (h.dodgeCd > 0) h.dodgeCd -= dt;
  if (h.dodges < st.dodge) { h.cds.dodge = (h.cds.dodge ?? 0); if (h.cds.dodge <= 0) { h.dodges++; h.cds.dodge = 0.55; } }
  if (h.comboT > 0 && (h.comboT -= dt) <= 0) h.combo = 0;
  if (h.hurtT > 0) h.hurtT -= dt;
  h.lastHitT += dt;
  if (g.parry && (g.parry.t -= dt) <= 0) g.parry = null;
  if (h.wardT > 0 && (h.wardT -= dt) <= 0) h.ward = 0;
  if (h.ward <= 0 && g.onWardBreak) { const f = g.onWardBreak; g.onWardBreak = null; f(); }
  if (s.slow > 0) s.slow -= dt;
  if (s.root > 0) s.root = Math.max(0, s.root - dt);
  if (s.burn > 0) { s.burn -= dt; g.heroDot(s.burnDps * dt, 'fire'); if (s.burn <= 0) s.burnDps = 0; }
  if (s.rot > 0) { s.rot -= dt; g.heroDot(s.rotDps * dt, 'taint'); if (s.rot <= 0) s.rotDps = 0; }
  if (h.dead > 0) return;
  h.spirit = Math.min(st.spirit, h.spirit + (7 + g.level * 0.05) * (1 + st.spiritRegen / 100) * dt);
  let regen = st.regen + (g.flag('regenpct') ? st.hp * 0.007 : 0);
  if (h.lastHitT > 6 && regen >= 0) regen += st.hp * 0.012; // 戦いの外では少しずつ戻る
  if (regen > 0) h.hp = Math.min(st.hp, h.hp + regen * dt); else if (regen < 0) h.hp = Math.max(1, h.hp + regen * dt);
  virtueTick(g, dt); wornTick(g, dt);
  if (g.flag('autoward') && (h.cds.autoward ?? 0) <= 0) { h.cds.autoward = 10; g.ward(st.hp * 0.12, 9); }
}

function startDodge(g: Game, dir: number): void {
  const h = g.hero, charge = g.flag('dodgecharge') > 0, len = charge ? 0.4 : DODGE_LEN, seen = new Set<number>();
  const back = dodgeStart(g, dir, len); dir = back.dir;
  const slash = !!g.flag('v.razor'), stPower = g.stats.wpn;
  const cut = new Set<number>();
  h.stop = 0; h.dodges--; h.dodgeCd = DODGE_GAP + len + (g.flag('slowdodge') ? 0.35 : 0);
  if ((h.cds.dodge ?? 0) <= 0) h.cds.dodge = 0.55 + len;
  h.ghost = Math.max(h.ghost, DODGE_GHOST); h.heading = dir;
  if (h.combo === 2 && h.comboT > 0 && (!h.act || h.act.kind === 'attack' && h.act.fired) && g.flag('v.landing')) h.comboT = len + 0.4;
  else h.combo = 0;
  const x0 = h.x, y0 = h.y, end = { x: x0, y: y0 };
  h.act = act({ kind: 'dodge', dur: len, hitAt: 0, fired: true, freeAt: len * 0.75, dir, pose: 'dodge', tick: (dt, t) => {
    const k = 1.25 - 0.6 * Math.min(1, t / len);
    const dist = back.rewind ? Math.min(dt, Math.max(0, len - t + dt)) * back.distance / len : DODGE_SPEED * k * dt;
    g.heroMove(Math.cos(dir) * dist, Math.sin(dir) * dist);
    end.x = h.x; end.y = h.y;
    if (back.rewind || slash) strike(g, circle(h.x, h.y, 12), { type: 'cut', dmg: stPower * (back.rewind ? 1.3 : 0.65), bleed: slash ? stPower * 0.18 : 0, slow: slash ? 1.35 : 0, poise: 12, far: true }, { seen: cut });
    if (charge) strike(g, circle(h.x, h.y, 22), { dmg: g.power('fire', 'fire', ['melee']) * 1.2, type: 'fire', push: 220, poise: 30, burn: g.stats.wpn * 0.3 }, { seen, los: false });
  } });
  if (g.flag('dodgecrit')) g.buff('dodgecrit', 2);
  boltDoor(g, x0, y0, end, len);
  g.relics.alchemy.surge(g, dir);
  virtueDodge(g, dir, len);
  if (g.horde) ringShelter(g);
  g.fx({ k: 'dodge', x: h.x, y: h.y, a: dir });
}

/** 踏み込む。狙いの先の敵に近い時は、めり込まないよう手前で止まる。 */
function lunge(g: Game, a: Act, dt: number, it: Intent): void {
  const h = g.hero, f = g.nearest(h.x + Math.cos(a.dir) * 24, h.y + Math.sin(a.dir) * 24, 34);
  if (f && hypot(f.x - h.x, f.y - h.y) < f.r + 15) return;
  if (hypot(it.ax - h.x, it.ay - h.y) < 14) return;
  // 届く先に敵がなく、歩いてもいないなら、その場で振る（押している間に少しずつ流れていかない）。
  if (!it.mx && !it.my && !g.nearest(h.x + Math.cos(a.dir) * 60, h.y + Math.sin(a.dir) * 60, 75)) return;
  g.heroMove(Math.cos(a.dir) * a.lunge * dt, Math.sin(a.dir) * a.lunge * dt);
}

/** 振る間はのけぞらず、傷も軽い系統。鈍器は間合いが短く遅いので、打ち合って押し勝てるようにする。 */
const HEAVY: ReadonlySet<string> = new Set(['mace']);

function startSwing(g: Game): void {
  const h = g.hero, fam = g.family(), w = WEAPONS[fam], i = h.comboT > 0 ? h.combo % 3 : 0, s = w.swings[i];
  const pursuit = g.flag('v.pursuit') && g.buffed('pursuit') && g.nearest(h.x + Math.cos(h.aim) * 80, h.y + Math.sin(h.aim) * 80, 52);
  const lunge = pursuit ? 52 / s.wind : i === 1 && g.flag('v.butt') ? 0 : s.lunge;
  if (pursuit) h.buffs.pursuit = 0;
  h.act = act({ kind: 'attack', dur: s.end, hitAt: s.wind, freeAt: s.wind + s.next, dir: h.aim, pose: s.pose, step: i, lunge, lungeT: s.wind, ...(HEAVY.has(fam) ? { armor: true } : {}), fire: () => swing(g, s, i) });
  h.combo = (i + 1) % 3; h.comboT = s.end + 0.5;
  g.fx({ k: 'swingstart', x: h.x, y: h.y, a: h.aim, n: i, type: fam });
}

/** shade は、少し遅れて同じ所をなぞる影の一打（virtues.ts「二度死んだ兵」）。向きを覚えておき、ほかの効果は起こさない。 */
function swing(g: Game, s: Swing, i: number, shade?: number): void {
  const h = g.hero, fam = g.family(), w = WEAPONS[fam], last = i === 2, dir = shade ?? h.act?.dir ?? h.aim, st = g.stats;
  let reach = s.reach * (1 + st.area / 300);
  const near = s.shape !== 'shot';
  const type = temperOf(g) || w.type;
  const base = g.power(type, fam, near ? ['melee'] : ['shot']) * s.mult;
  const crit = h.buffs.dodgecrit > 0 ? 0.25 : 0, anchor = g.flag('anchor') > 0;
  const hit: Hit = { dmg: shade === undefined ? base : base * 0.6, type, push: anchor ? -120 : s.push, poise: s.poise, stop: s.stop, basic: true, step: i, crit, ...(last && g.flag('finisherbleed') ? { bleed: st.wpn * 0.5 } : {}) };
  if (shade === undefined) virtueHit(g, hit, last); else { hit.far = true; delete hit.basic; }
  if (shade === undefined) reach = readyBlow(g, i, dir, reach, hit);
  let got = 0;
  if (s.shape === 'arc') got = strike(g, arc(h.x, h.y, dir, reach, s.w), hit).length;
  else if (s.shape === 'line') got = strike(g, line(h.x, h.y, dir, reach, s.w), hit).length;
  else if (s.shape === 'circle') got = strike(g, circle(h.x + Math.cos(dir) * s.w, h.y + Math.sin(dir) * s.w, reach), hit, { from: h }).length;
  else fireWeapon(g, i, dir, hit, s.reach, s.n ?? 1, s.w);
  if (got && shade === undefined) h.stop = Math.max(h.stop, Math.min(4, s.stop)); // 自分も一瞬止まり、当たった重さが手に返る
  g.fx({ k: 'swing', x: h.x, y: h.y, a: dir, r: reach, n: i, type: fam, text: shade === undefined ? temperOf(g) : 'ghost' });
  if (shade !== undefined) return;
  aftermath(g, i, dir, got, base, reach);
  virtueSwing(g, last, dir, base, reach, () => { if (h.dead <= 0 && fam === g.family()) swing(g, s, i, dir); });
  if (last && g.flag('houndstrike')) { const seen = new Set<number>(); for (let q = 0; q < 8; q++) g.after(q * 0.035, () => { const x = h.x + Math.cos(dir) * (20 + q * 22), y = h.y + Math.sin(dir) * (20 + q * 22); strike(g, circle(x, y, 26), { dmg: base * 0.9, type: 'cut', push: 120, poise: 20, stop: 2 }, { seen }); g.fx({ k: 'hound', x, y, a: dir }); }); }
  if (last && anchor) { const x = h.x + Math.cos(dir) * 40, y = h.y + Math.sin(dir) * 40; for (let q = 1; q <= 3; q++) g.after(q * 0.12, () => { strike(g, circle(x, y, 78), { dmg: base * 0.35, type: 'blunt', push: -140, poise: 10 }, { los: false }); g.fx({ k: 'whirl', x, y, r: 78, type: 'blunt' }); }); }
}

/** 技を使えるか（画面の表示も同じ関数で決める）。 */
export function skillReady(g: Game, slot: number): '' | 'none' | 'cd' | 'spirit' | 'hp' | 'weapon' {
  const q = g.skillBar[slot], P = g.params[slot], h = g.hero;
  if (!q || !P) return 'none';
  const s = SKILLS[q.id];
  if (s.fam in WEAPONS && s.fam !== g.family()) return 'weapon';
  if (q.id === 'orbit' && g.lit() || g.relics.dead.command(g, q.id)) return '';
  if ((h.cds[q.id] ?? 0) > 0) return 'cd';
  if (g.toggles[q.id]) return '';
  if (P.cost > h.spirit && !canPawn(g, P.cost) && !bloodCost(g, s, P)) return 'spirit';
  if (P.hp && h.hp <= g.stats.hp * P.hp + 1) return 'hp';
  return '';
}

export function useSkill(g: Game, slot: number, it: Intent, quiet = false): boolean {
  const why = skillReady(g, slot);
  if (why) { if (!quiet && why !== 'none' && why !== 'cd') { g.fx({ k: 'deny', x: g.hero.x, y: g.hero.y, text: why }); return true; } return false; }
  const h = g.hero, q = g.skillBar[slot]!, s = SKILLS[q.id];
  if (g.toggles[q.id]) { if (quiet) return false; g.shed(); h.cds[q.id] = 2.5; return true; }
  if (g.relics.dead.command(g, q.id)) {
    if (quiet) return false;
    h.act = act({ kind: 'skill', dur: 0.26, hitAt: 0.06, freeAt: 0.15, dir: h.aim, pose: q.id === 'shadow' ? 'dodge' : 'cast', skill: q.id, slot, fire: () => g.relics.dead.use(g, q.id) });
    return true;
  }
  if (q.id === 'orbit' && g.lit()) {
    if (quiet) return false;
    h.act = act({ kind: 'skill', dur: 0.32, hitAt: 0.08, freeAt: 0.16, dir: h.aim, pose: 'cast', skill: q.id, slot, fire: () => { const p = g.aimPoint(g.lastIntent.ax, g.lastIntent.ay, 340); g.throwLamps(p.x, p.y); } });
    return true;
  }
  if (quiet && s.id === 'shroud') return false;
  const P = beginCast(g, s, g.params[slot]!, slot);
  const gift = virtueSkill(g, P.cost), full = h.spirit >= g.stats.spirit - 0.5;
  if (!gift.free) h.spirit = Math.max(0, h.spirit - P.cost);
  if (P.hp) { const d = g.stats.hp * P.hp; h.hp = Math.max(1, h.hp - d); g.fx({ k: 'bloodpay', x: h.x, y: h.y, n: d }); }
  h.cds[q.id] = P.cd;
  let k = gift.k;
  if (g.flag('fullspirit') && full) k *= 1.35;
  const p = g.aimPoint(it.ax, it.ay, 340);
  const c: Cast = { g, id: q.id, P, x: h.x, y: h.y, dir: h.aim, ax: p.x, ay: p.y, k, first: true };
  const wind = s.wind * (s.id === 'keg' ? 1 : P.wind), end = Math.max(wind + 0.12, s.end);
  h.combo = 0;
  h.act = act({ kind: 'skill', dur: end, hitAt: wind, freeAt: wind + (end - wind) * (s.tags.includes('move') ? 0.45 : 0.4), dir: h.aim, pose: s.pose, skill: q.id, slot, ...(s.walk !== undefined ? { walk: s.walk } : {}), ...(s.armor || (s.fam && HEAVY.has(s.fam)) ? { armor: true } : {}), fire: () => release(g, s, c, gift.twice) });
  g.fx({ k: 'cast', x: h.x, y: h.y, type: P.type, text: s.id, a: h.aim });
  s.begin?.(c);
  return true;
}

function release(g: Game, s: Skill, c: Cast, twice = false): void {
  const h = g.hero, P = c.P;
  if (!s.begin) { c.x = h.x; c.y = h.y; c.dir = h.act?.dir ?? h.aim; const p = g.aimPoint(g.lastIntent.ax, g.lastIntent.ay, 340); c.ax = p.x; c.ay = p.y; }
  else if (s.id === 'vault') { /* 跳ぶ前にいた所から突く */ }
  if (P.trap) {
    // 仕掛け：踏まれた時、踏んだ敵の方を狙って放つ。
    g.trap(c.ax, c.ay, 26, 16, 'rune', () => { const f = g.nearest(c.ax, c.ay, 90), dir = f ? Math.atan2(f.y - c.ay, f.x - c.ax) : c.dir; g.fx({ k: 'snap', x: c.ax, y: c.ay }); all(g, s, { ...c, x: c.ax, y: c.ay, dir, ...(f ? { ax: f.x, ay: f.y } : {}), first: false }, twice); });
    return;
  }
  all(g, s, c, twice);
}
function all(g: Game, s: Skill, c: Cast, twice: boolean): void {
  const P = c.P;
  relicCast(c);
  s.cast(c);
  const copy: Cast = { ...c, first: false, repeat: true };
  if (twice && !s.tags.includes('move') && s.id !== 'shroud') g.after(0.26, () => { if (g.hero.dead <= 0) s.cast({ ...copy }); });
  const n = Math.min(5, P.ring);
  for (let i = 1; i <= n; i++) s.cast({ ...copy, dir: c.dir + (i * 6.283185) / (n + 1) });
  for (let i = 1; i <= P.echo; i++) g.after(0.24 * i, () => { const h = g.hero, self = s.tags.includes('self'); s.cast({ ...copy, ...(self && c.first ? { x: h.x, y: h.y } : {}), k: c.k * 0.5 }); });
}
export { hitOf, BASES, familyOf };
