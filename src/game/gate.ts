// 門の開け閉め。
// 門は夜明けに開き、日暮れに閉まる。開いている門のマスは誰でも通れる（N_FREE。アンデッドも）。
// 閉じた門のマスは N_GATE：住民も主人公も通れず、アンデッドには壊さないと通れない物。
// 夜に門を通りたい住民・旅人・NPC の騎士が閉じた門に突き当たると、見張り（いなければ誰か）が少しだけ開けて通し、
// 通ったらすぐ閉める（少し開いている間は、近くのアンデッドも通れる）。主人公は門の外からは叩いて開けてもらう。
// 門は重く、戸は時間をかけて動く（g.gateSwing）。開き切るまでは通れず、閉め始めたらもう通れない。
// 開け閉めでは歩けるマスを作り直さず、門のマスだけを書き換える。
import type { Game } from './game';
import type { Building } from './types';
import { isGate, type GateType } from './buildings';
import { innerWall } from './ring';
import { N_FREE as N_FREE_, N_GATE as N_GATE_ } from '../world/world';
// world.ts から import した値もローカル変数にコピーする（テストでは world.ts が vi.mock で差し替えられ、参照のたびに Proxy を通るため。AGENTS.md）。
const N_FREE = N_FREE_, N_GATE = N_GATE_;
import { GATE_FRAMES } from '../art/kinds';
import { npcPresent as npcPresent_ } from './whereabouts';
const npcPresent = npcPresent_;

/**
 * 戸のマスを選ぶ半幅（門の真ん中から、門の向きに）。中心がこの内にあるマスだけが開け閉めされ、外は柵と同じく塞がる。
 * 木の門は二本の門柱の間（モデルの x 6〜26、半幅 10）、石の門はアーチの内（モデルの x 9〜22、半幅 7）を、
 * マスの並びに関わらず細くなりすぎないよう少し広く取る（まっすぐな門で、木は 3 マスほど、石は 2 マス）。
 */
export const DOOR_HALF: Record<GateType, number> = { palisade_gate: 11, stonewall_gate: 8 };

/** 突き当たった者のために少し開けておく秒数（通り抜けるのに足りるだけ）。 */
export const AJAR_TIME = 1.6;
/** 突き当たってから開くまでの秒数（見張りが閂を外すまで）。 */
export const KNOCK_DELAY = 0.5;
/** 打って出る者のために門を開けない、門の外の群れの数と遠さ。 */
const CROWD = 3, CROWD_R = 90;
/** 主人公が外から叩いた時に開けておく秒数（叩いてから歩いて通るので、住民より長い）。 */
export const CALL_AJAR_TIME = 3;
/**
 * 戸が動く秒数：開ける（閂を外してから開き切るまで）・閉める（動き始めてから戸が合わさるまで）。
 * open は両開きに開け放つ、ajar は片戸だけを少し開ける。音（audio.ts の gate_*）の長さと揃える。
 */
export const SWING = { open: { open: 1.5, shut: 1.3 }, ajar: { open: 0.9, shut: 0.7 } };
/** 少し開けた片戸の振れが、開け放った時の振れのどれだけか（モデルの角度 0.62 と 1.45 から）。 */
const AJAR_OF_OPEN = 0.43;

/** 門として開け閉めできる（建ち上がっていて、壊れていない）か。 */
export function workingGate(b: Building | undefined): b is Building {
  return !!b && isGate(b.type) && b.progress >= 1 && !b.broken;
}

/** 戸が動いている途中のフレームの数（開け放つ・少し開ける、それぞれ）。 */
const SWING_FRAMES = GATE_FRAMES;

/**
 * 門のフレームの番号：0 閉じている・1 少し開いている（通す間）・2 開いている。
 * 3 から SWING_FRAMES 枚は開け放つ途中、その後の SWING_FRAMES 枚は片戸を少し開ける途中（戸の振れの小さい順）。
 */
export function gateLook(g: Game, b: Building): number {
  if (b.broken) return 0;
  const sw = g.gateSwing.get(b.id);
  if (!sw || sw.t <= 0) return 0;
  if (sw.t >= 1) return sw.kind === 'open' ? 2 : 1;
  const i = Math.min(SWING_FRAMES - 1, Math.floor(sw.t * SWING_FRAMES));
  return 3 + (sw.kind === 'open' ? 0 : SWING_FRAMES) + i;
}

