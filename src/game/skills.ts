import { movable } from './weapon-tech';
import { behead, runOn, till } from './earth';
import { solid } from './alchemy';
import { crossToSpear } from './relics';
import { armShot } from './ballistics';
// 技。6 系統の武器と 3 系統の力。どの技も「どこから・どちらへ・どこを狙って」だけで動き、
// 装備の特殊効果と固有装備は、その技の値（Params）を書き換えて動きを変える。
import type { Game } from './game';
import type { Family, Foe, Hit, Power, Shot, Wound } from './types';
import { arc, circle, line, ring, strike, stagger } from './combat';
import { hypot } from '../core/math';

export type Tag = 'melee' | 'shot' | 'area' | 'move' | 'dir' | 'aim' | 'ally' | 'guard' | 'self' | 'patch';
/** 技の値。特殊効果と固有装備が書き換える。 */
export interface Params {
  dmg: number; area: number; n: number; speed: number; dur: number; cost: number; hp: number; cd: number; wind: number;
  type: Wound;
  /** 遅れて繰り返す数。 */
  echo: number;
  /** まわりにも放つ向きの数。 */
  ring: number;
  chain: number; pierce: number; ret: boolean;
  leave: '' | 'fire' | 'holy' | 'rot';
  /** 狙った所に仕掛け、敵が踏んだら放つ。 */
  trap: boolean;
  /** 倒した敵が爆ぜる強さ。 */
  burst: number;
  pull: number; push: number; crit: number; leech: number; poise: number;
  burn: number; bleed: number; rot: number; slow: number; mark: number; root: number;
  /** 飛ぶ物が敵を追う強さ。 */
  home: number;
  f: Set<string>;
}
export interface Cast { g: Game; id: string; P: Params; x: number; y: number; dir: number; ax: number; ay: number; k: number; first: boolean; repeat?: boolean }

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

/** 技の一打を作る。mult は技の倍率。 */
export function hitOf(c: Cast, mult: number, o: Partial<Hit> = {}): Hit {
  const { g, P } = c, s = SKILLS[c.id], far = s.tags.includes('ally') || s.tags.includes('patch');
  const w = g.power(P.type, s.fam, s.tags) * P.dmg * c.k;
  const h: Hit = { dmg: w * mult, type: P.type, skill: c.id, poise: (o.poise ?? 14) * P.poise, push: (o.push ?? 60) * P.push, stop: o.stop ?? 2, crit: P.crit + (o.crit ?? 0) + (!far && g.hero.buffs.dodgecrit > 0 ? 0.25 : 0), ...(far ? { far: true } : {}) };
  if (P.leech) h.leech = P.leech;
  if (P.burn || o.burn) h.burn = w * ((o.burn ?? 0) + P.burn);
  if (P.bleed || o.bleed) h.bleed = w * ((o.bleed ?? 0) + P.bleed);
  if (P.rot || o.rot) h.rot = w * ((o.rot ?? 0) + P.rot);
  if (P.slow || o.slow) h.slow = (o.slow ?? 0) + P.slow;
  if (P.mark || o.mark) h.mark = (o.mark ?? 0) + P.mark;
  if (P.root || o.root) h.root = (o.root ?? 0) + P.root;
  if (o.oil) h.oil = o.oil;
  if (o.far) h.far = true;
  if (P.pull) { const { x, y } = c; h.onHit = (gg, f) => { if (movable(f)) { const a = Math.atan2(y - f.y, x - f.x); f.vx = Math.cos(a) * P.pull; f.vy = Math.sin(a) * P.pull; } o.onHit?.(gg, f, 0); }; } else if (o.onHit) h.onHit = o.onHit;
  if (P.burst > 0) h.onKill = (gg, f) => { o.onKill?.(gg, f); burstAt(gg, f, w * P.burst, P.type, c.id); };
  else if (o.onKill) h.onKill = o.onKill;
  return h;
}
function burstAt(g: Game, f: Foe, dmg: number, type: Wound, skill: string): void {
  const { x, y } = f;
  g.after(0.09, () => { g.fx({ k: 'burst', x, y, r: 46, type }); strike(g, circle(x, y, 46), { dmg, type, far: true, skill, push: 90, poise: 14 }); });
}
/** 狙った所に残る物（P.leave）を置く。 */
function leave(c: Cast, x: number, y: number, r: number): void {
  const { g, P } = c;
  if (!P.leave) return;
  const type = P.leave === 'fire' ? 'fire' : P.leave === 'holy' ? 'holy' : 'taint';
  g.patch(P.leave, x, y, r, 3.5 * P.dur, { dmg: g.power(type, c.id === '' ? 'fire' : SKILLS[c.id].fam, ['patch']) * 0.45 * P.dmg * c.k, type, far: true, skill: c.id, ...(P.leave === 'fire' ? { burn: 2 } : {}) }, 0.5);
}
interface ShotOpts { r?: number; z?: number; life?: number; pierce?: number; look: string; chain?: number; home?: number; ret?: boolean; onEnd?: Shot['onEnd']; onTick?: Shot['onTick']; through?: boolean }
function fly(c: Cast, dir: number, speed: number, hit: Hit, o: ShotOpts): Shot {
  const { g, P } = c;
  const shot = g.shoot({ team: 'hero', x: c.x + Math.cos(dir) * 10, y: c.y + Math.sin(dir) * 10, z: o.z ?? 13, vx: Math.cos(dir) * speed * P.speed, vy: Math.sin(dir) * speed * P.speed, r: (o.r ?? 6) * Math.sqrt(P.area), hit, life: o.life ?? 0.9, pierce: (o.pierce ?? 0) + P.pierce, chain: (o.chain ?? 0) + P.chain, ret: o.ret ?? P.ret, look: o.look, home: (o.home ?? 0) + P.home, ...(o.onEnd ? { onEnd: o.onEnd } : {}), ...(o.onTick ? { onTick: o.onTick } : {}), ...(o.through ? { through: true } : {}) });
  return ['volley', 'longshot', 'sending'].includes(c.id) ? armShot(g, shot) : shot;
}
/** 扇に n 本。 */
function fan(n: number, spread: number, f: (a: number, i: number) => void): void { for (let i = 0; i < n; i++) f((i - (n - 1) / 2) * spread, i); }

