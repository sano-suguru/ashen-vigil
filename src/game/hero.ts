import { WARCRY_POWER, spiritPerSecond } from './skill-measures';
import { count } from './duel';
import { soothe } from './ailments';
import { smother } from './siege';
import { ringShelter } from './base';
import { STEP_DISTANCE } from './gait';
import { boltDoor } from './hinge';
import { relicCast } from './relics';
// 主人公：能力の計算、入力から動作まで。操作の決まり（回避は次の更新で出る・先行入力・押し続け）はここに集める。
import type { Game } from './game';
import type { Act, AttackKit, Hero, Intent, Stats, StatKey, Wound, Family, Power } from './types';
import { BLADE_TIME, RIM_TIME, handling, shears, swingMarks } from './handling';
import { WEAPONS } from './weapons';
import { SKILLS, WAX_GAIN, WAX_TIME, actionRate, baseParams, hitOf, type Cast, type Params, type Skill, type Tag } from './skills';
import { UNIQUES } from './uniques';
import { TAINT_LIMIT, TAINTS } from './taints';
import { TALENTS } from './talents';
import { heroHp, LIMITED, LIMITS } from './scale';
import { BASES, baseStats, familyOf } from './gear';
import { circle, line, strike } from './combat';
import { backToWall, canPawn, temperOf, virtueDodge, virtueParams, virtueSkill, virtueTick } from './virtues';
import { beginCast, bloodCost, dodgeStart, shoulder, wornTick } from './accessories';
import { swing } from './swing';
import { nextThrow } from './javelins';
import { pursuitStep, shieldBlow } from './weapon-tech';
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

/** 装備・能力・弔いから能力を計算する。袋で見比べる間は体力、発動中の効果や技を変えない。 */
export function statsFor(g: Game, gear: Game['gear'], talents = g.talents) {
  const s = emptyStats(), flags: Record<string, number> = {};
  const add = (list: readonly (readonly [StatKey, number])[], n = 1): void => { for (const [k, v] of list) s[k] += v * n; };
  const flag = (o: Record<string, number> | undefined, n = 1): void => { if (o) for (const k in o) flags[k] = (flags[k] ?? 0) + o[k] * n; };
  const unique = new Set<string>();
  const taints: Record<string, number> = {};
  for (const it of Object.values(gear)) {
    if (!it) continue;
    add(baseStats(it)); add(it.affixes);
    if (it.unique && !unique.has(it.unique)) { unique.add(it.unique); flag(UNIQUES[it.unique].flags); }
    for (const id of it.virtues) flags[`v.${id}`] = 1;
    const id = it.taint;
    if (id && TAINTS[id] && (taints[id] ?? 0) < TAINT_LIMIT) {
      taints[id] = (taints[id] ?? 0) + 1;
      add(TAINTS[id].stats); flag(TAINTS[id].flags);
    }
  }
  for (const id in talents) { const t = TALENTS[id], n = talents[id]; if (!t || !n) continue; if (t.stats) add(t.stats, n); flag(t.flags, n); }
  add(g.rites);
  if (!s.wpn) s.wpn = 5;
  s.hp = (heroHp(g.level) + s.hp) * (1 + s.hpPct / 100);
  s.spirit += 60 + g.level * 0.8;
  s.armor *= 1 + ((flags.armorpct ?? 0) + (flags.heavyarmor ?? 0) * 60) / 100;
  // 薬草台：薬の数が一つ増え、鍛えるほど効きも伸びる。
  const bench = g.structs.find((b) => b.kind === 'herbs' && b.hp > 0);
  if (bench) { s.flask += bench.level >= 4 ? 2 : 1; s.heal += 10 * (bench.level - 1); }
  s.crit += 5; s.flask += 3; s.dodge++;
  for (const k of LIMITED) s[k] = Math.min(LIMITS[k], s[k]);
  return { stats: s, flags, unique };
}

