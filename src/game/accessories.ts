// 防具と装身具。所持品の付け替えで同じ一打を何度も得ないよう、待ち時間は主人公が持つ。
import { incise, soothe } from './ailments';
import type { Game } from './game';
import type { Ally, AttackKit, Foe, Hit } from './types';
import { powerTags, shower, SKILL_IDS, type Skill, type Params } from './skills';
import { bindFeet, circle, line, strike } from './combat';
import { drawLife } from './draining';
import { freeFraction } from './ground-path';
import { gather, lastLight, mourn } from './warband';
import { hypot } from '../core/math';

const on = (g: Pick<Game, 'statFlags'>, id: string) => !!g.statFlags['v.' + id];
function ready(g: Game, id: string, t: number): boolean {
  const key = 'v.' + id;
  if (g.hero.cds[key] > 0) return false;
  g.hero.cds[key] = t;
  return true;
}

// カウンター・移動・召喚・切り替え・死体や既設の物を消費する技は必ず本人が使う。
const offensive = (s: Skill) => s.mult > 0 && !s.tags.some(t => t === 'guard' || t === 'move' || t === 'ally') &&
  !['shroud', 'warcry', 'tremor', 'corpseburst', 'orbit', 'keg', 'snare', 'aegis', 'smoke', 'hurl'].includes(s.id);
// 同じ構えをもう一度取るだけの防御と、二度目の移動で崖際へ飛ぶ技は足場を消費しない。
export const canRepeat = (s: Skill) => !s.tags.includes('guard') && !s.tags.includes('move') && s.id !== 'shroud';
// 地面・持続・召喚の間接攻撃は引き寄せや吸血の対象にならない。
const direct = (s: Skill) => !s.tags.includes('ally') && !['tremor', 'snare', 'orbit', 'knell', 'oil', 'firewalk', 'smoke', 'mire', 'shroud'].includes(s.id);
export const canSet = (s: Skill) => offensive(s) && !['flurry', 'firewalk', 'shadow', 'oil', 'torch', 'whirl'].includes(s.id);
export const canSurround = (s: Skill) => offensive(s) && s.tags.includes('dir') && !['bones', 'rope', 'flurry'].includes(s.id);

export function bloodCost(g: Game, s: Skill, P: Params): number {
  return on(g, 'martyr') && !(g.hero.cds['v.martyr'] > 0) && !g.buffed('tally') && offensive(s) && P.cost > 0 && g.hero.hp >= g.stats.hp * 0.7
    ? Math.min(0.1, 0.018 + P.cost * 0.002) : 0;
}

const echoReady = (g: Game, index: number) => on(g, 'echo') && g.buffed('echo') && g.works.echoIndex !== index && !(g.hero.cds['v.echo'] > 0);

/** 次の一手の見積もり。技の帳面から読んでも、印や待ち時間には触れない。 */
export function castParams(g: Game, s: Skill, base: Params): Params & { power: number } {
  const h = g.hero, P = { ...base, power: g.power(base.type, s.fam, powerTags(s, base)) }, blood = bloodCost(g, s, P);
  if (blood) { P.hp += blood; P.cost = 0; }
  // 練り直す間隔だけを見る。跳躍・反撃・帰りの槍も、集中と同じ部分が広がる。
  if (on(g, 'radius') && !(h.cds['v.radius'] > 0) && affects(s, 'radius')) P.area *= 1.45;
  if (!offensive(s)) return P;
  if (echoReady(g, SKILL_IDS.indexOf(s.id))) P.echo = Math.max(1, P.echo);
  if (on(g, 'cross') && !(h.cds['v.cross'] > 0) && canSurround(s) &&
    g.foesNear(h.x, h.y, 92).filter(f => f.state !== 'dead' && f.state !== 'sleep' && !f.hidden).length >= 3) {
    const spread = s.id === 'volley' || s.id === 'sending', count = spread ? shower(P) : 1;
    P.ring = 3;
    P.dmg *= 0.6 * count / (spread ? shower(P) : 1);
  }
  if (blood || on(g, 'brand')) P.firstHit = { ember: on(g, 'brand'), blood: blood ? g.stats.wpn * 2 + g.stats.hp * blood : 0 };
  return P;
}

