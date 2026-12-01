// 騎士（プレイヤー）。設計書 §5。
import type { Game } from './game';
import type { Knight, Undead, Settlement } from './types';
import { clamp, angleDiff, dist } from '../core/math';
import { friendlyPassable } from '../world/nav';
import { chapelStanding } from './settlement';
import { damageUndead, strikeByHero, CART, nearestNode, wormNode, strikeWorm } from './undead';
import { workMul } from './character';
import { gearDef, dropCarried, updateChannel } from './expedition';
import { lowerCorpse, maybeInfect, treatInfection } from './funeral';
import * as Hero from './hero';
import { practice } from './skills';
import { die } from './residents';
import { onHuntHit } from './work';

export interface KnightInput {
  /** ワールド座標での移動方向（長さ 0..1）。 */
  mx: number;
  my: number;
  /** ワールド座標での狙い。 */
  aimX: number;
  aimY: number;
  attack: boolean;
  block: boolean;
  dodge: boolean;
  swap: boolean;
}

export const KNIGHT = {
  speed: 56,
  blockSpeed: 26,
  attackCost: 22,
  dodgeCost: 26,
  attackWind: 0.22,
  attackHit: 0.26,
  attackEnd: 0.64,
  attackRange: 34,
  attackArc: 1.05,
  damage: 30,
  dodgeTime: 0.4,
  dodgeSpeed: 175,
  regen: 24,
  torchLight: 150,
  shieldLight: 58,
};

export function createKnight(x: number, y: number): Knight {
  return {
    x, y, facing: Math.PI / 2, dir: 0, hp: 100, maxHp: 100, stamina: 100, maxStamina: 100,
    offhand: 'shield', action: 'none', actionT: 0, hitDone: false, blocking: false, staminaDelay: 0,
    invulnT: 0, dodgeVx: 0, dodgeVy: 0, moving: false, anim: 0, dead: false, eatCd: 0, healedDay: 0, carrying: {},
    gear: { sword: 0, armor: 0, shield: 0 }, channel: null, downDay: 0, downByDay: false,
    relics: [], equip: { sword: null, armor: null, shield: null },
  };
}

export function lightRadius(k: Knight): number {
  return k.offhand === 'torch' ? KNIGHT.torchLight : KNIGHT.shieldLight;
}

/** 当たり判定付きで動かす。 */
export function moveFriendly(g: Game, o: { x: number; y: number }, dx: number, dy: number): boolean {
  const w = g.world;
  let moved = false;
  // 足元に建物が建って閉じ込められた時は、外へ出られるようにする。
  const trapped = !friendlyPassable(w.nav[w.cellOf(o.x, o.y)]);
  const nx = o.x + dx;
  if (dx !== 0 && (trapped || friendlyPassable(w.nav[w.cellOf(nx, o.y)]))) { o.x = nx; moved = true; }
  const ny = o.y + dy;
  if (dy !== 0 && (trapped || friendlyPassable(w.nav[w.cellOf(o.x, ny)]))) { o.y = ny; moved = true; }
  return moved;
}