const S = (s: Skill): Skill => s;
const LIST: Skill[] = [
  // ───── 剣と盾
  S({ id: 'lunge', name: '踏み込み斬り', fam: 'sword', desc: '狙った方へ滑り込み、道の敵をまとめて斬る。続けて使える。', cost: 14, cd: 0, wind: 0.05, end: 0.34, pose: 'attack3', tags: ['melee', 'move', 'dir'], type: 'cut', mult: 2.4,
    begin(c) { c.g.dash(c.dir, 560, 0.17); },
    cast(c) { const { g, P } = c, seen = new Set<number>(); if (!c.first) g.dash(c.dir, 560, 0.17); if (P.f.has('veil')) g.hero.ghost = Math.max(g.hero.ghost, 0.24); g.during(0.17, () => { const h = g.hero; strike(g, circle(h.x + Math.cos(c.dir) * 12, h.y + Math.sin(c.dir) * 12, 30 * P.area), hitOf(c, 2.4, { push: 90, poise: 18, stop: 3 }), { seen }); if (P.leave) leave(c, h.x, h.y, 22); }); g.fx({ k: 'dash', art: 'lunge', x: c.x, y: c.y, a: c.dir, r: 100, type: P.type }); } }),
  S({ id: 'bash', name: '盾打ち', fam: 'sword', desc: '盾で前を打ち据え、体勢を大きく崩す。体勢の崩れた敵にはダメージが増す。', cost: 16, cd: 2.5, wind: 0.09, end: 0.36, pose: 'block', tags: ['melee', 'dir'], type: 'blunt', mult: 1.9, armor: true,
    cast(c) { const { g, P } = c; strike(g, arc(c.x, c.y, c.dir, 52 * P.area, 1.9), hitOf(c, 1.9, { push: 260, poise: 95, stop: 5 })); g.fx({ k: 'cone', art: 'bash', x: c.x, y: c.y, a: c.dir, r: 52 * P.area, type: P.type }); leave(c, c.x + Math.cos(c.dir) * 36, c.y + Math.sin(c.dir) * 36, 34); } }),
  S({ id: 'riposte', name: '返し刃', fam: 'sword', desc: '一瞬だけ構え、受けた一打を弾いてまわりを斬り返す。弾けば気力が戻る。', cost: 8, cd: 3, wind: 0.02, end: 0.5, pose: 'block', tags: ['melee', 'guard'], type: 'cut', mult: 4.8, armor: true,
    cast(c) { const { g } = c; g.parry = { t: 0.45 * c.P.dur, f: () => riposteBlow(c) }; g.fx({ k: 'guard', art: 'riposte', x: c.x, y: c.y, a: c.dir }); if (!c.first) riposteBlow(c); } }),
  S({ id: 'whirl', name: '旋回斬り', fam: 'sword', desc: '歩きながら三度回って斬る。囲まれた時に。', cost: 22, cd: 1.2, wind: 0.08, end: 0.62, pose: 'spin', tags: ['melee', 'area', 'self'], type: 'cut', mult: 1.3, walk: 0.75, armor: true,
    cast(c) { const { g, P } = c, n = 3 + P.n; for (let i = 0; i < n; i++) g.after(i * 0.15, () => { const p = c.first ? g.hero : c; strike(g, circle(p.x, p.y, 50 * P.area), hitOf(c, 1.3, { push: P.pull ? 0 : 30, poise: 12 })); g.fx({ k: 'whirl', art: 'whirl', x: p.x, y: p.y, r: 50 * P.area, type: P.type }); if (P.leave) leave(c, p.x, p.y, 34); }); } }),
  // ───── 両手武器
  S({ id: 'leap', name: '大割り', fam: 'great', desc: '狙った所へ跳び、地を割る。跳ぶ間は攻撃を受けない。', cost: 24, cd: 3, wind: 0.3, end: 0.62, pose: 'attack3', tags: ['melee', 'area', 'move', 'aim'], type: 'cut', mult: 4.2,
    begin(c) { const { g } = c, d = Math.min(210, hypot(c.ax - c.x, c.ay - c.y)); g.dash(c.dir, Math.max(0, d - 16) / 0.3, 0.3, 0.3, 40); },
    cast(c) {
      const { g, P } = c, p = c.first ? g.hero : { x: c.ax, y: c.ay };
      const pit = P.f.has('pit') && !c.repeat;
      const front = runOn(g, p.x, p.y, c.dir, 14), x = p.x + Math.cos(c.dir) * front, y = p.y + Math.sin(c.dir) * front;
      strike(g, circle(x, y, 60 * P.area), hitOf(c, 4.2, { push: pit ? 0 : 230, poise: 70, stop: 6 }));
      g.fx({ k: 'slam', art: 'leap', x, y, a: c.dir, r: 60 * P.area, type: P.type });
      leave(c, x, y, 50);
      if (pit) g.relics.earth.open(c, x, y);
    } }),
  S({ id: 'wave', name: '地走り', fam: 'great', desc: '刃を地に打ち込み、裂け目を前へ走らせる。', cost: 18, cd: 0.6, wind: 0.2, end: 0.5, pose: 'attack', tags: ['melee', 'dir', 'area'], type: 'cut', mult: 2.6,
    cast(c) {
      const { g, P } = c, n = 1 + P.n, plough = P.f.has('furrow'), shared = new Set<number>();
      fan(n, plough ? 0.32 : 0.4, (o) => {
        const seen = plough ? shared : new Set<number>(), d = c.dir + o;
        const end = runOn(g, c.x, c.y, d, 206);
        for (let i = 0; i < 7 && 26 + i * 30 <= end; i++) g.after(i * 0.045, () => {
          const x = c.x + Math.cos(d) * (26 + i * 30), y = c.y + Math.sin(d) * (26 + i * 30);
          if (solid(g, x, y) || !g.zone.sees(c.x, c.y, x, y)) return;
          strike(g, circle(x, y, 26 * P.area), hitOf(c, 2.6, { push: 140, poise: 36, stop: 3 }), { seen });
          if (!plough || o === 0 || i >= 2) g.fx({ k: 'crack', art: plough ? 'plough' : 'wave', x, y, a: d, r: 26 * P.area, type: P.type });
          if (i % 2 === 1) {
            if (plough && !c.repeat) till(c, x, y, d);
            leave(c, x, y, 26);
          }
        });
      });
    } }),
  S({ id: 'sweep', name: '薙ぎ払い', fam: 'great', desc: '腰を溜めて大きく薙ぐ。体勢の崩れた敵には倍のダメージ。', cost: 16, cd: 1.5, wind: 0.23, end: 0.56, pose: 'attack2', tags: ['melee', 'dir', 'area'], type: 'cut', mult: 3.4, armor: true,
    cast(c) {
      const { g, P } = c, full = P.f.has('full'), r = 78 * P.area;
      const prepared = full && !c.repeat ? new Set(g.foesNear(c.x, c.y, r + 40).filter(f => f.state === 'stagger').map(f => f.id)) : null;
      const targets = strike(g, arc(c.x, c.y, c.dir, r, full ? 6.3 : 4), hitOf(c, 3.4, { push: 210, poise: 40, stop: 5 }));
      if (prepared?.size) behead(c, targets, prepared);
      g.fx({ k: 'sweep', art: full ? 'executioner' : 'sweep', x: c.x, y: c.y, a: c.dir, r, type: P.type });
      leave(c, c.x + Math.cos(c.dir) * 50, c.y + Math.sin(c.dir) * 50, 44);
    } }),
  S({ id: 'warcry', name: '雄叫び', fam: 'great', desc: '吠えてまわりの敵を竦ませ、しばらくダメージと防御力が上がる。', cost: 20, cd: 14, wind: 0.1, end: 0.4, pose: 'cast2', tags: ['self', 'area'], type: 'blunt', mult: 0.8,
    cast(c) { const { g, P } = c; g.buff('warcry', 8 * P.dur); strike(g, circle(c.x, c.y, 120 * P.area), hitOf(c, 0.8, { push: 160, poise: 60, slow: 2.5 }), { los: false }); g.fx({ k: 'ring', art: 'warcry', x: c.x, y: c.y, r: 120 * P.area }); if (P.leave) leave(c, c.x, c.y, 60); } }),
  // ───── 槍
  S({ id: 'pierce', name: '貫き', fam: 'spear', desc: '一息に突き抜け、列になった敵をすべて貫く。', cost: 15, cd: 0.4, wind: 0.12, end: 0.42, pose: 'attack3', tags: ['melee', 'dir'], type: 'pierce', mult: 2.7,
    cast(c) { const { g, P } = c, r = 150 * P.area; fan(1 + P.n, 0.3, (o) => { strike(g, line(c.x, c.y, c.dir + o, r, 13), hitOf(c, 2.7, { push: 90, poise: 24, stop: 4, bleed: 0.25 })); g.fx({ k: 'thrust', art: 'pierce', x: c.x, y: c.y, a: c.dir + o, r, type: P.type }); }); leave(c, c.x + Math.cos(c.dir) * 80, c.y + Math.sin(c.dir) * 80, 36); } }),
  S({ id: 'hurl', name: '投げ槍', fam: 'spear', desc: '槍を投げる。槍は地に残り、三本たまった後にもう一度使うと、すべてが手元へ飛び帰って貫く。', cost: 10, cd: 0.3, wind: 0.11, end: 0.36, pose: 'shoot', tags: ['shot', 'dir'], type: 'pierce', mult: 1.65, init: { pierce: 2 },
    cast(c) { const { g, P } = c, max = 3 + P.n; if (crossToSpear(c)) return; if (c.first && g.stuck.length >= max) { recall(c); return; } fan(1 + (P.f.has('volley') ? 2 : 0), 0.22, (o) => fly(c, c.dir + o, 620, hitOf(c, 1.65, { push: 90, poise: 16, stop: 2 }), { look: 'spear', life: 0.55, r: 7, onEnd: (gg, s) => { gg.stuck.push({ x: s.x, y: s.y, t: 12, dir: Math.atan2(s.vy, s.vx) }); leave(c, s.x, s.y, 30); if (gg.stuck.length > max + 3) gg.stuck.shift(); } })); } }),
  S({ id: 'vault', name: '跳び退き突き', fam: 'spear', desc: '後ろへ跳び退きながら、前の敵を突き散らす。跳ぶ間は攻撃を受けない。', cost: 12, cd: 2, wind: 0.05, end: 0.36, pose: 'attack', tags: ['melee', 'move', 'dir'], type: 'pierce', mult: 1.9,
    begin(c) { c.g.dash(c.dir + Math.PI, 430, 0.24, 0.24, 16); },
    cast(c) { const { g, P } = c; strike(g, arc(c.x, c.y, c.dir, 84 * P.area, 1.5), hitOf(c, 1.9, { push: 200, poise: 30, slow: 1.2 })); g.fx({ k: 'cone', art: 'vault', x: c.x, y: c.y, a: c.dir, r: 84 * P.area, type: P.type }); leave(c, c.x + Math.cos(c.dir) * 40, c.y + Math.sin(c.dir) * 40, 40); } }),
  S({ id: 'flurry', name: '乱れ突き', fam: 'spear', desc: '前へ六度、続けざまに突く。押し続ける間、止まらずに突き続ける。', cost: 17, cd: 0, wind: 0.07, end: 0.5, pose: 'attack2', tags: ['melee', 'dir'], type: 'pierce', mult: 0.75, walk: 0.35,
    cast(c) { const { g, P } = c, n = 6 + P.n * 2; for (let i = 0; i < n; i++) g.after(i * 0.065, () => { const p = c.first ? g.hero : c, a = (c.first ? g.hero.aim : c.dir) + g.rng.range(-0.34, 0.34); strike(g, line(p.x, p.y, a, 88 * P.area, 8), hitOf(c, 0.75, { push: 20, poise: 7, stop: 1 })); g.fx({ k: 'thrust', art: 'flurry', x: p.x, y: p.y, a, r: 88 * P.area, type: P.type, n: 1 }); }); if (P.leave) leave(c, c.x + Math.cos(c.dir) * 60, c.y + Math.sin(c.dir) * 60, 34); } }),
  // ───── 鈍器
  S({ id: 'crush', name: '砕き', fam: 'mace', desc: '頭上から叩き潰す。体勢を深く崩し、しばらく受けるダメージを増やす。', cost: 16, cd: 1, wind: 0.17, end: 0.48, pose: 'attack3', tags: ['melee', 'dir', 'area'], type: 'blunt', mult: 4.1,
    cast(c) { const { g, P } = c, x = c.x + Math.cos(c.dir) * 28, y = c.y + Math.sin(c.dir) * 28; strike(g, circle(x, y, 38 * P.area), hitOf(c, 4.1, { push: 120, poise: 110, stop: 6, mark: 4 })); g.fx({ k: 'slam', art: 'crush', x, y, a: c.dir, r: 38 * P.area, type: P.type }); leave(c, x, y, 40); } }),
  S({ id: 'toll', name: '鐘鳴らし', fam: 'mace', desc: '地を鳴らし、三つの輪を外へ広げる。輪はそれぞれ別に当たる。', cost: 24, cd: 4, wind: 0.18, end: 0.5, pose: 'attack3', tags: ['area', 'self'], type: 'blunt', mult: 2,
    cast(c) { const { g, P } = c, n = 3 + P.n; g.fx({ k: 'tollbell', art: 'tollBell', x: c.x, y: c.y, r: 30 }); for (let i = 0; i < n; i++) g.after(i * 0.16, () => { const r = (46 + i * 42) * P.area; strike(g, ring(c.x, c.y, r, r - 46 * P.area), hitOf(c, 2, { push: 130, poise: 34, stop: 2 }), { los: false }); g.fx({ k: 'ring', art: 'toll', x: c.x, y: c.y, r, type: P.type }); }); leave(c, c.x, c.y, 60); } }),
  S({ id: 'break', name: '骨割り', fam: 'mace', desc: '体勢の崩れた敵を打つと、溜まった力がまわりへ爆ぜる。崩れていない敵には弱い。', cost: 12, cd: 0.6, wind: 0.11, end: 0.38, pose: 'attack2', tags: ['melee', 'dir'], type: 'blunt', mult: 1.9,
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
        if (f.state === 'stagger') f.stateT = f.rank < 3 ? Math.min(f.stateT, 0.15) : f.stateT - 1.6;
        leave(c, f.x, f.y, 40);
      }
    } }),
  S({ id: 'tremor', name: '震え足', fam: 'mace', desc: 'ひと踏みして足元を揺らす。7秒間、歩くたびにまわりを打つ。立ち止まると揺れは止まる。', cost: 28, cd: 12, wind: 0.12, end: 0.36, pose: 'cast2', tags: ['self', 'area'], type: 'blunt', mult: 1.4,
    cast(c) {
      const { g, P } = c, left = { n: Math.round(12 * P.dur) - 1 }; let from = g.hero.walk;
      const stomp = (): void => { const p = g.hero; strike(g, circle(p.x, p.y, 58 * P.area), hitOf(c, 1.4, { push: 50, poise: 26, far: true }), { los: false }); g.fx({ k: 'ring', art: 'tremor', x: p.x, y: p.y, r: 58 * P.area, type: P.type }); if (P.leave && left.n % 2) leave(c, p.x, p.y, 30); };
      stomp();
      g.during(7 * P.dur, () => {
        if (g.hero.dead > 0 || left.n <= 0 || Math.abs(g.hero.walk - from) < 1.7) return;
        from = g.hero.walk;
        left.n--;
        stomp();
        if (P.f.has('anvil') && !c.repeat) g.relics.iron.step(g);
      });
      g.buff('tremor', 7 * P.dur);
    } }),
  // ───── 弓
  S({ id: 'volley', name: '連ね矢', fam: 'bow', desc: '扇に五本の矢を放つ。寄られた時ほどまとめて当たる。', cost: 14, cd: 0, wind: 0.11, end: 0.36, pose: 'shoot', tags: ['shot', 'dir'], type: 'pierce', mult: 1.1,
    cast(c) { const { g, P } = c; fan(g.flag('v.stake') ? 1 : 5 + P.n, P.f.has('narrow') ? 0.05 : 0.15, (o) => fly(c, c.dir + o, 640, hitOf(c, 1.1, { push: 50, poise: 8, stop: 1 }), { look: 'arrow', life: 0.62, onEnd: (_g, s) => leave(c, s.x, s.y, 20) })); g.fx({ k: 'shot', art: 'volley', x: c.x, y: c.y, a: c.dir }); } }),
  S({ id: 'longshot', name: '貫き矢', fam: 'bow', desc: '深く引いて放つ一本。どこまでも貫き、遠い敵ほどダメージが増える。', cost: 16, cd: 1.2, wind: 0.32, end: 0.6, pose: 'shoot', tags: ['shot', 'dir'], type: 'pierce', mult: 4.7, walk: 0.3, init: { pierce: 99 },
    cast(c) { const { g, P } = c; fan(1 + P.n, 0.1, (o) => { const h = hitOf(c, 4.7, { push: 170, poise: 40, stop: 4 }), base = h.dmg; fly(c, c.dir + o, 950, h, { look: 'greatarrow', life: 0.75, r: 10, onTick: (gg, s, dt) => {
        s.hit.dmg = base * Math.min(1.7, 0.8 + s.t * 1.6);
        if (P.f.has('stars') && !s.back && Math.floor(s.t * 10) > Math.floor((s.t - dt) * 10) && !gg.zone.blocksShot(s.x, s.y)) {
          const { x, y } = s;
          gg.after(0.42, () => {
            strike(gg, circle(x, y, 44), { dmg: base * 0.26, type: 'holy', far: true, mark: 2, poise: 17 });
            gg.fx({ k: 'beam', art: 'smite', x, y, r: 42, type: 'holy' });
          });
        }
      }, onEnd: (_g, s) => leave(c, s.x, s.y, 40) }); }); g.fx({ k: 'shot', art: 'longshot', x: c.x, y: c.y, a: c.dir }); } }),
  S({ id: 'rain', name: '雨矢', fam: 'bow', desc: '狙った所へ矢の雨を降らせる。', cost: 24, cd: 3.5, wind: 0.18, end: 0.42, pose: 'shoot', tags: ['shot', 'area', 'aim'], type: 'pierce', mult: 0.7,
    cast(c) { const { g, P } = c, R = 66 * P.area, n = 9 + P.n * 3, follow = P.f.has('follow'); g.fx({ k: 'rainmark', x: c.ax, y: c.ay, r: R, n: n * 0.15 }); for (let i = 0; i < n; i++) g.after(0.25 + i * 0.14, () => { const p = follow ? g.hero : { x: c.ax, y: c.ay }; g.fx({ k: 'rain', art: 'rain', x: p.x, y: p.y, r: R, type: P.type }); strike(g, circle(p.x, p.y, R), hitOf(c, 0.7, { push: 12, poise: 7, stop: 0, slow: 0.4 }), { los: false }); }); leave(c, c.ax, c.ay, R * 0.8); } }),
  S({ id: 'snare', name: '虎挟み', fam: 'bow', desc: '狙った所に罠を投げる。踏んだ敵を挟んで止め、受けるダメージを増やす。', cost: 12, cd: 1.5, wind: 0.09, end: 0.32, pose: 'cast', tags: ['area', 'aim', 'patch'], type: 'pierce', mult: 1.8,
    cast(c) { const { g, P } = c; fan(1 + P.n, 46, (o, i) => { const a = c.dir + Math.PI / 2, x = c.ax + Math.cos(a) * o, y = c.ay + Math.sin(a) * o + (i % 2) * 8; g.trap(x, y, 26 * P.area, 14 * P.dur, 'jaw', () => { const caught = strike(g, circle(x, y, 34 * P.area), hitOf(c, 1.8, { push: 0, poise: 20, root: 2.6, bleed: 0.5, mark: 3 }), { los: false }); if (P.f.has('drag') && o) for (const f of caught) if (movable(f)) {
        f.vx = (c.ax - f.x) * 7; f.vy = (c.ay - f.y) * 7;
      }
      g.fx({ k: 'snap', art: 'snap', x, y, r: 34 * P.area }); leave(c, x, y, 40); }); }); } }),
  // ───── 杖
  S({ id: 'orbit', name: '巡る灯', fam: 'rite', desc: '灯をまわりに巡らせる。灯は敵に触れるたびに痩せ、五度で消える。もう一度使うと、残った灯を狙った所へ投げつける。', cost: 26, cd: 9, wind: 0.1, end: 0.36, pose: 'cast2', tags: ['self', 'area'], type: 'holy', mult: 0.8,
    cast(c) { const { g, P } = c, n = 3 + P.n, life = 8 * P.dur, r = 54 * P.area; g.orbs.push({ t: 0, life, n, r, hit: hitOf(c, 0.8, { push: 40, poise: 9, stop: 1, far: true }), fuel: Array<number>(n).fill(5), seen: new Map(), look: P.type, still: P.f.has('stay') || !c.first ? { x: c.ax, y: c.ay } : null }); g.fx({ k: 'ring', art: 'orbit', x: c.x, y: c.y, r, type: P.type }); } }),
  S({ id: 'sending', name: '導きの灯', fam: 'rite', desc: '小さな灯を五つ放つ。灯は近い敵を自分で追う。', cost: 18, cd: 0.8, wind: 0.1, end: 0.36, pose: 'cast', tags: ['shot', 'dir'], type: 'holy', mult: 0.9, init: { home: 7 },
    cast(c) {
      const { g, P } = c, moths = P.f.has('moths'), n = Math.min(9, 5 + P.n);
      g.fx({ k: 'sendoff', art: 'sending', x: c.x, y: c.y, a: c.dir });
      fan(n, 0.5, (o, i) => {
        const a = i * Math.PI * 2 / n + c.dir;
        const p = moths ? g.zone.near(c.ax + Math.cos(a) * 102, c.ay + Math.sin(a) * 102, 4, 54) : c;
        const d = moths ? Math.atan2(c.ay - p.y, c.ax - p.x) : c.dir + o;
        fly({ ...c, x: p.x, y: p.y }, d, 260, hitOf(c, 0.9, { push: 40, poise: 9, stop: 1 }), { look: 'mote', life: 1.9, r: 7, onEnd: (_g, s) => leave(c, s.x, s.y, 22) });
      });
    } }),
  S({ id: 'knell', name: '鐘の結界', fam: 'rite', desc: '狙った所に鐘を据える。鐘は鳴るたびにまわりを打ち、敵の足を重くする。', cost: 26, cd: 8, wind: 0.14, end: 0.4, pose: 'cast2', tags: ['area', 'aim', 'patch'], type: 'holy', mult: 1.1,
    cast(c) { const { g, P } = c; if (!c.first) { const a = c.dir + g.patches.filter((q) => q.kind === 'bell').length * 2.4, d = 66 * P.area; c = { ...c, ax: c.ax + Math.cos(a) * d, ay: c.ay + Math.sin(a) * d }; } g.patch('bell', c.ax, c.ay, 84 * P.area, 7 * P.dur, hitOf(c, 1.1, { push: 30, poise: 22, slow: 1 }), P.f.has('fast') ? 0.55 : 1, P.f.has('carry')); leave(c, c.ax, c.ay, 50); } }),
  S({ id: 'rope', name: '縛り縄', fam: 'rite', desc: '前の敵を縄で手元へ引き寄せ、一か所に束ねる。', cost: 14, cd: 3, wind: 0.1, end: 0.38, pose: 'cast', tags: ['dir', 'area'], type: 'holy', mult: 1.2,
    cast(c) { const { g, P } = c, r = 220 * P.area; const got = strike(g, line(c.x, c.y, c.dir, r, 40), { ...hitOf(c, 1.2, { push: 0, poise: 40, root: 0.9 }) }); for (const f of got) { g.fx({ k: 'rope', art: 'rope', x: c.x, y: c.y, a: Math.atan2(f.y - c.y, f.x - c.x), r: hypot(f.x - c.x, f.y - c.y) }); if (movable(f) && f.state !== 'dead') { const tx = c.x + Math.cos(c.dir) * 34, ty = c.y + Math.sin(c.dir) * 34, a = Math.atan2(ty - f.y, tx - f.x), d = hypot(tx - f.x, ty - f.y); f.vx = Math.cos(a) * d * 6.5; f.vy = Math.sin(a) * d * 6.5; } } if (!got.length) g.fx({ k: 'rope', art: 'rope', x: c.x, y: c.y, a: c.dir, r }); leave(c, c.x + Math.cos(c.dir) * 34, c.y + Math.sin(c.dir) * 34, 44); } }),
  // ───── 火
  S({ id: 'oil', name: '油壺', fam: 'fire', desc: '油をまく。油を浴びた敵は足が鈍り、火ダメージが増し、火がつくと燃え広がる。', cost: 8, cd: 1, wind: 0.09, end: 0.3, pose: 'cast', tags: ['aim', 'area', 'patch'], type: 'fire', mult: 0.2,
    cast(c) {
      const { g, P, x, y, ax, ay } = c, r = 64 * P.area;
      const power = g.power('fire', 'fire', ['area', 'patch']) * P.dmg * c.k;
      g.lob(x, y, ax, ay, 'pot', () => {
        strike(g, circle(ax, ay, r), hitOf(c, 0.2, { push: 0, poise: 4, oil: 7, slow: 2 }), { los: false });
        g.patch('oil', ax, ay, r, 9 * P.dur, { dmg: 0, type: 'fire', oil: 4, slow: 0.6, far: true }, 0.3);
        g.fx({ k: 'splash', art: 'splash', x: ax, y: ay, r });
        if (P.f.has('fuse')) g.relics.alchemy.pour(g, x, y, ax, ay, power);
        if (g.patches.some(q => q.kind === 'fire' && hypot(q.x - ax, q.y - ay) < q.r + 50)) g.igniteAt(ax, ay, r);
      });
    } }),
  S({ id: 'torch', name: '火壺', fam: 'fire', desc: '燃える壺を投げ、当たりを焼く。油に落とせば一面が燃え上がる。', cost: 15, cd: 0.5, wind: 0.1, end: 0.34, pose: 'cast', tags: ['aim', 'area'], type: 'fire', mult: 2.7,
    cast(c) {
      const { g, P } = c;
      const go = (x0: number, y0: number, x: number, y: number, k: number, hops: number, seen: Set<number>): void => g.lob(x0, y0, x, y, 'firepot', () => {
        const got = strike(g, circle(x, y, 46 * P.area), hitOf({ ...c, k }, 2.7, { push: 110, poise: 26, burn: 0.6, stop: 2 }), { los: false });
        g.igniteAt(x, y, 46 * P.area); g.patch('fire', x, y, 40 * P.area, 2.5 * P.dur, hitOf({ ...c, k }, 0.4, { burn: 0.4, poise: 2, push: 0, far: true }), 0.5); g.fx({ k: 'blast', art: 'torch', x, y, r: 46 * P.area, type: 'fire' });
        if (P.f.has('kiln') && !seen.size) {
          const nx = x + Math.cos(c.dir) * 75, ny = y + Math.sin(c.dir) * 75;
          seen.add(-1);
          if (!g.zone.blocksShot(nx, ny)) go(x, y, nx, ny, k * 0.54, 0, seen);
        }
        if (P.f.has('kilnRing') && !seen.size) {
          const scorched = new Set<number>();
          for (let i = 0; i < 3; i++) g.after(0.32 + i * 0.19, () => {
            const r = 102 - 32 * i;
            strike(g, ring(x, y, r, r - 28), hitOf(c, 1.4, { poise: 22, push: -95, burn: 0.5, far: true }), { seen: scorched });
            g.fx({ k: 'ring', x, y, r, type: 'fire' });
          });
        }
        for (const f of got) seen.add(f.id);
        // 飛び移る：まだ焼いていない近くの敵へ、少し弱まって。
        if (hops > 0) { const f = g.foesNear(x, y, 210).filter((q) => q.state !== 'dead' && !seen.has(q.id)).sort((p, q) => hypot(p.x - x, p.y - y) - hypot(q.x - x, q.y - y))[0]; if (f) go(x, y, f.x, f.y, k * 0.8, hops - 1, seen); }
      });
      fan(1 + P.n, 60, (o) => { const a = c.dir + Math.PI / 2; go(c.x, c.y, c.ax + Math.cos(a) * o, c.ay + Math.sin(a) * o, c.k, P.chain, new Set()); });
    } }),
  S({ id: 'firewalk', name: '燃え道', fam: 'fire', desc: '油を撒きながら駆け抜け、通った跡を燃やす。', cost: 18, cd: 4, wind: 0.02, end: 0.36, pose: 'dodge', tags: ['move', 'dir', 'patch'], type: 'fire', mult: 0.9,
    begin(c) { c.g.dash(c.dir, 500, 0.32, 0.2); },
    cast(c) { const { g, P } = c; for (let i = 0; i < 7; i++) g.after(i * 0.05, () => { const h = g.hero; g.igniteAt(h.x, h.y, 24); g.patch('fire', h.x, h.y, 26 * P.area, 4 * P.dur, hitOf(c, 0.9, { burn: 0.55, poise: 5, push: 0 }), 0.5); }); } }),
  S({ id: 'keg', name: '火薬樽', fam: 'fire', desc: '樽を置く。少しして大きく爆ぜる。火が触れればすぐに爆ぜる。', cost: 26, cd: 5, wind: 0.12, end: 0.36, pose: 'cast', tags: ['aim', 'area'], type: 'fire', mult: 7,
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
          g.igniteAt(bx, by, 96 * P.area);
          g.fx({ k: 'blast', art: 'keg', x: bx, y: by, r: 96 * P.area, type: 'fire' });
          if (P.leave) leave(c, bx, by, 70);
        }, loose);
      });
    } }),
  S({ id: 'smoke', name: '薬煙', fam: 'fire', desc: '薬草を焚いて煙を張る。中では自分の体力が回復し、敵の動きが鈍る。', cost: 20, cd: 12, wind: 0.1, end: 0.34, pose: 'cast2', tags: ['self', 'patch', 'area'], type: 'fire', mult: 0.25,
    cast(c) {
      const { g, P, x, y } = c, r = 80 * P.area;
      g.fx({ k: 'smokeout', art: 'smokeBloom', x, y, r });
      g.patch('smoke', x, y, r, 6 * P.dur, hitOf(c, 0.25, { slow: 1.2, poise: 6, push: 0 }), 0.5);
      if (P.f.has('sieve') && !c.repeat) {
        g.relics.alchemy.mask = { x, y, r, t: 6 * P.dur, taken: 0, inside: true, power: g.power('taint', 'fire', ['area']) * P.dmg };
      }
    } }),
  // ───── 祈り
  S({ id: 'smite', name: '裁きの光', fam: 'prayer', desc: '狙った敵に光を落とす。印を残し、受けるダメージを増やす。', cost: 14, cd: 0.3, wind: 0.12, end: 0.36, pose: 'cast', tags: ['aim', 'area'], type: 'holy', mult: 2.5,
    cast(c) {
      const { g, P } = c;
      const blow = (x: number, y: number, k: number) => {
        strike(g, circle(x, y, 34 * P.area), hitOf(c, 2.5 * k, { push: 50, poise: 24, mark: 3, stop: 2 }), { los: false });
        g.fx({ k: 'beam', art: P.f.has('stars') ? 'zenith' : 'smite', x, y, r: 34 * P.area, type: P.type });
        leave(c, x, y, 34);
      };
      const f = g.nearest(c.ax, c.ay, 70);
      blow(f?.x ?? c.ax, f?.y ?? c.ay, 1);
      if (P.f.has('stars') && !c.repeat) for (let i = 1; i <= 4; i++) g.after(0.24 * i, () => {
        if (g.hero.dead > 0) return;
        const p = g.aimPoint(g.lastIntent.ax, g.lastIntent.ay, 340);
        blow(p.x, p.y, 0.65);
      });
    } }),
  S({ id: 'aegis', name: '護りの祈り', fam: 'prayer', desc: 'ダメージを受け止める護りをまとう。破れる時、まわりを打つ。', cost: 24, cd: 10, wind: 0.08, end: 0.34, pose: 'cast2', tags: ['self', 'guard', 'area'], type: 'holy', mult: 2,
    cast(c) { const { g, P } = c; g.ward(g.stats.hp * 0.3 * P.dmg, 8 * P.dur); g.onWardBreak = () => { const h = g.hero; strike(g, circle(h.x, h.y, 86 * P.area), hitOf(c, 2, { push: 220, poise: 60 }), { los: false }); g.fx({ k: 'ring', art: 'aegisBreak', x: h.x, y: h.y, r: 86 * P.area, type: P.type }); leave(c, h.x, h.y, 60); }; if (P.f.has('burst')) g.onWardBreak(); } }),
  S({ id: 'nova', name: '巡りの祈り', fam: 'prayer', desc: '光の輪を広げ、敵を退け、当たった数だけ体力を回復する。', cost: 26, cd: 5, wind: 0.13, end: 0.4, pose: 'cast2', tags: ['self', 'area'], type: 'holy', mult: 2,
    cast(c) { const { g, P } = c, seen = new Set<number>(); for (let i = 0; i < 6; i++) g.after(i * 0.04, () => { const r = (24 + i * 20) * P.area; const got = strike(g, circle(c.x, c.y, r), hitOf(c, 2, { push: P.pull ? 0 : 170, poise: 30, stop: 1 }), { seen, los: false }); if (got.length) g.heal(g.stats.hp * 0.022 * got.length, true); }); g.fx({ k: 'nova', art: 'nova', x: c.x, y: c.y, r: 124 * P.area, type: P.type }); leave(c, c.x, c.y, 70); } }),
  S({ id: 'hammers', name: '降る鐘', fam: 'prayer', desc: '狙った所のまわりへ、光の鐘をつぎつぎに落とす。', cost: 30, cd: 7, wind: 0.16, end: 0.44, pose: 'cast2', tags: ['aim', 'area'], type: 'holy', mult: 2.4,
    cast(c) {
      const { g, P } = c, hung = P.f.has('hanging');
      const drop = (x: number, y: number) => {
        g.fx({ k: 'bellfall', art: 'bellfall', x, y, r: 40 * P.area });
        g.after(0.16, () => {
          strike(g, circle(x, y, 40 * P.area), hitOf(c, hung ? 3.1 : 2.4, { push: 90, poise: hung ? 70 : 40, stop: 2 }), { los: false });
          g.fx({ k: 'slam', art: 'bellland', x, y, r: 40 * P.area, type: P.type });
          leave(c, x, y, 34);
        });
      };
      if (hung && !c.repeat) { g.relics.prayers.belfry(c, drop); return; }
      for (let i = 0; i < 6 + P.n * 2; i++) g.after(0.12 + i * 0.13, () => {
        const a = g.rng.range(0, 6.28), d = Math.sqrt(g.rng.next()) * 90;
        drop(c.ax + Math.cos(a) * d, c.ay + Math.sin(a) * d);
      });
    } }),
  S({ id: 'warden', name: '守り人の影', fam: 'prayer', desc: '眠った者の影を呼び、しばらく共に戦わせる。', cost: 34, cd: 16, wind: 0.2, end: 0.46, pose: 'cast2', tags: ['ally', 'aim'], type: 'holy', mult: 1.6,
    cast(c) { const { g, P } = c, n = 1 + P.n; fan(n, 40, (o) => { const a = c.dir + Math.PI / 2; g.fx({ k: 'shaderise', art: 'warden', x: c.ax + Math.cos(a) * o, y: c.ay + Math.sin(a) * o }); g.summon('shade', c.ax + Math.cos(a) * o, c.ay + Math.sin(a) * o, 14 * P.dur, hitOf(c, 1.6, { push: 110, poise: 30 }), g.stats.hp * 0.9); }); } }),
  // ───── 穢れ
  S({ id: 'raise', name: '骸起こし', fam: 'taint', desc: '近くの骸を起こして従える。骸は、自分の打った敵へ群がる。気力は要らず、体力を払う。', cost: 0, hp: 0.07, cd: 0.6, wind: 0.14, end: 0.38, pose: 'cast2', tags: ['ally', 'aim'], type: 'taint', mult: 0.95,
    cast(c) { const { g, P } = c, cap = 5 + P.n * 2; let n = 0; for (const b of g.corpses(c.ax, c.ay, 210)) { if (n >= 2 + P.n || g.allies.filter((a) => a.kind === 'thrall').length >= cap) break; g.takeCorpse(b); g.fx({ k: 'raise', art: 'raise', x: b.x, y: b.y }); g.summon('thrall', b.x, b.y, 24 * P.dur, hitOf(c, 0.95, { push: 40, poise: 12, ...(P.f.has('hungry') ? { leech: 0 } : {}) }), g.stats.hp * 0.5 * P.dmg * (1 + g.stats.ally / 100)); n++; } if (!n) { if (c.first) g.refund(c.id); g.fx({ k: 'fizzle', x: c.ax, y: c.ay }); } } }),
  S({ id: 'lance', name: '血の槍', fam: 'taint', desc: '自分の血を固めて投げる。気力は要らず、体力を払う。', cost: 0, hp: 0.05, cd: 0, wind: 0.11, end: 0.36, pose: 'cast', tags: ['shot', 'dir'], type: 'taint', mult: 3, init: { pierce: 3 },
    cast(c) {
      const { g, P } = c;
      g.fx({ k: 'bloodcast', art: 'lance', x: c.x, y: c.y, a: c.dir });
      fan(1 + P.n, 0.18, o => {
        const hit = hitOf(c, 3, { push: 90, poise: 24, stop: 3, rot: 0.25,
          onHit: P.f.has('leech') ? (gg, f) => gg.relics.alchemy.attach(gg, f) : undefined });
        fly(c, c.dir + o, 560, hit, { look: 'blood', life: 0.8, r: 9, onEnd: (_g, s) => leave(c, s.x, s.y, 30) });
      });
    } }),
  S({ id: 'mire', name: '穢れ沼', fam: 'taint', desc: '狙った所を穢す。踏む敵は腐り、中で倒れた敵はまた沼を広げる。', cost: 20, cd: 3, wind: 0.13, end: 0.38, pose: 'cast', tags: ['aim', 'area', 'patch'], type: 'taint', mult: 0.55,
    cast(c) {
      const { g, P } = c, carry = P.f.has('carry') && !c.repeat;
      if (carry) g.patches = g.patches.filter(p => !p.tide || p.tide.a !== undefined);
      const make = (x: number, y: number, r: number, gen: number) => {
        const h = hitOf(c, 0.55, { rot: 0.35, slow: 0.7, poise: 4, push: 0, stop: 0 });
        const k0 = h.onKill;
        h.onKill = (gg, f) => {
          k0?.(gg, f);
          if (gen < 3 && gg.patches.length < 26) make(f.x, f.y, r * 0.8, gen + 1);
        };
        const tide = carry && !gen ? { dx: x - g.hero.x, dy: y - g.hero.y, placed: P.trap, travel: 0 } : undefined;
        g.patch('rot', x, y, r, 6 * P.dur, h, 0.5, false, tide);
      };
      const x = carry && !P.trap ? g.hero.x : c.ax, y = carry && !P.trap ? g.hero.y : c.ay;
      g.fx({ k: 'mire', art: 'mireBurst', x, y, r: 60 * P.area });
      make(x, y, 60 * P.area, 0);
      for (let i = 0; i < P.n; i++) {
        const a = c.dir + Math.PI / 2 + (i / P.n) * 6.283, d = 70 * P.area;
        make(x + Math.cos(a) * d, y + Math.sin(a) * d, 60 * P.area, 0);
      }
    } }),
  S({ id: 'bones', name: '骨の輪', fam: 'taint', desc: '骨の刃をまわりへ放つ。命中のたび体力が少し回復する。', cost: 18, cd: 1, wind: 0.12, end: 0.36, pose: 'cast2', tags: ['shot', 'self'], type: 'taint', mult: 1.05, init: { pierce: 1, leech: 0.02 },
    cast(c) { const { g, P } = c, n = 12 + P.n * 4, spiral = P.f.has('spiral'); g.fx({ k: 'bones', art: 'bones', x: c.x, y: c.y }); for (let i = 0; i < n; i++) { const go = () => { const p = c.first && spiral ? g.hero : c; fly({ ...c, x: p.x, y: p.y }, c.dir + (i / n) * 6.283 * (spiral ? 2 : 1), 380, hitOf(c, 1.05, { push: 50, poise: 10, stop: 1 }), { look: 'bone', life: 0.5, onEnd: (_g, s) => leave(c, s.x, s.y, 18) }); }; if (spiral) g.after(i * 0.03, go); else go(); } } }),
  S({ id: 'shadow', name: '影渡り', fam: 'taint', desc: '狙った所へ影となって渡り、元いた所に爆ぜる影を残す。', cost: 16, cd: 4, wind: 0.03, end: 0.24, pose: 'dodge', tags: ['move', 'aim', 'area'], type: 'taint', mult: 2.2,
    cast(c) { const { g, P } = c, d = Math.min(250, hypot(c.ax - c.x, c.ay - c.y)); g.fx({ k: 'shadowstep', art: 'shadow', x: c.x, y: c.y }); if (c.first) g.blink(c.x + Math.cos(c.dir) * d, c.y + Math.sin(c.dir) * d); g.after(0.35, () => { strike(g, circle(c.x, c.y, 60 * P.area), hitOf(c, 2.2, { push: 90, poise: 26, rot: 0.3 }), { los: false }); g.fx({ k: 'burst', art: 'shadowBurst', x: c.x, y: c.y, r: 60 * P.area, type: P.type }); leave(c, c.x, c.y, 46); }); if (P.f.has('decoy')) g.summon('decoy', c.x, c.y, 4 * P.dur, hitOf(c, 0), g.stats.hp); } }),
  S({ id: 'corpseburst', name: '骸爆ぜ', fam: 'taint', desc: '骸を爆ぜさせる。骸は大きな敵ほど強く爆ぜる。', cost: 12, cd: 0.2, wind: 0.11, end: 0.32, pose: 'cast', tags: ['aim', 'area'], type: 'taint', mult: 2.6,
    cast(c) { const { g, P } = c, list = g.corpses(c.ax, c.ay, 160).slice(0, P.f.has('all') ? 10 : 1 + P.n); if (!list.length) { if (c.first) g.refund(c.id); g.fx({ k: 'fizzle', x: c.ax, y: c.ay }); } list.forEach((b, i) => { g.takeCorpse(b); g.after(i * 0.07, () => { strike(g, circle(b.x, b.y, 72 * P.area), hitOf(c, 2.6 + b.rank * 1.5, { push: 130, poise: 34, rot: 0.25, stop: 2 }), { los: false }); g.fx({ k: 'gore', art: 'corpseburst', x: b.x, y: b.y, r: 72 * P.area, type: P.type }); leave(c, b.x, b.y, 50); }); }); } }),
  S({ id: 'shroud', name: '穢れの衣', fam: 'taint', desc: '切り替え。まとう間、まわりの敵が腐り、自分の体力も減り続ける。脱ぐと、溜まった腐りが一度に弾ける。', cost: 0, cd: 1, wind: 0.05, end: 0.26, pose: 'cast2', tags: ['self', 'area', 'patch'], type: 'taint', mult: 0.7,
    cast(c) { const { g, P } = c; g.works.eat = 1.4; g.fx({ k: 'shroudon', art: 'shroud', x: c.x, y: c.y, r: 60 }); g.toggle('shroud', { r: 82 * P.area, hit: hitOf(c, 0.7, { rot: 0.15, poise: 3, push: 0, stop: 0 }), hp: P.f.has('painless') ? 0 : 0.02 }); } }),
];