/** 戸の動き（なければ閉じて止まっている）。 */
function swingOf(g: Game, b: Building): { kind: 'open' | 'ajar'; t: number } {
  let sw = g.gateSwing.get(b.id);
  // 記録のない門は、通れるなら開き切っている。
  if (!sw) { sw = { kind: b.open ? 'open' : 'ajar', t: g.gateNavOpen.get(b.id) ? 1 : 0 }; g.gateSwing.set(b.id, sw); }
  return sw;
}

/** 開けたい形に、戸の動きの種類を合わせる（少し開けた戸を開け放つ・閉まりかけた戸をまた少し開ける）。 */
function retarget(b: Building, sw: { kind: 'open' | 'ajar'; t: number }): void {
  if (b.open && sw.kind === 'ajar') { sw.kind = 'open'; sw.t *= AJAR_OF_OPEN; }
  else if (!b.open && sw.kind === 'open' && sw.t <= AJAR_OF_OPEN) { sw.kind = 'ajar'; sw.t /= AJAR_OF_OPEN; }
}

/** 開けておきたいか（開いている、または通すために少し開けている）。 */
function wantOpen(g: Game, b: Building): boolean {
  return !!b.open || (g.gateAjar.get(b.id) ?? 0) > 0;
}

/** 歩けるマスの上で、その門が開いているか（通れるか）。 */
export function passableNow(g: Game, b: Building): boolean {
  return g.gateNavOpen.get(b.id) ?? !!b.open;
}

/** 門のマスに誰か（人・アンデッド・獣）が立っているか。立っている間は閉めない（閉じ込めない）。 */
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
  for (const n of g.npcs) if (npcPresent(n) && on(n.x, n.y)) return true;
  for (const u of g.undead) if (u.deadT <= 0 && on(u.x, u.y)) return true;
  for (const a of g.animals) if (on(a.x, a.y)) return true;
  return false;
}

/** 門のマスを書き換える。 */
function write(g: Game, b: Building, open: boolean): void {
  const cells = g.gateCells.get(b.id);
  g.gateNavOpen.set(b.id, open);
  if (!cells) return;
  const nav = g.world.nav;
  for (const k of cells) nav[k] = open ? N_FREE : N_GATE;
  // 住民の経路は門の開け閉めに関わらず求められる（閉じた門は突き当たれば開けてもらえる）ので、経路は求め直させない。
  // アンデッドのフローフィールドだけ計算し直す。
  g.world.gateVersion++;
  g.flowDirty = true;
}

/** 開けておきたい状態に、マスを合わせる。閉める時に誰かが門の中にいれば、出るまで待つ。 */
export function sync(g: Game, b: Building): void {
  if (!g.gateCells.has(b.id)) return;
  const want = wantOpen(g, b);
  const now = g.gateNavOpen.get(b.id);
  if (want) {
    g.gatePending.delete(b.id);
    const sw = swingOf(g, b);
    retarget(b, sw);
    if (now === true) return;
    // 開き切ってから通れる。戸が閉じて止まっていたなら、閂を外して開け始める。
    if (sw.t >= 1) { write(g, b, true); return; }
    if (sw.t <= 0 && !g.gateOpening.has(b.id)) g.play(sw.kind === 'open' ? 'gate_open' : 'gate_ajar', b.x, b.y);
    g.gateOpening.add(b.id);
    return;
  }
  if (now === false) {
    g.gatePending.delete(b.id);
    // 開き切る前に閉めた：戸は開きかけから合わさる（マスはまだ閉じたまま）。
    const sw = g.gateSwing.get(b.id);
    if (g.gateOpening.delete(b.id) && sw && sw.t > 0) g.play(sw.kind === 'open' ? 'gate_shut' : 'gate_latch', b.x, b.y);
    return;
  }
  g.gateOpening.delete(b.id);
  if (occupied(g, g.gateCells.get(b.id)!)) { g.gatePending.add(b.id); return; }
  g.gatePending.delete(b.id);
  write(g, b, false);
  // 閉め始めたらもう通れない。戸は時間をかけて合わさる（合わさる響きは音の終わりに入っている）。
  const sw = g.gateSwing.get(b.id);
  if (sw && sw.t > 0) g.play(sw.kind === 'open' ? 'gate_shut' : 'gate_latch', b.x, b.y);
}

