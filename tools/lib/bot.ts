// 自動プレイ：画面なしの Game を、人と同じ操作（Intent）だけで遊ぶ。予兆は、出てから少し経って気づく。
import type { Game } from '../../src/game/game';
import type { Foe, Intent, Tell, StatKey, Item } from '../../src/game/types';
import { NO_INTENT } from '../../src/game/types';
import { returnIn } from '../../src/game/foe-ai';
import { FOES } from '../../src/game/foes';
import { Flow } from '../../src/game/flow';
import { freeFraction } from '../../src/game/ground-path';
import { inShape } from '../../src/game/combat';
import { SKILLS } from '../../src/game/skills';
import { canDodge, payment, skillReady } from '../../src/game/hero';
import { WEAPONS } from '../../src/game/weapons';
import { faced, affinity } from '../../src/game/matchup';
import { basicType, itemScore, overlaps, untouched, SLOTS, familyOf } from '../../src/game/gear';
import { TALENT_LIST, TALENTS, canTake } from '../../src/game/talents';
import { knows, setSkill, skillSlots } from '../../src/game/learn';
import { spotShown, flagOf } from '../../src/game/spots';
import { hypot } from '../../src/core/math';

export interface Plan {
  id: string;
  name: string;
  origin: import('../../src/game/origins').OriginId;
  fam: import('../../src/game/types').Family;
  /** 欄の順に入れたい技（使えるようになった物から）。 */
  skills: readonly string[];
  /** 伸ばす能力の筋（先の物ほど優先）。 */
  lines: readonly string[];
  want: Partial<Record<StatKey, number>>;
  /** 保ちたい間合い（なければ武器の届く所）。 */
  range?: number;
}

/** 人並みの反応：予兆に気づくまでの秒と、見落とす割合（大群の乱戦では増える）。 */
export interface Pace { react: number; miss: number; /** 打てる間のうち、実際に打っている割合。 */ press: number }
/** 慣れた人と、初めての人。初めての人は気づくのが遅く、予兆の半分近くを見落とし、様子を見て手が止まる。 */
export const USED: Pace = { react: 0.3, miss: 28, press: 1 }, NEW: Pace = { react: 0.5, miss: 45, press: 0.65 };

export class Bot {
  private flow = new Flow(false, 60000);
  private goal = { x: -1, y: -1, zone: '' };
  private stuck = 0;
  private lx = 0;
  private ly = 0;
  private lastDodge = 0;
  private crowd = 0;
  private dealt = 0;
  private dealtAt = 0;
  private foe: Foe | null = null;
  private readonly skip = new Map<number, number>();
  private side = 1;
  private worn = 0;
  constructor(readonly g: Game, readonly plan: Plan, readonly pace: Pace = USED) {}
  private missed(id: number): boolean { return ((id * 2654435761) >>> 0) % 100 < this.pace.miss + Math.min(25, this.crowd * 2); }

