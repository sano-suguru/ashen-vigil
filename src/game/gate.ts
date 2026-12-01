// 門の開け閉め（設計書 §31「門は昼に開き、夜に閉ざす」）。
// 門は夜明けに開き、日暮れに閉まる。開いている門の升目は誰でも通れる（N_FREE。アンデッドも）。
// 閉じた門の升目は N_GATE：住民も主人公も通れず、アンデッドには壊さないと通れない物。
// 夜に門を通りたい住民・旅人・NPC の騎士が閉じた門に突き当たると、見張り（いなければ誰か）が少しだけ開けて通し、
// 通ったらすぐ閉める（少し開いている間は、近くのアンデッドも通れる）。
// 開け閉めでは歩ける升目を作り直さず、門の升目だけを書き換える。
import type { Game } from './game';
import type { Building } from './types';
import { isGate } from './buildings';
import { N_FREE, N_GATE } from '../world/world';

/** 突き当たった者のために少し開けておく秒数（通り抜けるのに足りるだけ）。 */
export const AJAR_TIME = 1.6;
/** 突き当たってから開くまでの秒数（見張りが閂を外すまで）。 */
export const KNOCK_DELAY = 0.5;

/** 門として開け閉めできる（建ち上がっていて、壊れていない）か。 */
export function workingGate(b: Building | undefined): b is Building {
  return !!b && isGate(b.type) && b.progress >= 1 && !b.broken;
}

/** 門が今どう見えるか：0 閉じている・1 少し開いている（通す間）・2 開いている。 */
export function gateLook(g: Game, b: Building): 0 | 1 | 2 {
  if (b.broken) return 0;
  if (b.open) return 2;
  return g.gateAjar.has(b.id) || g.gateNavOpen.get(b.id) ? 1 : 0;
}

/** 開けておきたいか（開いている、または通すために少し開けている）。 */
function wantOpen(g: Game, b: Building): boolean {
  return !!b.open || (g.gateAjar.get(b.id) ?? 0) > 0;
}

/** 歩ける升目の上で、その門が開いているか（通れるか）。 */
export function passableNow(g: Game, b: Building): boolean {
  return g.gateNavOpen.get(b.id) ?? !!b.open;
}

/** 門の升目に誰か（人・アンデッド・獣）が立っているか。立っている間は閉めない（閉じ込めない）。 */
function occupied(g: Game, cells: number[]): boolean {
  const w = g.world;
  const on = (x: number, y: number) => cells.includes(w.cellOf(x, y));
  const k = g.body;
  if (!k.dead && k.inside == null && on(k.x, k.y)) return true;
  for (const r of g.residents) {
    if (!r.alive || r.inside != null || !on(r.x, r.y)) continue;
    // 体の位置が動かない記録は数えない：NPC の騎士の住民の記録（動くのは体の方）・匿われている人・主人公の住民の記録・
    // 数字で動かす集落の住民（その場に止まったまま）。
    if (r.job === 'knight' || r.hidden || r.id === g.heroRid) continue;
    if (!r.trip && !g.detailed.has(r.sid)) continue;
    return true;
  }
  for (const n of g.npcs) if (!n.dead && !n.gone && on(n.x, n.y)) return true;
  for (const u of g.undead) if (u.deadT <= 0 && on(u.x, u.y)) return true;
  for (const a of g.animals) if (on(a.x, a.y)) return true;
  return false;
}

/** 門の升目を書き換える。 */
function write(g: Game, b: Building, open: boolean): void {
  const cells = g.gateCells.get(b.id);
  g.gateNavOpen.set(b.id, open);
  if (!cells) return;
  const nav = g.world.nav;
  for (const k of cells) nav[k] = open ? N_FREE : N_GATE;
  // 住民の道は門の開け閉めに関わらず引ける（閉じた門は突き当たれば開けてもらえる）ので、道は引き直させない。
  // アンデッドの流れ場だけ計算し直す。
  g.world.gateVersion++;
  g.flowDirty = true;
}

/** 開けておきたい状態に、升目を合わせる。閉める時に誰かが門の中にいれば、出るまで待つ。 */
export function sync(g: Game, b: Building): void {
  if (!g.gateCells.has(b.id)) return;
  const want = wantOpen(g, b);
  const now = g.gateNavOpen.get(b.id);
  if (want) {
    g.gatePending.delete(b.id);
    if (now !== true) write(g, b, true);
    return;
  }
  if (now === false) { g.gatePending.delete(b.id); return; }
  if (occupied(g, g.gateCells.get(b.id)!)) { g.gatePending.add(b.id); return; }
  g.gatePending.delete(b.id);
  write(g, b, false);
}

/** 歩ける升目を作り直す間：門の升目を覚える（village.ts の rebuildNav から）。 */
export function register(g: Game, b: Building, cells: number[]): void {
  if (b.open == null) b.open = !g.night;
  g.gateCells.set(b.id, cells);
}

/** 作り直す前に、覚えていた門の升目を忘れる（壊れた・取り払った門を残さない）。 */
export function forgetCells(g: Game): void {
  g.gateCells.clear();
}

/**
 * 作り直した後：門の升目を今の開け閉めの状態で書く（後から隣の柵に上書きされた升目は柵のまま）。
 * もう門でなくなった物の覚えを消し、閉め待ちの門を合わせる。
 */
