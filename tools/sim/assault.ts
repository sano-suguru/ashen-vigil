// 穢れた場所を、主人公が自動で攻めた時の数字を出す（場所のレイアウトを、人が遊ばずに確かめるためのツール。合否は判定しない）。
// 場所の外（いちばん近い集落の側、縁から少し外）に主人公を置き、昼の始めから、祭壇の主の前まで歩かせる。
// 途中で近くの敵と戦い、主も討つ。主を討つ・倒れる・日が暮れる・時間切れ・動けなくなる、のどれかで終える。
// 場所ごとに、まっすぐの距離と道の長さ・結果・縁を越えてから主が現れるまでの秒・戦った敵の数・受けた傷を出し、最後に縁から主までの秒の最短・中央・最長を出す。
// 使い方：npm run sim:assault -- [シード…] [--sites=] [--gear=] [--limit=] [--mortal] [--entry=]（中身は下のそれぞれの変数）
import { Game } from '../../src/game/game';
import { gameOpts } from './opts';
import type { BodyInput } from '../../src/game/body';
import type { Site, Undead } from '../../src/game/types';
import { findPath, cellCenter, sameLand } from '../../src/world/nav';
import { N_FREE } from '../../src/world/world';
import { hits, W_HERO } from '../../src/game/height';
import { WORLD_W, WORLD_H } from '../../src/game/constants';
import { onRing, DITCH_OUT } from '../../src/world/execution';
import { lordOf, GEAR } from '../../src/game/expedition';
import { sourceUp } from '../../src/game/miasma';
import { dayLen } from '../../src/game/time';

const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const flags = process.argv.slice(2).filter((a) => a.startsWith('--'));
const seeds = args.length ? args.map(Number) : [1, 2, 3];
const flag = (name: string) => flags.find((f) => f.startsWith(`--${name}=`))?.slice(name.length + 3);
/** どの場所を攻めるか：special（特別な場所と歴史の場所。既定）・all（墓所と廃村も）・場所の名前の一部。 */
const which = flag('sites') ?? 'special';
/** 武具の段（鍛冶場で打った段）。剣・鎧・盾をそろえる。付けなければ、生まれで始まる時の武具のまま。 */
const gearArg = flag('gear');
const gear = gearArg == null ? null : Number(gearArg);
/**
 * 柵と堀に囲まれた丘（処刑場の丘。設計書 §60）で、どの入口から入るか：gate（正面の門）・breach（裏手の切れ目）。
 * 付けなければ、いちばん近い道を通る（どちらから入るかは、置いた所しだい）。
 */
const entry = flag('entry');
/** 一つの場所にかける時間の上限（ゲームの秒）。 */
const LIMIT = Number(flag('limit') ?? 300);
/**
 * 既定では、主人公の体力を毎歩もとに戻し、受けた傷だけを数える（自動の操作は人より下手なので、
 * 傷が積もって倒れるかで場所のレイアウトを見ると、操作の下手さを測ることになる）。一撃で体力を超える傷を受けた時だけは倒れる
 * （倒れた姿から起こすと、敵の狙いが外れたままになり、ゲームにない戦いを測ることになる）。--mortal で傷が積もっても倒れるようにする。
 */
const mortal = flags.includes('--mortal');
const STEP = 1 / 30;

type Outcome = '討った' | '倒れた' | '日暮れ' | '時間切れ' | '動けない' | '道がない';
interface Run {
  seed: number; site: string; kind: string; r: number;
  /** 置いた所から祭壇の前までの、まっすぐの距離と、道の長さ。 */
  straight: number; route: number;
  outcome: Outcome;
  /** 場所の縁を越えた・初めて敵と戦った・主が現れた・終えた時刻（置いてからの秒）。 */
  tEdge: number | null; tFirst: number | null; tLord: number | null; tEnd: number;
  /** 戦った敵の数（主を除く）・討った数・受けた傷の合計・いちばん減った体力。 */
  /** 戦った敵の数（主を除く）・その場所の敵（主を除く）が討たれた数・受けた傷の合計・いちばん減った体力（--mortal の時）か、いちばん大きな一撃（既定）。 */
  fought: number; killed: number; hurt: number; hpMin: number; maxHit: number;
}

