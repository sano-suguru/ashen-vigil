import { muster } from './warband';
import { affects, canRepeat, canSet, wornStrike } from './accessories';
// 装備に宿る特別な効果。数値でなく、いつ・どこで・誰に効かせるかが変わる物だけを置く（設計書「ビルド」）。
// 三打目・回避・被弾・撃破など、プレイヤーが起こす出来事に結び付ける。立っているだけで敵が溶ける効果は作らない。
import { imbuedType } from './gear';
import { connect } from './weapon-tech';
import { runOn } from './ground-path';
import type { Game } from './game';
import type { AttackKit, Foe, Hit, Shot, Wound } from './types';
import { armsShot, hastenSkills, type Params, type Skill } from './skills';
import { inFront } from './shield';
import { arc, circle, hitFoe, strike, strikeTargets } from './combat';
import { hypot } from '../core/math';

const on = (g: Pick<Game, 'statFlags'>, id: string): boolean => g.statFlags[`v.${id}`] > 0;
/** 間を空けて起きる効果。使えたら次までの秒を置く。 */
const ready = (g: Game, id: string, wait: number): boolean => { const c = g.hero.cds, k = `v.${id}`; if ((c[k] ?? 0) > 0) return false; c[k] = wait; return true; };
const might = (g: Game, t: Wound, kit = g.kit): number => g.power(t, t === 'fire' ? 'fire' : t === 'taint' ? 'taint' : t === 'holy' ? 'prayer' : kit.family, ['area'], kit);
/** 武器の力の種類（移していなければ空）。 */
export const temperOf = (g: Game): '' | 'fire' | 'holy' | 'taint' => imbuedType(g.gear.weapon);