export function beginCast(g: Game, s: Skill, base: Params): Params {
  const h = g.hero, w = g.works, P = castParams(g, s, base), index = SKILL_IDS.indexOf(s.id);
  P.kit = g.kit;
  // 日暮れ前に置いた罠や起こした兵が、寄せの最中に初めて当たることがある。
  if (g.zone === g.homeZone) P.supply = { spent: false };
  if (P.f.has('fork')) P.splitSpots = new Set();
  // 代償は支払った時に数える。空振りや、手元から離れた古い罠が次に払う時を決めない。
  if (P.firstHit?.blood) h.cds['v.martyr'] = 8;
  if (offensive(s)) {
    if (P.echo > base.echo) h.cds['v.echo'] = 1.6;
    if (P.ring > base.ring) h.cds['v.cross'] = 2.5;
    w.echoIndex = index; g.buff('echo', 2);
  }
  h.cds['v.radius'] = 3; h.cds['v.load'] = 1;
  // 衣を保つための骸は他の技を使っても温存する。祈りで上書きされる短い護りも要らない。
  if (on(g,'gravewax') && affects(s,'gravewax',g) && !(h.cds['v.gravewax']>0) &&
    h.ward<g.stats.hp*0.17 && g.toggles.shroud?.hp!==0) {
    const b = g.corpses(h.x,h.y,42).find(q=>freeFraction(g,h.x,h.y,q.x-h.x,q.y-h.y,true)===1);
    if (b) {
      g.takeCorpse(b); h.cds['v.gravewax'] = 3;
      g.fx({ k:'votive', art:'wick', x:b.x, y:b.y, a:Math.atan2(h.y-b.y,h.x-b.x), r:hypot(h.x-b.x,h.y-b.y) });
      g.ward(g.stats.hp*0.17,5,'tallow');
    }
  }
  if (on(g, 'bellrope') && s.cd >= 1) {
    w.ringX = h.x; w.ringY = h.y; w.ringIndex = index; w.ringOut = 0;
    h.buffs.bellrope = 4;
    g.fx({ k: 'bell', x: h.x, y: h.y, r: 35 });
  }
  return P;
}

// 体力が上限の時も印は消費する。回復の絵と音は実際に取り戻せた分にだけ返す。
function drawBlood(g: Game, n: number, source: 'stitch' | 'bite'): void {
  const h = g.hero, before = h.hp;
  // 縫合は今受けた一撃を閉じる。敵から吸う分と取り合わない。
  if (source === 'bite') drawLife(g, n);
  else g.heal(n, true);
  if (h.hp>before) g.fx({ k:'heal', x:h.x, y:h.y, n:h.hp-before,
    ...(source==='stitch' ? { art:'suture' } : { text:'leech' }) });
}

// 手前の敵に当てて身をかわす、奥に刺してから列を変える。死んだ相手も刺し跡は動かない。
function returnBlade(g: Game, { x, y }: { x: number; y: number }, paid: number, kit: AttackKit): void {
  const originRadius = 12;
  g.fx({ k: 'clot', text: 'martyr', x, y, r: originRadius });
  g.after(0.38, () => {
    const h = g.hero;
    if (h.dead) return;
    const dx = h.x - x, dy = h.y - y, a = Math.atan2(dy, dx);
    // 罠を残して先へ進むこともある。画面外の壁や閉ざした門の先まで線を延ばさない。
    const limit = Math.min(540, hypot(dx, dy)), ca = Math.cos(a), sa = Math.sin(a);
    let d = 0;
    while (d < limit) {
      const next = Math.min(limit, d + 4);
      if (g.zone.blocksShot(x + next * ca, y + next * sa)) break;
      d = next;
    }
    strike(g, line(x, y, a, d, 13), { kit, type: 'cut', dmg: paid * 1.07, far: true, bleed: paid * 0.18, poise: 15 }, { originRadius });
    g.fx({ k: 'ray', text: 'martyr', x, y, r: d, a, type: 'cut' });
  });
}