export function computeStats(g: Game): void {
  const { stats: s, flags, unique } = statsFor(g, g.gear);
  g.stats = s; g.statFlags = flags;
  g.kit = { stats: s, statFlags: flags, family: g.family(), weapon: g.gear.weapon?.unique, weaponId: g.gear.weapon?.id, uniques: unique, temper: temperOf(g) };
  if (!flags['v.bounty'] && g.works.bounty) g.works.bounty = 0;
  const h = g.hero;
  if (!flags['v.pursuit']) delete h.buffs.pursuit;
  if (!flags['v.retort']) delete h.buffs.retort;
  if (!flags['v.stitch']) delete h.buffs.stitch;
  if (!flags['v.anchored']) delete h.buffs.anchored;
  h.hp = Math.min(h.hp, s.hp); h.spirit = Math.min(h.spirit, s.spirit); h.flasks = Math.min(h.flasks, s.flask);
  h.dodges = Math.min(h.dodges, s.dodge);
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
  // 掘り返しで強くなるのは骸だけ。能力の表示と召喚した時の体力も同じ倍率を使う。
  if (id === 'raise' && g.statFlags.graves) P.dmg *= 1.3;
  if (g.statFlags.pierceall && s.tags.includes('shot')) P.pierce += 1;
  return P;
}