/** 歩けるマスを作り直す間：門のマスを記録する（village.ts の rebuildNav から）。 */
export function register(g: Game, b: Building, cells: number[]): void {
  if (b.open == null) b.open = !g.night;
  g.gateCells.set(b.id, cells);
}

/** 作り直す前に、記録していた門のマスを消す（壊れた・取り払った門を残さない）。 */
export function forgetCells(g: Game): void {
  g.gateCells.clear();
}

/**
 * 作り直した後：門のマスを今の開け閉めの状態で書く（後から隣の柵に上書きされたマスは柵のまま）。
 * もう門でなくなった物の記録を消し、閉め待ちの門を合わせる。
 */
export function afterRebuild(g: Game): void {
  const w = g.world;
  for (const [id, cells] of g.gateCells) {
    const own = cells.filter((k) => w.navOwner[k] === id);
    g.gateCells.set(id, own);
    const b = g.building(id)!;
    // 記録のない門（読み込み直した・直した・建ち上がった）を閉じて書く時、門の中に誰かいれば開けて書き、
    // 出てから閉める（下の sync が閉め待ちにする）。
    let open = g.gateNavOpen.get(id) ?? wantOpen(g, b);
    if (!open && !g.gateNavOpen.has(id) && occupied(g, own)) open = true;
    g.gateNavOpen.set(id, open);
    for (const k of own) w.nav[k] = open ? N_FREE : N_GATE;
    // 記録のない開いた門（読み込み直した）は、戸も開き切っている。
    if (open && !g.gateSwing.has(id)) g.gateSwing.set(id, { kind: b.open ? 'open' : 'ajar', t: 1 });
  }
  for (const id of [...g.gateNavOpen.keys()]) if (!g.gateCells.has(id)) g.gateNavOpen.delete(id);
  for (const id of [...g.gateAjar.keys()]) if (!g.gateCells.has(id)) g.gateAjar.delete(id);
  for (const id of [...g.gatePending]) if (!g.gateCells.has(id)) g.gatePending.delete(id);
  for (const id of [...g.gateSwing.keys()]) if (!g.gateCells.has(id)) g.gateSwing.delete(id);
  for (const id of [...g.gateOpening]) if (!g.gateCells.has(id)) g.gateOpening.delete(id);
  for (const id of [...g.gateCall.keys()]) if (!g.gateCells.has(id)) g.gateCall.delete(id);
  for (const id of g.gateCells.keys()) sync(g, g.building(id)!);
}

/** 囲い足した時に内に残した門か。ふだんは夜も開けておき、外の囲いが破られたら閉める（shutInner）。 */
export function innerGate(g: Game, b: Building): boolean {
  const s = g.settlement(b.sid);
  return !!s && isGate(b.type) && innerWall(b, s);
}

/** 外の囲いが破られて警鐘が鳴った夜：内に残した門を閉め、聖堂のまわりに籠もる。夜明けにほかの門と一緒に開く。 */
export function shutInner(g: Game, sid: number): void {
  const s = g.settlement(sid);
  if (!s || s.fallen) return;
  for (const b of g.bOf(s)) if (workingGate(b) && b.open && openable(g, b) && innerGate(g, b)) setOpen(g, b, false);
}

/** 主人公が開ける・閉める（F）。 */
export function setOpen(g: Game, b: Building, open: boolean): void {
  b.open = open;
  if (!open) g.gateAjar.delete(b.id);
  sync(g, b);
}

/** (x, y) が門の外側（集落の中心から見て門より遠い側）か。 */
export function outside(g: Game, b: Building, x: number, y: number): boolean {
  const s = g.settlement(b.sid);
  if (!s) return false;
  const ox = b.x - s.x, oy = b.y - s.y, l = Math.hypot(ox, oy) || 1;
  return (x - b.x) * ox / l + (y - b.y) * oy / l > 0;
}

/**
 * 主人公が閉じた門を外から叩く（F）。中に住民がいれば、見張り（いなければ誰か）が閂を外して少し開け、通したら閉める。
 * 返り値：開けてもらえるか（集落に開ける者がいるか）。
 */