// 病を受けていない近い三体へ。柵は飛び越すが、石壁や閉じた扉は越えない。
// 攻撃そのものは増やさない。無人の場所で殴った時は次の機会を失わない。
function spread(g:Game, from:Foe, kit:AttackKit):void {
  const {x,y} = from;
  const score = (q:Foe) => (q.x-x)**2 + (q.y-y)**2;
  const nearby = g.foesNear(x,y,85).filter(q=>q!==from && q.hp>0 && !q.hidden && q.immune<=0 &&
    q.state!=='sleep' && q.state!=='dead' && q.state!=='rise' && q.bleedT<=0 && q.rotT<=0);
  nearby.sort((a,b)=>score(a)-score(b) || a.id-b.id);
  let n=0;
  for (const q of nearby) {
    if (!g.zone.sees(x,y,q.x,q.y)) continue;
    if (from.bleedT>0) { q.bleedT=Math.min(from.bleedT,4); q.bleed=from.bleed*0.65; q.bleedKit=kit; }
    if (from.rotT>0) { q.rotT=Math.min(from.rotT,4); q.rot=from.rot*0.65; q.rotKit=kit; }
    g.fx({ k:'flies', art:'scourge', id:q.id, x,y, a:Math.atan2(q.y-y,q.x-x), r:hypot(q.x-x,q.y-y),
      z:from.z+Math.min(16,from.r), n:q.z+Math.min(16,q.r), type:q.rotT>0?'taint':'cut' });
    if (++n===3) break;
  }
  if (n) g.hero.cds['v.contagion']=0.55;
}

// いま開いている傷と、直前に通常攻撃で塞いだ傷。間に別の敵を打つだけでは糸を継げない。
export function needsNeedle(g: Game): boolean {
  return g.buffed('stitch') && g.works.stitch === g.works.lastStitch;
}

export function wornStrike(g: Game, f: Foe, hit: Hit, incoming: number): void {
  const h = g.hero, w = g.works, kit = hit.kit ?? g.kit, wp = kit.stats.wpn, first = hit.firstHit;
  // 鐘や沼が初めて触れた時も同じ。技を空振りした後、別の技に代金や火を移さない。
  if (first?.ember) {
    first.ember = false;
    w.kindX = f.x; w.kindY = f.y; g.buff('kindled', 3.5);
    g.fx({ k: 'blast', x: f.x, y: f.y, r: 15, type: 'fire' });
  }
  if (first?.blood) {
    const paid = first.blood;
    first.blood = 0;
    returnBlade(g, hit.impact ?? f, paid, kit);
  }
  if (hit.far || hit.quiet) return;
  if (on(kit, 'switch') && hit.basic) {
    // 空中で曲がる矢や、飛んでいる間に射手が移動する一打も、敵の盾と同じ側から測る。
    const facing=Math.cos(incoming - f.heading);
    if (f.cds.incised > 0 && facing < -0.35 && ready(g, 'switch', 0.75)) {
      f.cds.incised = 0;
      incise(f, wp * 0.35, 5, kit);
      g.gainSpirit(16);
      g.fx({ k:'gore', art:'sever', x:f.x, y:f.y, a:incoming, r:26, type:'cut' });
    } else if (facing > 0.35) f.cds.incised = 4;
  }
  if (on(kit, 'stitch') && w.stitch === f.id && g.buffed('stitch') && (hit.skill || !needsNeedle(g))) {
    // 手元で一打を出した時点の鎧で判定する。着替えだけで同じ相手に通常攻撃を繰り返せない。
    if (hit.skill) delete w.lastStitch;
    else w.lastStitch = f.id;
    h.buffs.stitch = 0;
    drawBlood(g, w.clot, 'stitch');
  }
  if (on(kit, 'bite')) {
    if (hit.skill) { f.cds.bite = 4; incise(f, wp * 0.1, 3, kit); }
    if (hit.basic && f.cds.bite > 0 && ready(g, 'bite', 0.75)) {
      f.cds.bite = 0; drawBlood(g, kit.stats.hp * 0.035, 'bite');
    }
  }
  if (on(kit,'contagion') && (f.bleedT>0 || f.rotT>0) && !(h.cds['v.contagion']>0)) spread(g,f,kit);
  if (hit.basic && on(kit, 'brand') && g.buffed('kindled') && hypot(f.x - w.kindX, f.y - w.kindY) <= 60 && g.zone.sees(w.kindX, w.kindY, f.x, f.y)) {
    h.buffs.kindled = 0;
    g.patch('fire', w.kindX, w.kindY, 55, 4, { kit, dmg: wp * 0.38, type: 'fire', burn: wp * 0.25, far: true }, 0.5);
  }
}