export function afterRebuild(g: Game): void {
  const w = g.world;
  for (const [id, cells] of g.gateCells) {
    const own = cells.filter((k) => w.navOwner[k] === id);
    g.gateCells.set(id, own);
    const b = g.building(id)!;
    // 覚えのない門（読み込み直した・直した・建ち上がった）を閉じて書く時、門の中に誰かいれば開けて書き、
    // 出てから閉める（下の sync が閉め待ちにする）。
    let open = g.gateNavOpen.get(id) ?? wantOpen(g, b);
    if (!open && !g.gateNavOpen.has(id) && occupied(g, own)) open = true;
    g.gateNavOpen.set(id, open);
    for (const k of own) w.nav[k] = open ? N_FREE : N_GATE;
  }
  for (const id of [...g.gateNavOpen.keys()]) if (!g.gateCells.has(id)) g.gateNavOpen.delete(id);
  for (const id of [...g.gateAjar.keys()]) if (!g.gateCells.has(id)) g.gateAjar.delete(id);
  for (const id of [...g.gatePending]) if (!g.gateCells.has(id)) g.gatePending.delete(id);
  for (const id of g.gateCells.keys()) sync(g, g.building(id)!);
}

/** 主人公が開ける・閉める（F）。 */
export function setOpen(g: Game, b: Building, open: boolean): void {
  b.open = open;
  if (!open) g.gateAjar.delete(b.id);
  sync(g, b);
}

/**
 * 閉じた門に突き当たった（住民・旅人・NPC の騎士。毎コマ呼ぶ）。見張り（いなければ誰か）が閂を外し、少しだけ開けて通す。
 * 集落に生きている住民が一人もいなければ、開ける者はいない。
 * 何人が同時に突き当たっても待つ時間は同じ（このコマに突き当たったことだけを覚え、待った時間は update が足す）。
 */
export function knock(g: Game, id: number): void {
  const b = g.building(id);
  if (!workingGate(b) || b.open) return;
  if (!openable(g, b)) return;
  if (g.gateAjar.has(b.id)) { hold(g, b.id); return; }
  g.gateKnocked.add(b.id);
}

/** その門を開けられる者がいるか（落ちていない集落に、生きている住民がいる）。 */
function openable(g: Game, b: Building): boolean {
  const s = g.settlement(b.sid);
  return !!s && !s.fallen && g.rOf(s).length > 0;
}

/** 少し開けている門を、続いて通る者のために開けたままにする。 */
function hold(g: Game, id: number): void {
  const t = g.gateAjar.get(id);
  if (t != null) g.gateAjar.set(id, Math.max(t, AJAR_TIME * 0.5));
}

/** 少し先（dx, dy の向き）が閉じた門か。閉じた門の前で足止めされている者は、道を引き直さない。 */
export function gateAhead(g: Game, x: number, y: number, dx: number, dy: number): boolean {
  const l = Math.hypot(dx, dy);
  if (l < 1e-6) return false;
  const w = g.world;
  return w.nav[w.cellOf(x + (dx / l) * 3, y + (dy / l) * 3)] === N_GATE;
}

/**
 * 歩く向きの少し先を見る：閉じた門なら開けてもらい、少し開けている門なら、通り終えるまで開けたままにしてもらう。
 * dt が 0 なら何もしない（開けさせない歩き方）。
 */
export function knockAhead(g: Game, x: number, y: number, dx: number, dy: number, dt: number): void {
  const l = Math.hypot(dx, dy);
  if (l < 1e-6 || dt <= 0) return;
  const w = g.world;
  for (const d of [3, 8, 14]) {
    const k = w.cellOf(x + (dx / l) * d, y + (dy / l) * d);
    if (w.nav[k] === N_GATE) { knock(g, w.navOwner[k]); return; }
    const id = w.navOwner[k];
    if (id >= 0 && g.gateAjar.has(id)) { hold(g, id); return; }
  }
}

/** 毎コマ：突き当たられた門を開ける・少し開けた門を閉める・閉め待ちの門を閉める。 */
export function update(g: Game, dt: number): void {
  // 前のコマに突き当たられた門は、待った時間が増える。突き当たる者がいなくなった門は、待ちを忘れる。
  for (const id of [...g.gateKnock.keys()]) if (!g.gateKnocked.has(id)) g.gateKnock.delete(id);
  for (const id of g.gateKnocked) {
    const b = g.building(id);
    const w = (g.gateKnock.get(id) ?? 0) + dt;
    if (!workingGate(b) || b.open || g.gateAjar.has(id)) { g.gateKnock.delete(id); continue; }
    if (w < KNOCK_DELAY) { g.gateKnock.set(id, w); continue; }
    g.gateKnock.delete(id);
    g.gateAjar.set(id, AJAR_TIME);
    g.play('gate', b.x, b.y, 0.5);
    sync(g, b);
  }
  g.gateKnocked.clear();
  for (const [id, t] of g.gateAjar) {
    const b = g.building(id);
    if (!workingGate(b)) { g.gateAjar.delete(id); continue; }
    if (t - dt > 0) { g.gateAjar.set(id, t - dt); continue; }
    g.gateAjar.delete(id);
    sync(g, b);
  }
  for (const id of [...g.gatePending]) {
    const b = g.building(id);
    if (!b || !g.gateCells.has(id)) { g.gatePending.delete(id); continue; }
    sync(g, b);
  }
}

/** 夜明け：すべての門を開ける。 */
export function onDawn(g: Game): void {
  for (const b of g.buildings) {
    if (!isGate(b.type)) continue;
    b.open = true;
    g.gateAjar.delete(b.id);
    sync(g, b);
  }
}

/**
 * 日暮れ：門を閉める（門の中に誰かいれば、出るまで待つ）。
 * 閉める者も開ける者もいない集落（落ちた・住民が一人もいない）の門は、開いたまま（夜に旅人が通れずに立ち尽くさない）。
 */
export function onDusk(g: Game): void {
  for (const b of g.buildings) {
    if (!isGate(b.type) || !openable(g, b)) continue;
    b.open = false;
    sync(g, b);
  }
}
