import { parryTime, cryTime, tremorSteps, tremorTime, SMOKE_INTERVAL, smokeTime, novaHeal, shadeTime, shadeLife, thrallTime, thrallCount, thrallLimit, thrallLife, shroudDrain } from './skill-measures';
import { weave } from './barricade';
import { runOn, solid, freeFraction } from './ground-path';
import { movable } from './weapon-tech';
import { behead, FAULT_HALF_ANGLE, till } from './earth';
import { mothAt, LAMP_RADIUS } from './rites';
import { knell } from './chimes';
import { hurl, RECALL } from './javelins';
import { liftShot } from './flight';
import { ARROW_RADIUS, armShot } from './ballistics';
// 技。6 系統の武器と 3 系統の力。どの技も「どこから・どちらへ・どこを狙って」だけで動き、
// 装備の特殊効果と固有装備は、その技の値（Params）を書き換えて動きを変える。
import type { Game } from './game';
import { FLURRY_STEP, WHIRL_STEP } from './handling';
import type { Act, Family, Foe, Hit, Patch, Power, Shot, Sight, Wound } from './types';
import { arc, circle, line, ring, strike, stagger } from './combat';
import { hypot } from '../core/math';

export function actionRate(a: Act, speed: number): number {
  if (a.regrip) return a.regrip.rate;
  return a.kind === 'attack' || (a.kind === 'skill' && a.skill && SKILLS[a.skill].tags.some(t => t === 'melee' || t === 'shot')) ? 1 + speed / 100 : 1;
}

export type Tag = 'melee' | 'shot' | 'area' | 'move' | 'dir' | 'aim' | 'ally' | 'guard' | 'self' | 'patch';
/** 技の値。特殊効果と固有装備が書き換える。 */
export interface Params {
  kit?: Hit['kit'];
  firstHit?: Hit['firstHit'];
  supply?: Hit['supply'];
  splitSpots?: Set<number>;
  power?: number;
  dmg: number; area: number; n: number; dur: number; cost: number; hp: number; cd: number; wind: number;
  type: Wound;
  /** 遅れて繰り返す数。 */
  echo: number;
  /** まわりにも放つ向きの数。 */
  ring: number;
  pierce: number; ret: boolean;
  /** 狙った所に仕掛け、敵が踏んだら放つ。 */
  trap: boolean;
  pull: number; push: number; crit: number; leech: number; poise: number;
  burn: number; bleed: number; rot: number; root: number;
  /** 飛ぶ物が敵を追う強さ。 */
  home: number;
  f: Set<string>;
}
export interface Cast { sight?: Sight; g: Game; id: string; P: Params; x: number; y: number; dir: number; ax: number; ay: number; k: number; first: boolean; repeat?: boolean;
  cross?: Hit['cross'];
  /** 骸が見つからない時に限り、この一手の支払いを取り消す。 */
  paid?: { spirit: number; hp: number; returned?: boolean };
}

export interface Skill {
  id: string;
  name: string;
  fam: Family | Power;
  desc: string;
  cost: number;
  hp?: number;
  cd: number;
  wind: number;
  end: number;
  pose: string;
  tags: readonly Tag[];
  type: Wound;
  /** 与える傷の倍率（説明にも出す）。 */
  mult: number;
  init?: Partial<Omit<Params, 'f'>>;
  /** 動きながら振れる速さの割合。 */
  walk?: number;
  armor?: boolean;
  cast(c: Cast): void;
  /** 使う前の、動作の間の動き（跳躍・突進）。 */
  begin?(c: Cast): void;
}

export const WAX_TIME = 1;
export const WAX_GAIN = 45;

// 罠にした技には仕掛けの強さも乗る。飛び出す矢自体は以前と同じく直接の一撃。
export function powerTags(s: Skill, P: Params): readonly Tag[] {
  return P.trap && !s.tags.includes('patch') ? [...s.tags, 'patch'] : s.tags;
}

/** 技の一打を作る。mult は技の倍率。 */
export function hitOf(c: Cast, mult: number, o: Partial<Hit> = {}): Hit {
  const { g, P } = c, s = SKILLS[c.id], far = s.tags.includes('ally') || s.tags.includes('patch');
  const w = (P.power ?? g.power(P.type, s.fam, powerTags(s, P), P.kit)) * P.dmg * c.k;
  const h: Hit = { kit: P.kit ?? g.kit, dmg: w * mult, type: P.type, skill: c.id, poise: (o.poise ?? 14) * P.poise, push: (o.push ?? 60) * P.push, stop: o.stop ?? 2, crit: P.crit + (o.crit ?? 0) + (!far && g.hero.buffs.dodgecrit > 0 ? 0.25 : 0), ...(far ? { far: true } : {}) };
  if (P.firstHit) h.firstHit = P.firstHit;
  if (c.cross) h.cross = c.cross;
  if (P.supply) h.supply = P.supply;
  if (P.f.has('hallow')) h.hallow = true;
  if (P.f.has('kindle')) h.kindle = true;
  if (P.leech) h.leech = P.leech;
  if (P.burn || o.burn) h.burn = w * ((o.burn ?? 0) + P.burn);
  if (P.bleed || o.bleed) h.bleed = w * ((o.bleed ?? 0) + P.bleed);
  if (P.rot || o.rot) h.rot = w * ((o.rot ?? 0) + P.rot);
  if (o.slow) h.slow = o.slow;
  if (o.mark) h.mark = o.mark;
  if (P.root || o.root) h.root = (o.root ?? 0) + P.root;
  if (o.oil) h.oil = o.oil;
  if (o.far) h.far = true;
  if (P.pull) { const { x, y } = c; h.onHit = (gg, f) => { if (movable(f)) { const a = Math.atan2(y - f.y, x - f.x); f.vx = Math.cos(a) * P.pull; f.vy = Math.sin(a) * P.pull; } o.onHit?.(gg, f, 0); }; } else if (o.onHit) h.onHit = o.onHit;
  return h;
}
interface ShotOpts { r?: number; life: number; look: string; onTick?: Shot['onTick'] }
function fly(c: Cast, dir: number, speed: number, hit: Hit, o: ShotOpts): Shot {
  const { g, P } = c, dx = Math.cos(dir), dy = Math.sin(dir);
  const shot = g.shoot({
    team: 'hero', x: c.x + dx * 10, y: c.y + dy * 10, z: 13, vx: dx * speed, vy: dy * speed,
    r: (o.r ?? 6) * P.area, hit, life: o.life, pierce: P.pierce, chain: 0, ret: P.ret,
    look: o.look, home: P.home, ...(o.onTick ? { onTick: o.onTick } : {}),
  });
  if (armsShot(c.id)) {
    if (P.splitSpots) { shot.splitSpots = P.splitSpots; shot.splitScale = P.area; }
    armShot(g, shot, false, P.f);
  }
  return liftShot(shot, c.sight);
}
export const armsShot = (id: string) => id === 'volley' || id === 'longshot' || id === 'sending';
/** 連ね矢と導きの灯の一方向の本数。十字撃ちは正面に矢を残しつつ、四方を埋め尽くさない。 */
export function shower(P: Params): number {
  if (P.f.has('stake')) return 1;
  return P.ring ? Math.ceil((5 + P.n) / 2) : 5 + P.n;
}
export const BREAK_TIME = 1.6;
export const longshotScale = (t: number) => Math.min(1.7, 0.8 + t * 1.6);
export const bellDamage = (P: Params) => P.f.has('hanging') ? 3.1 : 2.4;
/** 扇に n 本。 */
function fan(n: number, spread: number, f: (a: number, i: number) => void): void { for (let i = 0; i < n; i++) f((i - (n - 1) / 2) * spread, i); }