/** 一打の元になる強さ。 */
export function powerOf(g: Game, type: Wound, fam: Family | Power, tags: readonly Tag[], kit?: AttackKit): number {
  const { stats: s, statFlags: f } = kit ?? g;
  let p = s.dmg + s[type];
  // 火矢にも矢柄の鋭さは残る。敵の耐性は変換後の属性だけで判定する。
  if (fam in WEAPONS && type === (kit?.temper ?? temperOf(g))) {
    const native = WEAPONS[fam as Family].type;
    if (native !== type) p += s[native];
  }
  if (fam !== 'fire' && fam !== 'taint') p += s[fam];
  if (tags.includes('melee')) p += s.melee;
  if (tags.includes('shot')) p += s.shot;
  // 召喚と設置の共通分は一度。罠の手袋や靴で仲間の一撃を増やさない。
  if (tags.includes('patch')) p += s.ally + s.far;
  else if (tags.includes('ally')) p += s.ally;
  else p -= 15 * (f.voices ?? 0);
  let k = 1 + p / 100;
  const h = g.hero;
  if (h.buffs.warcry > 0) k *= WARCRY_POWER;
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

  // 入力を先に受け取った。この刻みの終わりに期限が切れても、反撃や連撃の印が見えていた一手に応じる。
  const retort = h.buffs.retort > 1e-6, step = h.comboT > 1e-6 ? h.combo % 3 : 0;
  const landThird = h.buffer?.kind === 'dodge' && swingMarks(h) === 2;
  timers(g, dt);
  if (h.dead > 0) return;
  const ax = it.ax - h.x, ay = it.ay - h.y;
  if (ax || ay) h.aim = Math.atan2(ay, ax);
  const ml = hypot(it.mx, it.my), moving = ml > 0.01, md = moving ? Math.atan2(it.my, it.mx) : h.aim;

  // 回避は、止め・攻撃・技の途中でも、次の更新で出る。のけぞりと跳躍の間だけは待つ。
  if (h.buffer?.kind === 'dodge' && canDodge(h, !!g.flag('v.slip'))) { h.buffer = null; startDodge(g, moving ? md : h.aim, landThird); }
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
  if ((!a || cancels(a, 'attack')) && (h.buffer?.kind === 'attack' || (!h.buffer && it.attack))) { if (h.buffer?.kind === 'attack') h.buffer = null; startSwing(g, retort, step); a = h.act; }
  // 歩き出したら、終わりかけの動作を捨てる（攻撃を押し続けている間は、続く一振りを待つ）。
  if (a && moving && a.fired && a.t >= a.freeAt && !it.attack && a.kind !== 'stagger' && a.kind !== 'dodge') { h.act = null; a = null; }

  let speed = WALK * (1 + st.move / 100) * (h.statuses.slow > 0 ? 0.6 : 1) * (1 - h.wet * 0.35) * (h.buffs.rush > 0 ? 1.12 : 1);
  if (h.statuses.root > 0) speed = 0;
  if (a) {
    speed *= a.kind === 'attack' ? 0.35 : a.kind === 'drink' ? 0.6 : a.walk ?? (a.kind === 'skill' ? 0.2 : 0);
    const rate = actionRate(a, st.speed);
    const step = dt * rate, before = a.t;
    // 回避・盾・設置には常に元の地面を使う。照準を外したら、放す直前でも補正しない。
    if (!a.fired && it.sight && directAim(a)) {
      const { x, y } = it.sight;
      if (x !== h.x || y !== h.y) h.aim = Math.atan2(y - h.y, x - h.x);
    }
    // 当たる前の一振りは、狙いを追う。
    if (a.kind === 'regrip' || (!a.fired && (a.kind === 'attack' || a.kind === 'skill'))) a.dir = h.aim;
    a.t += step;
    a.tick?.(dt, a.t);
    // 踏み込みを振りと同じ時刻で進め、命中の刻みも端まで使う。
    // 実時間のまま動かすと、攻撃速度を上げた武器ほど間合いが縮む。
    if (a.kind === 'attack' && before < a.lungeT && (a.lunge || a.pose === 'withdraw') && !(h.statuses.root > 0))
      lunge(g, a, Math.min(step, a.lungeT - before), it);
    if (a.retort && before < RIM_TIME - 1e-6 && a.t >= RIM_TIME - 1e-6) shieldBlow(g, a);
    if (!a.fired && a.t >= a.hitAt - 1e-6) {
      a.fired = true;
      if (g.duel) {
        if (a.kind === 'attack') g.duel.swings++;
        if (a.kind === 'skill' && a.skill) count(g.duel.skills, a.skill);
      }
      a.fire?.();
    }
    if (h.act === a && a.t >= a.dur) h.act = null;
    h.heading = a.dir;
  }
  if (moving && speed > 1) {
    const k = Math.min(1, ml) * speed;
    h.wx = Math.cos(md) * k; h.wy = Math.sin(md) * k;
    const ox = h.x, oy = h.y;
    g.heroMove(h.wx * dt, h.wy * dt);
    const moved = hypot(h.x - ox, h.y - oy);
    h.walk += moved / STEP_DISTANCE; h.moving = moved > 0.1;
    if (h.moving && h.buffs.anchored>0) shoulder(g,h.x-ox,h.y-oy);
    if (!h.act) h.heading = md;
  } else { h.moving = false; h.wx = h.wy = 0; if (!h.act) h.heading += wrap(h.aim - h.heading) * Math.min(1, dt * 14); }
  if (!h.act && g.family() === 'sword') h.heading = h.aim;
  push(g, dt);
  if (h.buffer && (h.buffer.t -= dt) <= 0) h.buffer = null;
}

