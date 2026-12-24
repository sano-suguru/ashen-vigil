// 敵に気づく。物の裏や闇の中の亡者は、主人公か見張りが気づいた時だけ赤い輪郭で見せる。
// 気づく距離は、明るさ・天気・木の茂り・向き・敵の種類・動きで大きく変わり、その中にいる間、近いほど早く気づく確率が高まる。
// 気づいたかは見え方だけに使い、ほかの決まりは読まない。乱数は世界の乱数とは別に引く（sim の成り行きを変えない）。
import type { Game } from './game';
import type { Undead } from './types';
import type { UndeadKind } from '../art/kinds';
import { darkness } from './time';
import { lightAt as lightAt_, behindWall as behindWall_ } from './light';
import { bodyAloft, onTop } from './height';
import * as Wx from './weather';
// 亡者ごとに回る所で使うので、ローカル変数にコピーする（AGENTS.md）。
const lightAt = lightAt_, behindWall = behindWall_;

/** 乱数を引く間隔（秒）。 */
const STEP = 0.25;
/** 開けた昼に、主人公が前から来る並の敵に気づく距離。 */
export const HERO_REACH = 120;
/** 見張り台・石壁の上の見張りが気づく距離（見回しているので向きは問わない）。 */
const WATCH_REACH = 140;
/** 距離の中の、いちばん近い所で 1 秒に気づく確率の強さ。 */
const RATE = 5;
/** この近さに来れば、ほかの条件によらず気づく（触れるほど近い）。 */
const TOUCH = 12;
/** 見失ってから赤が残る秒。気づく距離のこの倍の中にいる間は見失わない。 */
export const HOLD = 4;
const KEEP = 1.4;
/** この近さで初めて気づいた時、主人公がはっとする（近い時だけが驚きになる）。同じ驚きが続かないよう、間を置く。 */
export const STARTLE_R = 40;
export const STARTLE_T = 0.6;
const STARTLE_GAP = 3;
/** 一本の木が隠す強さ（敵のまわりの木の数で距離を縮める）と、木を数える半径。 */
const COVER_PER_TREE = 0.3;
const COVER_R = 24;

/** 敵の種類ごとの気づきやすさ：骨や鎧の音がする者は遠くから、静かな者はすぐそばまで分からない。 */
const LOUD: Partial<Record<UndeadKind, number>> = {
  skeleton: 1.4, banner: 1.4, armor: 1.4, deadknight: 1.3, horse: 1.3, cart: 1.5, bell: 1.5,
  wraith: 0.55, dog: 0.6, werewolf: 0.6, hanged: 0.6, worm: 0.75,
};
/** いつも見せる者：祭壇の主は自分から挑む相手、穢れの樹は攻めている間だけ姿が出る。 */
const ALWAYS: Partial<Record<UndeadKind, true>> = { sourcelord: true, tree: true };

/** この亡者に、いま誰かが気づいているか（描画が輪郭と体力バーを出すかに使う）。 */
export function known(g: Game, u: Undead): boolean {
  return !!ALWAYS[u.kind] || (g.foeSeen.get(u.id) ?? 0) > 0;
}

/** 敵のまわりの木の茂り（0 なら開けた所）。切り株は数えない。 */
function cover(g: Game, x: number, y: number): number {
  let n = 0;
  const props = g.world.props;
  g.world.eachPropNear(x - COVER_R, y - COVER_R, x + COVER_R, y + COVER_R, (i) => {
    const p = props[i];
    if (p.kind !== 'tree' || p.hidden || p.amount <= 0) return;
    if (Math.abs(p.x - x) < COVER_R && Math.abs(p.y - y) < COVER_R && Math.hypot(p.x - x, p.y - y) < COVER_R) n++;
  });
  return n;
}

/** その場の、見えやすさの掛け目（明るさと天気 sky と木の茂り）。向きと距離は見る者ごとに。 */
function sightMul(g: Game, u: Undead, dark: number, sky: number): number {
  // 明るさ：昼の明るさか、灯りの照らす明るさの高い方。闇の中では三割ほどまで縮む。
  const lit = Math.max(1 - dark, dark > 0 ? lightAt(g, u.x, u.y) : 0);
  let m = 0.3 + 0.7 * lit;
  m *= sky;
  m /= 1 + COVER_PER_TREE * cover(g, u.x, u.y);
  m *= LOUD[u.kind] ?? 1;
  // 止まっている者には気づきにくく、駆けてくる者には気づきやすい。
  if (!u.moving) m *= 0.5;
  else if ((u.dashT ?? 0) > 0 || (u.leapT ?? 0) > 0) m *= 1.4;
  return m;
}

/** 主人公の向きの掛け目：前はそのまま、横は 7 割、背後は 3 割ほど。 */
function facingMul(facing: number, dx: number, dy: number, d: number): number {
  if (d < 1e-6) return 1;
  const c = (Math.cos(facing) * dx + Math.sin(facing) * dy) / d;
  return c > 0.3 ? 1 : c > -0.3 ? 0.7 : 0.3;
}

