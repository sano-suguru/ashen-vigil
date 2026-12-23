// 住民と旅人の歩みを数える：仕事を諦めた回数・立ち往生・旅人が着いたか・木と石を採った回数・負荷。
// 成り行きのずれ（一つ変わると、その後の出来事がすべて変わる）に左右されにくい数字として、
// 木・岩を採る一往復の時間（木まで歩く・切る・倉へ運ぶ）と、昼に資材が足りずに建てられずに待った時間の割合も出す。
//   一往復は、倉の戸口で納めて終えた往復だけを数える。資材待ちは、一人ずつ動かしている集落の昼の「集落×秒」に対する割合。
// 歩けるマスの決まり（設計書 §31「見た目とマス」）を変えた時に、前と後で比べるためのツール。
// 使い方：npm run sim:walk -- [日数] [シード…]（6 日・1 2 3 7 42 12345）
//   シードを並べると、前のシードの状態（ファイルの中の値）が残って成り行きが変わる。前後を比べる時はシードごとに別に走らせる。
//   主人公は 2 日ごとに別の集落へ瞬間移動して立っている（いくつもの集落の住民を一人ずつ動かすため）。
import { Game } from '../../src/game/game';
import { giveUps, doorSpot } from '../../src/game/residents';
import { canAfford, buildCost } from '../../src/game/village';
import type { Resident, Task, Trip } from '../../src/game/types';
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
  // 採る一往復：仕事を受けた時・切り始めた時・運び始めた時。
  const gathers = new Map<Resident, { task: Task; start: number; p1?: number; p2?: number }>();
  let now = 0, done = 0, quit = 0, walkS = 0, workS = 0, carryS = 0;
  // 資材待ち：一人ずつ動かしている集落の昼の「集落×秒」と、そのうち資材が足りずに建てられずに待った分（うち木材が足りない）。
  let dayS = 0, waitS = 0, woodS = 0, tick = 0;
  /** 資材待ちを見る間隔（フレーム数）。1 秒ごと。 */
  const EVERY = Math.max(1, Math.round(1 / STEP));
  while (g.clock.day <= days) {
    g.body.hp = g.body.maxHp;
    g.update(STEP, null);
    now += STEP;
    for (const r of g.residents) {
      const run = gathers.get(r);
      const t = r.alive && !r.trip ? r.task : null;
      if (run && run.task !== t) {
        // 倉の戸口に着いて納めた時だけ、一往復を終えたと数える。LOD（主人公が離れて集落を数字で進める時に
        // 運んでいた物を納める）や、夜に倉のそばで置いていく時は、運ぶ時間が途中で切れるので、途中でやめたと数える。
        const store = run.task.phase === 2 ? g.building(run.task.targetId) : undefined;
        const spot = store ? doorSpot(g, store) : null;
        const home = !!spot && Math.hypot(r.x - spot.x, r.y - spot.y) <= 8;
        if (run.p2 != null && r.alive && !r.carrying && home && g.detailed.has(r.sid)) {
          done++; walkS += run.p1! - run.start; workS += run.p2 - run.p1!; carryS += now - run.p2;
        } else quit++;
        gathers.delete(r);
      }
      if (!t || (t.kind !== 'chop' && t.kind !== 'mine') || !g.detailed.has(r.sid)) continue;
      const cur = gathers.get(r);
      if (!cur) {
        // 薬草を摘むのも chop なので除く。仕事を受けたフレームのうちに着いて切り始めている時もあるので、
        // 初めて見た時に切り始めていれば、歩いた時間は 0 とする。運び始めた後に初めて見た仕事は数えない。
        const p = g.world.props[t.targetId];
        if (t.phase <= 1 && p && (p.kind === 'tree' || p.kind === 'rock')) gathers.set(r, { task: t, start: now, p1: t.phase === 1 ? now : undefined });
        continue;
      }
      if (t.phase >= 1 && cur.p1 == null) cur.p1 = now;
      if (t.phase >= 2 && cur.p2 == null) cur.p2 = now;
    }
    if (++tick % EVERY === 0 && !g.night) {
      const sec = EVERY * STEP;
      for (const s of g.settlements) {
        if (s.fallen || !g.detailed.has(s.id)) continue;
        dayS += sec;
        const own = g.bOf(s);
        // 村の建て方（village.ts の chooseConstruction）と同じ順で見る：直す物があれば直す（待っていない）。
        // 手を付けられる計画もなく、資材の揃わない計画があれば、その一つ目（村が次に選ぶ物）の資材を待っている。
        if (own.some((b) => b.progress >= 1 && (b.broken || b.hp < b.maxHp * 0.75) && b.maxHp < 9000)) continue;
        if (own.some((b) => b.upgrade || (b.progress < 1 && (b.supplied || canAfford(g, s, b.type))))) continue;
        const wait = own.find((b) => b.progress < 1);
        if (!wait) continue;
        waitS += sec;
        // うち木材：その一つ目の計画に、木材が足りない（鍛冶場の増築などは canAfford と同じ buildCost で見る）。
        if ((buildCost(g, s, wait.type).wood ?? 0) > s.stock.wood) woodS += sec;
      }
    }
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
      const walking = r.state === 'walk' && (t ? t.shelter == null && !t.camp : g.detailed.has(r.sid));
      let s = still.get(r);
      if (!walking) { still.delete(r); continue; }
      if (!s || Math.hypot(r.x - s.x, r.y - s.y) > 1) { still.set(r, { x: r.x, y: r.y, t: 0, counted: false }); continue; }
      s.t += STEP;
      if (s.t >= STUCK_SEC && !s.counted) { s.counted = true; if (t) stuckT++; else stuckR++; }
    }
    if (g.clock.day !== lastDay) {
      lastDay = g.clock.day;
      // 夜明けに木が生え直すので、その日の減りだけを数える。
      const left = g.world.props.reduce((n, p) => n + ((p.kind === 'tree' || p.kind === 'rock') ? p.amount : 0), 0);
      taken += Math.max(0, amount - left);
      amount = left;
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
  const avg = (v: number) => (done ? v / done : 0).toFixed(1);
  const pct = (v: number) => (dayS ? (v / dayS) * 100 : 0).toFixed(0);
  console.log(`シード ${seed}: 諦め ${gu}（${by || 'なし'}）  住民の立ち往生 ${stuckR}  旅：出た ${started}・終えた ${ended}・途中で死んだ ${died}・旅を変えた ${changed}・川で足止め ${bank}・立ち往生 ${stuckT}  採った木と石 ${taken}  生きている ${g.residents.filter((r) => r.alive).length}人  ${ms}ms`);
  console.log(`  採る一往復 ${done} 回（途中でやめた ${quit}）：歩く ${avg(walkS)} 秒・切る ${avg(workS)} 秒・運ぶ ${avg(carryS)} 秒・計 ${avg(walkS + workS + carryS)} 秒  資材待ち 昼の ${pct(waitS)}%（うち木材 ${pct(woodS)}%・見た昼 ${Math.round(dayS)} 集落×秒）`);
  add('諦め', gu); add('採伐の諦め', (giveUps.chop ?? 0) + (giveUps.mine ?? 0)); add('住民の立ち往生', stuckR); add('旅：出た', started); add('旅：終えた', ended); add('旅：死んだ', died); add('旅：変えた', changed); add('川で足止め', bank); add('旅人の立ち往生', stuckT); add('採った木と石', taken); add('ms', ms);
  add('一往復', done); add('途中でやめた', quit); add('歩く秒', walkS); add('切る秒', workS); add('運ぶ秒', carryS); add('昼', dayS); add('資材待ち', waitS); add('木材待ち', woodS);
}
console.log(`合計：${Object.entries(sum).map(([k, v]) => `${k} ${Math.round(v)}`).join('・')}`);
const n = sum['一往復'] || 1, d = sum['昼'] || 1;
console.log(`採る一往復の平均：歩く ${(sum['歩く秒'] / n).toFixed(1)} 秒・切る ${(sum['切る秒'] / n).toFixed(1)} 秒・運ぶ ${(sum['運ぶ秒'] / n).toFixed(1)} 秒・計 ${((sum['歩く秒'] + sum['切る秒'] + sum['運ぶ秒']) / n).toFixed(1)} 秒（${sum['一往復']} 回）  資材待ち 昼の ${((sum['資材待ち'] / d) * 100).toFixed(1)}%（うち木材 ${((sum['木材待ち'] / d) * 100).toFixed(1)}%）`);
