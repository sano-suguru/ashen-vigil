// 通常攻撃の命中。構えと間合いは handling、当てた時に働く細工は weapon-tech で決める。
import { basicType } from './gear';
import { spearStroke } from './spear';
import { maceStroke } from './mace';
import type { Game } from './game';
import type { Foe, Hit } from './types';
import { HEW_TIME } from './handling';
import { WEAPONS, type Swing } from './weapons';
import { arc, circle, line, strike } from './combat';
import { temperOf, virtueHit, virtueSwing } from './virtues';
import { readyBlow, aftermath, movable } from './weapon-tech';
import { swingDoor } from './hinge';
import { turnMill } from './mill';
import { fireWeapon, STAKE_POISE } from './ballistics';
import { hypot } from '../core/math';

// 正面の刃と後ろの盾が同じ一体に重なっても、一振りで二体分の傷を入れない。
function takeBack(g: Game, s: Swing, hit: Hit, i: number, dir: number, reach: number, front: Foe[]) {
  const h = g.hero, a = h.act, weapon = g.gear.weapon;
  const shears = i === 1 && hit.basic && g.flag('v.scissor');
  const hew = hit.basic && g.flag('v.hew') && front.filter(f => f.immune <= 0).length >= 2;
  if (!shears && !hew && s.pose !== 'bit') return;
  const seen = new Set(front.map(f => f.id)), back = dir + Math.PI;
  if (shears) {
    const blade = s.pose === 'press', type = blade ? 'cut' : 'blunt';
    const caught = strike(g, arc(h.x, h.y, back, 43, 2.6),
      { kit: hit.kit, supply: hit.supply, type, dmg: hit.dmg * 0.8, push: blade ? 98 : 220, poise: blade ? 15 : 35, far: true }, { seen });
    g.fx({ k: 'swing', art: blade ? 'backEdge' : 'backShield', x: h.x, y: h.y, a: back, r: 43, type: 'sword', n: i });
    if (caught.length) h.stop = Math.max(h.stop, 2);
    return;
  }

  // 両刃斧の返しがある時は弧を広げる。別の振りを重ねて同じ相手に二度は当てない。
  const bit = s.pose === 'bit', wheel = s.pose === 'wheel';
  const r = hew ? (bit || wheel ? 78 : 65) : reach * 0.87;
  const returning: Hit = bit ? { ...hit, dmg: hit.dmg * 0.73 } :
    { kit: hit.kit, supply: hit.supply, type: 'cut', dmg: hit.dmg * 0.65, push: 150, poise: 20, far: true };
  const returnCut = () => {
    if (h.dead > 0 || weapon !== g.gear.weapon) return;
    const caught = strike(g, arc(h.x, h.y, back, r, hew ? 3.6 : 1.66), returning, { seen });
    const art = !hew ? 'backbit' : i === 1 || wheel ? 'fellRight' : 'fellLeft';
    g.fx({ k: 'swing', art, x: h.x, y: h.y, text: hit.far ? 'ghost' : temperOf(g), a: back, r, n: i, type: 'great' });
    if (caught.length && !hit.far) h.stop = Math.max(h.stop, 2);
  };
  if (hit.far) { g.afterHeld(0.12, returnCut); return; }
  if (a?.kind !== 'attack') return;
  // 回避・武器交換・よろめきで振りを断てる。速度を上げても命中と刃の位置が離れない。
  if (!bit && !wheel) a.felling = true;
  a.tick = (_, t) => {
    if (t - a.hitAt + 1e-6 < (bit || wheel ? 0.12 : HEW_TIME)) return;
    delete a.tick;
    returnCut();
  };
}

// 三叉の穂は手前には引かず、左右から次の一突きの幅に集める。大物は動かない。
function align(g: Game, foes: Foe[], a: number) {
  const h = g.hero;
  const u = -Math.sin(a), v = Math.cos(a);
  for (const f of foes) if (movable(f) && f.hp > 0 && f.immune <= 0) {
    const side = (f.x - h.x) * u + (f.y - h.y) * v;
    const speed = Math.max(-196, Math.min(196, side * 8)) * (f.rank ? 0.6 : 1);
    f.vx -= u * speed; f.vy -= v * speed;
  }
}