export function wornHurt(g: Game, f: Foe | null, dmg: number, push: number): boolean {
  const h = g.hero;
  if (dmg>0 && h.hp>0 && f && f.hp>0 && f.state!=='dead' && on(g,'stitch')) {
    // 後から浅い傷をつけられても深い傷を失わない。小さな被弾で三秒を延ばすこともできない。
    const n=Math.min(dmg*0.48,0.15*g.stats.hp);
    if (!g.buffed('stitch') || n>g.works.clot) {
      g.works.stitch=f.id; g.works.clot=n; g.buff('stitch',3);
    }
  }
  if (dmg > 0 && on(g, 'lining') && ready(g, 'lining', 5)) {
    g.patch('oil', h.x, h.y, 47, 4, { kit: g.kit, type: 'fire', dmg: 0, oil: 4, slow: 0.65 }, 0.35);
    g.buff('spark', 4);
  }
  if (on(g,'anchored') && !h.moving && h.dead<=0 && h.hp>0 && push>0) {
    const stored = g.buffed('anchored') ? g.works.impulse : 0;
    g.works.impulse = Math.min(360,stored+push);
    g.buff('anchored',2);
    if (!stored) g.fx({ k:'weight', x:h.x, y:h.y });
    return true;
  }
  return false;
}

export function dodgeStart(g: Game, dir: number, len: number): { dir: number; rewind: boolean; distance: number } {
  const h = g.hero, { x, y, statuses: st } = h, w = g.works;
  if (on(g, 'slip') && (st.root > 0 || st.slow > 0)) {
    st.root = st.slow = 0;
    strike(g, circle(x,y,58), { kit:g.kit, type:'pierce', dmg:g.stats.wpn*0.4, root:1.2, far:true, ground:true },
      { allow:f => f.state!=='rise' && freeFraction(g,x,y,f.x-x,f.y-y,true)===1 });
    g.fx({ k:'escape', art:'looseEnds', x,y, a:dir, r:58 });
  }
  if (on(g, 'double') && ready(g, 'double', 4)) g.summon('decoy', x, y, 2, { dmg: 0, type: 'taint' }, g.stats.hp * 0.16, 'double');
  if (on(g, 'molt') && (st.burn > 0 || st.rot > 0)) {
    const fire = st.burn>0, rot = st.rot>0, wp = g.stats.wpn;
    // 一つの殻に両方を移す。大きな火の上でも腐敗が消えず、踏み続けても移るのは一度。
    const hit: Hit = { kit:g.kit, dmg:wp*0.43, burn:fire ? wp*0.42 : 0, rot:rot ? wp*0.38 : 0,
      far:true, ground:true, type:fire ? 'fire' : 'taint' };
    g.patches.push({ team:'hero', kind:fire?'fire':'rot', id:g.nextId(), x,y, r:37, every:0.1, life:3, t:0, tick:0.03,
      hit, molt:{dir,seen:new Set()} });
    if (fire) g.igniteAt(x,y,37,true);
    g.fx({ k:'shed', x,y, a:dir });
    soothe(h);
  }
  const distance = hypot(w.rewindX - x, w.rewindY - y);
  if (on(g, 'rewind')) {
    if (g.buffed('rewind') && distance > 8 && distance < 165) {
      h.buffs.rewind = 0;
      return { dir: Math.atan2(w.rewindY - y, w.rewindX - x), rewind: true, distance };
    }
    w.rewindX = x; w.rewindY = y; w.rewindDir = dir; g.buff('rewind', len + 1);
  }
  return { dir, rewind: false, distance: 0 };
}

/** 歩いた向きに肩を入れる。壁を押すだけ、回避、体を押された時の移動では放たない。 */
export function shoulder(g: Game, dx:number, dy:number): void {
  const h = g.hero;
  if (!g.buffed('anchored') || !on(g,'anchored') || h.dead>0 || g.mechState.aboard) return;
  const a = Math.atan2(dy,dx), impulse = g.works.impulse;
  h.buffs.anchored = 0; g.works.impulse = 0;
  h.vx += Math.cos(a)*impulse; h.vy += Math.sin(a)*impulse;
  const r = 24+impulse/8;
  strike(g,line(h.x,h.y,a,r,16), { type:'blunt', far:true, dmg:g.stats.wpn*(0.72+impulse/860),
    push:55+impulse, poise:16+impulse*0.1, drive:a },
    { allow:f => freeFraction(g,h.x,h.y,f.x-h.x,f.y-h.y,true)===1 && (f.x-h.x)*dx+(f.y-h.y)*dy>=0 });
  g.fx({ k:'barge', art:'shoulder', x:h.x, y:h.y, a,r });
}

