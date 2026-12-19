// 盾か松明か（設計書 §44）：利き手と反対の手に、丸盾か松明のどちらかを持つ。主人公は自分で持ち替え、
// 住民の守り手と NPC の騎士は、立つ所の明るさで持ち替える。松明を持つ手では、弾くことも盾で受けることもできない（主人公と同じ）。
// 明るさは置いてある灯り（篝火・見張り台・家の窓など）だけで測る。人の松明を数えると、自分の松明で明るいから盾に替える、を繰り返す。
import type { Game } from './game';
import type { Resident } from './types';
import { actionTime as actionTime_, dayLen as dayLen_ } from './time';
import { lightAt } from './light';
import { onWatch as onWatch_, poseOf as poseOf_ } from './watch';
// 住民ごとに毎フレーム呼ぶので、ローカル変数にコピーする（AGENTS.md「テストを書く時」。import の順に左右されないよう、初回の呼び出し時にコピーする）。
let watchL: { onWatch: typeof onWatch_; poseOf: typeof poseOf_ } | undefined;
const onWatch: typeof onWatch_ = (g, r, assignedOnly) => (watchL ??= { onWatch: onWatch_, poseOf: poseOf_ }).onWatch(g, r, assignedOnly);
const actionTime = actionTime_, dayLen = dayLen_;
const poseOf: typeof poseOf_ = (g, r) => (watchL ??= { onWatch: onWatch_, poseOf: poseOf_ }).poseOf(g, r);
import { busy, type Fighter } from './brawl';
import { npcAfoot as npcAfoot_ } from './whereabouts';
const npcAfoot = npcAfoot_;

/** 一人の手。torch は松明を持っているか、t は次に明るさを測るまでの秒。 */
export interface Hand { torch: boolean; t: number }

/**
 * dark より暗ければ松明を取り、bright より明るい所で戦っていれば盾に替える（間を空けて、灯りの縁で持ち替え続けないように）。
 * every は明るさを測る間の秒。
 */
export const HANDS = { dark: 0.15, bright: 0.35, every: 0.5 } as const;

const keyOf = (me: Fighter): string => (me.kind === 'npc' ? 'n' : 'r') + me.id;

/** いま松明を持っているか（灯り・描画・弾くかの決めが読む）。 */
export function holdsTorch(g: Game, key: string): boolean {
  return g.hands.get(key)?.torch ?? false;
}
export function torchOf(g: Game, me: Fighter): boolean {
  return holdsTorch(g, keyOf(me));
}

/** 武器を手に地面に立つ住民か（戦っている・見張り・夜の夜番）。高い所では弓か石を持ち、手当て・作業の手は塞がっている。 */
export function armed(g: Game, r: Resident, shot?: boolean): boolean {
  if (!r.alive || r.inside != null || r.down || r.slumberT != null || r.trip || r.id === g.heroRid || r.job === 'knight') return false;
  if (r.sid < 0 || !g.detailed.has(r.sid)) return false;
  // 高い所の上（射る者）は武器を持たない。踏み台の上に立ち切った者だけは、柵越しに手の武器で突く（§36）。
  if (poseOf(g, r)) { const pe = g.watchPerch.get(r.id); if (!pe || pe.perch.fence == null || pe.h < 1) return false; }
  if (g.rescuers.has(r.id) || r.state === 'work') return false;
  if (r.state === 'fight' || r.job === 'watchman') return true;
  if (shot && import.meta.env?.DEV) return actionTime(g.clock) >= dayLen(g.cal, g.clock.day) && onWatch(g, r, true);
  return g.night && onWatch(g, r);
}

/**
 * 夜の間、武器を持つ者の手を決める（Game.update から、住民と騎士が動いた後に）。昼は誰も松明を持たない。
 * 暗がりでは松明を取る。盾に替えるのは、明るい所で戦っている時だけ（駆けつける間は松明を持ったまま）。
 * 振りかぶりを見て構えている間（弾く・受けると決めた一撃が来るまで）は持ち替えない。
 */
export function update(g: Game, dt: number): void {
  if (!g.night) { if (g.hands.size) g.hands.clear(); return; }
  const seen = new Set<string>();
  for (const n of g.npcs) {
    if (!npcAfoot(g, n)) continue; // 獣の姿で出ている・眠り込んだ騎士は、武器を持たない（住民の armed と同じ）
    const me: Fighter = { kind: 'npc', id: n.id, x: n.x, y: n.y };
    seen.add(keyOf(me));
    step(g, me, n.action === 'attack' || near(g, n.x, n.y), dt);
  }
  for (const r of g.living) {
    if (!armed(g, r)) continue;
    const me: Fighter = { kind: 'resident', id: r.id, x: r.x, y: r.y };
    seen.add(keyOf(me));
    step(g, me, r.state === 'fight', dt);
  }
  for (const k of g.hands.keys()) if (!seen.has(k)) g.hands.delete(k);
}

/** 戦いの間合い（騎士が戦っているとみなす、まわりの敵までの道のり）。 */
const FIGHT_R = 90;
function near(g: Game, x: number, y: number): boolean {
  for (const u of g.undead) if (u.deadT <= 0 && u.hp > 0 && Math.abs(u.x - x) < FIGHT_R && Math.hypot(u.x - x, u.y - y) < FIGHT_R) return true;
  return false;
}

function step(g: Game, me: Fighter, fighting: boolean, dt: number): void {
  const key = keyOf(me);
  let h = g.hands.get(key);
  if (!h) {
    // 手に取る時は、明るい所でなければ松明（灯りの縁の明るさでも、夜に武器を取る者は火を持って出る）。
    g.hands.set(key, { torch: lightAt(g, me.x, me.y, true) <= HANDS.bright, t: HANDS.every });
    return;
  }
  if ((h.t -= dt) > 0) return;
  h.t = HANDS.every;
  if (busy(g, me)) return;
  const light = lightAt(g, me.x, me.y, true);
  if (!h.torch && light < HANDS.dark) h.torch = true;
  else if (h.torch && fighting && light > HANDS.bright) h.torch = false;
}
