// 住民と旅人の歩みを数える：仕事を諦めた回数・立ち往生・旅人が着いたか・木と石を採った回数・重さ。
// 歩ける升目の決まり（設計書 §31「絵と升目」）を変えた時に、前と後で比べるための道具。
// 使い方：npm run sim:walk -- [日数] [種…]（6 日・1 2 3 7 42 12345）
//   種を並べると、前の種の覚え（ファイルの中の値）が残って成り行きが変わる。前後を比べる時は種ごとに別に走らせる。
//   主人公は 2 日ごとに別の集落へ瞬間移動して立っている（いくつもの集落の住民を一人ずつ動かすため）。
import { Game } from '../../src/game/game';
import { giveUps } from '../../src/game/residents';
import type { Resident, Trip } from '../../src/game/types';
import { STEP, place } from '../../tests/helpers/game';

const args = process.argv.slice(2).map(Number);
const days = args[0] || 6;
const seeds = args.length > 1 ? args.slice(1) : [1, 2, 3, 7, 42, 12345];
/** これだけの秒数、歩く姿のまま動かなければ「立ち往生」と数える。 */
const STUCK_SEC = 5;

const sum: Record<string, number> = {};
const add = (k: string, v: number) => { sum[k] = (sum[k] ?? 0) + v; };
console.log(`${days} 日・主人公は 2 日ごとに別の集落へ`);
for (const seed of seeds) {
  for (const k of Object.keys(giveUps)) delete giveUps[k];
  const t0 = Date.now();
  const g = new Game(seed);
  const still = new Map<Resident, { x: number; y: number; t: number; counted: boolean }>();
  const trips = new Map<Resident, Trip>();
  let stuckR = 0, stuckT = 0, started = 0, ended = 0, died = 0, changed = 0, bank = 0;
  const bankSeen = new WeakSet<Trip>();
  let lastDay = 1;
  let amount = g.world.props.reduce((n, p) => n + ((p.kind === 'tree' || p.kind === 'rock') ? p.amount : 0), 0);
  let taken = 0;
  while (g.clock.day <= days) {
    g.body.hp = g.body.maxHp;
    g.update(STEP, null);
    for (const r of g.residents) {
      if (!r.alive) {
        still.delete(r);
        if (trips.delete(r)) died++;
        continue;
      }
      const t = r.trip;
      // 旅：出た（旅を始めた人）・終えた（住みつく・着いて帰るなど、生きて旅を終えた）・死んだ・旅を変えた（旅の途中で別の旅に移った。出たには数え直さない）。
      const was = trips.get(r);
      if (t && t !== was) { trips.set(r, t); if (was) changed++; else started++; }
      if (!t && was) { trips.delete(r); ended++; }
      if (t?.stuck != null && !bankSeen.has(t)) { bankSeen.add(t); bank++; }
      // 立ち往生：歩く姿のまま、1 より動かない時間。門の前で開けてもらうのを待つ間も入るが、2 秒ほどで終わる。
      const walking = r.state === 'walk' && (t ? !t.waitAt && t.shelter == null && !t.camp : g.detailed.has(r.sid));
      let s = still.get(r);
      if (!walking) { still.delete(r); continue; }
      if (!s || Math.hypot(r.x - s.x, r.y - s.y) > 1) { still.set(r, { x: r.x, y: r.y, t: 0, counted: false }); continue; }
      s.t += STEP;
      if (s.t >= STUCK_SEC && !s.counted) { s.counted = true; if (t) stuckT++; else stuckR++; }
    }
    if (g.clock.day !== lastDay) {
      lastDay = g.clock.day;
      // 夜明けに木が生え直すので、その日の減りだけを数える。
      const now = g.world.props.reduce((n, p) => n + ((p.kind === 'tree' || p.kind === 'rock') ? p.amount : 0), 0);
      taken += Math.max(0, amount - now);
      amount = now;
      if (g.clock.day % 2 === 0) {
        const living = g.settlements.filter((s) => !s.fallen);
        const s = living[(g.clock.day / 2) % living.length];
        if (s) place(g, s.x, s.y + 60);
      }
    }
  }
  const gu = Object.values(giveUps).reduce((a, b) => a + b, 0);
  const by = Object.entries(giveUps).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k}${v}`).join(' ');
  const ms = Date.now() - t0;
  console.log(`種 ${seed}: 諦め ${gu}（${by || 'なし'}）  住民の立ち往生 ${stuckR}  旅：出た ${started}・終えた ${ended}・途中で死んだ ${died}・旅を変えた ${changed}・川で足止め ${bank}・立ち往生 ${stuckT}  採った木と石 ${taken}  生きている ${g.residents.filter((r) => r.alive).length}人  ${ms}ms`);
  add('諦め', gu); add('採伐の諦め', (giveUps.chop ?? 0) + (giveUps.mine ?? 0)); add('住民の立ち往生', stuckR); add('旅：出た', started); add('旅：終えた', ended); add('旅：死んだ', died); add('旅：変えた', changed); add('川で足止め', bank); add('旅人の立ち往生', stuckT); add('採った木と石', taken); add('ms', ms);
}
console.log(`合計：${Object.entries(sum).map(([k, v]) => `${k} ${v}`).join('・')}`);