export const canDodge = (h: Hero, slip: boolean): boolean => h.dodges > 0 && h.dodgeCd <= 0 && (slip || h.statuses.root <= 0) && h.act?.kind !== 'stagger' && h.act?.kind !== 'rise' && h.z <= 0;
/** いまの動作を、次の攻撃や技で断ってよいか。 */
function cancels(a: Act, by: 'attack' | 'skill'): boolean {
  if (a.kind === 'stagger' || a.kind === 'rise') return false;
  if (a.kind === 'dodge') return a.t >= a.freeAt;
  if (a.kind === 'drink') return a.fired;
  if (a.regrip?.swing && by === 'skill') return true;
  if (a.kind === 'attack') return a.fired && (by === 'skill' || a.t >= a.freeAt);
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
  if (h.sequence && (h.sequence.t -= dt) <= 1e-6) delete h.sequence;
  if (h.comboT > 0 && (h.comboT -= dt) <= 1e-6) h.comboT = h.combo = 0;
  if (h.hurtT > 0) h.hurtT -= dt;
  h.lastHitT += dt;
  if (g.parry && (g.parry.t -= dt) <= 0) g.parry = null;
  if (h.wardT > 0 && (h.wardT -= dt) <= 0) h.ward = 0;
  if (h.ward <= 0) g.breakWard();
  if (s.slow > 0) s.slow -= dt;
  if (s.root > 0) s.root = Math.max(0, s.root - dt);
  if (s.burn > 0) {
    g.heroDot(s.burnDps * Math.min(s.burn, dt), 'fire', true);
    if ((s.burn -= dt) < 1e-9) soothe(h, 'burn');
  }
  if (s.rot > 0) {
    g.heroDot(s.rotDps * Math.min(s.rot, dt), 'taint', true);
    if ((s.rot -= dt) < 1e-9) soothe(h, 'rot');
  }
  if (h.dead > 0) return;
  const regenSpirit = spiritPerSecond(g.level, st);
  h.spirit = Math.min(st.spirit, h.spirit + regenSpirit * dt * (backToWall(g, dt) ? 3 : 1));
  let regen = st.regen + (g.flag('regenpct') ? st.hp * 0.007 : 0);
  if (h.lastHitT > 6 && regen >= 0) regen += st.hp * 0.012; // 戦いの外では少しずつ戻る
  if (regen > 0) h.hp = Math.min(st.hp, h.hp + regen * dt); else if (regen < 0) h.hp = Math.max(1, h.hp + regen * dt);
  virtueTick(g, dt); wornTick(g, dt);
  if (g.flag('autoward') && (h.cds.autoward ?? 0) <= 0) { h.cds.autoward = 10; g.ward(st.hp * 0.12, 9); }
}

function startDodge(g: Game, dir: number, landThird: boolean): void {
  const h = g.hero, charge = g.flag('dodgecharge') > 0, len = charge ? 0.4 : DODGE_LEN, seen = new Set<number>();
  const back = dodgeStart(g, dir, len); dir = back.dir;
  const kit = g.kit, slash = !!g.flag('v.razor'), stPower = g.stats.wpn;
  const cut = new Set<number>();
  h.stop = 0; h.dodges--; h.dodgeCd = DODGE_GAP + len + g.flag('slowdodge') * 0.35;
  if ((h.cds.dodge ?? 0) <= 0) h.cds.dodge = 0.55 + len;
  h.ghost = Math.max(h.ghost, DODGE_GHOST); h.heading = dir;
  // 振り始めた時点で内部の段数は進む。印が二つ見えていれば、盾の戻りや三打目の振りかぶりでも続く。
  delete h.sequence;
  if (landThird && g.flag('v.landing')) { h.combo = 2; h.comboT = len + 0.4; }
  else h.combo = 0;
  let distRun = 0, prints = 0;
  const x0 = h.x, y0 = h.y, end = { x: x0, y: y0 };
  if (g.duel) g.duel.dodges++;
  h.act = act({ kind: 'dodge', dur: len, hitAt: 0, fired: true, freeAt: len * 0.75, dir, pose: charge ? 'charge' : 'dodge', tick: (dt, t) => {
    const k = 1.25 - 0.6 * Math.min(1, t / len);
    const dist = back.rewind ? Math.min(dt, Math.max(0, len - t + dt)) * back.distance / len : DODGE_SPEED * k * dt;
    g.heroMove(Math.cos(dir) * dist, Math.sin(dir) * dist);
    if (g.horde) smother(g,h.x,h.y);
    const dx = h.x-end.x, dy = h.y-end.y, step = hypot(dx,dy);
    distRun += step;
    if ((back.rewind || slash) && step>0.01) {
      // 通り過ぎた時だけ脛を払う。柵で止まっても背負った敵に刃は届かない。
      const path = Math.atan2(dy,dx);
      const caught = strike(g,line(end.x,end.y,path,step,12), { kit, type:'cut', dmg:stPower*(back.rewind ? 1.3 : 0.65),
        bleed:slash ? stPower*0.18 : 0, slow:slash ? 1.35 : 0, poise:12, far:true }, {
        seen:cut, alongGround:true,
        allow:f => {
          if (f.immune>0 || f.state==='rise') return false;
          const along = dx*(f.x-end.x)+dy*(f.y-end.y);
          // ちょうど二コマの境にいる敵を両方の丸め誤差で逃さない。重なりは cut で一度に制限する。
          return along>=-1e-8 && along<=step*step+1e-8;
        }
      });
      if (slash && caught.length) g.fx({ k:'passCut', art:'heelBlade', x:h.x, y:h.y, a:path, r:18 });
    }
    end.x = h.x; end.y = h.y;
    if (charge) {
      if (distRun > prints * 23) g.relics.keeps.gallop(g, dir, prints++ % 2 === 0);
      // 押す向きは歩いた方向。先に追い越した後でも後ろへ弾かない。
      strike(g, circle(h.x, h.y, 22), { dmg: g.power('fire', 'fire', ['melee']) * 1.2, type: 'fire', push: 220, poise: 30, burn: g.stats.wpn * 0.3 }, { seen, from: { x: h.x - Math.cos(dir) * 26, y: h.y - Math.sin(dir) * 26 } });
    }
  } });
  if (g.flag('dodgecrit')) g.buff('dodgecrit', 2);
  boltDoor(g, x0, y0, end, len);
  g.relics.alchemy.surge(g, dir);
  virtueDodge(g, dir, len);
  if (g.horde) { smother(g,h.x,h.y); ringShelter(g); }
  g.fx({ k: 'dodge', x: h.x, y: h.y, a: dir });
}