const S = (s: Skill): Skill => s;
const LIST: Skill[] = [
  // ───── 剣と盾
  S({ id: 'lunge', name: '踏み込み斬り', fam: 'sword', desc: '狙った方へ滑り込み、道の敵をまとめて斬る。続けて使える。', cost: 14, cd: 0, wind: 0.05, end: 0.34, pose: 'lunge', tags: ['melee', 'move', 'dir'], type: 'cut', mult: 2.4,
    begin: lunge,
    cast(c) {
      c.g.fx({ k: 'dash', art: c.P.f.has('veil') ? 'slipCut' : 'lunge', x: c.x, y: c.y, a: c.dir, r: c.P.f.has('veil') ? 100 : 30 * c.P.area, type: c.P.type });
    } }),
  S({ id: 'bash', name: '盾打ち', fam: 'sword', desc: '盾で体勢を大きく削る。当てると通常攻撃の三打目へ続く。', cost: 16, cd: 2.5, wind: 0.09, end: 0.36, pose: 'bash', tags: ['melee', 'dir'], type: 'blunt', mult: 1.9, armor: true,
    cast(c) {
      const { g, P } = c, r = 52 * P.area;
      const hit = hitOf(c, 1.9, { push: 260, poise: 95, stop: 5, onHit: c.first ? openGuard : undefined });
      strike(g, arc(c.x, c.y, c.dir, r, 1.9), hit);
      g.fx({ k: 'cone', art: 'bash', x: c.x, y: c.y, a: c.dir, r, type: P.type });
    } }),
  S({ id: 'riposte', name: '返し刃', fam: 'sword', desc: '一瞬構え、攻撃を弾くと周囲を斬り返す。気力が戻り、通常攻撃の三打目へ続く。', cost: 8, cd: 3, wind: 0.02, end: 0.5, pose: 'riposte', tags: ['melee', 'guard'], type: 'cut', mult: 4.8, armor: true,
    cast(c) { const { g } = c; g.parry = { t: parryTime(c.P), f: () => riposteBlow(c) }; g.fx({ k: 'guard', art: 'riposte', x: c.x, y: c.y, a: c.dir }); if (!c.first) riposteBlow(c); } }),
  S({ id: 'whirl', name: '旋回斬り', fam: 'sword', desc: '歩きながら三度回って斬る。囲まれた時に。', cost: 22, cd: 1.2, wind: 0.08, end: 0.62, pose: 'spin', tags: ['melee', 'area', 'self'], type: 'cut', mult: 1.3, walk: 0.75, armor: true,
    cast(c) { const { g, P } = c, n = 3 + P.n; sequence(c, n, WHIRL_STEP, () => { const p = c.first ? g.hero : c; strike(g, circle(p.x, p.y, 50 * P.area), hitOf(c, 1.3, { push: P.pull ? 0 : 30, poise: 12 })); g.fx({ k: 'whirl', art: 'whirl', x: p.x, y: p.y, r: 50 * P.area, type: P.type }); }); } }),
  // ───── 両手武器
  S({ id: 'leap', name: '大割り', fam: 'great', desc: '狙った所へ跳び、地を割る。跳ぶ間は攻撃を受けない。', cost: 24, cd: 3, wind: 0.3, end: 0.62, pose: 'leap', tags: ['melee', 'area', 'move', 'aim'], type: 'cut', mult: 4.2,
    begin(c) { jump(c, Math.max(0, Math.min(210, hypot(c.ax - c.x, c.ay - c.y)) - 16), 40); },
    cast(c) {
      const { g, P } = c, p = c.first ? g.hero : { x: c.ax, y: c.ay };
      const pit = P.f.has('pit') && !c.repeat;
      const front = runOn(g, p.x, p.y, c.dir, 14), x = p.x + Math.cos(c.dir) * front, y = p.y + Math.sin(c.dir) * front;
      strike(g, circle(x, y, 60 * P.area), hitOf(c, 4.2, { push: pit ? 0 : 230, poise: 70, stop: 6 }));
      g.fx({ k: 'slam', art: 'leap', x, y, a: c.dir, r: 60 * P.area, type: P.type });
      if (pit) g.relics.earth.open(c, x, y);
    } }),
  S({ id: 'wave', name: '地走り', fam: 'great', desc: '刃を地に打ち込み、裂け目を前へ走らせる。', cost: 18, cd: 0.6, wind: 0.2, end: 0.5, pose: 'wave', tags: ['melee', 'dir', 'area'], type: 'cut', mult: 2.6,
    cast(c) {
      const { g, P } = c, n = 1 + P.n, plough = P.f.has('furrow'), fault = P.f.has('fault'), shared = new Set<number>();
      fan(n, plough ? 0.32 : FAULT_HALF_ANGLE * 2, (o) => {
        const seen = plough || fault ? shared : new Set<number>(), d = c.dir + o;
        const end = runOn(g, c.x, c.y, d, 206);
        for (let i = 0; i < 7 && 26 + i * 30 <= end; i++) g.after(i * 0.045, () => {
          const x = c.x + Math.cos(d) * (26 + i * 30), y = c.y + Math.sin(d) * (26 + i * 30);
          if (runOn(g, c.x, c.y, d, 26 + i * 30) < 26 + i * 30) return;
          const hit = hitOf(c, 2.6, { push: fault ? 35 : 140, poise: 36, stop: 3 });
          strike(g, circle(x, y, 26 * P.area), hit, { seen, alongGround: true });
          if (!plough || o === 0 || i >= 2) g.fx({ k: 'crack', art: plough ? 'plough' : fault ? 'riftLip' : 'wave', x, y, a: d, r: 26 * P.area, type: P.type });
          if (plough && !c.repeat && i % 2 === 1) till(c, x, y, d);
        });
      });
    } }),
  S({ id: 'sweep', name: '薙ぎ払い', fam: 'great', desc: '腰を溜めて大きく薙ぐ。体勢の崩れた敵には倍のダメージ。', cost: 16, cd: 1.5, wind: 0.23, end: 0.56, pose: 'sweep', tags: ['melee', 'dir', 'area'], type: 'cut', mult: 3.4, armor: true,
    cast(c) {
      const { g, P } = c, full = P.f.has('full'), r = 78 * P.area;
      const prepared = full && !c.repeat ? new Set(g.foesNear(c.x, c.y, r + 40).filter(f => f.state === 'stagger').map(f => f.id)) : null;
      const targets = strike(g, arc(c.x, c.y, c.dir, r, full ? 6.3 : 4), hitOf(c, 3.4, { push: 210, poise: 40, stop: 5 }));
      if (prepared?.size) behead(c, targets, prepared);
      g.fx({ k: 'sweep', art: full ? 'executioner' : 'sweep', x: c.x, y: c.y, a: c.dir, r, type: P.type });
    } }),
  S({ id: 'warcry', name: '雄叫び', fam: 'great', desc: '周囲の敵をひるませ、自分の攻めと守りを強める。', cost: 20, cd: 14, wind: 0.1, end: 0.4, pose: 'warcry', tags: ['self', 'area'], type: 'blunt', mult: 0.8,
    cast(c) { const { g, P } = c; g.buff('warcry', cryTime(P)); strike(g, circle(c.x, c.y, 120 * P.area), hitOf(c, 0.8, { push: 160, poise: 60, slow: 2.5 }), { los: false }); g.fx({ k: 'ring', art: 'warcry', x: c.x, y: c.y, r: 120 * P.area }); } }),
  // ───── 槍
  S({ id: 'pierce', name: '貫き', fam: 'spear', desc: '一息に突き抜け、列になった敵をすべて貫く。', cost: 15, cd: 0.4, wind: 0.12, end: 0.42, pose: 'pierce', tags: ['melee', 'dir'], type: 'pierce', mult: 2.7,
    cast(c) { const { g, P } = c, r = 150 * P.area; fan(1 + P.n, 0.3, (o) => { strike(g, line(c.x, c.y, c.dir + o, r, 13), hitOf(c, 2.7, { push: 90, poise: 24, stop: 4, bleed: 0.25 })); g.fx({ k: 'thrust', art: 'pierce', x: c.x, y: c.y, a: c.dir + o, r, type: P.type }); }); } }),
  S({ id: 'hurl', name: '投げ槍', fam: 'spear', desc: '地に12秒残る槍を投げる。三本投げたら次の一手で一斉に呼び戻す。帰りも敵を貫く。', cost: 10, cd: 0.3, wind: 0.11, end: 0.36, pose: 'hurl', tags: ['shot', 'dir'], type: 'pierce', mult: 1.65, init: { pierce: 2 },
    cast(c) { hurl(c, hitOf(c, 1.65, { push: 90, poise: 16, stop: 2 }), hitOf(c, RECALL, { push: 70, poise: 20 })); } }),
  S({ id: 'vault', name: '跳び退き突き', fam: 'spear', desc: '後ろへ跳び退きながら、前の敵を突き散らす。跳ぶ間は攻撃を受けない。', cost: 12, cd: 2, wind: 0.05, end: 0.36, pose: 'vault', tags: ['melee', 'move', 'dir'], type: 'pierce', mult: 1.9,
    begin(c) { jump(c, -103, 16, 0.24); },
    cast(c) { const { g, P } = c; strike(g, arc(c.x, c.y, c.dir, 84 * P.area, 1.5), hitOf(c, 1.9, { push: 200, poise: 30, slow: 1.2 })); g.fx({ k: 'cone', art: 'vault', x: c.x, y: c.y, a: c.dir, r: 84 * P.area, type: P.type }); } }),
  S({ id: 'flurry', name: '乱れ突き', fam: 'spear', desc: '前へ六度、続けざまに突く。押し続ける間、止まらずに突き続ける。', cost: 17, cd: 0, wind: 0.07, end: 0.5, pose: 'flurry', tags: ['melee', 'dir'], type: 'pierce', mult: 0.75, walk: 0.35,
    cast(c) {
      const { g, P } = c, n = 6 + P.n * 2, thread = weave(c, n);
      sequence(c, n, FLURRY_STEP, () => {
        const p = c.first ? g.hero : c, aim = c.first ? g.hero.aim : c.dir, a = aim + g.rng.range(-0.34, 0.34);
        thread?.(p.x, p.y, aim);
        strike(g, line(p.x, p.y, a, 88 * P.area, 8), hitOf(c, 0.75, { push: 20, poise: 7, stop: 1 }));
        g.fx({ k: 'thrust', art: 'flurry', x: p.x, y: p.y, a, r: 88 * P.area, type: P.type, n: 1 });
      });
    } }),
  // ───── 鈍器
  S({ id: 'crush', name: '砕き', fam: 'mace', desc: '頭上から打ち下ろす。体勢を深く崩し、敵の受ける傷を増やす。', cost: 16, cd: 1, wind: 0.17, end: 0.48, pose: 'crush', tags: ['melee', 'dir', 'area'], type: 'blunt', mult: 4.1,
    cast(c) { const { g, P } = c, x = c.x + Math.cos(c.dir) * 28, y = c.y + Math.sin(c.dir) * 28; strike(g, circle(x, y, 38 * P.area), hitOf(c, 4.1, { push: 120, poise: 110, stop: 6, mark: 4 })); g.fx({ k: 'slam', art: 'crush', x, y, a: c.dir, r: 38 * P.area, type: P.type }); } }),
  S({ id: 'toll', name: '鐘鳴らし', fam: 'mace', desc: '地を鳴らし、三つの輪を外へ広げる。輪はそれぞれ別に当たる。', cost: 24, cd: 4, wind: 0.18, end: 0.5, pose: 'toll', tags: ['area', 'self'], type: 'blunt', mult: 2,
    cast(c) { const { g, P } = c, n = 3 + P.n; g.fx({ k: 'tollbell', art: 'tollBell', x: c.x, y: c.y, r: 30 }); for (let i = 0; i < n; i++) g.after(i * 0.16, () => { const r = (46 + i * 42) * P.area; strike(g, ring(c.x, c.y, r, r - 46 * P.area), hitOf(c, 2, { push: 130, poise: 34, stop: 2 }), { los: false }); g.fx({ k: 'ring', art: 'toll', x: c.x, y: c.y, r, type: P.type }); }); } }),
  S({ id: 'break', name: '骨割り', fam: 'mace', desc: '崩れた敵を打つと骨が弾け、まわりを打つ。この一撃で崩すか仕留めても弾ける。', cost: 12, cd: 0.6, wind: 0.11, end: 0.38, pose: 'break', tags: ['melee', 'dir'], type: 'blunt', mult: 1.9,
    cast(c) {
      const { g, P } = c, seen = new Set<number>();
      g.fx({ k: 'breakhit', art: 'break', x: c.x, y: c.y, a: c.dir, r: 50 * P.area, type: P.type });
      const struck = strike(g, arc(c.x, c.y, c.dir, 50 * P.area, 1.9), hitOf(c, 1.9, { push: 80, poise: 30, stop: 4 }));
      const broke = struck.filter(f => f.state === 'stagger' || f.state === 'dead');
      const fractures: Foe[] = [];
      for (const f of broke) {
        // 大群の重なる中心でも同じ一振りの余波は一体につき一度。離れた二体の外側は両方に届く。
        if (!fractures.some(q => hypot(f.x - q.x, f.y - q.y) < 48 * P.area)) {
          fractures.push(f);
          g.fx({ k: 'burst', art: 'breakBurst', x: f.x, y: f.y, r: 74 * P.area, type: P.type });
        }
        strike(g, circle(f.x, f.y, 74 * P.area), hitOf(c, 3.6, { push: 200, poise: 40, stop: 3 }), { seen });
        if (P.f.has('marrow') && !c.repeat && f.immune <= 0) g.relics.iron.take(g, f);
        // 主の崩れは一発で一部だけ使う。
        if (f.state === 'stagger') f.stateT = f.rank < 3 ? Math.min(f.stateT, 0.15) : f.stateT - BREAK_TIME;
      }
    } }),
  S({ id: 'tremor', name: '震え足', fam: 'mace', desc: 'ひと踏みして足元を揺らす。歩くと揺れが続き、止まると収まる。', cost: 28, cd: 12, wind: 0.12, end: 0.36, pose: 'tremor', tags: ['self', 'area'], type: 'blunt', mult: 1.4,
    cast(c) {
      const { g, P } = c, left = { n: tremorSteps(P) - 1 }; let from = g.hero.walk;
      const stomp = (): void => { const p = g.hero; strike(g, circle(p.x, p.y, 58 * P.area), hitOf(c, 1.4, { push: 50, poise: 26, far: true }), { los: false }); g.fx({ k: 'ring', art: 'tremor', x: p.x, y: p.y, r: 58 * P.area, type: P.type }); };
      stomp();
      g.during(tremorTime(P), () => {
        if (g.hero.dead > 0 || left.n <= 0 || Math.abs(g.hero.walk - from) < 1.7) return;
        from = g.hero.walk;
        left.n--;
        stomp();
        if (P.f.has('anvil') && !c.repeat) g.relics.iron.step(g);
      });
      g.buff('tremor', tremorTime(P));
    } }),
  // ───── 弓
  S({ id: 'volley', name: '連ね矢', fam: 'bow', desc: '扇に五本の矢を放つ。寄られた時ほどまとめて当たる。', cost: 14, cd: 0, wind: 0.11, end: 0.36, pose: 'volley', tags: ['shot', 'dir'], type: 'pierce', mult: 1.1,
    cast(c) {
      const { g, P } = c, n = shower(P);
      // 一体へ集めるほど押し返す。群れへ広く当てた時はどの相手にも一本目が深く刺さる。
      const volley = n > 1 ? new Set<number>() : undefined;
      // 四本の時も照準に一本。斜めの矢は隣の三本との間に入る。
      fan(n, P.ring ? Math.PI / 8 : 0.15, o => {
        const a = c.dir + o + (P.ring && n === 4 ? Math.PI / 16 : 0);
        fly(c, a, 640, hitOf(c, 1.1, { push: 50, poise: 8, stop: 1 }), { look: 'arrow', life: 0.62, r: ARROW_RADIUS }).volley = volley;
      });
      g.fx({ k: 'shot', art: 'volley', x: c.x, y: c.y, a: c.dir });
    } }),
  S({ id: 'longshot', name: '貫き矢', fam: 'bow', desc: '深く引いて放つ一本。どこまでも貫き、遠い敵ほどダメージが増える。', cost: 16, cd: 1.2, wind: 0.32, end: 0.6, pose: 'longshot', tags: ['shot', 'dir'], type: 'pierce', mult: 4.7, walk: 0.3, init: { pierce: 99 },
    cast(c) { const { g, P } = c; fan(1 + P.n, 0.1, (o) => { const h = hitOf(c, 4.7, { push: 170, poise: 40, stop: 4 }), base = h.dmg; fly(c, c.dir + o, 950, h, { look: 'greatarrow', life: 0.75, r: 10, onTick: (gg, s, dt) => {
        s.hit.dmg = base * longshotScale(s.t);
        // 加算時と減算時の丸めの差で、0.25 秒をまたいだ星だけが消えないようにする。
        const t = s.t + 1e-6;
        if (P.f.has('stars') && !s.back && t < 0.751 && Math.floor(t * 8) > Math.floor((t - dt) * 8) &&
          !gg.zone.blocksShot(s.x, s.y) && gg.zone.sees(s.x - s.vx * dt, s.y - s.vy * dt, s.x, s.y)) {
          const { x, y } = s, r = 44 * P.area;
          gg.fx({ k: 'starglow', art: 'starFletch', x, y, r });
          gg.after(0.42, () => {
            strike(gg, circle(x, y, r), { kit: P.kit, dmg: base * 0.26, type: 'holy', far: true, mark: 2, poise: 17 });
            gg.fx({ k: 'shootingStar', x, y });
          });
        }
      } }); }); g.fx({ k: 'shot', art: 'longshot', x: c.x, y: c.y, a: c.dir }); } }),
  S({ id: 'rain', name: '雨矢', fam: 'bow', desc: '狙った所へ矢の雨を降らせる。', cost: 24, cd: 3.5, wind: 0.18, end: 0.42, pose: 'rain', tags: ['shot', 'area', 'aim'], type: 'pierce', mult: 0.7,
    cast(c) { c.g.relics.archery.rain(c, hitOf(c, 0.7, { push: 12, poise: 7, stop: 0, slow: 0.4 })); } }),
  S({ id: 'snare', name: '虎挟み', fam: 'bow', desc: '狙った所に罠を投げる。踏んだ敵の足を止め、2秒間、受けるダメージを増やす。', cost: 12, cd: 1.5, wind: 0.09, end: 0.32, pose: 'snare', tags: ['area', 'aim', 'patch'], type: 'pierce', mult: 1.8,
    cast(c) { c.g.relics.archery.jaw(c, hitOf(c, 1.8, { push: 0, poise: 20, root: 2.6, bleed: 0.38, mark: 2 })); } }),
  // ───── 杖
  S({ id: 'orbit', name: '巡る灯', fam: 'rite', desc: '灯をまわりに巡らせる。灯は敵に触れるたびに痩せ、五度で消える。もう一度使うと、残った灯を狙った所へ投げつける。', cost: 26, cd: 9, wind: 0.1, end: 0.36, pose: 'orbit', tags: ['self', 'area'], type: 'holy', mult: 0.8,
    cast(c) {
      const { g, P } = c, n = 3 + P.n, life = 8 * P.dur, r = LAMP_RADIUS * P.area, stand = P.f.has('stay');
      const still = stand || !c.first ? { x: c.ax, y: c.ay } : null;
      g.orbs.push({ t: 0, life, n, r, hit: hitOf(c, 0.8, { push: 40, poise: 9, stop: 1, far: true }),
        fuel: Array<number>(n).fill(5), seen: new Map(), look: P.type, still, ...(stand && !c.repeat ? { watch: { ready: true } } : {}) });
      if (stand) g.fx({ k: 'setwatch', art: 'candleFoot', x: c.ax, y: c.ay });
      else g.fx({ k: 'ring', art: 'orbit', x: c.x, y: c.y, r, type: P.type });
    } }),
  S({ id: 'sending', name: '導きの灯', fam: 'rite', desc: '小さな灯を五つ放つ。灯は近い敵を自分で追う。', cost: 18, cd: 0.8, wind: 0.1, end: 0.36, pose: 'sending', tags: ['shot', 'dir'], type: 'holy', mult: 0.9, init: { home: 7 },
    cast(c) {
      const { g, P } = c, moths = P.f.has('moths'), count = shower(P);
      let cx = c.ax, cy = c.ay;
      if (moths && P.ring) {
        // 十字撃ちの四群が同じ一点に湧かないようにする。
        const d = Math.min(165, Math.max(86, hypot(c.ax - c.x, c.ay - c.y)));
        const p = mothAt(g, c.x, c.y, c.dir, d); cx = p.x; cy = p.y;
      }
      if (moths) g.fx({ k: 'flutter', x: cx, y: cy });
      else g.fx({ k: 'sendoff', art: 'sending', x: c.x, y: c.y, a: c.dir });
      fan(count, 0.5, (o, i) => {
        const a = i * Math.PI * 2 / count + c.dir;
        const p = moths ? mothAt(g, cx, cy, a, (P.ring ? 70 : 100) * P.area) : c;
        const d = moths ? Math.atan2(cy - p.y, cx - p.x) : c.dir + o;
        const at = moths ? { ...c, x: p.x - 10 * Math.cos(d), y: p.y - 10 * Math.sin(d) } : c;
        const shot = fly(at, d, 260, hitOf(c, 0.9, { push: 40, poise: 9, stop: 1 }), { look: moths ? 'moth' : 'mote', life: 1.9, r: 7 });
        if (moths) {
          const home = shot.home;
          shot.home = 0;
          shot.onTick = (_, s) => {
            // いったん内へ向かってから、まだ打っていない相手に向き直る。
            if (!s.back && (s.t > 0.31 || s.seen.size)) { s.home = home; delete s.onTick; }
          };
        }
      });
    } }),
  S({ id: 'knell', name: '鐘の結界', fam: 'rite', desc: '狙った所に鐘を据える。鐘は鳴るたびにまわりを打ち、敵の足を重くする。', cost: 26, cd: 8, wind: 0.14, end: 0.4, pose: 'knell', tags: ['area', 'aim', 'patch'], type: 'holy', mult: 1.1,
    cast(c) { knell(c, hitOf(c, 1.1, { push: 30, poise: 22, slow: 1 })); } }),
  S({ id: 'rope', name: '縛り縄', fam: 'rite', desc: '前の敵を縄で手元へ引き寄せ、一か所に束ねる。', cost: 14, cd: 3, wind: 0.1, end: 0.38, pose: 'rope', tags: ['dir', 'area'], type: 'holy', mult: 1.2,
    cast(c) { c.g.relics.rites.tie(c, hitOf(c, 1.2, { push: 0, poise: 40, root: 0.9 })); } }),
  // ───── 火
  S({ id: 'oil', name: '油壺', fam: 'fire', desc: '油をまく。油を浴びた敵は足が鈍り、火ダメージが増し、火がつくと燃え広がる。', cost: 8, cd: 1, wind: 0.09, end: 0.3, pose: 'oil', tags: ['aim', 'area', 'patch'], type: 'fire', mult: 0.2,
    cast(c) {
      const { g, P, x, y, ax, ay } = c, r = 64 * P.area, kit = P.kit ?? g.kit;
      const power = g.power('fire', 'fire', ['area', 'patch'], P.kit) * P.dmg * c.k;
      g.lob(x, y, ax, ay, 'pot', () => {
        strike(g, circle(ax, ay, r), hitOf(c, 0.2, { push: 0, poise: 4, oil: 7, slow: 2 }), { los: false });
        g.patch('oil', ax, ay, r, 9 * P.dur, { kit, dmg: 0, type: 'fire', oil: 4, slow: 0.6, far: true }, 0.3);
        g.fx({ k: 'splash', art: 'splash', x: ax, y: ay, r });
        if (P.f.has('fuse')) g.relics.alchemy.pour(g, x, y, ax, ay, power, kit);
        const flame = g.patches.find(q => q.kind === 'fire' && hypot(q.x - ax, q.y - ay) < q.r + r && g.zone.sees(q.x, q.y, ax, ay));
        if (flame) g.igniteAt(ax, ay, r, false, flame.team === 'foe' || flame.hit.hazard ? null : flame.hit.kit ?? kit);
      });
    } }),
  S({ id: 'torch', name: '火壺', fam: 'fire', desc: '燃える壺を投げ、辺りを焼く。油に落とせば一面が燃え上がる。', cost: 15, cd: 0.5, wind: 0.1, end: 0.34, pose: 'torch', tags: ['aim', 'area'], type: 'fire', mult: 2.7,
    cast(c) {
      c.g.relics.hearth.throw(c, hitOf(c, 2.7, { push: 110, poise: 26, burn: 0.6, stop: 2 }),
        hitOf(c, 0.4, { burn: 0.4, poise: 2, push: 0, far: true }),
        hitOf(c, 1.4, { poise: 22, push: -165, burn: 0.5, far: true }));
    } }),
  S({ id: 'firewalk', name: '燃え道', fam: 'fire', desc: '駆け抜けた跡に火を残す。出だしに敵の攻撃をすり抜ける。', cost: 18, cd: 4, wind: 0.02, end: 0.36, pose: 'firewalk', tags: ['move', 'dir', 'patch'], type: 'fire', mult: 0.9,
    begin(c) {
      const { g, P, x, y, dir } = c, h = g.hero, a = h.act;
      if (!a) return;
      const path = [{ x, y }], u = Math.cos(dir), v = Math.sin(dir);
      const hit = hitOf(c, 0.9, { burn: 0.55, poise: 5, push: 0 });
      if (P.f.has('pyrewalk')) {
        const back = hitOf(c, 1.2, { push: 0, poise: 20, burn: 0.38, far: true });
        g.after(0.42, () => g.relics.hearth.retrace(c, path, back));
      }
      a.walk = 0;
      a.freeAt = 0.32;
      a.tick = (dt, t) => {
        if (t < 0.2) h.ghost = Math.max(h.ghost, dt * 1.2);
        const d = Math.max(0, Math.min(dt, 0.32 - t + dt)) * 500;
        if (d) g.heroMove(d * u, d * v);
        const prev = path[path.length - 1];
        if (hypot(h.x - prev.x, h.y - prev.y) < 21) return;
        path.push({ x: h.x, y: h.y });
        g.patch('fire', h.x, h.y, 26 * P.area, 4 * P.dur, hit, 0.5);
      };
    },
    cast(c) {
      c.g.patch('fire', c.x, c.y, 26 * c.P.area, 4 * c.P.dur, hitOf(c, 0.9, { burn: 0.55, poise: 5, push: 0 }), 0.5);
    } }),
  S({ id: 'keg', name: '火薬樽', fam: 'fire', desc: '樽を置く。少しして大きく爆ぜる。火が触れればすぐに爆ぜる。', cost: 26, cd: 5, wind: 0.12, end: 0.36, pose: 'keg', tags: ['aim', 'area'], type: 'fire', mult: 7,
    cast(c) {
      const { g, P } = c, loose = P.f.has('loose');
      fan(1 + P.n, 56, o => {
        const a = c.dir + Math.PI / 2;
        let x = c.ax + Math.cos(a) * o, y = c.ay + Math.sin(a) * o;
        if (loose && (solid(g, x, y) || !g.zone.sees(c.ax, c.ay, x, y))) {
          const b = g.aimPoint(x, y, 340);
          x = b.x; y = b.y;
        }
        g.keg(x, y, loose ? 3 : 1.7 * P.wind, (bx, by) => {
          strike(g, circle(bx, by, 96 * P.area), hitOf(c, 7, { push: 330, poise: 100, burn: 0.7, stop: 5 }), { los: loose });
          g.igniteAt(bx, by, 96 * P.area, false, P.kit);
          g.fx({ k: 'blast', art: 'keg', x: bx, y: by, r: 96 * P.area, type: 'fire' });
        }, loose);
      });
    } }),
  S({ id: 'smoke', name: '薬煙', fam: 'fire', desc: '薬草を焚いて煙を張る。中では自分の体力が回復し、敵の動きが鈍る。', cost: 20, cd: 12, wind: 0.1, end: 0.34, pose: 'smoke', tags: ['self', 'patch', 'area'], type: 'fire', mult: 0.25,
    cast(c) {
      const { g, P, x, y } = c, r = 80 * P.area;
      g.fx({ k: 'smokeout', art: 'smokeBloom', x, y, r });
      g.patch('smoke', x, y, r, smokeTime(P), hitOf(c, 0.25, { slow: 1.2, poise: 6, push: 0 }), SMOKE_INTERVAL);
      if (P.f.has('sieve') && !c.repeat) {
        g.relics.alchemy.mask = { kit: P.kit ?? g.kit, x, y, r, t: smokeTime(P), taken: 0, inside: true, power: g.power('taint', 'fire', ['area'], P.kit) * P.dmg };
      }
    } }),
  // ───── 祈り
  S({ id: 'smite', name: '裁きの光', fam: 'prayer', desc: '敵に光の印を刻む。印が残る間、敵が受ける傷が増す。', cost: 14, cd: 0.3, wind: 0.12, end: 0.36, pose: 'smite', tags: ['aim', 'area'], type: 'holy', mult: 2.5,
    cast(c) {
      const { g, P } = c;
      const blow = (x: number, y: number, k: number) => {
        strike(g, circle(x, y, 34 * P.area), hitOf(c, 2.5 * k, { push: 50, poise: 24, mark: 3, stop: 2 }), { los: false });
        g.fx({ k: 'beam', art: P.f.has('stars') ? 'zenith' : 'smite', x, y, r: 34 * P.area, type: P.type });
        if (P.f.has('stars')) {
          const dmg = g.power('holy', 'prayer', ['patch'], P.kit) * P.dmg * c.k * 0.45;
          g.patch('holy', x, y, 34, 3.5 * P.dur, { kit: P.kit, dmg, type: 'holy', far: true, skill: 'smite' }, 0.5);
        }
      };
      const f = g.nearest(c.ax, c.ay, 70);
      blow(f?.x ?? c.ax, f?.y ?? c.ay, 1);
      if (P.f.has('stars') && !c.repeat) for (let i = 1; i <= 4; i++) g.after(0.24 * i, () => {
        if (g.hero.dead > 0) return;
        const p = g.aimPoint(g.lastIntent.ax, g.lastIntent.ay, 340);
        blow(p.x, p.y, 0.65);
      });
    } }),
  S({ id: 'aegis', name: '護りの祈り', fam: 'prayer', desc: '護りで傷を防ぐ。破れた時も、時間切れの時も、まわりを打つ。', cost: 24, cd: 10, wind: 0.08, end: 0.34, pose: 'aegis', tags: ['self', 'guard', 'area'], type: 'holy', mult: 2,
    cast(c) { c.g.relics.prayers.guard(c, hitOf(c, 2, { push: 220, poise: 60 })); } }),
  S({ id: 'nova', name: '巡りの祈り', fam: 'prayer', desc: '光の輪を広げ、敵を退け、当たった数だけ体力を回復する。', cost: 26, cd: 5, wind: 0.13, end: 0.4, pose: 'nova', tags: ['self', 'area'], type: 'holy', mult: 2,
    cast(c) { const { g, P } = c, seen = new Set<number>(); for (let i = 0; i < 6; i++) g.after(i * 0.04, () => { const r = (24 + i * 20) * P.area; const got = strike(g, circle(c.x, c.y, r), hitOf(c, 2, { push: P.pull ? 0 : 170, poise: 30, stop: 1 }), { seen, los: false }); if (got.length) g.heal(novaHeal(g.stats) * got.length, true); }); g.fx({ k: 'nova', art: 'nova', x: c.x, y: c.y, r: 124 * P.area, type: P.type }); } }),
  S({ id: 'hammers', name: '降る鐘', fam: 'prayer', desc: '狙った所のまわりへ、光の鐘をつぎつぎに落とす。', cost: 30, cd: 7, wind: 0.16, end: 0.44, pose: 'hammers', tags: ['aim', 'area'], type: 'holy', mult: 2.4,
    cast(c) {
      const { g, P } = c, hung = P.f.has('hanging');
      const drop = (x: number, y: number) => {
        g.fx({ k: 'bellfall', art: 'bellfall', x, y, r: 40 * P.area });
        g.after(0.16, () => {
          strike(g, circle(x, y, 40 * P.area), hitOf(c, bellDamage(P), { push: 90, poise: hung ? 70 : 40, stop: 2 }), { los: false });
          g.fx({ k: 'slam', art: 'bellland', x, y, r: 40 * P.area, type: P.type });
        });
      };
      if (hung && !c.repeat) { g.relics.prayers.belfry(c, drop); return; }
      for (let i = 0; i < 6 + P.n * 2; i++) g.after(0.12 + i * 0.13, () => {
        const a = g.rng.range(0, 6.28), d = Math.sqrt(g.rng.next()) * 90;
        drop(c.ax + Math.cos(a) * d, c.ay + Math.sin(a) * d);
      });
    } }),
  S({ id: 'warden', name: '守り人の影', fam: 'prayer', desc: '眠った者の影を呼び、しばらく共に戦わせる。', cost: 34, cd: 16, wind: 0.2, end: 0.46, pose: 'warden', tags: ['ally', 'aim'], type: 'holy', mult: 1.6,
    cast(c) {
      const { g, P } = c;
      fan(1 + P.n, 40, o => {
        const a = c.dir + Math.PI / 2;
        const w = g.summon('shade', c.ax + Math.cos(a) * o, c.ay + Math.sin(a) * o, shadeTime(P), hitOf(c, 1.6, { push: 110, poise: 30 }), shadeLife((P.kit ?? g.kit).stats));
        g.fx({ k: 'shaderise', art: 'warden', x: w.x, y: w.y });
      });
      if (P.f.has('pincer') && !c.repeat) g.relics.dead.wings(c, hitOf(c, 0.96, { push: 46, poise: 22 }));
    } }),
  // ───── 穢れ
  S({ id: 'raise', name: '骸起こし', fam: 'taint', desc: '近くの骸を起こして従える。骸は、自分の打った敵へ群がる。気力は要らず、体力を払う。', cost: 0, hp: 0.07, cd: 0.6, wind: 0.14, end: 0.38, pose: 'raise', tags: ['ally', 'aim'], type: 'taint', mult: 0.95,
    cast(c) {
      const { g, P } = c, stats = (P.kit ?? g.kit).stats, crowned = P.f.has('crown');
      const n = Math.min(thrallCount(P), thrallLimit(P) - g.allies.filter(a => a.kind === 'thrall').length);
      let count = 0;
      for (const b of g.corpses(c.ax, c.ay, 210)) {
        if (count >= n) break;
        if (!g.zone.sees(c.ax, c.ay, b.x, b.y)) continue;
        g.takeCorpse(b);
        g.fx({ k: 'raise', art: 'raise', x: b.x, y: b.y });
        const role = crowned ? g.allies.some(a => a.role === 'king') ? 'heir' : 'king' : undefined;
        g.summon('thrall', b.x, b.y, thrallTime(P), hitOf(c, 0.95, { push: 40, poise: 12 }), thrallLife(stats, P), role);
        count++;
      }
      if (!count) {
        g.refund(c);
        g.fx({ k: 'fizzle', x: c.ax, y: c.ay });
      }
    } }),
  S({ id: 'lance', name: '血の槍', fam: 'taint', desc: '自分の血を固めて投げる。気力は要らず、体力を払う。', cost: 0, hp: 0.05, cd: 0, wind: 0.11, end: 0.36, pose: 'lance', tags: ['shot', 'dir'], type: 'taint', mult: 3, init: { pierce: 3 },
    cast(c) {
      const { g, P } = c;
      g.fx({ k: 'bloodcast', art: 'lance', x: c.x, y: c.y, a: c.dir });
      fan(1 + P.n, 0.18, o => {
        const hit = hitOf(c, 3, { push: 90, poise: 24, stop: 3, rot: 0.25,
          onHit: P.f.has('leech') ? (gg, f) => gg.relics.alchemy.attach(gg, f) : undefined });
        fly(c, c.dir + o, 560, hit, { look: 'blood', life: 0.8, r: 9 });
      });
    } }),
  S({ id: 'mire', name: '穢れ沼', fam: 'taint', desc: '狙った所を穢す。踏む敵は腐り、中で倒れた敵はまた沼を広げる。', cost: 20, cd: 3, wind: 0.13, end: 0.38, pose: 'mire', tags: ['aim', 'area', 'patch'], type: 'taint', mult: 0.55,
    cast(c) {
      const { g, P } = c, carry = P.f.has('carry') && !c.repeat;
      if (carry) g.patches = g.patches.filter(p => !p.tide || p.tide.a !== undefined);
      const make = (x: number, y: number, r: number, gen: number): Patch => {
        const h = hitOf(c, 0.55, { rot: 0.35, slow: 0.7, poise: 4, push: 0, stop: 0 });
        h.onKill = (gg, f) => {
          if (gen < 3 && gg.patches.length < 26) make(f.x, f.y, r * 0.8, gen + 1);
        };
        const tide = carry && !gen ? { dx: x - g.hero.x, dy: y - g.hero.y, placed: P.trap, travel: 0 } : undefined;
        return g.patch('rot', x, y, r, 6 * P.dur, h, 0.5, false, tide);
      };
      const x = carry && !P.trap ? g.hero.x : c.ax, y = carry && !P.trap ? g.hero.y : c.ay, r = 60 * P.area;
      g.fx({ k: 'mire', art: 'mireBurst', x, y, r });
      const center = make(x, y, r, 0);
      if (!P.f.has('mandibles')) return;
      const sides: Patch[] = [];
      for (const sign of [1, -1]) {
        const dx = -Math.sin(c.dir) * sign * 70 * P.area, dy = Math.cos(c.dir) * sign * 70 * P.area;
        const k = freeFraction(g, x, y, dx, dy);
        if (k < 0.55) continue;
        const side = make(x + dx * k, y + dy * k, r, 0);
        if (side !== center && !sides.includes(side)) sides.push(side);
      }
      if (!c.repeat) g.relics.alchemy.shell(g, center, sides, hitOf(c, 1.85, { poise: 26, push: 0, stop: 0 }));
    } }),
  S({ id: 'bones', name: '骨の輪', fam: 'taint', desc: '骨の刃をまわりへ放つ。命中のたび体力が少し回復する。', cost: 18, cd: 1, wind: 0.12, end: 0.36, pose: 'bones', tags: ['shot', 'self'], type: 'taint', mult: 1.05, init: { pierce: 1, leech: 0.02 },
    cast(c) {
      const { g, P } = c, ribs = P.f.has('ribs') && !c.repeat && !g.relics.dead.ribs;
      const n = (ribs ? 6 : 12) + P.n * 4;
      const hit = hitOf(c, 1.05, { push: 50, poise: 10, stop: 1 });
      const fire = (x: number, y: number, a: number) => {
        fly({ ...c, x, y }, a, 380, { ...hit }, { look: 'bone', life: 0.5 });
      };
      g.fx({ k: 'bones', art: 'bones', x: c.x, y: c.y });
      for (let i = 0; i < n; i++) fire(c.x, c.y, c.dir + (i / n) * Math.PI * 2);
      if (ribs && g.gear.body?.unique === 'ribcage') g.relics.dead.ribs = { n: 6, life: 3, fire };
    } }),
  S({ id: 'shadow', name: '影渡り', fam: 'taint', desc: '狙った所へ影となって渡り、元いた所に爆ぜる影を残す。', cost: 16, cd: 4, wind: 0.03, end: 0.24, pose: 'shadow', tags: ['move', 'aim', 'area'], type: 'taint', mult: 2.2,
    cast(c) {
      const { g, P } = c, d = Math.min(250, hypot(c.ax - c.x, c.ay - c.y));
      g.fx({ k: 'shadowstep', art: 'shadow', x: c.x, y: c.y });
      if (c.first) g.blink(c.x + Math.cos(c.dir) * d, c.y + Math.sin(c.dir) * d);
      const burst = (x: number, y: number) => {
        strike(g, circle(x, y, 60 * P.area), hitOf({ ...c, x, y }, 2.2, { push: 90, poise: 26, rot: 0.3 }));
        g.fx({ k: 'burst', art: 'shadowBurst', x, y, r: 60 * P.area, type: P.type });
      };
      g.after(0.35, () => burst(c.x, c.y));
      if (c.first && P.f.has('twin')) {
        const a = g.summon('decoy', c.x, c.y, 3, hitOf(c, 0), (P.kit ?? g.kit).stats.hp * 0.58, 'twin');
        g.relics.dead.twin = { a, burst };
      }
    } }),
  S({ id: 'corpseburst', name: '骸爆ぜ', fam: 'taint', desc: '骸を爆ぜさせる。骸は大きな敵ほど強く爆ぜる。', cost: 12, cd: 0.2, wind: 0.11, end: 0.32, pose: 'corpseburst', tags: ['aim', 'area'], type: 'taint', mult: 2.6,
    cast(c) {
      c.g.relics.dead.detonate(c, mult => hitOf(c, mult, { push: 130, poise: 34, rot: 0.25, stop: 2 }));
    } }),
  S({ id: 'shroud', name: '穢れの衣', fam: 'taint', desc: '切り替え。まとう間、まわりの敵が腐り、自分の体力も減り続ける。脱ぐと、溜まった腐りが一度に弾ける。', cost: 0, cd: 1, wind: 0.05, end: 0.26, pose: 'shroud', tags: ['self', 'area', 'patch'], type: 'taint', mult: 0.7,
    cast(c) { const { g, P } = c; g.works.eat = 1.4; g.fx({ k: 'shroudon', art: 'shroud', x: c.x, y: c.y, r: 60 }); g.toggle('shroud', { r: 82 * P.area, hit: hitOf(c, 0.7, { rot: 0.15, poise: 3, push: 0, stop: 0 }), hp: shroudDrain(P) }); } }),
];