/** 技の値の書き換え。 */
export function virtueParams(g: Game, P: Params, s: Skill, weapon: boolean): void {
  const t = weapon ? temperOf(g) : '';
  if (t) { P.type = t; if (t === 'fire') { P.burn += 0.25; P.f.add('kindle'); } if (t === 'taint') P.rot += 0.1; }
  if (P.type === 'holy' && on(g, 'hallow')) P.f.add('hallow');
  if (on(g, 'setpiece') && canSet(s)) { P.trap = true; P.dmg *= 1.45; }
  if (on(g, 'miniature') && affects(s, 'miniature')) { P.area *= 0.6; P.dmg *= 1.4; }
  // 設置した後に持ち替えても、放つ矢は仕掛けた時の武器に従う。
  if (armsShot(s.id)) {
    for (const id of ['drill', 'bank', 'fork', 'hound', 'relay', 'return']) if (on(g, id)) P.f.add(id);
    if (s.id === 'volley' && on(g, 'stake')) P.f.add('stake');
  }
  if (on(g, 'fan') && (s.id === 'volley' || s.id === 'sending')) { P.n += 2; P.dmg *= 0.65; }
}
function imbue(g: Game, h: Hit): void {
  const t = temperOf(g);
  if (!t) return;
  h.type = t;
  if (t === 'fire') { h.burn = (h.burn ?? 0) + g.stats.wpn * 0.16; h.kindle = true; }
  if (t === 'taint') h.rot = (h.rot ?? 0) + g.stats.wpn * 0.07;
  if (t === 'holy') h.hallow = true;
}
/** 通常攻撃の一打の中身に足す。 */
export function virtueHit(g: Game, h: Hit, last: boolean): void {
  const w = g.stats.wpn, buffs = g.hero.buffs;
  imbue(g, h);
  if (!last && on(g, 'conduit')) h.spool = { burnt: new Set(), count: 0 };
  if (on(g, 'butcher')) { if (last) h.reap = { spills: [], seen: new Set() }; else h.bleed = (h.bleed ?? 0) + w * 0.16; }
  if (buffs.pile > 0) { h.dmg *= 1.8; h.poise = (h.poise ?? 0) * 2.5 + 30; h.push = (h.push ?? 0) + 120; h.stop = (h.stop ?? 0) + 2; }
}
/** 通常攻撃を振った時。again は同じ一打をもう一度出す。 */
export function virtueSwing(g: Game, last: boolean, dir: number, base: number, reach: number, again: () => void, supply?: Hit['supply']): void {
  const h = g.hero, kit = g.kit, c = Math.cos(dir), n = Math.sin(dir), at = Math.min(60, reach * 0.8);
  if (h.buffs.pile > 0) { h.buffs.pile = 0; g.fx({ k: 'slam', art: 'stake', x: h.x + c * at, y: h.y + n * at, a: dir, r: 34, type: 'blunt' }); }
  if (h.buffs.watch > 0) g.shoot({ team: 'hero', x: h.x + c * 12, y: h.y + n * 12, z: 14, vx: c * 330, vy: n * 330, r: 9, hit: { kit, dmg: might(g, 'holy') * 0.55, type: 'holy', far: true, push: 40, poise: 8 }, life: 0.8, pierce: 0, chain: 0, ret: false, look: 'mote', home: 5 });
  if (!last) return;
  muster(g, dir);
  if (on(g, 'rift')) {
    const seen = new Set<number>(), x0 = h.x, y0 = h.y, d = might(g, 'blunt') * 0.9;
    const reach = runOn(g, x0, y0, dir, 134);
    for (let q = 0; q < 5 && 34 + q * 25 <= reach; q++) g.after(0.05 + q * 0.055, () => {
      const r = 34 + q * 25, x = x0 + c * r, y = y0 + n * r;
      if (runOn(g, x0, y0, dir, r) < r) return;
      strike(g, circle(x, y, 21), { kit, supply, dmg: d, type: 'blunt', ground: true, far: true, push: 90, poise: 26, stop: 3 }, { seen, from: { x: x0, y: y0 }, alongGround: true });
      g.fx({ k: 'thud', art: 'hewn', x, y, a: dir, r: 24, type: 'blunt' });
    });
  }
  if (on(g, 'second')) {
    g.afterHeld(0.2, () => g.fx({ k: 'crowd', art: 'again', x: g.hero.x, y: g.hero.y, a: dir, r: 30 }));
    g.afterHeld(0.3, again);
  }
  if (on(g, 'gale')) {
    // 第三打の狙いをそのまま先へ通す。自分で仕留めた一撃には数えるが、
    // 通常攻撃をもう一度振ったことにして、気力や出血を二重に得ることはない。
    const hit: Hit = { kit: g.kit, supply, dmg: base * 0.5, type: 'cut', push: 70, poise: 10, stop: 2 };
    imbue(g, hit);
    g.shoot({ team: 'hero', x: h.x + c * 20, y: h.y + n * 20, z: 13, vx: c * 400, vy: n * 400, r: 17, hit, life: 0.62, pierce: 5, chain: 0, ret: false, look: 'gale', home: 0 });
  }
  if (on(g, 'knives')) {
    const far = g.foesNear(h.x, h.y, 250).filter((f) => f.state !== 'dead' && !f.hidden && f.state !== 'sleep' && hypot(f.x - h.x, f.y - h.y) > 62 && g.zone.sees(h.x, h.y, f.x, f.y)).sort((a, b) => hypot(a.x - h.x, a.y - h.y) - hypot(b.x - h.x, b.y - h.y)).slice(0, 3);
    const dmg = might(g, 'pierce', kit) * 0.6;
    for (let i = 0; i < 3 && far.length; i++) {
      const f = far[i % far.length], d = Math.atan2(f.y - h.y, f.x - h.x) + (i >= far.length ? 0.12 * i : 0);
      g.after(i * 0.05, () => {
        g.shoot({ team: 'hero', x: h.x, y: h.y, z: 15, vx: Math.cos(d) * 520, vy: Math.sin(d) * 520, r: 6,
          hit: { kit, dmg, type: 'pierce', far: true, push: 30, poise: 10 }, life: 0.55, pierce: 0, chain: 0, ret: false, look: 'knife', home: 0 });
      });
    }
  }
}
export function virtueDodge(g: Game, dir: number, len: number): void {
  const h = g.hero, x0 = h.x, y0 = h.y, w = g.stats.wpn, kit = g.kit;
  if (on(g, 'stubble')) for (let q = 0; q < 3; q++) g.after(0.02 + q * len * 0.36, () => { if (h.dead <= 0) g.patch('fire', h.x, h.y, 20, 2.6, { kit, ground:true, dmg: might(g, 'fire',kit) * 0.22, type: 'fire', far: true, burn: w * 0.14, poise: 2 }, 0.45); });
  if (on(g, 'caltrops')) g.patch('caltrops', x0, y0, 30, 6, { kit, dmg: might(g, 'pierce') * 0.16, type: 'pierce', far: true, slow: 1.1, bleed: w * 0.1, ground: true }, 0.6);
  if (on(g, 'landing')) g.after(len, () => { if (h.dead > 0) return; strike(g, circle(h.x, h.y, 50), { kit, dmg: might(g, 'blunt',kit) * 0.45, type: 'blunt', far: true, push: 90, poise: 42, stop: 3 }, { from: h }); g.fx({ k: 'stomp', art: 'burden', x: h.x, y: h.y, a: dir, r: 50, type: 'blunt' }); });
}
/** 引き付けて回避した時。 */
export function virtueDodged(g: Game): void { if (on(g, 'duel')) { g.buff('duel', 3); g.fx({ k: 'chargeup', art: 'gauntlet', x: g.hero.x, y: g.hero.y, a: g.hero.aim }); } }
/** 決闘人：回避の後の一打を、必ずクリティカルにする。 */
export function duelHit(g: Game, h: Hit, f: Foe): boolean {
  if (h.far || !(g.hero.buffs.duel > 0)) return false;
  g.hero.buffs.duel = 0; h.push = (h.push ?? 0) + 260; g.fx({ k: 'execute', art: 'riposteLine', x: g.hero.x, y: g.hero.y, a: Math.atan2(f.y - g.hero.y, f.x - g.hero.x), r: 46 });
  return true;
}
// 同じ振りで血を弾けさせるほど強くなる。押し合う群れ全員の出血・吸収・崩しが
// 一体ずつに重なると敵の数の二乗で強くなるため、最も深い傷に周囲の分を加えて一撃にする。
function burstBlood(g: Game, pool: NonNullable<Hit['reap']>, kit: AttackKit): void {
  const spills = pool.spills.splice(0).sort((a, b) => b.dmg - a.dmg);
  const wounds = new Map<Foe, { source: typeof spills[number]; more: number }>();
  const stains: typeof spills = [];
  for (const p of spills) {
    const s = circle(p.x, p.y, 44), hit: Hit = { kit, dmg: p.dmg, type: 'cut', far: true, push: 60, poise: 14 };
    for (const f of strikeTargets(g, s, hit, { seen: pool.seen })) {
      const wound = wounds.get(f);
      if (wound) wound.more += p.dmg;
      else wounds.set(f, { source: p, more: 0 });
    }
    g.landHit(s, hit);
    g.breakPots(s);
    if (!stains.some(q => hypot(q.x - p.x, q.y - p.y) < 32)) {
      g.fx({ k: 'gore', art: 'cleaver', x: p.x, y: p.y, r: 42, type: 'cut' });
      stains.push(p);
    }
  }
  for (const [f, { source, more }] of wounds) {
    pool.seen.add(f.id);
    const dmg = source.dmg + Math.min(source.dmg, more / 3);
    hitFoe(g, f, { kit, type: 'cut', dmg, far: true, push: 60, poise: 14 }, source.x, source.y);
  }
}

