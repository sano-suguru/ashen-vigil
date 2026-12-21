// 主人公の体（プレイヤーが動かす体。騎士でも騎士でなくても）。設計書 §5・§26。
//   名前・家族・年齢・技は乗り移った住民の物（hero.ts）。ここは位置・体力・スタミナ・武具・運ぶ物と、動き・戦い。
import { STAND as STAND_ } from './constants';
import type { Game } from './game';
import * as Eq from './equipment';
import type { Animal, Body, Undead, Settlement, Resident } from './types';
import { clamp, angleDiff, dist as dist_, awayFrom } from '../core/math';
import { friendlyPassable, wallBetween, outward as outward_ } from '../world/nav';
import { damageUndead, strikeByHero, strikeWith, torchBlow, nearestNode, wormNode, strikeWorm, strikeArmor, guardsFrom, dazeFoe, parried, FAMISHED } from './undead';
import { workMul } from './character';
import { gearDef, dropCarried, updateChannel, lordDeathText, lordSiteNear } from './expedition';
import { lowerCorpse, maybeInfect, treatInfection } from './funeral';
import * as Werewolf from './werewolf';
import * as Hero from './hero';
import { practice } from './skills';
import { die } from './residents';
import { onHuntHit } from './work';
import { downAnimal } from './wildlife';
import * as Watch from './watch';
import * as Hedge from './hedge';
import { lightAt as lightAt_ } from './light';
import { strikeFoe, ARROW_STUCK } from './residents';
import * as Residents from './residents';
import * as Jobs from './jobs';
import * as Height from './height';
import * as Downed from './downed';
import { plantsTorch } from './motion';
import { BOW_DRAW, DROP_WIND } from './beat';
import { COMBO, PARRY, PARRIABLE as PARRIABLE_, STAMINA, DODGE, HIT, GUARD_BITE, type ComboStep } from './arms';
export { COMBO, PARRY };

// 重いループ（狙い・着いた矢）で使う物はローカル変数にコピーする（AGENTS.md）。
const dist = dist_, lightAt = lightAt_;
/** 敵の高さに届くか（height.ts）。一振り・一矢ごとに敵の数だけ呼ぶのでローカル変数にコピーする。 */
const hits = Height.hits, W_HERO = Height.W_HERO, W_BOW = Height.W_BOW;

export interface BodyInput {
  /** ワールド座標での移動方向（長さ 0..1）。 */
  mx: number;
  my: number;
  /** ワールド座標での狙い。 */
  aimX: number;
  aimY: number;
  attack: boolean;
  /** 攻撃のボタンを押し続けている（弓を引く。§36・§61）。 */
  draw?: boolean;
  /** 引いている弓を、放たずにやめる（時が止まっていて、ボタンを離したのが見えなかった時など）。 */
  cancelDraw?: boolean;
  block: boolean;
  /** 構えのボタンを、ゲームが止まっている間（当たりの止まり）に押した（押して離していても、押した瞬間として扱う）。 */
  blockTap?: boolean;
  dodge: boolean;
  swap: boolean;
  weapon?: boolean;
}

export const BODY = {
  speed: 56,
  blockSpeed: 26,
  attackCost: STAMINA.attack,
  dodgeCost: DODGE.cost,
  attackWind: 0.22,
  attackHit: 0.26,
  attackEnd: 0.64,
  attackRange: 34,
  attackArc: 1.05,
  /** 槍（見張り生まれの主人公）は突く：幅を狭く（左右 26 度ほど）、少し遠くまで届く（§38）。 */
  spearRange: 44,
  spearArc: 0.45,
  damage: 30,
  dodgeTime: DODGE.time,
  dodgeSpeed: DODGE.speed,
  regen: STAMINA.regen,
  torchLight: 150,
  shieldLight: 58,
};

/** 亡骸を担いでいる間の歩みの速さ（担がない時に対して）。 */
export const CARRY_WALK = 0.7;

/** 振り終えてから次の段へつなげられる秒。 */
const COMBO_GAP = 0.3;
// 敵ごとのループの中で使うので、ローカル変数にコピーする（AGENTS.md）。
const STAND_HOLD = STAND_.hold;
const outward = outward_;
const PARRIABLE = PARRIABLE_;

/** 今の連撃の段。 */
export function comboStep(g: Game): ComboStep {
  const steps = COMBO[Hero.meleeWeapon(g).kind];
  return steps[Math.min(steps.length - 1, g.body.combo ?? 0)];
}

export function createBody(x: number, y: number): Body {
  return {
    x, y, facing: Math.PI / 2, hp: 100, maxHp: 100, stamina: 100, maxStamina: 100,
    offhand: 'shield', action: 'none', actionT: 0, hitDone: false, blocking: false, staminaDelay: 0,
    invulnT: 0, dodgeVx: 0, dodgeVy: 0, moving: false, anim: 0, dead: false, eatCd: 0, healedDay: 0, carrying: {},
    gear: { sword: 0, armor: 0, shield: 0 }, channel: null,
    relics: [], equip: { sword: null, armor: null, shield: null },
  };
}

export function lightRadius(k: Body): number {
  return k.offhand === 'torch' ? BODY.torchLight : BODY.shieldLight;
}

/**
 * 手作業の間は、松明を足元の脇（打つ先と反対の後ろ、左手の側寄り）の地面に立てる。
 * 明かりと、死霊を退ける力はそこから出る。作業をやめると手に戻る。立てていなければ null。
 */
export function plantedTorch(k: Body): { x: number; y: number } | null {
  if (k.dead || k.offhand !== 'torch' || !plantsTorch(k.channel)) return null;
  const c = Math.cos(k.facing), s = Math.sin(k.facing);
  return { x: k.x + s * PLANT_SIDE - c * PLANT_BACK, y: k.y - c * PLANT_SIDE - s * PLANT_BACK };
}
const PLANT_SIDE = 6, PLANT_BACK = 8;

/**
 * 担いでいる亡骸も、松明と同じく道具を握る手作業の間だけ足元（松明と反対の脇）に下ろし、作業をやめると担ぎ直す。
 * 下ろしていなければ null。
 */
export function laidCorpse(k: Body): { x: number; y: number } | null {
  if (k.dead || k.corpse == null || !plantsTorch(k.channel)) return null;
  const c = Math.cos(k.facing), s = Math.sin(k.facing);
  return { x: k.x - s * LAY_SIDE - c * LAY_BACK, y: k.y + c * LAY_SIDE - s * LAY_BACK };
}
const LAY_SIDE = 9, LAY_BACK = 4;

/** 主人公の灯りの出る所（手の松明・盾の時は体、立てた松明はその場所）。 */
export function heroLightAt(k: Body): { x: number; y: number } {
  return plantedTorch(k) ?? k;
}

/** 当たり判定付きで動かす。 */
export function moveFriendly(g: Game, o: { x: number; y: number }, dx: number, dy: number): boolean {
  const w = g.world;
  let moved = false;
  // 水の中では足が重い。
  const sp = w.wadeSpeed(o.x, o.y);
  dx *= sp; dy *= sp;
  // 足元に建物が建って閉じ込められた時は、外へ出られるようにする。
  // 行き先へ向かったままだと増水した川を渡り切ってしまうので、いちばん近い立てるマスへ向きを変える。
  const trapped = !friendlyPassable(w.nav[w.cellOf(o.x, o.y)]);
  if (trapped) { const t = outward(w, o.x, o.y, dx, dy); if (t) [dx, dy] = t; } // 近くに立てるマスがなければ、押した向きへ出る
  const nx = o.x + dx;
  let wet = false; // 水際で止められた（壁ではなく）
  if (dx !== 0 && (trapped || friendlyPassable(w.nav[w.cellOf(nx, o.y)]))) { if (trapped || w.canWade(o.x, o.y, nx, o.y)) { o.x = nx; moved = true; } else wet = true; }
  const ny = o.y + dy;
  if (dy !== 0 && (trapped || friendlyPassable(w.nav[w.cellOf(o.x, ny)]))) { if (trapped || w.canWade(o.x, o.y, o.x, ny)) { o.y = ny; moved = true; } else wet = true; }
  // 水際で止められたら、水際に沿って進む（world.shoreSlide）。
  if (!moved && wet) {
    const s = w.shoreSlide(o.x, o.y, dx, dy);
    if (s && friendlyPassable(w.nav[w.cellOf(s.x, s.y)])) { o.x = s.x; o.y = s.y; moved = true; }
  }
  return moved;
}