export function update(g: Game, dt: number, input: KnightInput | null): void {
  const k = g.knight;
  if (k.dead || k.inside != null) return;
  k.eatCd = Math.max(0, k.eatCd - dt);
  if (k.slowT) k.slowT = Math.max(0, k.slowT - dt);
  k.invulnT = Math.max(0, k.invulnT - dt);
  if (k.staminaDelay > 0) k.staminaDelay -= dt;
  else k.stamina = Math.min(k.maxStamina, k.stamina + KNIGHT.regen * (gearDef(k, 'armor').regen ?? 1) * (gearDef(k, 'shield').regen ?? 1) * (k.blocking ? 0.35 : 1) * dt);

  const inp: KnightInput = input ?? { mx: 0, my: 0, aimX: k.x + Math.cos(k.facing), aimY: k.y + Math.sin(k.facing), attack: false, block: false, dodge: false, swap: false };

  // 手を動かす作業（漁る・祭壇を壊す）。動く・斬る・守る・避ける・傷を負うと止まる。
  if (k.channel) {
    const busy = Math.hypot(inp.mx, inp.my) > 0.01 || inp.attack || inp.dodge || inp.block || inp.swap || k.action !== 'none';
    updateChannel(g, dt, busy);
    if (k.channel) return;
  }

  if (inp.swap && k.action === 'none') {
    k.offhand = k.offhand === 'shield' ? 'torch' : 'shield';
    g.play('torch_swap');
  }

  // 行動の進行。
  if (k.action !== 'none') {
    // 重い剣は振りが遅い（攻撃の時だけ時間をゆっくり進める）。
    k.actionT += k.action === 'attack' ? (dt * Hero.swingSpeed(g)) / (gearDef(k, 'sword').slow ?? 1) : dt;
    if (k.action === 'attack') {
      if (!k.hitDone && k.actionT >= KNIGHT.attackHit) {
        k.hitDone = true;
        swingHit(g);
      }
      if (k.actionT < KNIGHT.attackHit + 0.08 && k.actionT > KNIGHT.attackWind) {
        moveFriendly(g, k, Math.cos(k.facing) * 50 * dt, Math.sin(k.facing) * 50 * dt);
      }
      if (k.actionT >= KNIGHT.attackEnd) k.action = 'none';
    } else if (k.action === 'dodge') {
      const f = 1 - k.actionT / KNIGHT.dodgeTime;
      moveFriendly(g, k, k.dodgeVx * f * dt, k.dodgeVy * f * dt);
      if (k.actionT >= KNIGHT.dodgeTime) k.action = 'none';
    } else if (k.action === 'hurt') {
      if (k.actionT >= 0.28) k.action = 'none';
    } else if (k.action === 'stagger') {
      if (k.actionT >= 0.9) k.action = 'none';
    }
  }

  // 防御。
  k.blocking = inp.block && k.offhand === 'shield' && k.action === 'none' && k.stamina > 0;

  // 向き。
  if (k.action === 'none') {
    const ax = inp.aimX - k.x, ay = inp.aimY - k.y;
    if (ax * ax + ay * ay > 4) k.facing = Math.atan2(ay, ax);
  }

  // 攻撃。
  const canChain = k.action === 'attack' && k.actionT > KNIGHT.attackEnd - 0.12;
  if (inp.attack && (k.action === 'none' || canChain) && k.stamina >= 10) {
    k.action = 'attack';
    k.actionT = 0;
    k.hitDone = false;
    k.stamina -= KNIGHT.attackCost;
    k.staminaDelay = 0.8;
    const ax = inp.aimX - k.x, ay = inp.aimY - k.y;
    if (ax * ax + ay * ay > 4) k.facing = Math.atan2(ay, ax);
    g.play('swing', k.x, k.y);
  }

  // 回避。
  const canDodge = k.action === 'none' || (k.action === 'attack' && k.actionT > KNIGHT.attackHit + 0.05) || k.action === 'hurt';
  if (inp.dodge && canDodge && k.stamina >= 10) {
    let dx = inp.mx, dy = inp.my;
    if (dx * dx + dy * dy < 0.01) { dx = -Math.cos(k.facing); dy = -Math.sin(k.facing); }
    const l = Math.hypot(dx, dy) || 1;
    k.dodgeVx = (dx / l) * KNIGHT.dodgeSpeed;
    k.dodgeVy = (dy / l) * KNIGHT.dodgeSpeed;
    k.action = 'dodge';
    k.actionT = 0;
    k.invulnT = 0.3;
    k.stamina -= KNIGHT.dodgeCost * (gearDef(k, 'shield').dodgeCost ?? 1);
    k.staminaDelay = 0.7;
    g.play('dodge', k.x, k.y);
    g.addFx({ kind: 'dust', x: k.x, y: k.y, z: 0, life: 0.5 });
  }

  // 移動。
  k.moving = false;
  if (k.action === 'none' || (k.action === 'attack' && k.actionT < KNIGHT.attackWind)) {
    const len = Math.hypot(inp.mx, inp.my);
    if (len > 0.01) {
      let sp = (k.blocking ? KNIGHT.blockSpeed : KNIGHT.speed) * g.world.walkMul(k.x, k.y);
      // 溺れ屍の泥で足が重い（設計書 §19）。
      if (k.slowT) sp *= 0.6;
      if (k.action === 'attack') sp *= 0.3;
      const mx = (inp.mx / Math.max(1, len)) * sp * dt, my = (inp.my / Math.max(1, len)) * sp * dt;
      k.moving = moveFriendly(g, k, mx, my);
      if (k.moving) {
        k.anim += dt * 7;
        if (Math.floor(k.anim) % 2 === 0 && Math.floor(k.anim - dt * 7) % 2 !== 0) g.play('step', k.x, k.y, 0.5);
      }
    }
  }
}