export function virtueOnHit(g: Game, f: Foe, h: Hit, incoming: number): void {
  const kit = h.kit ?? g.kit;
  wornStrike(g, f, h, incoming);
  if (h.basic && h.step !== 2 && on(kit, 'conduit')) connect(g, f, kit, h.spool);
  const pool = h.reap;
  if (pool && f.bleed > 0) {
    if (!pool.spills.length) g.after(0.05, () => burstBlood(g, pool, kit));
    pool.spills.push({ x: f.x, y: f.y, dmg: f.bleed * 5 });
    f.bleed = f.bleedT = 0; f.bleedKit = undefined;
  }
  if (h.far || f.state !== 'stagger') return;
  if (h.hallow && h.type === 'holy') {
    f.mark = Math.max(f.mark, 3);
    // 体勢を崩した前衛を、後ろの射手との間に残す。連打しても同じ印に弾を何発も受けさせない。
    if (!(f.cds.hallow > 0 || f.cds.spentSeal > 0)) {
      f.cds.hallow = 3;
      g.works.hallow = 1;
    }
  }
  if (on(kit, 'shards') && !(f.cds.shards > 0) && ready(g, 'shards', 0.25)) {
    f.cds.shards = 1.2;
    const a = h.bowshot ?? Math.atan2(f.y - g.hero.y, f.x - g.hero.x);
    const dx = Math.cos(a), dy = Math.sin(a);
    const hit: Hit = { kit, dmg: might(g, 'pierce', kit) * 0.84, type: 'pierce', far: true, push: 65, poise: 14 };
    // 一度に崩れた群れから五片だけ。打ち込んだ方向へ抜く。発生点で重なっていた手前の敵や、
    // 別の破片がすでに貫いた敵に止められると、狙った後列まで届かない。
    const seen = new Set([f.id]);
    for (const q of g.inReach(f.x, f.y, 48)) {
      if ((q.x - f.x) * dx + (q.y - f.y) * dy <= 0) seen.add(q.id);
    }
    for (let i = -2; i <= 2; i++) {
      const b = a + i * 0.26;
      const piece = g.shoot({ team: 'hero', x: f.x, y: f.y, z: 14, vx: Math.cos(b) * 420, vy: Math.sin(b) * 420,
        r: 7, hit: { ...hit }, life: 0.42, pierce: 1, chain: 0, ret: false, look: 'bone', home: 0 });
      piece.seen = seen;
    }
  }
}