export function call(g: Game, b: Building): boolean {
  if (!workingGate(b) || b.open) return false;
  if (!openable(g, b)) return false;
  if (g.gateAjar.has(b.id)) { g.gateAjar.set(b.id, Math.max(g.gateAjar.get(b.id)!, CALL_AJAR_TIME)); return true; }
  if (!g.gateCall.has(b.id)) g.gateCall.set(b.id, KNOCK_DELAY);
  return true;
}

/** 主人公が門を叩いて、開けてもらうのを待っているか。 */
export function called(g: Game, b: Building): boolean {
  return g.gateCall.has(b.id);
}

/**
 * 閉じた門に突き当たった（住民・旅人・NPC の騎士。毎フレーム呼ぶ）。見張り（いなければ誰か）が閂を外し、少しだけ開けて通す。
 * 集落に生きている住民が一人もいなければ、開ける者はいない。
 * 何人が同時に突き当たっても待つ時間は同じ（このフレームに突き当たったことだけを記録し、待った時間は update が足す）。
 * sally（打って出る者の立つ所）が門の内側で、門のすぐ外に群れがいれば開けない。少し開けた間に群れがまとめて入り、守りの数で
 * 勝っている夜でも柵の内で人が斬られる。出たい者は柵の内で待ち、群れが入るか散るのを待つ。
 * 外から戻る者には、群れがいても開ける（締め出すと外で死ぬ）。
 */
export function knock(g: Game, id: number, sally?: { x: number; y: number }): void {
  const b = g.building(id);
  if (!workingGate(b) || b.open) return;
  if (!openable(g, b)) return;
  if (sally && !outside(g, b, sally.x, sally.y) && besieged(g, b)) return;
  if (g.gateAjar.has(b.id)) { hold(g, b.id); return; }
  g.gateKnocked.add(b.id);
}

/** その門を開けられる者がいるか（落ちていない集落に、生きている住民がいる）。 */
export function openable(g: Game, b: Building): boolean {
  const s = g.settlement(b.sid);
  return !!s && !s.fallen && g.rOf(s).length > 0;
}

/** 夜、門のすぐ外に歩いて来る敵の群れがいるか（鴉・死霊は柵を越えるので数えない）。 */
export function besieged(g: Game, b: Building): boolean {
  if (!g.night) return false;
  let n = 0;
  for (const u of g.undead) {
    if (u.deadT > 0 || u.kind === 'crow' || u.kind === 'wraith' || Math.abs(u.x - b.x) > CROWD_R) continue;
    if (Math.hypot(u.x - b.x, u.y - b.y) < CROWD_R && outside(g, b, u.x, u.y) && ++n >= CROWD) return true;
  }
  return false;
}

/** 少し開けている門を、続いて通る者のために開けたままにする。 */
function hold(g: Game, id: number): void {
  const t = g.gateAjar.get(id);
  if (t != null) g.gateAjar.set(id, Math.max(t, AJAR_TIME * 0.5));
}

/** 少し先（dx, dy の向き）が閉じた門か。閉じた門の前で足止めされている者は、経路を求め直さない。 */
export function gateAhead(g: Game, x: number, y: number, dx: number, dy: number): boolean {
  const l = Math.hypot(dx, dy);
  if (l < 1e-6) return false;
  const w = g.world;
  return w.nav[w.cellOf(x + (dx / l) * 3, y + (dy / l) * 3)] === N_GATE;
}

/**
 * 歩く向きの少し先を見る：閉じた門なら開けてもらい、少し開けている門なら、通り終えるまで開けたままにしてもらう。
 * dt が 0 なら何もしない（開けさせない歩き方）。sally は、敵を追って柵の外へ打って出る歩き方（knock を見る）。
 */
export function knockAhead(g: Game, x: number, y: number, dx: number, dy: number, dt: number, sally = false): void {
  const l = Math.hypot(dx, dy);
  if (l < 1e-6 || dt <= 0) return;
  const w = g.world;
  for (const d of [3, 8, 14]) {
    const k = w.cellOf(x + (dx / l) * d, y + (dy / l) * d);
    if (w.nav[k] === N_GATE) {
      // 内に残した門は、敵を追う者でなくても、すぐ外に群れがいる間は内から開けない（最後に籠もる線なので）。
      const gate = g.building(w.navOwner[k]);
      knock(g, w.navOwner[k], sally || (gate && innerGate(g, gate)) ? { x, y } : undefined);
      return;
    }
    const id = w.navOwner[k];
    if (id >= 0 && g.gateAjar.has(id)) {
      // ほかの者のために少し開けた門も、群れの前へ打って出る者のためには開けたままにしない（閉まるのを待たせる）。
      const b = g.building(id);
      if (b && (sally || innerGate(g, b)) && !outside(g, b, x, y) && besieged(g, b)) return;
      hold(g, id);
      return;
    }
  }
}