function swingHit(g: Game): void {
  const k = g.knight;
  let hitAny = false;
  // 斬って分かれた長虫の後ろ半分を、同じ一振りでまた斬らないように、振った時のアンデッドだけを見る。
  for (const u of [...g.undead]) {
    if (u.hp <= 0 || u.hang || (u.fly ?? 0) > 14) continue; // 吊られている屍・高く舞う鴉は高すぎて斬れない
    // 背骨の長虫は、一番近い節を斬る（設計書 §28）。
    const node = u.segs ? nearestNode(u, k.x + Math.cos(k.facing) * 10, k.y + Math.sin(k.facing) * 10) : 0;
    const at = u.segs ? wormNode(u, node) : u;
    const d = dist(k.x, k.y, at.x, at.y);
    const reach = KNIGHT.attackRange + (u.kind === 'altarlord' ? 10 : 4);
    if (d > reach) continue;
    const a = Math.atan2(at.y - k.y, at.x - k.x);
    if (d > 8 && Math.abs(angleDiff(k.facing, a)) > KNIGHT.attackArc) continue;
    hitAny = true;
    const sw = gearDef(k, 'sword');
    let dmg = KNIGHT.damage * (sw.dmg ?? 1) * Hero.attackMul(g);
    if (u.kind === 'wraith' && k.offhand === 'torch') dmg *= 1.6;
    if (u.kind === 'cart' && k.offhand === 'torch') dmg *= CART.torch; // 死者の荷車は木なので燃える（設計書 §28）
    // 凍え屍は火に弱い（設計書 §19）。
    if (u.variant === 'frost') dmg *= k.offhand === 'torch' ? 1.6 : 0.8;
    if (u.kind === 'wraith') dmg *= sw.wraith ?? 1;
    // 骸骨兵は正面からの攻撃を盾で受ける。
    if ((u.kind === 'skeleton' || u.kind === 'deadknight' || (u.boss && u.maxGuard > 0)) && u.guard > 0 && u.staggerT <= 0) {
      const facingToKnight = Math.atan2(k.y - u.y, k.x - u.x);
      const uf = undeadFacing(u, facingToKnight);
      if (Math.abs(angleDiff(uf, facingToKnight)) < 1.2) {
        u.guard -= dmg * (sw.guardDmg ?? 1);
        u.cooldown = Math.max(u.cooldown, 0.4);
        g.addFx({ kind: 'spark', x: u.x, y: u.y, z: 12, life: 0.25 });
        if (u.guard <= 0) {
          u.guard = 0;
          u.staggerT = 2.4;
          u.winding = false;
          g.play('guard_break', u.x, u.y);
          // 構えが崩れた：割れる音と飛び散る火花、よろめく姿で見せる（文字では書かない）。
          for (let i = 0; i < 3; i++) g.addFx({ kind: 'spark', x: u.x + g.rng.range(-6, 6), y: u.y + g.rng.range(-3, 3), z: g.rng.range(8, 18), life: 0.4 });
        } else g.play('block', u.x, u.y);
        continue;
      }
    }
    strikeByHero(true, k.offhand === 'torch');
    if (u.segs) strikeWorm(g, u, dmg, node);
    else damageUndead(g, u, dmg, Math.cos(a) * 10, Math.sin(a) * 10);
    strikeByHero(false);
    // 溺れ屍は斬られると泥を撒き、騎士の足を少し遅くする。
    if (u.variant === 'drowned') {
      k.slowT = 2.2;
      g.addFx({ kind: 'mud', x: k.x, y: k.y, z: 4, life: 0.8 });
    }
  }
  // 動物も斬れる。
  for (const an of g.animals) {
    if (an.state === 'down') continue;
    const d = dist(k.x, k.y, an.x, an.y);
    if (d > KNIGHT.attackRange) continue;
    const a = Math.atan2(an.y - k.y, an.x - k.x);
    if (d > 8 && Math.abs(angleDiff(k.facing, a)) > KNIGHT.attackArc) continue;
    an.hp -= KNIGHT.damage * (gearDef(k, 'sword').dmg ?? 1) * Hero.attackMul(g);
    onHuntHit(g);
    hitAny = true;
    g.addFx({ kind: 'blood', x: an.x, y: an.y, z: 6, life: 0.6 });
    if (an.hp <= 0) {
      an.state = 'down';
      an.t = 0;
    } else {
      an.state = 'run';
      an.t = 3;
    }
  }
  g.addFx({ kind: 'slash', x: k.x, y: k.y, z: 10, life: 0.18, angle: k.facing });
  if (hitAny) {
    g.shake = Math.max(g.shake, 0.15);
    // 戦うほど「戦う」の技が育つ（§26 E）。
    const r = Hero.heroOf(g);
    if (r) practice(g, r, 'fight', 1.2);
  }
}