/** 射手本人の弾は受けない。壁で止まる時や、すでに倒れた者に紋だけ残っている時も同じ。 */
export function sealed(g: Game, s: Shot): boolean {
  if (s.team !== 'foe' || !g.works.hallow) return false;
  for (const f of g.foesNear(s.x, s.y, s.r + 3)) {
    if (!(f.cds.hallow > 0) || f.id === s.from || f.state === 'dead' || f.hidden || f.hp <= 0 || f.z > s.z + 10) continue;
    f.cds.hallow = 0;
    f.cds.spentSeal = 3;
    g.fx({ k: 'intercede', x: f.x, y: f.y, z: f.z + f.r * 1.62, art: 'intercede' });
    return true;
  }
  return false;
}

export function virtueOnKill(g: Game, f: Foe, h: Hit): void {
  const { x, y } = f, kit = h.kit ?? g.kit, w = kit.stats.wpn;
  if (h.far) return;
  if (on(kit, 'pursuit') && kit.weaponId === g.kit.weaponId) g.buff('pursuit', 2);
  if (on(kit, 'stray') && ready(g, 'stray', 0.3)) {
    const q = g.foesNear(x, y, 240).filter((o) => o !== f && o.state !== 'dead' && !o.hidden && o.state !== 'sleep').sort((a, b) => hypot(a.x - x, a.y - y) - hypot(b.x - x, b.y - y))[0];
    if (q) { const a = Math.atan2(q.y - y, q.x - x) + 0.7; g.fx({ k: 'crowd', art: 'strayed', x, y, r: 20 }); g.shoot({ team: 'hero', x, y, z: 18, vx: Math.cos(a) * 260, vy: Math.sin(a) * 260, r: 9, hit: { kit, dmg: might(g, 'holy', kit) * 0.9, type: 'holy', far: true, push: 50, poise: 14 }, life: 1.4, pierce: 0, chain: 0, ret: false, look: 'wisp', home: 8, through: true }); }
  }
  // 骨の爆ぜが別の爆ぜを呼ぶと、一撃で群れが消える。自分の手で倒した時だけにする。
  if (on(kit, 'ossuary') && !h.far && ready(g, 'ossuary', 0.25)) g.after(0.08, () => { strike(g, circle(x, y, 52), { kit, dmg: might(g, 'blunt', kit) * 0.8, type: 'blunt', far: true, push: 120, poise: 20 }, { los: false }); g.fx({ k: 'burst', art: 'charnel', x, y, r: 48, type: 'blunt' }); });
  if (on(kit, 'pyre') && f.burnT > 0 && ready(g, 'pyre', 0.4)) { g.patch('fire', x, y, 34, 3.5, { kit, dmg: might(g, 'fire', kit) * 0.3, type: 'fire', far: true, burn: w * 0.2, poise: 3 }, 0.45); g.fx({ k: 'blast', art: 'bier', x, y, r: 34, type: 'fire' }); }
  if (on(kit, 'bloom') && f.rotT > 0 && ready(g, 'bloom', 0.5)) { strike(g, circle(x, y, 62), { kit, dmg: might(g, 'taint', kit) * 0.5, type: 'taint', far: true, root: 1.2, rot: w * 0.06 }, { los: false }); g.fx({ k: 'roots', art: 'rootring', x, y, r: 58, type: 'taint' }); }
  if (on(kit, 'tally') && !(g.hero.buffs.tally > 0)) { const n = (g.works.tally = (g.works.tally ?? 0) + 1); if (n >= 6) { g.works.tally = 0; g.buff('tally', 12); g.fx({ k: 'post', art: 'notches', x: g.hero.x, y: g.hero.y, r: 22 }); } }
  if (g.works.bounty === f.id && on(kit, 'bounty')) { hastenSkills(g, Infinity); g.gainSpirit(20); g.works.bounty = 0; g.hero.cds['v.bounty'] = 2.5; g.fx({ k: 'execute', art: 'payout', x: f.x, y: f.y, r: 26 }); }
}
/** 打たれた時。d は受けるダメージ。 */
export function virtueOnHurt(g: Game, d: number, incoming?: number): void {
  const h = g.hero, st = g.stats;
  if (on(g, 'furnace') && d >= st.hp * 0.08 && ready(g, 'furnace', 5)) {
    // 一撃で漏れた裏地の油にも引火する。退いた先や、次の一打の位置に爆心を移さない。
    const { x, y } = h, kit = g.kit, dmg = might(g, 'fire') * 1.4, burn = st.wpn * 0.4;
    g.after(0.06, () => {
      strike(g, circle(x, y, 92), { kit, dmg, type: 'fire', far: true, push: 170, poise: 34, burn });
      g.igniteAt(x, y, 92, false, kit);
      g.fx({ k: 'blast', art: 'furnace', x, y, r: 84, type: 'fire' });
    });
  }
  if (on(g, 'window') && d > 0 && h.hp < st.hp * 0.5 && ready(g, 'window', 20)) g.ward(st.hp * 0.3, 8, 'panes');
  if (on(g, 'spines') && (g.works.spines = (g.works.spines ?? 0) + 1) >= 4) {
    g.works.spines = 0;
    // 四方に三本ずつ。巨体や懐の一体に束で刺さっても一度だけ。残りは後列へ通す。
    const dmg = might(g, 'pierce') * 1.18, seen = new Set<number>();
    for (let i = 0; i < 4; i++) for (const angle of [0, -0.15, 0.15]) {
      const a = h.aim + i * Math.PI / 2 + angle;
      const shot = g.shoot({ team: 'hero', x: h.x, y: h.y, z: 13, vx: Math.cos(a) * 380, vy: Math.sin(a) * 380, r: 6,
        hit: { kit: g.kit, dmg, type: 'pierce', far: true, push: 108, poise: 21 }, life: 0.45, pierce: 2, chain: 0, ret: false, look: 'quill', home: 0 });
      shot.seen = seen;
    }
    g.fx({ k: 'burst', art: 'impale', x: h.x, y: h.y, r: 24, type: 'taint' });
  }
  if (on(g, 'gatewall') && incoming !== undefined && inFront(g, incoming) && ready(g, 'gatewall', 4)) {
    strike(g, arc(h.x, h.y, incoming, 74, 1.9), { dmg: might(g, 'blunt') * 0.8, type: 'blunt', far: true, push: 300, poise: 60, stop: 4 }, { from: h });
    g.fx({ k: 'cone', art: 'portcullis', x: h.x, y: h.y, a: incoming, r: 66, type: 'blunt' });
  }
}
const pawnCost = (g: Game, cost: number) => Math.max(0, cost - g.hero.spirit) * 0.6 * g.stats.hp / g.stats.spirit;
/** 気力が足りなくても技を出せるか。連打しても、契約の支払いで四割を切らない。 */
export const canPawn = (g: Game, cost: number): boolean => g.buffed('tally') ||
  (on(g, 'pawned') && g.hero.hp > pawnCost(g, cost) + g.stats.hp * 0.4);