/** 場所の外の、置く所：いちばん近い集落の向きに、縁から少し外。歩けて、祭壇の前と同じ陸にある所を、まわりから探す。 */
function startFor(g: Game, s: Site, to: { x: number; y: number }): { x: number; y: number } | null {
  const w = g.world;
  let near = g.settlements[0], nd = Infinity;
  for (const t of g.settlements) { const d = Math.hypot(t.x - s.x, t.y - s.y); if (d < nd) { nd = d; near = t; } }
  const a = Math.atan2(near.y - s.y, near.x - s.x), R = s.r + 220;
  for (let i = 0; i < 64; i++) {
    const aa = a + (i % 2 ? 1 : -1) * Math.floor((i + 1) / 2) * 0.1, rr = R + (i % 3) * 40;
    const x = s.x + Math.cos(aa) * rr, y = s.y + Math.sin(aa) * rr;
    // cellOf は世界の外を端のマスに寄せるので、世界の外の点は先に外す。
    if (x < 0 || y < 0 || x >= WORLD_W || y >= WORLD_H) continue;
    if (w.nav[w.cellOf(x, y)] === N_FREE && sameLand(w, x, y, to.x, to.y)) return { x, y };
  }
  return null;
}

function attack(g: Game, s: Site, seed: number): Run {
  const g0 = g;
  const k = g0.body, w = g0.world;
  if (gear != null) for (const slot of ['sword', 'armor', 'shield'] as const) k.gear[slot] = Math.min(gear, GEAR[slot].length - 1);
  const front = w.sourceFront(s);
  const kindName = s.kind === 'special' ? '特別' : s.kind === 'knightgrave' ? '騎士の墓' : s.kind === 'origin' ? '出どころ' : s.kind === 'graveyard' ? '墓所' : '廃村';
  const base: Run = { seed, site: s.name, kind: kindName, r: s.r, straight: 0, route: 0, outcome: '道がない', tEdge: null, tFirst: null, tLord: null, tEnd: 0, fought: 0, killed: 0, hurt: 0, hpMin: k.hp, maxHit: 0 };
  const start = startFor(g0, s, front);
  if (!start) return base;
  k.x = start.x; k.y = start.y;
  base.straight = Math.round(Math.hypot(front.x - k.x, front.y - k.y));
  // 入口を選んだ時は、まずその入口の外へ歩き、着いてから祭壇の前へ向かう。
  const e = s.enclosure;
  let via: { x: number; y: number } | null = e && entry ? onRing(s, entry === 'breach' ? e.breach : e.gate, e.r + DITCH_OUT + 20) : null;
  const goal = () => via ?? front;
  let path = findPath(w, k.x, k.y, goal().x, goal().y, -1, 2_000_000);
  if (!path) return base;
  // 道の長さは、マスの真ん中をつないだ長さ（斜めの一歩はまっすぐの一歩より長い）。
  let route = 0, px = k.x, py = k.y;
  for (const c of path) { const p = cellCenter(c); route += Math.hypot(p.x - px, p.y - py); px = p.x; py = p.y; }
  if (via) for (const c of findPath(w, via.x, via.y, front.x, front.y, -1, 2_000_000) ?? []) { const p = cellCenter(c); route += Math.hypot(p.x - px, p.y - py); px = p.x; py = p.y; }
  base.route = Math.round(route);
  const run = { ...base, outcome: '時間切れ' as Outcome };
  const fought = new Set<number>();
  // その場所の敵（番人と呼ばれた配下）を記録し、消えた・倒れた物を討たれた数にする。g.stats.killed は世界じゅうの討ち取りを数えるので使わない。
  const seen = new Set<number>(), gone = new Set<number>();
  let i = 0, t = 0, hp = k.hp, stuckT = 0, stucks = 0, lastX = k.x, lastY = k.y;
  let chase: number[] | null = null, chaseAt = -1, chaseId = -1, ci = 0;
  /** 道の引けなかった敵と、その時刻。 */
  const unreachable = new Map<number, number>();
  const dl = dayLen(g0.cal, g0.clock.day);

  /** 二点の間の歩けるマスが続いているか（4 単位ごとに見る）。 */
  const lineClear = (a: { x: number; y: number }, b: { x: number; y: number }): boolean => {
    const n = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 4);
    for (let j = 1; j < n; j++) if (w.nav[w.cellOf(a.x + ((b.x - a.x) * j) / n, a.y + ((b.y - a.y) * j) / n)] !== N_FREE) return false;
    return true;
  };
  /** いちばん近い、生きている敵（主人公から 130 以内）。 */
  const foeNear = (): Undead | null => {
    let best: Undead | null = null, bd = 130;
    for (const u of g0.undead) {
      // 剣の届かない敵（吊られた屍・潜む茨・高く飛ぶ鴉）と、少し前に道の引けなかった敵（水の向こうなど）は相手にしない（寄れず斬れず、その場で止まり続ける）。
      // 陸の連結成分（sameLand）では見分けない：浅瀬に踏み込んだ主は別の陸と見なされ、寄れるのに相手にしなくなった。
      if (u.deadT > 0 || u.burnT > 0 || u.kind === 'tree' || !hits(W_HERO, u) || t - (unreachable.get(u.id) ?? -Infinity) < 3) continue;
      const d = Math.hypot(u.x - k.x, u.y - k.y);
      if (d < bd) { bd = d; best = u; }
    }
    return best;
  };
  /** 近くの敵と戦い、いなければ道をたどる、単純な操作。回避と回復はしない。敵が振りかぶったら盾で受ける。 */
  const pilot = (): BodyInput => {
    const foe = foeNear();
    if (foe) {
      if (foe.kind !== 'sourcelord') fought.add(foe.id);
      run.tFirst ??= t;
      const dx = foe.x - k.x, dy = foe.y - k.y, d = Math.hypot(dx, dy);
      const block = foe.winding && d < 50 && k.stamina > 15;
      const go = d > 26 && !block;
      // 離れた敵へは、間の物（目印・岩・家の跡）を回り込む道で寄る（まっすぐ押すと物に当たって止まる）。引き直しは半秒ごと。
      let mx = dx / d, my = dy / d;
      if (go && (d > 36 || !lineClear(k, foe))) {
        if (t - chaseAt > 0.5 || chaseId !== foe.id) {
          chase = findPath(w, k.x, k.y, foe.x, foe.y, -1, 20000); chaseAt = t; chaseId = foe.id; ci = 0;
          // 道が引けなくても、剣の届く近さなら相手にし続ける（主は目印の際に立ち、立てるマスに寄せても道が引けないことがある）。
          if (!chase && d > 40) unreachable.set(foe.id, t);
        }
        while (chase && ci < chase.length && Math.hypot(cellCenter(chase[ci]).x - k.x, cellCenter(chase[ci]).y - k.y) < 10) ci++;
        if (chase && ci < chase.length) { const c = cellCenter(chase[ci]), l = Math.hypot(c.x - k.x, c.y - k.y) || 1; mx = (c.x - k.x) / l; my = (c.y - k.y) / l; }
      }
      return { mx: go ? mx : 0, my: go ? my : 0, aimX: foe.x, aimY: foe.y, attack: !block && d < 32, block, dodge: false, swap: false };
    }
    // 戦った後で道から離れていれば、引き直す。
    if (path && i < path.length) {
      const c = cellCenter(path[i]);
      if (Math.hypot(c.x - k.x, c.y - k.y) > 80) { path = findPath(w, k.x, k.y, goal().x, goal().y, -1, 2_000_000); i = 0; }
    }
    while (path && i < path.length) {
      const c = cellCenter(path[i]);
      if (Math.hypot(c.x - k.x, c.y - k.y) > 10) break;
      i++;
    }
    // 入口の外に着いたら、祭壇の前へ道を引き直す。
    if (via && Math.hypot(via.x - k.x, via.y - k.y) < 24) { via = null; path = findPath(w, k.x, k.y, front.x, front.y, -1, 2_000_000); i = 0; }
    const c = path && i < path.length ? cellCenter(path[i]) : goal();
    const dx = c.x - k.x, dy = c.y - k.y, d = Math.hypot(dx, dy);
    return { mx: d > 6 ? dx / d : 0, my: d > 6 ? dy / d : 0, aimX: c.x, aimY: c.y, attack: false, block: false, dodge: false, swap: false };
  };

  while (t < LIMIT) {
    g0.update(STEP, pilot());
    t += STEP;
    if (k.hp < hp) { run.hurt += hp - k.hp; run.maxHit = Math.max(run.maxHit, hp - k.hp); }
    run.hpMin = Math.min(run.hpMin, k.hp);
    if (!mortal && !k.dead && !k.down) k.hp = k.maxHp;
    hp = k.hp;
    // ASSAULT_DEBUG=1：10 秒ごとに、主人公・主・いちばん近い敵の様子を出す（止まった時に、何に阻まれているかを見る）。
    if (process.env.ASSAULT_DEBUG && t % 10 < STEP) {
      const l = lordOf(g0, s.id), f = foeNear();
      const at = (u: Undead | undefined | null) => (u ? `${u.kind}(${u.x.toFixed(0)},${u.y.toFixed(0)}) 距離${Math.hypot(u.x - k.x, u.y - k.y).toFixed(0)} 体力${Math.round(u.hp)}` : '-');
      console.log(`  ${t.toFixed(0)}秒 主人公(${k.x.toFixed(0)},${k.y.toFixed(0)}) 主 ${at(l)} 近くの敵 ${at(f)} 間を歩ける ${f ? lineClear(k, f) : '-'}`);
    }
    hp = k.hp;
    if (run.tEdge == null && Math.hypot(k.x - s.x, k.y - s.y) < s.r) run.tEdge = t;
    if (run.tLord == null && lordOf(g0, s.id)) run.tLord = t;
    if (!sourceUp(g0, s) || g0.siteState[s.id].lordDownDay === g0.clock.day) { run.outcome = '討った'; break; }
    if (k.dead || k.down) { run.outcome = '倒れた'; break; }
    if (g0.clock.t >= dl) { run.outcome = '日暮れ'; break; }
    // 討った時は、その場で残りの番人も焼け崩れる（lordFell）。上で抜けてから数えるので、焼け崩れた番人は討たれた数に入らない。
    for (const u of g0.undead) if (u.leash === s.id && u.kind !== 'sourcelord' && u.deadT <= 0 && u.burnT <= 0) seen.add(u.id);
    for (const id of seen) { const u = g0.undead.find((v) => v.id === id); if (!u || u.deadT > 0 || u.burnT > 0) gone.add(id); }
    // 敵のいない所で 3 秒ほとんど動けなければ、道を引き直す。何度も続けば、閉じ込められたとみなす。
    stuckT += STEP;
    if (stuckT >= 3) {
      const moved = Math.hypot(k.x - lastX, k.y - lastY);
      // 主が生きていても、相手にできる敵がいないまま止まっていれば数える（寄れない所に主がいる時に、時間切れまで待たない）。
      if (moved >= 8 || foeNear()) stucks = 0; // 続けて止まった時だけ数える
      else {
        if (++stucks >= 4) { run.outcome = '動けない'; break; }
        path = findPath(w, k.x, k.y, goal().x, goal().y, -1, 2_000_000); i = 0;
      }
      stuckT = 0; lastX = k.x; lastY = k.y;
    }
  }
  run.tEnd = t;
  run.fought = fought.size;
  run.killed = gone.size;
  return run;
}