/** アンデッドの向いている角度（攻撃対象の方を向いているとみなす）。 */
function undeadFacing(u: Undead, fallback: number): number {
  return u.targetKind !== 'none' ? fallback : [Math.PI / 2, Math.PI, 0, -Math.PI / 2][u.dir];
}

/** 騎士が攻撃を受ける。fromX/Y は攻撃者の位置。blockMul は盾で受けた時のスタミナの減りの倍率（重い一撃ほど大きい）。 */
export function hurtKnight(g: Game, dmg: number, fromX: number, fromY: number, blockMul = 1, by = 'zombie', unblockable = false): void {
  const k = g.knight;
  // 時が流れている間、主人公は死なない（§26 D）。
  if (k.dead || k.inside != null || k.invulnT > 0 || g.fallen || g.flowing) return;
  lastBy = by;
  dmg *= gearDef(k, 'armor').take ?? 1;
  const a = Math.atan2(fromY - k.y, fromX - k.x);
  if (k.blocking && !unblockable && Math.abs(angleDiff(k.facing, a)) < 1.25) { // 背骨の長虫は低く、盾の下から来る
    k.stamina -= dmg * 1.4 * blockMul * (gearDef(k, 'shield').block ?? 1);
    k.staminaDelay = 0.6;
    g.play('block', k.x, k.y);
    g.addFx({ kind: 'spark', x: k.x + Math.cos(a) * 8, y: k.y + Math.sin(a) * 8, z: 12, life: 0.25 });
    if (k.stamina <= 0) {
      k.stamina = 0;
      k.blocking = false;
      k.action = 'stagger';
      k.actionT = 0;
      g.play('guard_break', k.x, k.y);
      applyDamage(g, dmg * 0.5);
    } else applyDamage(g, dmg * 0.08);
    return;
  }
  applyDamage(g, dmg);
  // 騎士でない者は、屍者に噛まれると住民と同じく感染することがある（§26 F）。
  if (!k.dead && !Hero.sworn(g) && (by === 'zombie' || by === 'bloated' || by === 'hanged' || by === 'dog')) {
    const r = Hero.heroOf(g);
    if (r) maybeInfect(g, r);
  }
  if (k.action !== 'dodge' && !k.dead) {
    k.action = 'hurt';
    k.actionT = 0;
  }
  moveFriendly(g, k, -Math.cos(a) * 6, -Math.sin(a) * 6);
}

function applyDamage(g: Game, dmg: number): void {
  const k = g.knight;
  k.hp = Math.max(0, k.hp - dmg);
  g.shake = Math.max(g.shake, 0.3);
  if (dmg >= 1) {
    g.play('hurt', k.x, k.y);
    g.addFx({ kind: 'blood', x: k.x, y: k.y, z: 10, life: 0.5 });
  }
  if (k.hp <= 0) knightDown(g);
}

let lastBy = 'zombie';
const DEATH_BY: Record<string, string> = {
  zombie: '屍者に襲われた', skeleton: '骸骨兵に斬られた', wraith: '死霊に命を啜られた', altarlord: '祭壇の主に打ち倒された', deadknight: '屍騎士に斬られた', crow: '屍喰い鴉につつかれた', worm: '背骨の長虫に噛まれた',
};

function knightDown(g: Game): void {
  const k = g.knight;
  // 騎士でない主人公は、その場で死ぬ（§26 F）。一生はここで完成する。
  if (!Hero.sworn(g)) {
    const r = Hero.heroOf(g);
    if (r) { die(g, r, DEATH_BY[lastBy] ?? '倒れた'); return; }
  }
  k.dead = true;
  k.action = 'down';
  k.actionT = 0;
  k.blocking = false;
  k.channel = null;
  k.downDay = g.clock.day;
  k.downByDay = !g.night;
  dropCarried(g);
  if (k.corpse != null) lowerCorpse(g);
  g.play('knight_down', k.x, k.y);
  if (!chapelStanding(g, g.home)) {
    g.endByChapel();
    return;
  }
  g.banner = k.downByDay
    ? { text: '騎士は倒れた', sub: '夕刻、鐘が騎士を呼び戻すまで、村は自らを守らねばならない。', t: 0 }
    : { text: '騎士は倒れた', sub: '夜明けまで、村は自らを守らねばならない。', t: 0 };
  g.addLog('騎士が倒れた。', 'death', true);
}

/** 夕刻。昼に倒れていれば聖堂で目覚める。 */
export function onDusk(g: Game): void {
  const k = g.knight;
  if (!k.dead || !k.downByDay || g.lifeOver || !Hero.sworn(g)) return;
  const chapel = g.chapel;
  if (!chapel || !chapelStanding(g, g.home)) return;
  wake(g, chapel, '夕刻の鐘が、騎士を呼び戻した。');
}