export function skillGift(g: Game, s: Skill, cost: number) {
  const h = g.hero, free = g.buffed('tally');
  const pawn = !free && cost > h.spirit && canPawn(g, cost) ? pawnCost(g, cost) : 0;
  const twice = on(g, 'sentry') && canRepeat(s) && (g.works.still ?? 0) >= 1 && !(h.cds['v.sentry'] > 0);
  const full = !!g.flag('fullspirit') && h.spirit >= g.stats.spirit - 0.5;
  const k = (free ? 1.4 : pawn ? 1.2 : 1) * (full ? 1.35 : 1);
  return { k, twice, free, full, pawn, spirit: free ? 0 : pawn ? h.spirit : cost };
}

export function virtueSkill(g: Game, s: Skill, cost: number) {
  const h = g.hero, out = skillGift(g, s, cost);
  if (out.free) h.buffs.tally = 0;
  if (out.pawn) { h.hp -= out.pawn; g.fx({ k: 'bloodpay', x: h.x, y: h.y, n: out.pawn }); }
  if (on(g, 'belfry') && h.spirit >= g.stats.spirit - 0.5 && ready(g, 'belfry', 3)) {
    // 音は歩いた先から広がる。鐘を鳴らした装備と威力は手を離れた時点で決まる。
    const kit = g.kit, dmg = might(g, 'holy', kit) * 0.6;
    g.after(0.12, () => {
      strike(g, circle(h.x, h.y, 96), { kit, dmg, type: 'holy', far: true, push: 60, poise: 60, stop: 3 }, { from: h });
      g.fx({ k: 'bell', art: 'belfry', x: h.x, y: h.y, r: 96, type: 'holy' });
      g.fx({ k: 'ring', art: 'jackdaws', x: h.x, y: h.y, r: 90 });
    });
  }
  if (out.twice) { h.cds['v.sentry'] = 5; g.works.still = 0; }
  if (on(g, 'piledriver')) g.buff('pile', 4);
  return out;
}
export function virtueFlask(g: Game): void {
  const h = g.hero;
  if (on(g, 'quack')) {
    strike(g, circle(h.x, h.y, 80), { dmg: g.stats.wpn * 0.3, type: 'blunt', far: true, push: 260, poise: 30 }, { from: h });
    g.patch('smoke', h.x, h.y, 72, 5, { dmg: 0, type: 'fire', slow: 1.2, far: true, screen: true }, 0.5);
    g.fx({ k: 'smokeout', art: 'tonic', x: h.x, y: h.y, r: 78 });
  }
  if (on(g, 'nightwatch')) { g.buff('watch', 8); g.fx({ k: 'post', art: 'lantern', x: h.x, y: h.y, r: 24 }); }
}
// 角灯がつく間だけ、装備込みの自然回復を三倍にする。抜け出した後に気力がまとめて入らないようにする。
export function backToWall(g: Game, dt: number): boolean {
  const w = g.works, { x, y } = g.hero;
  if (on(g, 'rearguard')) {
    let n = 0;
    for (const f of g.foesNear(x, y, 105)) {
      if (f.state === 'dead' || f.state === 'sleep' || f.hidden || !g.zone.sees(x, y, f.x, f.y)) continue;
      if (++n < 4) continue;
      if (!w.lamp) g.fx({ k: 'crowd', art: 'lamps', x, y, r: 24 });
      w.lamp = (w.lamp ?? 0) + dt;
      return true;
    }
  }
  if (w.lamp) w.lamp = 0;
  return false;
}