export function wornTick(g: Game, dt: number): void {
  const h = g.hero, w = g.works;
  if (g.buffed('bellrope') && on(g, 'bellrope')) {
    const d = hypot(h.x - w.ringX, h.y - w.ringY);
    if (d > 42) w.ringOut = 1;
    const id = SKILL_IDS[w.ringIndex];
    if (!(h.cds[id] > 0)) h.buffs.bellrope = 0;
    else if (w.ringOut && d < 32) {
      h.cds[id] *= 0.5; h.buffs.bellrope = 0;
      g.fx({ k: 'bell', x: h.x, y: h.y, r: 35 });
    }
  }
  if (g.wisps.length) gather(g,dt);
  if (on(g, 'watcher') && h.dead <= 0 && !(h.cds['v.watcher'] > 0) && (w.reveal = (w.reveal ?? 0) - dt) <= 0) {
    w.reveal = 0.1;
    notice(g);
  }
}

function notice(g: Game): void {
  const h = g.hero, c = Math.cos(h.heading), s = Math.sin(h.heading);
  let best: Foe | undefined, score = Infinity;
  for (const f of g.foesNear(h.x, h.y, 134)) {
    if (f.boss || f.rank === 3 || f.state === 'dead' || f.state === 'sleep' || f.hp <= 0) continue;
    const dx = h.x - f.x, dy = h.y - f.y, d = hypot(dx, dy);
    if (!f.hidden) {
      // 背後へ回った相手だけ。横切る者、立ち止まって弓を引く者には使わない。
      if (d > 98 || f.state !== 'chase' || !f.moving || f.root > 0 || dx * c + dy * s < d * 0.5) continue;
      if (dx * Math.cos(f.moveDir) + dy * Math.sin(f.moveDir) < d * 0.5) continue;
      if (f.cds.binding > 0 && f.cds.binding <= 1) continue;
    }
    const cost = f.hidden ? d - 200 : d;
    if (cost >= score || !g.zone.sees(h.x, h.y, f.x, f.y)) continue;
    best = f; score = cost;
  }
  if (!best) return;
  const f = best;
  if (f.hidden) { g.stopScript(f); f.immune = 0; f.state = 'chase'; }
  bindFeet(f, f.r >= 18 || f.rank === 2 ? 0.55 : 1.3);
  f.mark = Math.max(f.mark, 3);
  h.cds['v.watcher'] = 4; g.works.reveal = 0;
  f.cds.revealed = 3;
  g.fx({ k: 'noticed', x: f.x, y: f.y, id: f.id });
}

export function fallen(g: Game, a: Ally): void {
  if (a.hp > 0 || a.kind !== 'thrall' && a.kind !== 'shade') return;
  lastLight(g,a);
  if (on(g,'mourner') && g.hero.dead <= 0 && ready(g,'mourner',1.5)) mourn(g,a);
}

/** 技の詳細で表示する対象。通常攻撃だけの細工を技の強化と誤認させない。 */
export function affects(s: Skill, id: string, g?: Game): boolean {
  switch (id) {
    case 'hallow': return s.fam === 'prayer' ? direct(s) && s.type === 'holy' : !['fire', 'taint'].includes(s.fam);
    case 'flame': case 'blight': return !['fire', 'taint', 'prayer'].includes(s.fam);
    case 'fan': return s.id === 'volley' || s.id === 'sending';
    case 'stake': return s.id === 'volley';
    case 'drill': case 'bank': case 'fork': case 'hound': case 'relay': case 'return': return ['volley', 'sending', 'longshot'].includes(s.id);
    case 'echo': case 'brand': return offensive(s);
    case 'martyr': return offensive(s) && s.cost > 0;
    case 'setpiece': return canSet(s);
    case 'cross': return canSurround(s);
    case 'snatch': case 'bite': case 'wallop': case 'contagion': case 'stitch': return direct(s);
    case 'radius': case 'miniature': return !s.tags.includes('ally');
    case 'sentry': return canRepeat(s);
    case 'pawned': return s.cost > 0;
    case 'tally': return true;
    case 'bellrope': return s.cd >= 1;
    case 'gravewax': return s.id !== 'raise' && s.id !== 'corpseburst' && s.id !== 'aegis' && !(s.id === 'shroud' && g?.flag('shroudEats'));
    case 'belfry': case 'piledriver': return true;
    default: return false;
  }
}