// 大割りは着地の一打、跳び退き突きは離れ際の一打。歩きや続く攻撃は足が着いてから。
// 攻撃速度が変わっても着地位置を変えない。途中で武器を手放せば残りの移動も消える。
function jump(c: Cast, distance: number, height: number, landing?: number): void {
  const { g, dir } = c, h = g.hero, a = h.act!;
  const end = landing ?? a.hitAt, dx = Math.cos(dir) * distance, dy = Math.sin(dir) * distance;
  a.freeAt = Math.max(a.freeAt, end);
  a.walk = 0;
  let last = 0;
  a.tick = (dt, t) => {
    // 跳んだ後に狙いを動かしても、手に持つ刃だけが逆を向かない。鳥影の羽根は別に照準を読む。
    a.dir = dir;
    const part = t >= end - 1e-6 ? 1 : t / end;
    g.heroMove(dx * (part - last), dy * (part - last));
    last = part;
    h.ghost = Math.max(h.ghost, dt);
    if (part === 1) {
      h.z = 0;
      delete a.tick;
      delete a.walk;
    } else h.z = Math.sin(Math.PI * part) * height;
  };
}

// 当たりも移動も現在の動作で進める。ほかの動作に移ってから遅れて前へ出ることはない。
function sequence(c: Cast, count: number, gap: number, strike: () => void): void {
  const { g } = c, a = g.hero.act;
  if (!c.first || a?.skill !== c.id) {
    // 仕掛けとエコーには本人が振る武器がない。置いた地点で独立して最後まで続く。
    for (let i=0; i<count; i++) g.after(i*gap, strike);
    return;
  }
  // 最後の一打を次の入力と二重に出さない。歩きながらは振り続け、回避・のけぞりなら残りを捨てる。
  a.freeAt = Math.max(a.freeAt, a.hitAt + count * gap);
  a.dur = Math.max(a.dur, a.freeAt + 0.04);
  a.step = 0;
  a.tick = (_, t) => {
    while (a.step+1 < count && t-a.hitAt >= (a.step+1)*gap - 1e-6) { a.step++; strike(); }
  };
  strike();
}