export function update(g: Game, dt: number, input: BodyInput | null): void {
  const k = g.body;
  updateShots(g, dt);
  if (g.bowLoose > 0) {
    g.bowLoose += dt;
    if (g.bowLoose >= LOOSE_T) g.bowLoose = 0;
  }
  if (g.bowAim && (Eq.busy(g) || k.grip != null || Watch.heroAloft(g) || !Eq.hasBow(g))) g.bowAim = null;
  // 構えの入力と連撃のつなぎの間・続けて弾けない間は、早く戻る時（倒れた・建物の中・高い所・手作業）も進める（§44）。
  //   戻った最初のフレームに、押していない構えで弾いたり、前の振りの続きの段が出たりしないように。
  const blockNow = !!input?.block, pressed = (blockNow && !k.blockIn) || !!input?.blockTap;
  k.blockIn = blockNow;
  if (k.comboGapT) k.comboGapT = Math.max(0, k.comboGapT - dt);
  // すくむ残りは、倒れ伏した・建物の中にいる間も減る（起こされた後や外へ出た後に、輪もないのにすくまない）。
  if (k.cowT) k.cowT = k.down || k.dead ? 0 : Math.max(0, k.cowT - dt);
  if (k.parryCd) k.parryCd = Math.max(0, k.parryCd - dt);
  // 振りが当たった後の戻りの間は、保持した構えを減らさない（当たりの止まりの間・戻りの間に押した構えは、振り終えた時に弾ける）。
  if (k.parryBuf && !(k.action === 'attack' && k.actionT >= BODY.attackHit)) k.parryBuf = Math.max(0, k.parryBuf - dt);
  // 構えを押した瞬間は少しの間保持し、盾を構えられるようになった時に弾ける間を開く（振っている途中・当たりの止まりの間に押しても弾ける）。
  //   続けて弾けない間に押したものは保持しない（連打で弾けないように）。
  if (pressed && !k.parryCd) k.parryBuf = PARRY.buffer;
  // 倒れた・建物の中・高い所・手作業の間は、溜めた次の段も弾ける間も捨てる（振りを外から打ち切られた時に、戻って勝手に振らない・弾かない）。
  if (k.dead || k.inside != null || k.channel || Watch.heroAloft(g)) { k.comboQ = false; k.comboGapT = 0; k.combo = 0; k.parryT = 0; k.parryBuf = 0; }
  if (k.dead) { Watch.dropHero(g); return; }
  if (k.inside != null) { Watch.dropHero(g); if (k.grip != null) Downed.release(g); return; }
  // 倒れ伏している間は、這う・呼ぶだけ（§45）。
  if (k.down) { k.comboQ = false; k.combo = 0; k.parryT = 0; k.parryBuf = 0; Downed.bodyUpdate(g, dt, input?.mx ?? 0, input?.my ?? 0); return; }
  k.eatCd = Math.max(0, k.eatCd - dt);
  if (k.slowT) k.slowT = Math.max(0, k.slowT - dt);
  k.invulnT = Math.max(0, k.invulnT - dt);
  if (k.staminaDelay > 0) k.staminaDelay -= dt;
  else {
    const shield = Eq.activeOffhand(g) === 'both' ? undefined : gearDef(k, 'shield');
    k.stamina = Math.min(k.maxStamina, k.stamina + BODY.regen * (gearDef(k, 'armor').regen ?? 1) * (shield?.regen ?? 1) * (k.blocking ? STAMINA.guard : 1) * dt);
  }

  const inp: BodyInput = input ?? { mx: 0, my: 0, aimX: k.x + Math.cos(k.facing), aimY: k.y + Math.sin(k.facing), attack: false, block: false, dodge: false, swap: false, cancelDraw: true }; // 手を離さずに休む・時が流れるなら、引いた弓は放たない

  // 鳴り続ける鐘の音の輪の中で、すくんで動けない（構えも回避もできない。設計書 §51）。
  if ((k.cowT ?? 0) > 0) {
    k.blocking = false; k.parryT = 0; k.moving = false;
    if (k.action === 'hurt' || k.action === 'stagger') k.action = 'none'; // すくむ間に受けたのけぞりは、すくみの中で終える（解けた後に残さない）
    return;
  }

  // 飢えの獣に押し倒されている間は、歩けず振れない。回避を押せば、スタミナを大きく使って蹴りとばす（足りなければ押さえられたまま。設計書 §51）。
  if (k.pinned) {
    const by = k.pinned.by;
    if (!g.undead.some((o) => o.id === by && o.deadT <= 0 && o.burnT <= 0)) k.pinned = undefined;
    else {
      k.blocking = false; k.parryT = 0; k.moving = false;
      if (inp.dodge && !k.pinned.kick && k.stamina >= FAMISHED.kick) {
        k.pinned.kick = true;
        k.stamina -= FAMISHED.kick;
        k.staminaDelay = DODGE.delay;
      }
      return;
    }
  }

  // 見張り台・石壁の上（登り降りの途中も）では、歩かず斬らず、弓で射る（§36）。
  if (Watch.heroAloft(g) && perchUpdate(g, dt, inp)) return;

  // 倒れた住民をつかんでいる間は、止まれば傷を縛り、歩けば引きずる。打つ・守る・避ける・持ち替えると放す（§45）。
  if (k.grip != null && Downed.gripUpdate(g, dt, inp.mx, inp.my, inp.attack || inp.block || inp.dodge || inp.swap || !!inp.weapon || k.action !== 'none')) return;

  // 手を動かす作業（漁る・祭壇を壊す）。動く・斬る・守る・避ける・傷を負うと止まる。
  if (k.channel) {
    const busy = Math.hypot(inp.mx, inp.my) > 0.01 || inp.attack || inp.dodge || inp.block || inp.swap || k.action !== 'none';
    updateChannel(g, dt, busy);
    if (k.channel) return;
  }

  // 亡骸を担いだまま戦わない：斬る・盾を構えると、その場に下ろす。戦いは禁じず、拾い直す手間を負わせる。
  if (k.corpse != null && (inp.attack || (inp.block && Eq.activeOffhand(g) === 'shield'))) g.toasts.push(lowerCorpse(g));

  if (inp.weapon) Eq.quickSwap(g);
  const outfit = Hero.heroOf(g)?.outfit;
  const bow = outfit?.worn.sword?.type === 'bow';
  const both = Eq.activeOffhand(g) === 'both';
  if (both) {
    k.parryBuf = k.parryT = 0;
    if (inp.swap) g.toasts.push('両手がふさがっている。片手武器に持ち替えよう。');
  } else if (inp.swap && k.action === 'none' && (!outfit || outfit.worn.shield)) {
    k.offhand = k.offhand === 'shield' ? 'torch' : 'shield';
    g.play('torch_swap');
  }

  // 振りの途中で回避した・打たれた時は、溜めておいた次の段もつなぎの間も捨てる（何も押さずに振り出さないように）。
  if (k.action !== 'attack' && k.action !== 'none') { k.comboQ = false; k.comboGapT = 0; k.combo = 0; }
  if (k.parryT) k.parryT = Math.max(0, k.parryT - dt);
  // 行動の進行。
  if (k.action !== 'none') {
    // 重い剣は振りが遅い（攻撃の時だけ時間をゆっくり進める）。連撃の段ごとに振りの長さが違う（§44）。
    const was = k.actionT;
    k.actionT += k.action === 'attack' ? (dt * Hero.swingSpeed(g)) / ((gearDef(k, 'sword').slow ?? 1) * comboStep(g).t) : dt;
    if (k.action === 'attack') {
      // 風を切る音は、溜めの後に振り出す瞬間に（住民の振りと同じ）。
      if (was < BODY.attackWind && k.actionT >= BODY.attackWind) g.play(Hero.meleeWeapon(g).kind === 'spear' ? 'thrust' : 'swing', k.x, k.y, comboStep(g).heavy ? 1.25 : 1);
      if (!k.hitDone && k.actionT >= BODY.attackHit) {
        k.hitDone = true;
        swingHit(g);
      }
      if (k.actionT < BODY.attackHit + 0.08 && k.actionT > BODY.attackWind) {
        moveFriendly(g, k, Math.cos(k.facing) * 50 * dt, Math.sin(k.facing) * 50 * dt);
      }
      // 振っている間に次を押せば、振り終えた所で次の段へつなぐ。
      if (inp.attack) { k.comboQ = true; k.parryBuf = 0; } // 振っている間に押せば、いつでも次の段を溜める（速い二度押しも落とさない）。後から押した方が勝つ（保持した構えは捨てる）
      if (k.actionT >= BODY.attackEnd) { k.action = 'none'; k.comboGapT = COMBO_GAP; }
    } else if (k.action === 'dodge') {
      const f = 1 - k.actionT / BODY.dodgeTime;
      moveFriendly(g, k, k.dodgeVx * f * dt, k.dodgeVy * f * dt);
      if (k.actionT >= BODY.dodgeTime) k.action = 'none';
    } else if (k.action === 'hurt') {
      if (k.actionT >= 0.28) k.action = 'none';
    } else if (k.action === 'stagger') {
      if (k.actionT >= 0.9) k.action = 'none';
    }
  }

  // 防御。構えた瞬間だけ、受ければ弾ける（パリィ。§44）。構え直しを連打しても続けては弾けない。
  // 弾けるのは構えを押した瞬間（少し早く押した分は保持する）だけ（押したまま振り終えて・打たれて構えが戻った時は弾かない）。
  //   押してすぐ離しても、弾ける間は弾く（構えた瞬間の盾で受ける）。
  const canGuard = !both && k.offhand === 'shield' && k.action === 'none' && k.stamina > 0;
  k.blocking = inp.block && canGuard;
  if (canGuard && k.parryBuf && !k.parryCd) { k.parryT = PARRY.window; k.parryCd = PARRY.cd; k.parryBuf = 0; }
  if (!canGuard) k.parryT = 0;

  // 向き。
  if (k.action === 'none') {
    const ax = inp.aimX - k.x, ay = inp.aimY - k.y;
    if (ax * ax + ay * ay > 4) k.facing = Math.atan2(ay, ax);
  }

  // 攻撃。武器ごとの連撃（§44）：振っている間に押しておくか、振り終えてすぐ押せば次の段。最後の段の後は初めから。
  // 構えを押している・押したのを保持している・弾ける間が開いている時は構えている（松明では構えられないので、連撃も切らない）。
  const guarding = !both && k.offhand === 'shield' && (inp.block || (k.parryBuf ?? 0) > 0 || (k.parryT ?? 0) > 0);
  if (guarding || inp.dodge) { k.comboQ = false; if (guarding) k.comboGapT = 0; } // 構えている間・回避を押した時は、溜めた次の段を出さない（盾を下ろして振らない・回避を呑まない）。構えたら連撃は切れる
  const queued = k.action === 'none' && k.comboQ;
  if (bow) updateBow(g, dt, inp, outfit);
  else if ((inp.attack || queued) && !inp.dodge && k.action === 'none' && k.stamina >= STAMINA.min) {
    const wk = Hero.meleeWeapon(g).kind, steps = COMBO[wk];
    // 持ち替えた時は、新しい武器の一段目から（前の武器の段の続きにしない）。
    const next = (k.comboQ || (k.comboGapT ?? 0) > 0) && k.comboW === wk ? (k.combo ?? 0) + 1 : 0;
    k.comboW = wk;
    k.combo = next < steps.length ? next : 0;
    const st = steps[k.combo];
    k.comboQ = false;
    k.comboGapT = 0;
    // 振り始めたら盾は下りている（同じフレームの一撃を弾かない）。同じフレームに開いたばかりの弾ける間なら、続けて弾けない間も戻す（使わずに費やさない）。
    if (k.parryT === PARRY.window) k.parryCd = 0;
    k.blocking = false; k.parryT = 0;
    k.action = 'attack';
    k.actionT = 0;
    k.hitDone = false;
    k.stamina = Math.max(0, k.stamina - BODY.attackCost * st.cost); // 重い段で大きく割り込まない
    k.staminaDelay = STAMINA.delay;
    const ax = inp.aimX - k.x, ay = inp.aimY - k.y;
    if (ax * ax + ay * ay > 4) k.facing = Math.atan2(ay, ax);
  } else if (k.action === 'none') k.comboQ = false;

  // 回避。
  // 亡骸を担いでいる間は跳べない（担ぐ重みは、ここと歩みの遅さだけに集める）。
  if (inp.dodge && k.corpse != null) g.toasts.push('亡骸を担いでいては、跳んでかわせない。');
  const canDodge = k.corpse == null && (k.action === 'none' || (k.action === 'attack' && k.actionT > BODY.attackHit + 0.05) || k.action === 'hurt');
  if (inp.dodge && canDodge && k.stamina >= STAMINA.min) {
    let dx = inp.mx, dy = inp.my;
    if (dx * dx + dy * dy < 0.01) { dx = -Math.cos(k.facing); dy = -Math.sin(k.facing); }
    const l = Math.hypot(dx, dy) || 1;
    k.dodgeVx = (dx / l) * BODY.dodgeSpeed;
    k.dodgeVy = (dy / l) * BODY.dodgeSpeed;
    k.action = 'dodge';
    k.actionT = 0;
    k.invulnT = DODGE.invuln;
    k.stamina -= BODY.dodgeCost * (both ? 1 : gearDef(k, 'shield').dodgeCost ?? 1);
    k.staminaDelay = DODGE.delay;
    g.play('dodge', k.x, k.y);
    g.addFx({ kind: 'dust', x: k.x, y: k.y, z: 0, life: 0.5 });
  }

  // 移動。
  k.moving = false;
  if (!g.bowAim && (k.action === 'none' || (k.action === 'attack' && k.actionT < BODY.attackWind))) {
    const len = Math.hypot(inp.mx, inp.my);
    if (len > 0.01) {
      let sp = (k.blocking ? BODY.blockSpeed : BODY.speed) * g.world.walkMul(k.x, k.y);
      // 溺れ屍の泥で足が重い（設計書 §19）。
      if (k.slowT) sp *= 0.6;
      // 深手（体力 4 割未満）は歩みが重い（§40）。
      if (k.hp < k.maxHp * 0.4) sp *= 0.85;
      if (k.corpse != null) sp *= CARRY_WALK;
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

function hitAnimal(g: Game, an: Animal, dmg: number, from: { x: number; y: number }, mine: boolean): void {
  an.hp -= dmg;
  if (mine) onHuntHit(g);
  g.addBlood(an.x, an.y, 6, 0.6, awayFrom(an.x, an.y, from));
  if (an.hp <= 0) downAnimal(g, an);
  else {
    an.state = 'run';
    an.t = 3;
  }
}

function swingHit(g: Game): void {
  let count = 0;
  const killed = import.meta.env?.DEV ? g.stats.killed : 0;
  const k = g.body;
  let hitAny = false;
  const torch = Eq.activeOffhand(g) === 'torch';
  const wk = Hero.meleeWeapon(g).kind, spear = wk === 'spear';
  // 騎士・剣・務めの道具は斬る、槍は突く、棒は打つ（当たりの閃きの形。§38）。
  strikeWith(spear ? 'pierce' : wk === 'stick' ? 'blunt' : 'cut');
  const st = comboStep(g);
  const range = (spear ? BODY.spearRange : BODY.attackRange) + st.range, arc = (spear ? BODY.spearArc : BODY.attackArc) * st.arc;
  // 斬って分かれた長虫の後ろ半分を、同じ一振りでまた斬らないように、振った時のアンデッドだけを見る。
  for (const u of [...g.undead]) {
    if (u.hp <= 0 || !hits(W_HERO, u)) continue; // 吊られている屍・高く舞う鴉・潜む枝絡みには届かない（height.ts）
    // 背骨の長虫は、一番近い節を斬る（設計書 §28）。
    const node = u.segs ? nearestNode(u, k.x + Math.cos(k.facing) * 10, k.y + Math.sin(k.facing) * 10) : 0;
    const at = u.segs ? wormNode(u, node) : u;
    const d = dist(k.x, k.y, at.x, at.y);
    const reach = range + (u.kind === 'sourcelord' || u.kind === 'tree' ? 10 : 4);
    if (d > reach) continue;
    const a = Math.atan2(at.y - k.y, at.x - k.x);
    if (d > 8 && Math.abs(angleDiff(k.facing, a)) > arc) continue;
    // 柵・石壁・閉じた門の向こうには当たらない（§31）。腰ほどの垣は、長い槍だけが越えて届く（§55）。
    if (wallBetween(g.world, k.x, k.y, at.x, at.y) && !(spear && Hedge.hedgesOnly(g, k.x, k.y, at.x, at.y))) continue;
    hitAny = true;
    g.heroFightT = STAND_HOLD; // 構えや鎧に受けられた一撃も、そばで戦っている
    g.heroFightX = k.x; g.heroFightY = k.y;
    const sw = gearDef(k, 'sword');
    const bite = GUARD_BITE[wk] * (sw.guardDmg ?? 1); // 構えを削る強さは手の物と剣の出来で決まる（住民・騎士と同じ）
    let dmg = BODY.damage * (sw.dmg ?? 1) * Hero.attackMul(g) * st.dmg;
    dmg *= torchBlow(u, torch); // 死霊・荷車・穢れの樹・凍え屍には火が効く（住民・騎士と同じ）
    if (u.kind === 'wraith') dmg *= sw.wraith ?? 1;
    // 空の鎧：どこから斬っても構えで受け、構えが尽きて膝をついた間は倍で通る（設計書 §28）。
    if (u.kind === 'armor') {
      strikeByHero(g, true, torch, true);
      if (import.meta.env?.DEV && u.deadT <= 0) count++;
      strikeArmor(g, u, dmg, bite);
      strikeByHero(g, false);
      continue;
    }
    // 骸骨兵・屍騎士・構えを持つ主は、正面からの攻撃を盾で受ける。
    if (guardsFrom(u, Math.atan2(k.y - u.y, k.x - u.x))) {
      u.guard -= dmg * bite * (st.heavy ? 1.5 : 1); // 重い一撃は構えを大きく削る
      u.cooldown = Math.max(u.cooldown, 0.4);
      g.addFx({ kind: 'spark', x: u.x, y: u.y, z: 12, life: 0.25 });
      if (u.guard <= 0) {
        u.guard = 0;
        u.staggerT = HIT.melee.broke;
        u.winding = false;
        g.play('guard_break', u.x, u.y);
        // 構えが崩れた：割れる音と飛び散る火花、よろめく姿で見せる（文字では書かない）。
        for (let i = 0; i < 3; i++) g.addFx({ kind: 'spark', x: u.x + g.rng.range(-6, 6), y: u.y + g.rng.range(-3, 3), z: g.rng.range(8, 18), life: 0.4 });
      } else g.play('block', u.x, u.y);
      continue;
    }
    strikeByHero(g, true, torch, true);
    if (import.meta.env?.DEV && u.deadT <= 0) count++;
    if (u.segs) strikeWorm(g, u, dmg, node);
    else damageUndead(g, u, dmg, Math.cos(a) * HIT.melee.knock * st.knock, Math.sin(a) * HIT.melee.knock * st.knock);
    // 棒の二打目：構えのない敵を短くよろめかせる。
    if (st.daze) dazeFoe(u, st.daze);
    strikeByHero(g, false);
    // 溺れ屍は斬られると泥を撒き、主人公の足を少し遅くする。
    if (u.variant === 'drowned') {
      k.slowT = 2.2;
      g.addFx({ kind: 'mud', x: k.x, y: k.y, z: 4, life: 0.8 });
    }
  }
  // 一段でも空振りや盾で傷が通らなければ、三段目が当たっても三連撃には数えない。
  if (import.meta.env?.DEV && g.onCapture) {
    const step = (k.combo ?? 0) + 1;
    g.captureComboHits = count && (step === 1 || g.captureComboHits === step - 1) ? step : 0;
    const swing = { actor: g.heroRid, x: k.x, y: k.y, step, count, kills: g.stats.killed - killed };
    if (count > 1) g.onCapture({ type: 'multiHit', ...swing });
    if (g.captureComboHits === 3) g.onCapture({ type: 'combo3', ...swing });
  }
  // 動物も斬れる。
  for (const an of g.animals) {
    if (an.state === 'down') continue;
    const d = dist(k.x, k.y, an.x, an.y);
    if (d > range) continue;
    const a = Math.atan2(an.y - k.y, an.x - k.x);
    if (d > 8 && Math.abs(angleDiff(k.facing, a)) > arc) continue;
    hitAnimal(g, an, BODY.damage * (gearDef(k, 'sword').dmg ?? 1) * Hero.attackMul(g) * st.dmg, k, true);
    hitAny = true;
  }
  strikeWith('cut');
  if (hitAny) {
    g.kick(st.heavy ? 0.3 : 0.15, k.facing); // 振った向きへ押す
    // 当たった瞬間、画面の進みをわずかに止める（主人公の一撃だけ。住民・騎士の一撃では止めない。§38）。重い一撃は長く止める。
    g.hitStop = Math.max(g.hitStop, st.heavy ? 0.1 : 0.06);
    // 戦うほど「戦う」の技が育つ（§26 E）。
    const r = Hero.heroOf(g);
    if (r) practice(g, r, 'fight', 1.2);
  }
}

/**
 * 主人公が攻撃を受ける。fromX/Y は攻撃者の位置。blockMul は盾で受けた時のスタミナの減りの倍率（重い一撃ほど大きい）。
 * bleedFrom は血が離れる元（既定は攻撃者の位置。盾の向きのために攻撃者の位置をずらして渡す時は、本当の位置を渡す）。
 */
export function hurtBody(g: Game, dmg: number, fromX: number, fromY: number, blockMul = 1, by = 'zombie', unblockable = false, parriable = true, bleedFrom: { x: number; y: number } = { x: fromX, y: fromY }): void {
  const k = g.body;
  // 時が流れている間、主人公は死なない（§26 D）。
  if (k.invulnT > 0 || g.flowing) return;
  // 届くかは、狙う時と同じ高さの表で決める（住民と同じ。台の上には鴉と死霊だけ。§36）。
  if (!Height.reaches(Height.reachOf(by), Height.bodyLevel(g))) return;
  // 倒れ伏している間にまた打たれたら、死ぬ（§45）。
  if (k.down) { Downed.bodyStruckDown(g, by); return; }
  g.bowAim = null;
  lastBy = by;
  dmg *= gearDef(k, 'armor').take ?? 1;
  const a = Math.atan2(fromY - k.y, fromX - k.x);
  if (!unblockable && (k.parryT ?? 0) > 0 && Math.abs(angleDiff(k.facing, a)) < 1.25 && parriable && PARRIABLE.has(by) && parry(g, fromX, fromY, by)) return;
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
      applyDamage(g, dmg * 0.5, a, bleedFrom);
    } else applyDamage(g, dmg * 0.08, a, bleedFrom);
    return;
  }
  const aloft = Watch.heroAloft(g) != null;
  applyDamage(g, dmg, a, bleedFrom);
  // 屍者に噛まれると、住民と同じく感染することがある（§26 F。騎士も同じ。§29）。
  if (!k.dead && (by === 'zombie' || by === 'bloated' || by === 'hanged' || by === 'dog')) {
    const r = Hero.heroOf(g);
    if (r) maybeInfect(g, r, gearDef(k, 'armor').take ?? 1); // 鎧が牙を通しにくい
  }
  // 獣の姿の人狼に裂かれると、住民と同じく 3 割で呪われる（設計書 §28）。
  if (!k.dead && by === 'werewolf') Werewolf.maybeCurse(g, Hero.heroOf(g));
  if (k.action !== 'dodge' && !k.dead) {
    k.action = 'hurt';
    k.actionT = 0;
  }
  // 高い所から打ち落とされた時は、登り口に倒れ伏したままにする（押し退けると登り口から離れる。§36）。
  if (aloft && Watch.heroAloft(g) == null) return;
  moveFriendly(g, k, -Math.cos(a) * 6, -Math.sin(a) * 6);
}

/**
 * パリィ（§44）：構えた瞬間に受けた一撃を弾く。スタミナも体力も減らず、打った敵はよろめいて構えも崩れる（その間は正面からも斬れる）。
 * 打った敵が見つからなければ弾かない（ふつうに盾で受ける）。
 */
function parry(g: Game, fromX: number, fromY: number, by: string): boolean {
  const k = g.body;
  let u: Undead | null = null, bd = 4;
  for (const o of g.undead) {
    if (o.deadT > 0 || o.hp <= 0 || o.burnT > 0 || o.kind !== by) continue; // 打った者（同じ種類の、打った所にいる者）
    const d = Math.abs(o.x - fromX) + Math.abs(o.y - fromY);
    if (d < bd) { bd = d; u = o; }
  }
  if (!u) return false;
  k.parryT = 0;
  parried(g, u, k.x, k.y);
  if (import.meta.env?.DEV) g.onCapture?.({ type: 'parry', x: k.x, y: k.y, actor: g.heroRid, target: u.id, kind: by });
  // 主人公の弾きだけ、盾の縁に白い閃光と大きな火花の扇を出す（§44）。住民・騎士の弾きは parried の小さな火花のまま。
  const a = Math.atan2(u.y - k.y, u.x - k.x);
  g.addFx({ kind: 'parry', x: k.x + Math.cos(a) * 8, y: k.y + Math.sin(a) * 8, z: 12, angle: a, life: 0.45 });
  g.kick(0.2, a);
  g.hitStop = Math.max(g.hitStop, 0.09);
  g.heroFightT = STAND_HOLD;
  g.heroFightX = k.x; g.heroFightY = k.y;
  return true;
}

/** from は打った者の向き。画面は打った者から離れる向きへ押される（§44）。bleedFrom は血が離れる元。 */
function applyDamage(g: Game, dmg: number, from: number, bleedFrom: { x: number; y: number }): void {
  const k = g.body;
  if (import.meta.env?.DEV) g.onCapture?.({ type: 'hurt', target: g.heroRid, kind: lastBy, x: k.x, y: k.y, damage: Math.min(k.hp, dmg) });
  k.hp = Math.max(0, k.hp - dmg);
  g.kick(0.3, from + Math.PI);
  if (dmg >= 1) {
    g.play('hurt', k.x, k.y);
    // 見張り台・石壁の上（登り降りの途中も）なら、描く所の高さで血が散る（§36）。血は描く所から、打った者から離れる向きへ飛ぶ。
    const at = Watch.heroBleed(g);
    g.addBlood(at.x, at.y, at.z + 10, 0.5, awayFrom(at.x, at.y, bleedFrom), at.surface, at.foot, at.perch);
  }
  if (k.hp <= 0) bodyDown(g);
}

let lastBy = 'zombie';
const DEATH_BY: Record<string, string> = {
  zombie: '屍者に襲われた', skeleton: '骸骨兵に斬られた', wraith: '死霊に命を啜られた', deadknight: '屍騎士に斬られた', crow: '屍喰い鴉につつかれた', worm: '背骨の長虫に噛まれた', tree: '穢れの樹の根に貫かれた', beetle: '墓虫に食われた', armor: '空の鎧に斬られた', werewolf: '獣に裂かれた',
};

function bodyDown(g: Game): void {
  // 体力が尽きた主人公は、その場に倒れ伏す。起こされなければ血を流し尽くして死ぬ（§45。騎士も同じ）。
  if (Downed.bodyCanFall(g)) { Downed.bodyFall(g, lastBy); return; }
  heroDies(g, lastBy === 'sourcelord' ? lordDeathText(g, lordSiteNear(g, g.body.x, g.body.y)) : DEATH_BY[lastBy] ?? '倒れた'); // 主は場所と主の名前で言う
}

/** 主人公の死（§26 F。騎士も同じ。§29）。一生はここで閉じる。 */
export function heroDies(g: Game, cause: string): void {
  const k = g.body;
  // 高い所で倒れたら、登り口に落ちる（亡骸を建物の上に残さない）。
  Watch.dropHero(g);
  if (k.grip != null) Downed.release(g);
  k.down = undefined;
  const r = Hero.heroOf(g);
  // 主人公が死ぬのは、いつも敵に倒された時（倒れたまま血を流し尽くしたのも）。
  if (r && r.alive) { die(g, r, cause, false, true); return; }
  k.dead = true;
  k.action = 'down';
  k.actionT = 0;
  k.blocking = false;
  k.channel = null;
  dropCarried(g);
  if (k.corpse != null) lowerCorpse(g);
}

/** 腹がこれより満ちていれば、傷がない限り食べない（食料を無駄にしないため）。 */
const FULL = 70;

/** 自分から食料を食べる（運んでいる食料があればそれを、なければ集落の蓄えから）。腹が満ち、傷も少し塞がる。 */
export function eat(g: Game, s: Settlement | null): string {
  const k = g.body;
  const r = Hero.heroOf(g);
  const hurt = k.hp < Downed.bodyCap(g);
  const hungry = !!r && r.satiety < FULL;
  if (!hurt && !hungry) return '腹は満ちていて、傷もない。';
  if (k.eatCd > 0) return 'まだ腹に入らない。';
  if ((k.carrying.food ?? 0) >= 1) k.carrying.food! -= 1;
  else if (s && s.stock.food >= 1) s.stock.food -= 1;
  else return '食料がない。';
  if (r) {
    r.satiety = Math.min(100, r.satiety + 55);
    r.lastAte = g.clock.day;
  }
  k.hp = Math.min(Downed.bodyCap(g), k.hp + 8);
  k.eatCd = 25;
  g.play('eat', k.x, k.y);
  return `干し肉と黒パンを口にした。（腹が満ちた${hurt ? '・体力 +8' : ''}・食料 -1）`;
}

/** 司祭の治療。感染・獣の呪いを治し、傷を癒す（傷の手当ては一日に一度。§40）。蓄えに薬草があればよく治る（設計書 §17）。 */
export function priestHeal(g: Game, s?: Settlement): string {
  const k = g.body;
  // 一日に一度なのは傷の手当てだけ。感染・呪いの治療は、傷を診てもらった日でも受けられる（§40）。
  // 感染を治してもらう（薬草があれば治る）。
  const hr = Hero.heroOf(g);
  if (hr && hr.infectedDay != null && s) {
    const cost = Jobs.herbCost(g, s);
    const res = treatInfection(g, s, hr, null);
    if (res === 'cured') return `司祭が薬草を煎じ、黒ずんだ傷に当てた。感染が引いていく。（薬草 -${cost}）`;
    if (res === 'delayed') return '「薬草がない……祈りで一日だけ遅らせた。沼で薬草を摘んでくるのだ。」';
  }
  // 獣の呪いも、初めて変わる前なら、司祭が薬草で祓う（設計書 §28）。
  const wolf = Werewolf.heroCure(g, s);
  if (wolf) return wolf;
  if (k.hp >= Downed.bodyCap(g)) return '「あなたに癒すべき傷はない。」';
  if (k.healedDay === g.clock.day) return '「今日はもう、これ以上はできぬ。休みなされ。」';
  // 夜に聖堂で司祭に診てもらった（residents.ts の夜の手当て）。傷の手当ては一日に一度（§40）。
  if (hr && g.nightTended.get(hr.id) === g.clock.day) return '「今夜はもう手当てをした。休みなされ。」';
  k.healedDay = g.clock.day;
  const herb = !!s && s.stock.herb >= 1;
  const amt = Math.round(60 * (s ? workMul(g, s, 'heal') : 1));
  if (herb) s!.stock.herb -= 1;
  k.hp = Math.min(Downed.bodyCap(g), k.hp + amt);
  g.play('heal', k.x, k.y);
  g.addFx({ kind: 'heal', x: k.x, y: k.y, z: 10, life: 1.2 });
  // 包帯を巻き、薬草を煎じた時は緑の湯気（§40）。
  if (hr) g.bandaged.set(hr.id, g.clock.day);
  if (herb) g.addFx({ kind: 'herb', x: k.x, y: k.y, z: 10, life: 1.6 });
  return herb ? `司祭が薬草を煎じ、傷に当てて祈りを唱えた。（体力 +${amt}・薬草 -1）` : `司祭が傷に手を当て、祈りを唱えた。（体力 +${amt}）`;
}

/**
 * 薬師に主人公の感染を治してもらう（§40。司祭のいない集落でも、村人と同じく薬師が治す。§26 G）。
 * 薬草を使うのは柵のそばにいる時だけ（沼へ摘みに出ている薬師は、蓄えを持っていない）。薬師は祈らないので、薬草がなければ遅らせもしない。
 */
export function herbalistCure(g: Game, s: Settlement, by: Resident): string {
  const hr = Hero.heroOf(g);
  if (!hr || hr.infectedDay == null) return '「傷は黒ずんでいない。薬は要らないよ。」';
  if (!Residents.inHealRange(by.x, by.y, s)) return '「ここでは煎じられない。集落へ戻ってからだ。」';
  const cost = Jobs.herbCost(g, s);
  if (s.stock.herb < cost) return '「薬草が足りない……沼で摘んでこなければ。」';
  treatInfection(g, s, hr, by); // 包帯と緑の湯気も出す
  g.play('heal', g.body.x, g.body.y);
  return `${by.name}が薬草を煎じ、黒ずんだ傷に当てた。感染が引いていく。（薬草 -${cost}）`;
}

/** 解けた川・増した浅瀬の上にいたら、近くの岸へ寄せる（設計書 §19）。 */
export function unstick(g: Game): void {
  const k = g.body;
  const w = g.world;
  if (Watch.heroAloft(g)) return; // 高い所の上（建物の上の立つ所）・登り降りの途中は、川に関わらない
  if (friendlyPassable(w.nav[w.cellOf(k.x, k.y)]) && w.baseNav[w.cellOf(k.x, k.y)] === 0) return;
  for (let r = 8; r < 200; r += 8)
    for (let a = 0; a < Math.PI * 2; a += Math.PI / 8) {
      const x = k.x + Math.cos(a) * r, y = k.y + Math.sin(a) * r;
      if (w.baseNav[w.cellOf(x, y)] === 0) { k.x = x; k.y = y; return; }
    }
}

export function clampToWorld(k: Body, w: number, h: number): void {
  k.x = clamp(k.x, 12, w - 12);
  k.y = clamp(k.y, 12, h - 12);
}

// ---------------------------------------------------------------------------------------------
// 高い所から射る（§36）：左クリックを押している間に引き、離して放つ。狙いはマウスの指す地面の点で、
// いちばん近い（灯りの届く所の）敵に少し吸い付く。矢は狙った時の敵の場所へ飛び、着いた時にそこにいれば当たる。
// ---------------------------------------------------------------------------------------------

/** 狙いが吸い付く広さ（マウスの指す地面の点から）。 */
export const AIM_SNAP = 36;
/** 着いた矢・石が当たる広さ（狙った時の敵の場所から）。 */
const SHOT_HIT_R = 10;
/** 放った後の姿の秒。 */
const LOOSE_T = 0.45;
/** 落とす石の強さ（一矢の何倍か。住民と同じ）。 */
const STONE_DMG = 1.5;

/** 狙える敵か（倒れていない・上から射て届く高さにいる。吊られた屍・高く舞う鴉・潜む枝絡みには届かない）。 */
function shootable(u: Undead, ground = false): boolean {
  return u.deadT <= 0 && u.burnT <= 0 && hits(ground ? Height.W_HUNT : W_BOW, u);
}

/** 高い所から射る（落とす）矢・石が届く広さ。矢が尽きていれば石の届く広さ。 */
function perchReach(g: Game): number {
  const e = Watch.heroAloft(g)!, s = g.settlement(e.sid);
  return s && (s.arrows ?? 0) >= 1 ? e.perch.reach : Watch.DROP_REACH;
}

/**
 * 狙う敵：マウスの指す地面の点 (ax, ay) にいちばん近い、届く広さの内の敵（吸い付く広さの内）。
 * 夜は灯りの届く所の敵だけ（闇の中の敵には印が付かず、その方角へ当てずっぽうに射る）。
 */
export function aimTarget(g: Game, ax: number, ay: number): Undead | null {
  const e = Watch.heroAloft(g);
  if (!e) return null;
  const p = e.perch, reach = perchReach(g);
  let best: Undead | null = null, bd = AIM_SNAP;
  for (const u of g.undead) {
    if (!shootable(u) || dist(u.x, u.y, p.x, p.y) > reach) continue;
    const d = dist(u.x, u.y, ax, ay);
    if (d >= bd) continue;
    if (g.night && lightAt(g, u.x, u.y) < 0.1) continue;
    bd = d; best = u;
  }
  return best;
}

/** 高い所の上を歩く速さ（地面の何倍か。狭い通路と台の上なので、ゆっくり）。 */
const PERCH_WALK = 0.5;

/** 高い所での 1 フレーム。上にいる（登り降りの途中を含む）間は true。 */
function perchUpdate(g: Game, dt: number, inp: BodyInput): boolean {
  const k = g.body, e = Watch.heroAloft(g)!;
  // 登り口から離された（旅・運ばれた）なら、高い所の記録を捨てる。
  const top = e.perch; // 主人公の立つ所（住民の立つ所の隣。heroClimbAt で決めた）
  if (dist(k.x, k.y, e.at.x, e.at.y) > 40 && dist(k.x, k.y, top.x, top.y) > 40) { Watch.clearHero(g); return false; }
  // 台・壁が壊れた（崩れた）なら、地面に落ちる。
  if (!Watch.perchStanding(g, e)) { Watch.dropHero(g); return false; }
  // 体は、登り切っていれば上の立つ所に、登り降りの途中は登り口に置く（打たれても押し出されない。住民と同じ）。
  Watch.placeAloft(k, e, top);
  k.moving = false; k.blocking = false;
  if (k.action === 'attack' || k.action === 'dodge') k.action = 'none';
  if (k.action !== 'none') { k.actionT += dt; if (k.actionT >= 0.3) k.action = 'none'; }
  if (e.up === false) {
    e.h -= dt / e.perch.time;
    Watch.placeAloft(k, e, top);
    if (e.h <= 0) { Watch.clearHero(g); return false; }
    return true;
  }
  if (e.h < 1) { e.h = Math.min(1, e.h + dt / e.perch.time); Watch.placeAloft(k, e, top); return true; }
  const p = e.perch, s = g.settlement(e.sid);
  // 足もとの壁（石段の隣の壁）が破れた・塞がれたなら、石段の下へ落ちる（台・壁が崩れた時と同じ）。
  if (!Watch.perchStep(g, e, p.x, p.y)) { Watch.dropHero(g); return false; }
  // 降りる前に、登り切った所まで歩いて戻る（Watch.heroDescend）。
  if (e.back && e.home) {
    const dx = e.home.x - p.x, dy = e.home.y - p.y, d = Math.hypot(dx, dy), step = BODY.speed * PERCH_WALK * dt;
    if (d <= step) { p.x = e.home.x; p.y = e.home.y; e.back = false; e.up = false; }
    else { const q = Watch.perchStep(g, e, p.x + (dx / d) * step, p.y + (dy / d) * step) ?? e.home; p.x = q.x; p.y = q.y; k.moving = true; k.facing = Math.atan2(dy, dx); }
    Watch.placeAloft(k, e, p);
    return true;
  }
  // 上を歩く（弓を引いている間は止まる）：見張り台の上の広さと、石壁なら登った石段の壁と両隣の壁の上だけ（Watch.perchStep）。
  const len = Math.hypot(inp.mx, inp.my);
  if (e.draw <= 0 && len > 0.01) {
    const sp = BODY.speed * PERCH_WALK * dt / Math.max(1, len);
    const q = Watch.perchStep(g, e, p.x + inp.mx * sp, p.y + inp.my * sp);
    if (q) { p.x = q.x; p.y = q.y; Watch.placeAloft(k, e, p); k.moving = true; }
    k.facing = Math.atan2(inp.my, inp.mx);
  }
  // 向きはマウスの指す地面の点の方。
  const ax = inp.aimX - p.x, ay = inp.aimY - p.y;
  if (!k.moving && ax * ax + ay * ay > 4) k.facing = Math.atan2(ay, ax);
  if (e.loose > 0) { e.loose += dt; if (e.loose >= LOOSE_T) e.loose = 0; }
  const bow = !!s && (s.arrows ?? 0) >= 1, stone = !bow && !!s && s.stock.stone >= 1;
  e.stone = !bow && stone; // 矢も石も尽きれば、備えの弓を持つだけ
  if (!bow && !stone) { e.draw = 0; e.aim = null; return true; }
  if (e.draw <= 0) {
    // 押した時だけ引き始める（押したまま登り切っても射ない）。
    if (inp.attack && e.loose === 0 && k.stamina >= STAMINA.min) { e.draw = 0.001; e.aim = null; e.tx = e.ty = undefined; e.ammo = bow ? 'bow' : 'stone'; }
    return true;
  }
  // 引き始めた時の矢・石が引いている間に尽きた（ほかの者が射た）なら、放たずにやめる。
  if (inp.cancelDraw || (e.ammo === 'bow') !== bow) { e.draw = 0; e.aim = null; return true; }
  e.draw += dt;
  const t = aimTarget(g, inp.aimX, inp.aimY);
  e.aim = t ? t.id : null;
  const at = landing(g, inp, t, bow);
  e.tx = at.x; e.ty = at.y;
  if (inp.draw) return true;
  // 離した：引き切っていれば放つ。引き切る前なら射ない。
  const ready = e.draw >= (bow ? BOW_DRAW : DROP_WIND);
  e.draw = 0;
  if (ready) loose(g, inp, t, bow);
  e.aim = null;
  return true;
}

/** 矢・石の落ちる所：狙う敵がいればその足元、いなければマウスの指す地面の点（届く広さまでに縮める）。 */
function landing(g: Game, inp: BodyInput, t: Undead | null, bow: boolean): { x: number; y: number } {
  const p = Watch.heroAloft(g)!.perch;
  return aimPoint(p, bow ? p.reach : Watch.DROP_REACH, inp, t);
}

function aimPoint(p: { x: number; y: number }, reach: number, inp: BodyInput, t: Undead | Animal | null) {
  let x = t ? t.x : inp.aimX, y = t ? t.y : inp.aimY;
  if (t && ('moving' in t ? t.moving : t.state !== 'idle')) {
    // 先を読む（§36）：マウスが動く敵の進む先にあれば、その分だけ前に落とす（後ろ・横へのずれは使わない）。
    const hx = Math.cos(t.heading), hy = Math.sin(t.heading);
    const lead = Math.min(AIM_SNAP, Math.max(0, (inp.aimX - t.x) * hx + (inp.aimY - t.y) * hy));
    x += hx * lead; y += hy * lead;
  }
  const d = dist(p.x, p.y, x, y);
  return d > reach ? { x: p.x + ((x - p.x) / d) * reach, y: p.y + ((y - p.y) / d) * reach } : { x, y };
}

// 手持ちの弓。鹿が逃げ出す距離より遠く、見張り台の射程より近い。
export const BOW_REACH = 140;

function groundAim(g: Game, inp: BodyInput, draw: number): NonNullable<Game['bowAim']> {
  const k = g.body;
  const choice: { target: Animal | Undead | null; best: number } = { target: null, best: AIM_SNAP };
  function consider(t: Animal | Undead): void {
    if (Math.abs(t.x - inp.aimX) >= choice.best || Math.abs(t.y - inp.aimY) >= choice.best) return;
    const d = dist(t.x, t.y, inp.aimX, inp.aimY);
    if (d >= choice.best || dist(k.x, k.y, t.x, t.y) > BOW_REACH) return;
    if (g.night && lightAt(g, t.x, t.y) < 0.1) return;
    if (wallBetween(g.world, k.x, k.y, t.x, t.y, true)) return;
    choice.best = d;
    choice.target = t;
  }
  for (const u of g.undead) if (shootable(u, true)) consider(u);
  for (const a of g.animals) if (a.state !== 'down') consider(a);
  const t = choice.target;
  const at = aimPoint(k, BOW_REACH, inp, t);
  return {
    draw, tx: at.x, ty: at.y, ammo: 'bow', blocked: wallBetween(g.world, k.x, k.y, at.x, at.y, true),
    aim: t && 'deadT' in t ? t.id : null, animal: t && 'state' in t ? t.id : null,
  };
}

function updateBow(g: Game, dt: number, inp: BodyInput, o: Eq.Outfit): void {
  const k = g.body;
  if (inp.cancelDraw || inp.dodge || inp.block || inp.blockTap || inp.weapon || k.action !== 'none' || g.bowLoose) {
    g.bowAim = null;
    return;
  }
  if (!g.bowAim && !inp.attack) return;
  const i = o.pack.findIndex(item => item.type === 'arrow');
  if (i < 0 || k.stamina < STAMINA.min) {
    if (inp.attack && i < 0) g.toasts.push('矢がない。自分の集落の倉庫か聖堂で作れる。');
    g.bowAim = null;
    return;
  }
  const aim = groundAim(g, inp, (g.bowAim?.draw ?? 0) + dt);
  k.facing = Math.atan2(aim.ty - k.y, aim.tx - k.x);
  g.bowAim = inp.draw ? aim : null;
  if (inp.draw || aim.draw < BOW_DRAW) return;
  if (aim.blocked) { g.toasts.push('射線が遮られている。'); return; }
  o.pack.splice(i, 1);
  k.stamina = Math.max(0, k.stamina - BODY.attackCost);
  k.staminaDelay = STAMINA.delay;
  g.bowLoose = 0.001;
  const { tx, ty } = aim;
  const fly = 0.08 + dist(k.x, k.y, tx, ty) / 420, n = g.fx.length;
  g.addFx({ kind: 'arrow', x: k.x, y: k.y, z: 14, tx, ty, tz: aim.animal != null ? 5 : aim.aim != null ? 8 : 0, life: fly + 0.15, fly });
  g.play('bow', k.x, k.y, 0.6);
  g.heroShots.push({ x: tx, y: ty, uid: aim.aim, animal: aim.animal, ground: true, rid: g.heroRid, arrow: g.fx[n],
    t: fly, dmg: BODY.damage * Hero.fightMul(g), stone: false, fx: k.x, fy: k.y });
}

/** 放つ（落とす）。 */
function loose(g: Game, inp: BodyInput, t: Undead | null, bow: boolean): void {
  const k = g.body, e = Watch.heroAloft(g)!, p = e.perch, s = g.settlement(e.sid)!;
  const { x: tx, y: ty } = landing(g, inp, t, bow);
  const d = dist(p.x, p.y, tx, ty);
  k.stamina = Math.max(0, k.stamina - BODY.attackCost);
  k.staminaDelay = STAMINA.delay;
  e.loose = 0.001;
  // 台に備えた弓・石で射るので、手にしている武器の強さは掛けない（技と生まれの強さだけ）。
  const dmg = BODY.damage * Hero.fightMul(g) * (bow ? 1 : STONE_DMG);
  const fly = bow ? 0.12 + d / 420 : 0.45;
  const n = g.fx.length;
  if (bow) {
    s.arrows = (s.arrows ?? 0) - 1;
    g.addFx({ kind: 'arrow', x: p.x, y: p.y, z: p.z + 14, tx, ty, tz: t ? 8 : 0, life: fly + 0.15, fly, perch: { bid: p.bid, z: p.z, body: p.z } }); // 着いて少しで消える（外れれば着いた時に刺さった矢を置く）
    g.play('bow', p.x, p.y, 0.6);
  } else {
    s.stock.stone -= 1;
    g.addFx({ kind: 'stone', x: p.x, y: p.y, z: p.z + 12, tx, ty, tz: t ? 10 : 0, life: fly, perch: { bid: p.bid, z: p.z, body: p.z } });
    g.play('heave', p.x, p.y, 0.5);
  }
  g.heroShots.push({ x: tx, y: ty, uid: t ? t.id : null, rid: g.heroRid ?? null, arrow: bow && g.fx.length > n ? g.fx[n] : undefined, t: fly, dmg, stone: !bow, fx: p.x, fy: p.y });
  if (import.meta.env?.DEV) g.onCapture?.({ type: bow ? 'arrow' : 'stone', x: p.x, y: p.y, actor: g.heroRid, target: t?.id, sid: s.id });
}

/** 主人公の放った矢・石が着く。狙った敵がまだそこにいれば当たり、離れていれば矢は地面に刺さる。 */
function updateShots(g: Game, dt: number): void {
  if (!g.heroShots.length) return;
  for (const sh of g.heroShots) sh.t -= dt;
  const done = g.heroShots.filter((sh) => sh.t <= 0);
  if (!done.length) return;
  g.heroShots = g.heroShots.filter((sh) => sh.t > 0);
  for (const sh of done) {
    const hr = Hero.heroOf(g), mine = !!hr && hr.alive && hr.id === sh.rid && !g.body.dead;
    const clear = (at: { x: number; y: number }) => !sh.ground || !wallBetween(g.world, sh.fx!, sh.fy!, at.x, at.y, true);
    if (sh.ground && sh.animal != null) {
      const an = g.animals.find(a => a.id === sh.animal);
      if (an && an.state !== 'down' && dist(an.x, an.y, sh.x, sh.y) <= SHOT_HIT_R && clear(an)) {
        hitAnimal(g, an, Residents.HUNT_DMG, { x: sh.fx!, y: sh.fy! }, mine);
        continue;
      }
    }
    let foe: Undead | null = null;
    if (sh.uid != null) {
      const u = g.undead.find((o) => o.id === sh.uid);
      if (u && shootable(u, sh.ground) && clear(u) && dist(u.x, u.y, sh.x, sh.y) <= SHOT_HIT_R) foe = u;
    }
    if (!foe) {
      // 狙った敵でなくても（狙いを付けずに射た矢も）、着いた所に敵がいれば当たる。
      let bd = SHOT_HIT_R * 0.8;
      for (const u of g.undead) if (shootable(u, sh.ground)) { const d = dist(u.x, u.y, sh.x, sh.y); if (d < bd && clear(u)) { bd = d; foe = u; } }
    }
    if (foe) {
      // 主人公の手柄（倒した数・名のある屍の記録）と、戦いの技の伸び（剣で打った時と同じ）。
      // 飛んでいる間に射た者が倒れた・別の一生に移ったなら、手柄にしない。
      if (sh.ground) {
        if (foe.kind === 'wraith') continue;
        if (foe.kind === 'armor' || guardsFrom(foe, Math.atan2(sh.fy! - foe.y, sh.fx! - foe.x))) {
          g.play('block', foe.x, foe.y);
          g.addFx({ kind: 'spark', x: foe.x, y: foe.y, z: 12, life: 0.25 });
          continue;
        }
      }
      if (import.meta.env?.DEV && g.onCapture) g.captureImpact = { type: sh.stone ? 'stoneHit' : 'arrowHit', actor: sh.rid ?? undefined };
      if (mine) strikeByHero(g, true, false);
      strikeFoe(g, foe, sh.dmg, Math.atan2(foe.y - (sh.fy ?? foe.y), foe.x - (sh.fx ?? foe.x)), sh.stone ? 'blunt' : 'pierce');
      if (mine) { strikeByHero(g, false); practice(g, hr!, 'fight', 1.2); }
    } else if (!sh.stone) {
      if (sh.ground) {
        const a = g.animals.find(a => a.state !== 'down' && Math.abs(a.x - sh.x) < SHOT_HIT_R && dist(a.x, a.y, sh.x, sh.y) < SHOT_HIT_R * 0.8 && clear(a));
        if (a) { hitAnimal(g, a, Residents.HUNT_DMG, { x: sh.fx!, y: sh.fy! }, mine); continue; }
      }
      // 外れた矢（狙った敵が動いた・闇へ当てずっぽうに射た）は、落ちた所の地面に刺さって残る。飛んできた矢は、刺さった矢に入れ替える。
      if (sh.arrow) sh.arrow.life = sh.arrow.t;
      g.addFx({ kind: 'arrow', x: sh.fx ?? sh.x, y: sh.fy ?? sh.y, z: 30, tx: sh.x, ty: sh.y, tz: 0, life: ARROW_STUCK, fly: 0.0001 });
    }
  }
}