/** 踏み込む。狙いの先の敵に近い時は、めり込まないよう手前で止まる。 */
function lunge(g: Game, a: Act, dt: number, it: Intent): void {
  if (a.pose === 'withdraw' && Math.cos(a.dir) * it.mx + Math.sin(a.dir) * it.my < -0.4 && !g.flag('v.butt')) {
    g.heroMove(-Math.cos(a.dir) * 212 * dt, -Math.sin(a.dir) * 212 * dt);
    return;
  }
  const h = g.hero, f = g.nearest(h.x + Math.cos(a.dir) * 24, h.y + Math.sin(a.dir) * 24, 34);
  if (f && hypot(f.x - h.x, f.y - h.y) < f.r + 15) return;
  if (hypot(it.ax - h.x, it.ay - h.y) < 14) return;
  // 届く先に敵がなく、歩いてもいないなら、その場で振る（押している間に少しずつ流れていかない）。
  if (!a.pursuit && !it.mx && !it.my && !g.nearest(h.x + Math.cos(a.dir) * 60, h.y + Math.sin(a.dir) * 60, 75)) return;
  g.heroMove(Math.cos(a.dir) * a.lunge * dt, Math.sin(a.dir) * a.lunge * dt);
}

/** 振る間はのけぞらず、傷も軽い系統。鈍器は間合いが短く遅いので、打ち合って押し勝てるようにする。 */
const HEAVY: ReadonlySet<string> = new Set(['mace']);

export function directAim(a: Act): boolean {
  return typeof a.direct === 'function' ? a.direct() : !!a.direct;
}

/** 予告する照準と、実際に始める一打の双方で使う。 */
export function directSwing(g: Game, i: number): boolean {
  return handling(g.family(), g.gear.weapon).swings[i].shape === 'shot' && !(i === 2 && g.flag('v.plunge'));
}