  /** 同じ所で続けて倒れた数。人と同じく、守りの装備へ寄せていく。 */
  falls = 0;
  /** 段階が上がった・拾った後の身支度。 */
  outfit(): void {
    const { g, plan } = this;
    for (let guard = 0; g.points > 0 && guard < 99; guard++) {
      const t = plan.lines.flatMap((l) => TALENT_LIST.filter((q) => q.line === l)).filter((q) => canTake(g.talents, q)).sort((a, b) => plan.lines.indexOf(a.line) - plan.lines.indexOf(b.line) || b.tier - a.tier)[0] ?? TALENT_LIST.find((q) => canTake(g.talents, q));
      if (!t) break;
      g.talents[t.id] = (g.talents[t.id] ?? 0) + 1; g.points--;
    }
    const wary = Math.min(3, this.falls) * 0.6, want = wary ? { ...plan.want, hp: (plan.want.hp ?? 1) + wary, armor: (plan.want.armor ?? 1) + wary, resist: (plan.want.resist ?? 1) + wary } : plan.want;
    // まだ覚えていない技や、別の部位で既に得ている働きを、強さに二重に足さない。
    const skills = plan.skills.filter(id => knows(g, id)).slice(0, skillSlots(g.level));
    // ひと太刀入れるまでは分からない。短い鎧破壊のたびに着替えず、他の技のぶんも残す。
    const lord = g.boss && faced(g);
    const reliance = lord && plan.skills.slice(0, 2).every(s => SKILLS[s].fam in WEAPONS) ? 0.84 : 0.46;
    const scale = (it: Item) => it.kind === 'weapon' && lord ? 1 + affinity(lord, basicType(it), false) * reliance : 1;
    for (const { slot, kind } of SLOTS) {
      const cur = g.gear[slot], other = overlaps(g.gear, cur);
      let best: Item | undefined, rating = cur && (kind !== 'weapon' || familyOf(cur) === plan.fam) ? itemScore(cur, want, other, skills, g.level) * scale(cur) : -Infinity;
      for (const it of g.items) {
        if (it.kind !== kind || (kind === 'weapon' && familyOf(it) !== plan.fam)) continue;
        const v = itemScore(it, want, other, skills, g.level) * scale(it);
        if (v > rating + 0.01) { best = it; rating = v; }
      }
      if (best) g.equip(best, slot);
    }
    // 同じ計画のまま最後まで通す。実際に袋に集まった品から選び、下取りは着替えを済ませた後。
    if (g.items.length > 72) {
      const spare = g.items.filter(i=>untouched(i,g.reserved));
      const ratings = new Map(spare.map(i => [i, itemScore(i, want, undefined, skills, g.level)]));
      spare.sort((a, b) => ratings.get(a)! - ratings.get(b)!);
      for (const it of spare.slice(0, Math.max(0, spare.length - 26))) g.salvage(it);
    }
    let n = 0;
    for (const id of skills) {
      if (SKILLS[id].fam in WEAPONS && SKILLS[id].fam !== g.family()) continue;
      if (g.skillBar[n]?.id !== id) setSkill(g, n, id);
      n++;
    }
    g.refresh();
  }

  /** (x, y) へ歩く向き。着いたら null。 */
  walkTo(x: number, y: number, near = 16): { mx: number; my: number } | null {
    const { g } = this, h = g.hero, d = hypot(x - h.x, y - h.y);
    if (d < near) return null;
    const far = hypot(this.goal.x - x, this.goal.y - y);
    // 動く相手を追う時は、少し動いただけでは道を測り直さない。
    if (far > (d > 200 ? 60 : 24) || (far > 0 && near >= 14) || this.goal.zone !== `${g.zone.id}:${g.zoneStamp}` || this.flow.stamp !== g.zone.navStamp) {
      this.goal = { x, y, zone: `${g.zone.id}:${g.zoneStamp}` };
      const p = g.zone.near(x, y, 4); this.flow.begin(g.zone, p.x, p.y); this.flow.until(g.zone, h.x, h.y);
    }
    if (this.flow.dist(h.x, h.y) >= 65535) this.goal.x = -1; // 測った範囲から外れた
    const a = d < 40 ? Math.atan2(y - h.y, x - h.x) : this.flow.dir(h.x, h.y) ?? Math.atan2(y - h.y, x - h.x);
    // 引っかかったら少し横へ。
    if (hypot(h.x - this.lx, h.y - this.ly) < 0.4) this.stuck++; else this.stuck = Math.max(0, this.stuck - 2);
    this.lx = h.x; this.ly = h.y;
    const b = this.stuck > 25 ? a + (this.side = this.stuck % 60 < 30 ? 1.4 : -1.4) : a;
    if (this.stuck > 90) this.stuck = 0;
    return { mx: Math.cos(b), my: Math.sin(b) };
  }