export function update(g: Game, dt: number): void {
  const seen = g.foeSeen;
  if (g.startleT > 0) g.startleT = Math.max(0, g.startleT - dt);
  if (g.startleGap > 0) g.startleGap = Math.max(0, g.startleGap - dt);
  g.noticeT += dt;
  if (g.noticeT < STEP) return;
  const step = g.noticeT;
  g.noticeT = 0;
  const k = g.body;
  const dark = darkness(g.cal, g.clock);
  // 天気の見えにくさ（霧・嵐・雨と雪）。移る途中は、前の天気との間。
  const sky = 1 - 0.5 * Wx.amount(g, 'fog') - 0.35 * Wx.amount(g, 'storm') - 0.2 * (Wx.amount(g, 'rain') + Wx.amount(g, 'snow'));
  // 見張り台・石壁の上に立っている見張り（主人公が上にいる時は主人公の目で見る）。
  const eyes: { x: number; y: number }[] = [];
  for (const e of g.watchPerch.values()) if (!e.hero && onTop(e)) eyes.push(e.at);
  const live = new Set<number>();
  for (const u of g.undead) {
    if (u.deadT > 0 || ALWAYS[u.kind]) continue;
    live.add(u.id);
    const left = seen.get(u.id) ?? 0;
    // 遠い者は何も数えない（見失う時間だけ進める）。
    const hd = k.dead ? Infinity : Math.hypot(u.x - k.x, u.y - k.y);
    let near = hd < HERO_REACH * 1.5 * KEEP;
    if (!near) for (const e of eyes) if (Math.abs(u.x - e.x) < WATCH_REACH * 1.5 * KEEP && Math.hypot(u.x - e.x, u.y - e.y) < WATCH_REACH * 1.5 * KEEP) { near = true; break; }
    if (!near) {
      if (left > 0) seen.set(u.id, left - step);
      continue;
    }
    // 潜む枝絡み・吊られて待つ吊られ屍は、待ち伏せを明かさない。
    if (u.lurk || u.hang) { if (left > 0) seen.set(u.id, left - step); continue; }
    const m = sightMul(g, u, dark, sky);
    let noticed = false, keep = false, byHero = false;
    if (hd < Infinity && !behindWall(g, k.x, k.y, u.x, u.y)) {
      const R = HERO_REACH * m * facingMul(k.facing, u.x - k.x, u.y - k.y, hd);
      // 触れるほど近い・攻めてきた者には、その場で気づく（打たれた者は damageUndead が知らせる）。
      if (hd < TOUCH || (hd < STARTLE_R && u.targetKind === 'body' && (u.winding || u.attackT > 0))) { noticed = true; byHero = true; }
      else if (hd < R) {
        keep = true;
        if (left <= 0 && g.noticeRng.chance(1 - Math.exp(-step * RATE * (1 - hd / R)))) { noticed = true; byHero = true; }
      } else if (hd < R * KEEP) keep = true;
    }
    if (!noticed) for (const e of eyes) {
      const d = Math.hypot(u.x - e.x, u.y - e.y), R = WATCH_REACH * m;
      if (d < R * KEEP && behindWall(g, e.x, e.y, u.x, u.y)) continue;
      if (d < R) {
        keep = true;
        if (left <= 0 && g.noticeRng.chance(1 - Math.exp(-step * RATE * (1 - d / R)))) { noticed = true; break; }
      } else if (d < R * KEEP) keep = true;
    }
    if (noticed && left <= 0 && byHero && hd < STARTLE_R && g.startleGap <= 0 && canStartle(g)) startle(g, u);
    if (noticed || (left > 0 && keep)) seen.set(u.id, HOLD);
    else if (left > 0) seen.set(u.id, left - step);
  }
  // 倒れた者・いなくなった者を記録から消す。
  for (const id of seen.keys()) if (!live.has(id) || (seen.get(id) ?? 0) <= 0) seen.delete(id);
}

/**
 * はっとできる時か：立っていて、攻撃・回避・打たれた・手作業の最中でなく、高い所にもいない。
 * その最中は姿を変えないので、音も鳴らさない（描画も同じ決まりで構えの姿を出す）。
 */
export function canStartle(g: Game): boolean {
  const k = g.body;
  return !k.dead && !k.down && k.action === 'none' && !k.channel && !bodyAloft(g);
}

/**
 * すぐそばで初めて気づいた：主人公が敵の方へ振り向いて構え、半歩身を引く（描画）と、短い低い音。
 * 振り向くのは姿だけで、操作の向きは変えない。画面は揺らさない（打たれた時の揺れと紛れる）。
 */
function startle(g: Game, u: Undead): void {
  g.startleT = STARTLE_T;
  g.startleGap = STARTLE_GAP;
  g.startleA = Math.atan2(g.body.y - u.y, g.body.x - u.x);
  g.play('startle');
}