/** shade は、少し遅れて同じ所をなぞる影の一打（virtues.ts「二度死んだ兵」）。向きを覚えておき、ほかの効果は起こさない。 */
export function swing(g: Game, s: Swing, i: number, shade?: { dir: number; kit: Game['kit']; supply?: Hit['supply'] }): void {
  const weapon = g.gear.weapon, kit = shade?.kit ?? g.kit, flags = kit.statFlags;
  const h = g.hero, fam = kit.family, w = WEAPONS[fam], last = i === 2, dir = shade?.dir ?? h.act?.dir ?? h.aim, st = kit.stats;
  let reach = s.reach * (1 + st.area / 300);
  const near = s.shape !== 'shot';
  const type = basicType(weapon);
  // 大矢や曲射は本数の代わりに威力を得る。長弓で一本に束ねた分を二度足さない。
  const replace = fam === 'bow' && last && (g.flag('v.stake') || g.flag('v.plunge'));
  const base = g.power(type, fam, near ? ['melee'] : ['shot'], kit) * (replace ? w.swings[i].mult : s.mult);
  const crit = h.buffs.dodgecrit > 0 ? 0.25 : 0, anchor = flags.anchor > 0;
  const hit: Hit = { kit, dmg: shade === undefined ? base : base * 0.6, type, push: anchor ? -120 : s.push, poise: s.poise, stop: s.stop, basic: true, step: i, crit, ...(last && flags.finisherbleed ? { bleed: st.wpn * 0.5 } : {}) };
  // 手甲の補正より先に大矢の重みを決める。射出時に補正を上書きしない。
  if (fam === 'bow' && g.flag('v.stake')) hit.poise = STAKE_POISE;
  if (g.zone === g.homeZone) hit.supply = shade ? shade.supply : h.act?.supply ?? { spent: false };
  if (shade === undefined) virtueHit(g, hit, last); else { hit.far = true; delete hit.basic; }
  if (shade === undefined) reach = readyBlow(g, i, dir, reach, hit);
  let front: Foe[] = [], dx = h.x, dy = h.y;
  const a = dir + (s.bias ?? 0);
  if (s.pose === 'pick' || s.pose === 'longdraw') hit.bypass = true;
  if (s.pose === 'lift') hit.drive = dir;
  if (s.shape === 'arc') {
    front = strike(g, arc(h.x, h.y, a, reach, s.w), hit);
  } else if (s.shape === 'line') {
    front = strike(g, line(h.x, h.y, a, reach, s.w), hit, { max: s.pose === 'pick' ? 1 : undefined });
    if (s.pose === 'prongs' && shade === undefined) align(g, front, a);
  } else if (s.shape === 'circle') {
    const distance = hypot(g.lastIntent.ax - h.x, g.lastIntent.ay - h.y);
    const point = s.pose === 'beacon'
      ? g.aimPoint(h.x + Math.cos(a) * distance, h.y + Math.sin(a) * distance, s.w)
      : { x: h.x + Math.cos(a) * s.w, y: h.y + Math.sin(a) * s.w };
    dx = point.x; dy = point.y;
    if (s.pose === 'starfall' || s.pose === 'beacon') hit.scatter = point;
    front = strike(g, circle(dx, dy, reach), hit, { from: h });
  } else {
    if (shade === undefined && weapon?.unique === 'winter') g.relics.keeps.sting(g, hit);
    fireWeapon(g, i, dir, hit, s.reach, s.n ?? 1, s.w, s.pose);
  }
  if (front.length && shade === undefined) h.stop = Math.max(h.stop, Math.min(4, s.stop)); // 自分も一瞬止まり、当たった重さが手に返る
  g.fx({ k: 'swing', x: dx, y: dy, a, r: reach, n: i, type: fam, art: hit.basic && last && g.flag('v.spit') ? 'spit' : s.pose, text: shade === undefined ? temperOf(g) : 'ghost' });
  if (fam === 'sword' || fam === 'great') takeBack(g, s, hit, i, dir, reach, front);
  if (shade !== undefined) return;
  if (g.relics.walls.length && g.flag('latch')) swingDoor(g, dir);
  if (fam === 'mace') maceStroke(g, s, i, dir, base, reach, front, hit.supply);
  if (fam === 'spear') spearStroke(g, i, dir, base, reach, front, hit.supply);
  aftermath(g, i, dir, base);
  virtueSwing(g, last, dir, base, reach, () => swing(g, s, i, { dir, kit, supply: hit.supply }), hit.supply);
  if (last && g.flag('houndstrike')) g.relics.keeps.send(g, dir, base);
  if (last && weapon?.unique === 'winter') g.relics.keeps.hive(g, dir);
  if (weapon?.unique === 'pestle') turnMill(g, last ? circle(dx, dy, reach) : arc(dx, dy, a, reach, s.w), dir, last, base);
  if (last && anchor) g.relics.keeps.drag(g, dir, base);
}