  /** 当たる予兆のうち、いちばん早く来る物。 */
  private threat(x: number, y: number, r = 8): Tell | null {
    let best: Tell | null = null;
    const safe = this.g.tells.filter((t) => t.safe && inShape(t, x, y, -6));
    for (const t of this.g.tells) {
      if (t.safe || this.missed(t.id) || t.t < this.pace.react || t.t > t.dur + (t.stay ?? 0) || !inShape(t, x, y, r)) continue;
      // 石壁の向こうで止まる刃に、回避や盾返しを使わない。
      if (t.reaches && !t.reaches(x, y)) continue;
      if (t.transit && t.transit.tick >= 0 && t.transit.tick < t.transit.next) continue;
      if (safe.length && t.shape === 'circle' && t.r > 200) continue;
      if (!best || t.dur - t.t < best.dur - best.t) best = t;
    }
    return best;
  }

  /** 戦う。相手がいなければ null。 */
  fight(range = 330): Intent | null {
    const { g, plan } = this, h = g.hero, it: Intent = { ...NO_INTENT, ax: h.x + Math.cos(h.aim) * 50, ay: h.y + Math.sin(h.aim) * 50 };
    const near = g.foesNear(h.x, h.y, range).filter((f) => f.state !== 'dead' && f.state !== 'sleep' && !(f.state === 'rise'));
    this.crowd = near.length;
    // 打っても減らない相手（塞がりの向こうにいる者）は、しばらく放っておく。
    if (g.tally.dealt !== this.dealt) { this.dealt = g.tally.dealt; this.dealtAt = g.tick; }
    if (this.foe && g.tick - this.dealtAt > 480) { this.skip.set(this.foe.id, g.tick + 1800); this.dealtAt = g.tick; }
    // 灯に取り付いた者は、人なら画面の灯の残りを見て戻って払う。
    const lamp = g.horde && g.horde.lull <= 0 ? g.horde : null;
    let f: Foe | null = null, bd = 1e9;
    for (const q of near) {
      if ((this.skip.get(q.id) ?? 0) > g.tick) continue;
      const distance = hypot(q.x - h.x, q.y - h.y);
      const danger = lamp ? hypot(q.x - lamp.x, q.y - lamp.y) : 0;
      // 石落としは壁の上で灯を射程に入れると、それ以上近づかない。走り込む分も見る。
      const stone = lamp && q.kind === 'kite' && danger - lamp.r <= FOES.kite.moves[0].max + 6;
      const priority = stone ? 0.57 : q.kind === 'banner' ? 0.7 : q.kind === 'rammer' ? 0.6 : 1;
      // 間に柵があっても、灯まで届いた敵を先に払う。遠くの弓列のために背後を明け渡さない。
      const d = ((distance * priority + danger * 0.55) * (q.hidden ? 3 : 1) +
        (g.zone.sees(h.x, h.y, q.x, q.y) ? 0 : 260)) * (lamp && (danger < 147 || stone) ? 0.18 : 1);
      if (d < bd) { bd = d; f = q; }
    }
    if (f !== this.foe) { this.foe = f; this.dealtAt = g.tick; }
    const back = g.boss && returnIn(g.boss, this.pace.react) ? g.boss : null;
    if (!f && !back && !this.threat(h.x, h.y)) return null;
    if (h.hp < g.stats.hp * 0.48 && h.flasks > 0) it.flask = g.tick % 2 === 0;
    const want = plan.range ?? WEAPONS[plan.fam].range;
    let mx = 0, my = 0;
    if (f) {
      const dx = f.x - h.x, dy = f.y - h.y, d = Math.max(0.01,hypot(dx, dy)), gap = d - f.r;
      const lead = want > 100 ? d / 620 : 0;
      it.ax = f.x + (f.moving ? Math.cos(f.moveDir) * f.speed * lead : 0); it.ay = f.y + (f.moving ? Math.sin(f.moveDir) * f.speed * lead : 0);
      const reach = want * 0.8;
      const sees = g.zone.sees(h.x, h.y, f.x, f.y);
      if (gap > reach || !sees) { const w = sees && d < 200 ? { mx: dx / d, my: dy / d } : this.walkTo(f.x, f.y, 10); if (w) { mx = w.mx; my = w.my; } }
      else if (want > 100 && gap < want * 0.45) { mx = -dx / d; my = -dy / d; const hx = f.homeX - h.x, hy = f.homeY - h.y, hd = hypot(hx, hy); if (g.boss && hd > 380) { const s = -dy * hx + dx * hy > 0 ? 1 : -1; mx = (-dy / d) * s; my = (dx / d) * s; } if (!g.zone.passes(h.x + mx * 30, h.y + my * 30, 5)) { const s = this.side; mx = (-dy / d) * s; my = (dx / d) * s; if (!g.zone.passes(h.x + mx * 30, h.y + my * 30, 5)) this.side = -s; } }
      else if (f.state === 'act' && want < 100) { mx = (-dy / d) * this.side * 0.5; my = (dx / d) * this.side * 0.5; }
      if (gap < want * 1.02 && sees && !f.hidden) it.attack = true;
      it.skills = this.skills(f, gap, near.length, sees);
    }
    // 別の道から飛んでくる群れに背を向けて、外へ追い続けない。敵の予兆に対する回避は優先。
    if (lamp && f) {
      // 灯の外で射る者に、近接で追いつける所まで出る。別の敵が灯に付けばそちらを先に狙う。
      const sortie = want < 100 && (f.kind === 'archer' || f.kind === 'banner' || f.kind === 'pavise' || f.kind === 'kite');
      const leash = lamp.kind === 'crows' ? 121 : sortie ? 272 : 188;
      const r = hypot(h.x - lamp.x, h.y - lamp.y);
      if (r >= leash) {
        const out = mx * (h.x - lamp.x) + my * (h.y - lamp.y);
        if (r >= leash + 16) {
          const w = this.walkTo(lamp.x, lamp.y, 59);
          if (w) { mx = w.mx; my = w.my; }
        } else if (out > 0) {
          // 待ち伏せする。境目で一歩ずつ前進・後退を繰り返さない。
          mx = 0; my = 0;
        }
      }
    }
    // 主の間へ戻る合図。通路の角にいる主へ一直線に走らず、来た道を戻る。予兆からは先によける。
    if (back) {
      const w = this.walkTo(back.homeX, back.homeY);
      if (w) { mx = w.mx; my = w.my; it.attack = false; it.skills = 0; }
    }
    // 予兆から出る：間に合うなら歩いて、間に合わなければ回避で。
    const t = this.threat(h.x, h.y);
    if (t?.glare) {
      // 目が開く前に攻撃を切り上げる。盾は照準を、ほかの武器は足を背に向ける。
      if (t.dur-t.t < 0.41) {
        const away = Math.atan2(h.y-t.y,h.x-t.x);
        mx = Math.cos(away); my = Math.sin(away);
        it.ax = h.x + mx*96; it.ay = h.y + my*96;
        it.attack = false; it.skills = 0;
      }
    } else if (t) {
      const left = t.dur - t.t, out = this.escape(t);
      if (out !== null) {
        mx = Math.cos(out); my = Math.sin(out);
        if (left < 0.17 && h.dodges > 0) { it.dodge = g.tick - this.lastDodge > 8; if (it.dodge) this.lastDodge = g.tick; }
        if (left < 0.5) { it.attack = false; }
      }
    } else for (const p of g.patches) if (p.team === 'foe' && hypot(p.x - h.x, p.y - h.y) < p.r) {
      const a = Math.atan2(h.y - p.y, h.x - p.x), ax = Math.cos(a), ay = Math.sin(a);
      // 火の縁から真後ろへ下がるだけだと、歩き直すたびに同じ場所を踏んで主を見失う。
      // 進みたい方が火中なら、斜めに抜けながら先へ回る。
      // 帰路で逆向きへ走ったり、道の脇の壁へ向かったりすると同じ火へ戻ってしまう。
      // 脇を抜けられず主を見失いかけたら、引き返せる体力があるうちに短く踏み越す。
      const hurry = back && h.hp > g.stats.hp * 0.3;
      const ahead = (x: number, y: number) => g.zone.passes(h.x + x * 12, h.y + y * 12, h.r) &&
        (!hurry || mx * x + my * y >= 0.2);
      if (ax * mx + ay * my < -0.1) {
        const side = ax * my < ay * mx ? -1 : 1;
        for (const k of [side, -side]) {
          const x = ax * 0.32 - ay * k, y = ay * 0.32 + ax * k;
          if (!ahead(x, y)) continue;
          mx = x; my = y; break;
        }
      } else if (!hurry || ahead(ax, ay)) {
        mx = ax; my = ay;
      }
    }
    for (const s of g.shots) if (s.team === 'foe') {
      const dx = h.x - s.x, dy = h.y - s.y, d = hypot(dx, dy);
      if (d >= 46 || dx * s.vx + dy * s.vy <= 0 || d / hypot(s.vx, s.vy) >= 0.13 || h.dodges <= 0 || g.tick - this.lastDodge <= 20) continue;
      it.dodge = true; this.lastDodge = g.tick;
      const a = Math.atan2(s.vy, s.vx) + 1.57 * this.side;
      mx = Math.cos(a); my = Math.sin(a);
      // どちらへも抜けられるなら、矢をかわすたび灯から一歩ずつ離れてしまう向きは避ける。
      if (lamp && (h.x - lamp.x) * mx + (h.y - lamp.y) * my > 38 && g.zone.passes(h.x - mx * 30, h.y - my * 30, h.r)) {
        mx = -mx; my = -my;
      }
    }
    // 灯の印は逃げるより踏み消す。気づく速さと見落としはほかの予兆と同じ。
    // 印が遠い、足場が切れている、足元に別の一撃が来る時は今の動きを優先する。
    if (lamp && !it.dodge && (!t || t.snuff==='primed') && g.tick-this.lastDodge>8 && canDodge(h,!!g.flag('v.slip'))) {
      for (const mark of g.tells) {
        if (mark.snuff!=='primed' || mark.t < this.pace.react || this.missed(mark.id)) continue;
        const x = mark.x-h.x, y = mark.y-h.y, d = hypot(x,y);
        if (d>102 || d>mark.r+h.r+255*(mark.dur-mark.t) || !g.zone.sees(h.x,h.y,mark.x,mark.y)) continue;
        if (d>mark.r) { mx = x/d; my = y/d; }
        it.dodge = true; this.lastDodge = g.tick;
        break;
      }
    }
    // 三秒ごとの初めだけ打つ。ばらばらに抜くと、溜めや連撃が途切れて別の戦い方になる。
    if ((g.tick % 180) / 180 >= this.pace.press) { it.attack = false; it.skills = 0; }
    it.mx = mx; it.my = my;
    return it;
  }
  private escape(t: Tell): number | null {
    const { g } = this, h = g.hero;
    let best: number | null = null, bs = -1e9;
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * 6.283;
      let s = 0, ok = true;
      for (const d of [22, 50, 86]) { const x = h.x + Math.cos(a) * d, y = h.y + Math.sin(a) * d; if (!g.zone.passes(x, y, 5)) { ok = false; s -= 60 - d * 0.4; break; } if (!inShape(t, x, y, 9)) s += 40 - d * 0.2; if (this.threat(x, y)) s -= 14; }
      if (ok) for (const f of g.foesNear(h.x + Math.cos(a) * 70, h.y + Math.sin(a) * 70, 40)) if (f.state !== 'dead') s -= 4;
      if (ok && g.horde) {
        const dx = h.x - g.horde.x, dy = h.y - g.horde.y;
        s += 0.19 * (hypot(dx, dy) - hypot(dx + 86 * Math.cos(a), dy + 86 * Math.sin(a)));
      }
      if (t.safe) s = 0;
      if (s > bs) { bs = s; best = a; }
    }
    const safe = g.tells.filter((q) => q.safe);
    if (t.r > 200 && safe.length) { const q = safe.sort((a, b) => hypot(a.x - h.x, a.y - h.y) - hypot(b.x - h.x, b.y - h.y))[0]; return Math.atan2(q.y - h.y, q.x - h.x); }
    return best;
  }
  private skills(f: Foe, gap: number, crowd: number, sees: boolean): number {
    const { g } = this, h = g.hero, near = (n: number): boolean => { let k = 0; for (const q of g.foesNear(h.x, h.y, 90)) if (q.state !== 'dead' && q.rotT > 0) k += q.rank === 3 ? 3 : 1; return k >= n; };
    for (let i = 0; i < g.skillBar.length; i++) {
      const q = g.skillBar[i]; if (!q || skillReady(g, i)) continue;
      const s = SKILLS[q.id], P = g.params[i]!, melee = s.tags.includes('melee') && !s.tags.includes('move');
      const r = q.id === 'wave' ? 205 : q.id === 'sweep' ? 78 * P.area : q.id === 'leap' ? 226 :
        s.tags.includes('shot') ? 260 : s.tags.includes('aim') ? 270 : melee ? 60 * P.area : 100;
      // 衣は、まわりの敵が腐りきった頃に脱いで弾けさせる。灯は、痩せてきたら投げつける。
      if (g.toggles[q.id]) { if (near(3) && g.tick - this.worn > 210) { this.worn = g.tick; return g.tick % 2 ? 1 << i : 0; } continue; }
      if (q.id === 'shroud') this.worn = g.tick;
      if (q.id === 'orbit' && g.lit()) {
        const o = g.orbs.find(o => !o.satellite && o.fuel.some(v => v > 0))!;
        if (gap < 240 && sees && (o.watch?.ready && o.t > 1.2 || o.t > 3.5 || o.fuel.reduce((a, b) => a + b, 0) <= o.n * 2)) return g.tick % 2 ? 1 << i : 0;
        continue;
      }
      if (g.relics.dead.command(g, q.id)) {
        const { ribs, twin } = g.relics.dead;
        if (ribs && gap < 178 && sees && (ribs.life < 0.7 || gap < 48 && !g.shots.some(s => s.team === 'foe'))) return g.tick % 2 ? 1 << i : 0;
        if (twin && gap < 51 && twin.a.t > 0.6 && hypot(twin.a.x - f.x, twin.a.y - f.y) > 108) return g.tick % 2 ? 1 << i : 0;
        continue;
      }
      if (!s.tags.includes('self') && (gap > r || !sees)) continue;
      // 鐘は第三の輪まで届く。骨割りは弧に届く前に空振りしない。
      if (s.tags.includes('self') && gap > (q.id === 'toll' ? (116 + 42 * P.n) * P.area : 74)) continue;
      if (q.id === 'break' && gap > 48 * P.area) continue;
      switch (q.id) {
        case 'volley': if (gap > 110 && crowd < 4) continue; break; // 扇に散るので、離れた一体には貫き矢を使う
        case 'vault': if (gap > 55 || !this.threat(h.x, h.y)) continue; break;
        case 'riposte': { const t = this.threat(h.x, h.y); if (!t || t.dur - t.t > 0.3) continue; break; }
        case 'raise': if (!g.corpses(h.x, h.y, 200).length || g.allies.filter((a) => a.kind === 'thrall').length >= (P.f.has('crown') ? 9 : 5) || h.hp < g.stats.hp * 0.55) continue; break;
        case 'corpseburst': if (!g.corpses(f.x, f.y, 70).length) continue; break;
        case 'lance': if (h.hp < g.stats.hp * 0.5) continue; break;
        case 'warcry': case 'rain': case 'keg': case 'orbit': case 'tremor': if (crowd < 3 && f.rank < 2) continue; break;
        case 'oil': {
          // 足を鈍らせるだけなら追手の群れに。油を使って仕留められる時は一体でも狙う。
          if (f.oil > 0) continue;
          const light = basicType(g.gear.weapon) === 'fire' || g.flag('v.trail') || g.flag('v.brand') ||
            g.skillBar.some(s => s && (s.id === 'torch' || s.id === 'firewalk' || s.id === 'keg')) ||
            g.patches.some(p => p.kind === 'fire' && hypot(p.x - f.x, p.y - f.y) < p.r + 64 * P.area);
          if (!light && !g.flag('oildmg') && (crowd < 3 || gap < 72)) continue;
          break;
        }
        case 'wave':
          // 地走りは遠い相手や列に。足元の一体には通常攻撃と薙ぎ払いを残す。
          if (!P.trap && freeFraction(g, h.x, h.y, f.x - h.x, f.y - h.y) < 1) continue;
          if (gap < 54 && crowd < 3 && !P.trap && !P.f.has('furrow') && !P.f.has('fault')) continue;
          break;
        case 'aegis': if (h.ward > 0) continue; break;
        case 'smoke': if (h.hp > g.stats.hp * 0.8) continue; break;
        case 'shroud': if (g.toggles.shroud) continue; break;
        case 'firewalk': case 'shadow': case 'lunge': case 'leap': if (gap < 20 && q.id !== 'leap' && q.id !== 'lunge') continue; break;
        default:
      }
      if (P.hp && h.hp < g.stats.hp * 0.4) continue;
      // 気力の代わりに血を払うなら、余力のあるうちに強敵を仕留めるか、囲みを抜ける時。
      if (payment(g, i) === 'pawn' && (h.hp < g.stats.hp * 0.78 ||
          !(f.rank >= 2 && f.hp < f.max * 0.24 || crowd >= 4 && (s.tags.includes('move') || P.cd >= 3)))) continue;
      return g.tick % 2 ? 1 << i : 0;
    }
    return 0;
  }

  /** 一歩ぶんの操作。goal は、戦っていない時に向かう所。 */
  step(goal: { x: number; y: number } | null, use = false, near = 14): Intent {
    const { g } = this, h = g.hero;
    if (g.zone.id === 'marsh' && g.mechState.aboard && !g.flags['salvage:marsh']) {
      const net = g.zone.mark('fishnet');
      if (hypot(h.x - net.x, h.y - net.y) < 70) return { ...NO_INTENT, ax: net.x, ay: net.y, attack: true };
    }
    const fight = this.fight(g.horde ? 420 : 330);
    if (fight) return fight;
    const it: Intent = { ...NO_INTENT, ax: h.x + Math.cos(h.heading) * 50, ay: h.y + Math.sin(h.heading) * 50 };
    if (h.hp < g.stats.hp * 0.4 && h.flasks > 1) it.flask = g.tick % 2 === 0;
    if (!goal) return it;
    // 櫃や回転台は中心まで踏み込めない。画面に出た操作が目的と一致した時点で押す。
    const p = g.near?.spot ?? g.near?.portal;
    const touch = use && p && Math.hypot(goal.x - p.x, goal.y - p.y) <= 1 && hypot(h.x - p.x, h.y - p.y) < p.r + (g.near?.spot ? 8 : 0);
    const w = touch ? null : this.walkTo(goal.x, goal.y, near);
    if (w) { it.mx = w.mx; it.my = w.my; it.ax = h.x + w.mx * 60; it.ay = h.y + w.my * 60; } else if (use && !(g.mechState.winding > 0)) it.use = g.tick % 2 === 0;
    if (it.use && g.zone.id === 'towermid' && g.near?.spot?.id === 'aim') {
      const p = g.zone.mark('star');
      it.ax = p.x; it.ay = p.y;
    }
    return it;
  }
  /** この区画で、まだ触れていない物のうち行ける物。 */
  todo(): { x: number; y: number; id: string }[] {
    const { g } = this;
    // 倒すと奥が開く番の群れも、行き先に数える。
    const m = mechOf(g.zone.id);
    const wards = g.zone.packs.filter((p) => p.guard?.startsWith(`${g.zone.id}/`) && !g.flags[`won:${p.guard}`]).map((p) => {
      // 大聖堂では、見張りを呼ばずに通ることもできる。全部の番を倒す試走だけ閂へ踏み込む。
      if (p.wake === 'patrol' && !g.flags['cathedral/stirred:patrol']) return { ...g.zone.mark('tool'), id: p.guard! };
      return { x: p.x, y: p.y + 40, id: p.guard! };
    });
    // 葬列の鐘の位置は毎歩変わる。座標を書き写すと、もう通り過ぎた所へ向かってしまう。
    return [...wards, ...g.zone.spots.filter(s => !m?.wait?.(g, s.id) && !['npc', 'note', 'trade', 'gate', 'rest', 'remains'].includes(s.kind)
      && spotShown(g, s) && !g.flags[flagOf(g, s)] && !(s.kind === 'post' && g.flags[`post:${s.data}`] === 1)
      && !(s.kind === 'ferry' && g.flags['salvage:marsh']))];
  }
}
import { mechOf } from '../../src/game/mechanisms';
void TALENTS;