/** 夜明け。倒れていれば聖堂で目覚める。 */
export function onDawn(g: Game): void {
  const k = g.knight;
  if (!k.dead || g.lifeOver || !Hero.sworn(g)) return;
  const chapel = g.chapel;
  if (g.home.fallen) { g.endByChapel(); return; }
  if (!chapel || !chapelStanding(g, g.home)) {
    g.addLog('聖堂は崩れたまま。騎士はまだ目覚めない。', 'bad');
    return;
  }
  wake(g, chapel, '鐘の音が、騎士を呼び戻した。');
}

function wake(g: Game, chapel: { doorX: number; doorY: number }, sub: string): void {
  const k = g.knight;
  k.dead = false;
  k.action = 'none';
  k.hp = Math.round(k.maxHp * 0.5);
  k.stamina = k.maxStamina;
  k.x = chapel.doorX;
  k.y = chapel.doorY + 6;
  k.facing = Math.PI / 2;
  g.addLog('騎士は聖堂で目覚めた。', 'info');
  g.banner = { text: '目覚め', sub, t: 0 };
}

/** 食料を食べる（運んでいる食料があればそれを、なければ集落の蓄えから）。 */
export function eat(g: Game, s: Settlement | null): string {
  const k = g.knight;
  if (k.hp >= k.maxHp) return '傷はない。';
  if (k.eatCd > 0) return 'まだ腹に入らない。';
  if ((k.carrying.food ?? 0) >= 1) k.carrying.food! -= 1;
  else if (s && s.stock.food >= 1) s.stock.food -= 1;
  else return '食料がない。';
  k.hp = Math.min(k.maxHp, k.hp + 8);
  k.eatCd = 25;
  g.play('eat', k.x, k.y);
  return '干し肉と黒パンを口にした。（体力 +8・食料 -1）';
}

/** 司祭の治療。1日に1度。蓄えに薬草があればよく治る（設計書 §17）。 */
export function priestHeal(g: Game, s?: Settlement): string {
  const k = g.knight;
  if (g.night) return '「夜は祈りの刻。朝になったら来なされ。」';
  if (k.healedDay === g.clock.day) return '「今日はもう、これ以上はできぬ。休みなされ。」';
  // 騎士でない者の感染も、ここで診てもらう（薬草があれば治る）。
  const hr = Hero.heroOf(g);
  if (hr && hr.infectedDay != null && s) {
    const res = treatInfection(g, s, hr, null);
    if (res === 'cured') return '司祭が薬草を煎じ、黒ずんだ傷に当てた。感染が引いていく。（薬草 -1）';
    if (res === 'delayed') return '「薬草がない……祈りで一日だけ遅らせた。沼で薬草を摘んでくるのだ。」';
  }
  if (k.hp >= k.maxHp) return '「あなたに癒すべき傷はない。」';
  k.healedDay = g.clock.day;
  const herb = !!s && s.stock.herb >= 1;
  const amt = Math.round(60 * (s ? workMul(g, s, 'heal') : 1));
  if (herb) s!.stock.herb -= 1;
  k.hp = Math.min(k.maxHp, k.hp + amt);
  g.play('heal', k.x, k.y);
  g.addFx({ kind: 'heal', x: k.x, y: k.y, z: 10, life: 1.2 });
  return herb ? `司祭が薬草を煎じ、傷に当てて祈りを唱えた。（体力 +${amt}・薬草 -1）` : `司祭が傷に手を当て、祈りを唱えた。（体力 +${amt}）`;
}

/** 解けた川・増した浅瀬の上にいたら、近くの岸へ寄せる（設計書 §19）。 */
export function unstick(g: Game): void {
  const k = g.knight;
  const w = g.world;
  if (friendlyPassable(w.nav[w.cellOf(k.x, k.y)]) && w.baseNav[w.cellOf(k.x, k.y)] === 0) return;
  for (let r = 8; r < 200; r += 8)
    for (let a = 0; a < Math.PI * 2; a += Math.PI / 8) {
      const x = k.x + Math.cos(a) * r, y = k.y + Math.sin(a) * r;
      if (w.baseNav[w.cellOf(x, y)] === 0) { k.x = x; k.y = y; return; }
    }
}

export function clampToWorld(k: Knight, w: number, h: number): void {
  k.x = clamp(k.x, 12, w - 12);
  k.y = clamp(k.y, 12, h - 12);
}