function riposteBlow(c: Cast): void {
  const { g, P } = c, h = c.first ? g.hero : c;
  strike(g, circle(h.x, h.y, 66 * P.area), hitOf(c, 4.8, { push: 200, poise: 80, stop: 5 }));
  g.fx({ k: 'whirl', art: 'riposteBlow', x: h.x, y: h.y, a: c.dir, r: 66 * P.area, type: P.type });
  if (P.f.has('three')) for (let i = 0; i < 3; i++) leave(c, h.x + Math.cos(c.dir + i * 2.094) * 52, h.y + Math.sin(c.dir + i * 2.094) * 52, 40); else leave(c, h.x, h.y, 44);
}
function recall(c: Cast): void {
  const { g } = c;
  for (const s of g.stuck.splice(0)) {
    g.fx({ k: 'pullout', art: 'recall', x: s.x, y: s.y });
    const a = Math.atan2(c.y - s.y, c.x - s.x), d = hypot(c.x - s.x, c.y - s.y);
    g.shoot({ team: 'hero', x: s.x, y: s.y, z: 12, vx: Math.cos(a) * 760, vy: Math.sin(a) * 760, r: 9, hit: hitOf(c, 2.4, { push: 70, poise: 20, stop: 2 }), life: d / 760 + 0.02, pierce: 99, chain: 0, ret: false, look: 'spear', home: 0, through: true });
  }
}

export const SKILLS: Record<string, Skill> = Object.fromEntries(LIST.map((s) => [s.id, s]));
export const SKILL_IDS: readonly string[] = LIST.map((s) => s.id);
export { stagger };
export function baseParams(s: Skill): Params {
  return { dmg: 1, area: 1, n: 0, speed: 1, dur: 1, cost: s.cost, hp: s.hp ?? 0, cd: s.cd, wind: 1, type: s.type, echo: 0, ring: 0, chain: 0, pierce: 0, ret: false, leave: '', trap: false, burst: 0, pull: 0, push: 1, crit: 0, leech: 0, poise: 1, burn: 0, bleed: 0, rot: 0, slow: 0, mark: 0, root: 0, home: 0, ...s.init, f: new Set() };
}