const pick = (s: Site) => which === 'all' ? true : which === 'special' ? s.kind === 'special' || s.kind === 'knightgrave' || s.kind === 'origin' : s.name.includes(which);
const runs: Run[] = [];
const t0 = Date.now();
for (const seed of seeds) {
  const probe = new Game(seed, undefined, gameOpts);
  const ids = probe.world.sites.filter(pick).map((s) => s.id);
  for (const id of ids) {
    // 場所ごとに世界を作り直す（前の攻めの敵・傷・時刻を持ち越さない）。
    const g = id === ids[0] ? probe : new Game(seed, undefined, gameOpts);
    runs.push(attack(g, g.world.sites[id], seed));
  }
}

const sec = (v: number | null) => (v == null ? '-' : v.toFixed(0));
if (entry) console.log(`柵と堀に囲まれた丘は ${entry === 'breach' ? '裏手の切れ目' : '正面の門'} から入る`);
console.log(mortal ? '主人公は傷が積もると倒れる（--mortal）' : '主人公の体力は毎歩もとに戻し、受けた傷だけ数える（一撃で体力を超えた時だけ倒れる）');
console.log(`シード  場所（種類・半径）  まっすぐ/道  結果  縁・初戦・主・終わり(秒)  戦った/討たれた  ${mortal ? '傷/最低体力' : '傷/最大の一撃'}`);
for (const r of runs) {
  console.log(`${r.seed}  ${r.site}（${r.kind}・${r.r}）  ${r.straight}/${r.route}  ${r.outcome}  ${sec(r.tEdge)}・${sec(r.tFirst)}・${sec(r.tLord)}・${sec(r.tEnd)}  ${r.fought}/${r.killed}  ${Math.round(r.hurt)}/${Math.round(mortal ? r.hpMin : r.maxHit)}`);
}
// 縁から主が現れるまでの秒（場所の中を歩いて戦う長さ）の、まとめ。
// 主は縁より先に起きることがある（祭壇が縁に近い場所）。その時は 0 秒とする。
const inside = runs.filter((r) => r.tEdge != null && r.tLord != null).map((r) => Math.max(0, r.tLord! - r.tEdge!)).sort((a, b) => a - b);
const count = (o: Outcome) => runs.filter((r) => r.outcome === o).length;
const mid = inside.length ? inside[inside.length >> 1].toFixed(0) : '-';
console.log(`--- ${runs.length} 回：討った ${count('討った')}・倒れた ${count('倒れた')}・日暮れ ${count('日暮れ')}・時間切れ ${count('時間切れ')}・動けない ${count('動けない')}・道がない ${count('道がない')}`);
console.log(`縁から主が現れるまで（秒）：最短 ${inside.length ? inside[0].toFixed(0) : '-'}・中央 ${mid}・最長 ${inside.length ? inside[inside.length - 1].toFixed(0) : '-'}　処理時間 ${Date.now() - t0}ms`);