function startSwing(g: Game, answer: boolean, i: number): void {
  const h = g.hero, fam = g.family();
  const s = handling(fam, g.gear.weapon).swings[i];
  const retort = answer && fam === 'sword' && !!g.flag('v.retort');
  if (retort) h.buffs.retort = 0;
  delete h.sequence;
  if (!i) delete h.parting;
  const pose = i === 1 && fam === 'sword' && g.flag('v.scissor') ? shears(s.pose) : s.pose;
  const pursuit = pursuitStep(g, s);
  const lunge = pursuit ? pursuit / s.wind : i === 1 && g.flag('v.butt') ? 0 : s.lunge;
  if (pursuit) h.buffs.pursuit = 0;
  // 反撃中でも次の一振りの時刻は同じ。回避や持ち替えで剣の分だけを取り消せる。
  h.act = act({ kind: 'attack', dur: s.end, hitAt: retort ? BLADE_TIME : s.wind, freeAt: s.wind + s.next,
    direct: directSwing(g, i),
    dir: h.aim, pose, step: i, lunge, lungeT: s.wind, pursuit: !!pursuit, retort,
    ...(HEAVY.has(fam) ? { armor: true } : {}), fire: () => swing(g, s, i) });
  h.combo = (i + 1) % 3; h.comboT = s.end + 0.5;
  g.fx({ k: 'swingstart', art: s.pose, x: h.x, y: h.y, a: h.aim, n: i, type: fam });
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

/** 今使える技の支払い。灯を投げる、死者に命じるなどの二度目の入力は無料。
 * 体力を使う技と、気力不足の時だけ血で補える技では、押し続けた時の扱いが違う。 */
export function payment(g: Game, slot: number): '' | 'blood' | 'pawn' {
  const q = g.skillBar[slot], P = g.params[slot];
  if (!q || !P || g.toggles[q.id] || q.id === 'orbit' && g.lit() || g.relics.dead.command(g, q.id)) return '';
  if (P.hp || bloodCost(g, SKILLS[q.id], P)) return 'blood';
  return P.cost > g.hero.spirit && !g.buffed('tally') && canPawn(g, P.cost) ? 'pawn' : '';
}

export function useSkill(g: Game, slot: number, it: Intent, quiet = false): boolean {
  const why = skillReady(g, slot);
  if (why) {
    if (quiet || why === 'none' || why === 'cd') return false;
    if (g.duel && why === 'spirit') count(g.duel.short, g.skillBar[slot]!.id);
    g.fx({ k: 'deny', x: g.hero.x, y: g.hero.y, text: why });
    return true;
  }
  const h = g.hero, q = g.skillBar[slot]!, s = SKILLS[q.id];
  if (g.toggles[q.id]) { if (quiet) return false; g.shed(); h.cds[q.id] = 2.5; return true; }
  if (g.relics.dead.command(g, q.id)) {
    if (quiet) return false;
    h.act = act({ kind: 'skill', dur: 0.26, hitAt: 0.06, freeAt: 0.15, dir: h.aim, pose: q.id === 'shadow' ? 'trade' : 'unlace', skill: q.id, slot, fire: () => g.relics.dead.use(g, q.id) });
    return true;
  }
  if (q.id === 'orbit' && g.lit()) {
    if (quiet) return false;
    h.act = act({ kind: 'skill', dur: 0.32, hitAt: 0.08, freeAt: 0.16, dir: h.aim, pose: 'castlamp', skill: q.id, slot, fire: () => { const p = g.aimPoint(g.lastIntent.ax, g.lastIntent.ay, 340); g.throwLamps(p.x, p.y); } });
    return true;
  }
  // 気力が切れた後も、押し続けるだけで体力まで使い切らない。押し直した一手は強くなる。
  if (quiet && (s.id === 'shroud' || payment(g, slot) === 'pawn')) return false;
  delete h.sequence;
  const P = beginCast(g, s, g.params[slot]!);
  const before = h.hp, gift = virtueSkill(g, s, P.cost);
  h.spirit = Math.max(0, h.spirit - gift.spirit);
  if (P.hp) { const d = g.stats.hp * P.hp; h.hp = Math.max(1, h.hp - d); g.fx({ k: 'bloodpay', x: h.x, y: h.y, n: d }); }
  h.cds[q.id] = P.cd;
  const k = gift.k;
  const p = g.aimPoint(it.ax, it.ay, 340);
  const c: Cast = { g, id: q.id, P, x: h.x, y: h.y, dir: h.aim, ax: p.x, ay: p.y, k, first: true };
  if (s.id === 'corpseburst' || s.id === 'raise') c.paid = { spirit: gift.spirit, hp: before - h.hp };
  const wind = s.wind * (s.id === 'keg' ? 1 : P.wind), end = Math.max(wind + 0.12, s.end);
  h.combo = 0;
  // 地面の槍を指す間だけ銅貨で渡る。同じ指輪のまま別の敵へ続けて投げられる。
  // 振りかぶる間に一本刺さって、呼び戻す一手に変わることもある。
  const direct = !P.trap && s.tags.includes('shot') && s.tags.includes('dir') && !P.f.has('moths') &&
    (s.id !== 'hurl' || (() => {
      const q = nextThrow(g, P, true);
      return !q.passage && !q.back;
    }));
  h.act = act({ kind: 'skill', direct, dur: end, hitAt: wind, freeAt: wind + (end - wind) * (s.tags.includes('move') ? 0.45 : 0.4), dir: h.aim, pose: s.pose, skill: q.id, slot, ...(s.walk !== undefined ? { walk: s.walk } : {}), ...(s.armor || (s.fam && HEAVY.has(s.fam)) ? { armor: true } : {}), fire: () => release(g, s, c, gift.twice) });
  g.fx({ k: 'cast', x: h.x, y: h.y, type: P.type, text: s.id, a: h.aim });
  s.begin?.(c);
  return true;
}

function release(g: Game, s: Skill, c: Cast, twice = false): void {
  const h = g.hero, P = c.P;
  if (!s.begin) { c.x = h.x; c.y = h.y; c.dir = h.act?.dir ?? h.aim; const p = g.aimPoint(g.lastIntent.ax, g.lastIntent.ay, 340); c.ax = p.x; c.ay = p.y; }
  else if (s.id === 'vault') { /* 跳ぶ前にいた所から突く */ }
  if (P.trap) {
    const x = c.ax, y = c.ay;
    const trap = g.trap(x, y, 26 * P.area, 16, 'rune', f => {
      const dir = Math.atan2(f.y - y, f.x - x);
      const k = trap.t >= WAX_TIME ? c.k * (1 + WAX_GAIN / 100) : c.k;
      g.fx({ k: 'snap', x, y, a: 0.2, r: trap.r * 1.4, n: trap.t >= WAX_TIME ? 3 : 1 });
      all(g, s, { ...c, x, y, dir, k, ax: f.x, ay: f.y, first: false }, twice);
    });
    return;
  }
  if (h.act && g.lastIntent.sight && directAim(h.act)) c.sight = g.lastIntent.sight;
  all(g, s, c, twice);
}
function all(g: Game, s: Skill, c: Cast, twice: boolean): void {
  const P = c.P;
  relicCast(c);
  // 罠を踏んだ本人が四方の弾を全部受けないよう、一度に放つ四方向だけで共有する。
  // エコーと待ち伏せは時間を置いて同じ一方向へ繰り返すので、改めて当たる。
  const n = Math.min(5, P.ring), struck = n ? new Map<number, number>() : null;
  s.cast(struck ? { ...c, cross: { side: 0, struck } } : c);
  // 待ち伏せの二発目だけが、後からできた骸に無償で当たるのを防ぐ。
  if (c.paid?.returned) return;
  const copy: Cast = { ...c, first: false, repeat: true };
  // エコーの直後に二度目が重なると、別の装備で放ったことが判らない。
  if (twice) g.after(P.echo ? 0.24 * P.echo + 0.24 : 0.26, () => { if (g.hero.dead <= 0) s.cast({ ...copy }); });
  if (struck) for (let i = 1; i <= n; i++) {
    s.cast({ ...copy, dir: c.dir + i * (Math.PI * 2 / (n + 1)), cross: { side: i, struck } });
  }
  for (let i = 1; i <= P.echo; i++) g.after(0.24 * i, () => { const h = g.hero, self = s.tags.includes('self'); s.cast({ ...copy, ...(self && c.first ? { x: h.x, y: h.y } : {}), k: c.k * 0.5 }); });
}
export { hitOf, BASES, familyOf };