const D = (id: string, name: string, origin: Plan['origin'], fam: Plan['fam'], skills: Plan['skills'], lines: string[], want: Plan['want'], range?: number): Plan => ({ id, name, origin, fam, skills, lines, want, ...(range ? { range } : {}) });
/** 遊び方のはっきり違う組み立て。 */
export const PLANS: readonly Plan[] = [
  D('counter', '騎士の返し', 'knight', 'sword', ['bash', 'lunge', 'riposte', 'whirl', 'aegis', 'smite'], ['blade', 'bone', 'wind'], { cut: 2, crit: 1.4, armor: 1.4, hp: 1.5, speed: 1.5, melee: 1.5, dmg: 2 }),
  D('leaper', '跳び割り', 'herbalist', 'great', ['leap', 'wave', 'sweep', 'warcry', 'oil', 'smoke'], ['blade', 'bone', 'weight'], { cut: 2, dmg: 2, area: 2, hp: 1.6, leech: 1.6, cdr: 1.6, armor: 1.3, melee: 1.4 }),
  D('javelin', '投げ槍', 'watch', 'spear', ['hurl', 'vault', 'pierce', 'flurry', 'torch', 'aegis'], ['string', 'blade', 'wind'], { pierce: 2, shot: 2, crit: 1.6, critDmg: 1.6, hp: 1.4, dmg: 2 }),
  D('breaker', '崩し', 'sexton', 'mace', ['crush', 'break', 'toll', 'tremor', 'nova', 'raise'], ['weight', 'blade', 'bone'], { blunt: 2, poiseDmg: 2.2, armor: 1.5, hp: 1.6, dmg: 2, leech: 1.4 }),
  D('archer', '遠矢', 'hunter', 'bow', ['volley', 'longshot', 'snare', 'rain', 'shadow', 'smite'], ['string', 'wind', 'bone'], { pierce: 2, shot: 2, crit: 1.8, critDmg: 1.6, speed: 1.6, dmg: 2, hp: 1.4 }),
  D('lantern', '巡る灯', 'cleanser', 'rite', ['orbit', 'sending', 'nova', 'knell', 'smite', 'aegis'], ['light', 'wind', 'bone'], { holy: 2, rite: 2, area: 1.6, spiritRegen: 1.6, dmg: 2, hp: 1.4, cdr: 1.5 }, 90),
  D('pyre', '火と油', 'herbalist', 'rite', ['torch', 'oil', 'firewalk', 'keg', 'smoke', 'sending'], ['ash', 'bone', 'wind'], { fire: 2.2, burn: 2, area: 1.6, dmg: 2, spirit: 1.4, spiritRegen: 1.8, hp: 1.4 }, 110),
  D('choir', '骸起こし', 'sexton', 'mace', ['raise', 'mire', 'corpseburst', 'bones', 'warden', 'crush'], ['rot', 'bone', 'light'], { taint: 2, ally: 2.4, hp: 1.8, regen: 1.8, dmg: 1.6, armor: 1.2, heal: 1.2 }, 100),
  D('blood', '血の槍', 'hunter', 'bow', ['lance', 'bones', 'shroud', 'shadow', 'nova', 'mire'], ['rot', 'bone', 'string'], { taint: 2.2, hp: 2, regen: 2, leech: 2, dmg: 2, shot: 1.6, heal: 1.4 }, 170),
];