function lunge(c: Cast): void {
  const { g, P } = c, h = g.hero, act = h.act;
  if (!act) return;
  const triple = P.f.has('veil'), wind = act.hitAt;
  const seen = new Set<number>(), hit = hitOf(c, 2.4, { push: 90, poise: 18, stop: 3 });
  if (triple) { act.dur = 0.79; act.freeAt = 0.66; act.walk = 0; }
  let travelled = 0;
  act.tick = (dt, t) => {
    if (triple && act.step < 2 && t >= (act.step + 1) * 0.24) {
      act.step++;
      act.hitAt = act.step * 0.24 + wind;
      act.dir = h.aim;
      seen.clear();
      travelled = 0;
      g.fx({ k: 'dash', art: 'slipCut', x: h.x, y: h.y, a: act.dir, r: 100, type: P.type });
    }
    const since = t - act.step * 0.24;
    const target = Math.min(0.17, Math.max(0, since)) * 560;
    const u = Math.cos(act.dir), v = Math.sin(act.dir);
    if (travelled < target && (triple || !g.nearest(h.x + 14 * u, h.y + 14 * v, 8))) {
      const x = h.x, y = h.y;
      g.heroMove(u * (target - travelled), v * (target - travelled));
      if (triple && hypot(h.x - x, h.y - y) > 0.5) h.ghost = Math.max(h.ghost, dt);
    }
    travelled = target;
    if (t >= act.hitAt - 1e-6 && since < 0.2) strike(g, circle(h.x + u * 12, h.y + v * 12, 30 * P.area), hit, { seen });
  };
}