/** 門を開けさせない歩き方の者にも、内に残した門だけは開けてもらう（外の破れ目を塞ぎに行く・叩かれている外の柵へ寄る）。 */
export function knockInner(g: Game, x: number, y: number, dx: number, dy: number, dt: number): void {
  const l = Math.hypot(dx, dy), w = g.world;
  if (l < 1e-6) return;
  for (const d of [3, 8, 14]) {
    const k = w.cellOf(x + (dx / l) * d, y + (dy / l) * d), id = w.navOwner[k];
    if (id < 0 || (w.nav[k] !== N_GATE && !g.gateAjar.has(id))) continue;
    const b = g.building(id);
    if (b && innerGate(g, b)) knockAhead(g, x, y, dx, dy, dt);
    return;
  }
}

/** 毎フレーム：突き当たられた門を開ける・少し開けた門を閉める・閉め待ちの門を閉める。 */
export function update(g: Game, dt: number): void {
  // 前のフレームに突き当たられた門は、待った時間が増える。突き当たる者がいなくなった門は、待った時間を消す。
  for (const id of [...g.gateKnock.keys()]) if (!g.gateKnocked.has(id)) g.gateKnock.delete(id);
  for (const id of g.gateKnocked) {
    const b = g.building(id);
    const w = (g.gateKnock.get(id) ?? 0) + dt;
    if (!workingGate(b) || b.open || g.gateAjar.has(id)) { g.gateKnock.delete(id); continue; }
    if (w < KNOCK_DELAY) { g.gateKnock.set(id, w); continue; }
    g.gateKnock.delete(id);
    g.gateAjar.set(id, AJAR_TIME);
    sync(g, b);
  }
  g.gateKnocked.clear();
  // 主人公が外から叩いた門：閂を外すまで待ってから、少し開ける。
  for (const [id, t] of g.gateCall) {
    const b = g.building(id);
    if (!workingGate(b) || b.open || !openable(g, b)) { g.gateCall.delete(id); continue; }
    if (t - dt > 0) { g.gateCall.set(id, t - dt); continue; }
    g.gateCall.delete(id);
    g.gateAjar.set(id, Math.max(g.gateAjar.get(id) ?? 0, CALL_AJAR_TIME));
    sync(g, b);
  }
  // 少し開けている門：開き切って通れるようになってから、閉めるまでの時を数える。
  for (const [id, t] of g.gateAjar) {
    const b = g.building(id);
    if (!workingGate(b)) { g.gateAjar.delete(id); continue; }
    if (!passableNow(g, b)) continue;
    if (t - dt > 0) { g.gateAjar.set(id, t - dt); continue; }
    g.gateAjar.delete(id);
    sync(g, b);
  }
  // 戸を動かす：開けたい（または閉め待ちで開いたまま）なら開く方へ、閉めたなら合わさる方へ。
  for (const [id, sw] of g.gateSwing) {
    const b = g.building(id);
    if (!b || b.broken || !g.gateCells.has(id)) { g.gateSwing.delete(id); g.gateOpening.delete(id); continue; }
    const up = wantOpen(g, b) || g.gateNavOpen.get(id) === true;
    const time = SWING[sw.kind][up ? 'open' : 'shut'];
    if (up) {
      if (sw.t >= 1) continue;
      sw.t = Math.min(1, sw.t + dt / time);
      if (sw.t >= 1) { g.gateOpening.delete(id); sync(g, b); }
    } else {
      sw.t -= dt / time;
      if (sw.t <= 0) g.gateSwing.delete(id);
    }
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
    // 内に残した門は開けておく（夜番が外の囲いの持ち場へ行き来する）。
    if (innerGate(g, b)) continue;
    b.open = false;
    sync(g, b);
  }
}