/** 毎更新。立ち止まりと賞金首を見る。 */
export function virtueTick(g: Game, dt: number): void {
  const h = g.hero, w = g.works;
  if (on(g, 'sentry')) {
    const was = w.still ?? 0; w.still = h.moving || h.act?.kind === 'dodge' ? 0 : was + dt;
    if (was < 1 && w.still >= 1 && !((h.cds['v.sentry'] ?? 0) > 0)) g.fx({ k: 'chargeup', art: 'footing', x: h.x, y: h.y, r: 24 });
  }
  if ((w.look = (w.look ?? 0) - dt) > 0) return;
  w.look = 0.4;
  if (on(g, 'bounty')) {
    const cur = g.foes.find((f) => f.id === w.bounty && f.state !== 'dead');
    if (cur && hypot(cur.x - h.x, cur.y - h.y) < 420) { cur.mark = Math.max(cur.mark, 0.6); return; }
    w.bounty = 0; if ((h.cds['v.bounty'] ?? 0) > 0) return;
    let best: Foe | null = null, bs = -1;
    for (const f of g.foesNear(h.x, h.y, 320)) { if (f.state === 'dead' || f.state === 'sleep' || f.hidden || f.rank === 3 || !g.zone.sees(h.x, h.y, f.x, f.y)) continue; const s = f.rank * 1000 + f.max * 0.5 + hypot(f.x - h.x, f.y - h.y); if (s > bs) { bs = s; best = f; } }
    if (best) { w.bounty = best.id; best.mark = Math.max(best.mark, 0.6); g.fx({ k: 'chargeup', art: 'posted', x: best.x, y: best.y, z: 48 }); }
  }
}