// 手元の盾で当てた一打だけが、二振り終えた時と同じ隙を作る。
// 罠、エコー、十字撃ちの横の一撃で構え直すと、振り始めた刃の段が変わってしまう。
function openGuard(g: Game): void {
  g.hero.combo = 2;
  g.hero.comboT = 1;
}

function riposteBlow(c: Cast): void {
  if (c.first) openGuard(c.g);
  const { g, P } = c, h = c.first ? g.hero : c;
  strike(g, circle(h.x, h.y, 66 * P.area), hitOf(c, 4.8, { push: 200, poise: 80, stop: 5 }));
  g.fx({ k: 'whirl', art: 'riposteBlow', x: h.x, y: h.y, a: c.dir, r: 66 * P.area, type: P.type });
  if (P.f.has('mirror') && !c.repeat) g.relics.retinue.cover(c);
}

export const SKILLS: Record<string, Skill> = Object.fromEntries(LIST.map((s) => [s.id, s]));
export const SKILL_IDS: readonly string[] = LIST.map((s) => s.id);

/** 回避・装備の再発動・床の再被弾も同じ時計を使う。響きや賞金首は技にだけ働く。 */
export function hastenSkills(g: Game, seconds: number): void {
  const cds = g.hero.cds;
  for (const id of SKILL_IDS) if (cds[id] > 0) cds[id] = Math.max(0, cds[id] - seconds);
}
export { stagger };
export function baseParams(s: Skill): Params {
  return { dmg: 1, area: 1, n: 0, dur: 1, cost: s.cost, hp: s.hp ?? 0, cd: s.cd, wind: 1, type: s.type, echo: 0, ring: 0, pierce: 0, ret: false, trap: false, pull: 0, push: 1, crit: 0, leech: 0, poise: 1, burn: 0, bleed: 0, rot: 0, root: 0, home: 0, ...s.init, f: new Set() };
}
