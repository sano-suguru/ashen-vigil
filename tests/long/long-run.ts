// 長く流すテストの共通部分：世界を何十日も流しながら、毎朝「壊れていないか」を見て、負荷を測る。
// 主人公の居場所ごとに一つのファイル（away.test.ts・home.test.ts）から呼び、同時に走らせる。
//
// 負荷の上限：いまの値の 5〜10 倍ほどに置き、たまたまの揺れでは落ちず、桁が変わる重くなり方
// （以前の「浄化した場所が増えると、次に建てる物を選ぶ 1 回に最大 172 ミリ秒」など）を捕まえる。
// 時間は CPU の時間で測る（tests/helpers/cpu.ts）。上限と、決めた時の値（4 コアの開発環境・単独で走らせた時。
// 値はプロセス全体の CPU の時間で測っていた頃の物で、いまの時計では 1〜4 割ほど小さく出る。上限は変えていない）：
//   次に建てる物を選ぶ 1 回（場所をすべて浄化した状態でも） 20 ms（1.7 ms）
//   1 日（600 秒）分の進行                                  4 秒（世界の隅 1 秒・自分の集落 1.5〜1.6 秒。一辺を倍にした広さで、遠い獣を止めた後）
//   一番重い 1 フレーム（1/20 秒分の進行。夜明け・夕暮れ以外）      500 ms（30〜90 ms）
//   一番重い 1 フレーム（夜明け・夕暮れの切り替わり）               500 ms（自分の集落 60〜70 ms・世界の隅 180〜190 ms）
//     ※ 以前は旅の人の長い経路探索一回に 0.5 秒ほどかかり、超えていた（経路探索の丸めの不具合。tests/rules/path.test.ts）。
//     ※ 自分の集落にいる時の重いフレーム（100〜200 ms）は、ほぼすべてアンデッドの進路の計算だった。テストの中でだけ
//       ほかのファイルの値を読むのが遅く、ゲームの 10 倍ほどかかっていた（ゲームでは 10〜16 ms。src/world/nav.ts）。
//   世界を作る                                              2 秒（0.5 秒）
//   30 日後の保存データの大きさ                              1 MB（166 KB）
//   30 日後の保存を読み込む                                  2 秒（0.5 秒）
import { beforeAll, describe, expect, test } from 'vitest';
import { Game } from '../../src/game/game';
import * as WorldMod from '../../src/world/world';
import { chooseConstruction } from '../../src/game/village';
import { MAX_SETTLEMENTS, WORLD_W, WORLD_H } from '../../src/game/constants';
import { STEP, guard, reload, overlappingBuildings } from '../helpers/game';
import { cpuMs, recordLoad } from '../helpers/cpu';

// 世界を作る時間は、一辺を倍にした広さ（設計書 §3）で、テストの中（読み込みを問い合わせる形に書き換えられて遅い）でもこれに収まる所に置く。
export const LIMIT = { chooseMs: 20, dayMs: 4000, tickMs: 500, genMs: 5000, saveBytes: 1 << 20, loadMs: 2000 };
const now = cpuMs;
/** 測る前に温める日数。 */
const WARM_DAYS = 1;
/** 作り置きを通さない、本物の世界の作り方（tests/setup.ts）。 */
const RealWorld = (WorldMod as unknown as { RealWorld: typeof WorldMod.World }).RealWorld;

/** 世界の数が壊れていないかを見て、おかしな所を並べる。 */
export function broken(g: Game): string[] {
  const bad: string[] = [];
  const ok = (v: number) => Number.isFinite(v) && v > -1;
  for (const s of g.settlements) for (const [k, v] of Object.entries(s.stock)) if (!ok(v)) bad.push(`${s.name}の${k}=${v}`);
  for (const r of g.residents) {
    if (!r.alive) continue;
    if (!Number.isFinite(r.x) || !Number.isFinite(r.y) || r.x < 0 || r.y < 0 || r.x > WORLD_W || r.y > WORLD_H) bad.push(`${r.name}の位置 ${r.x},${r.y}`);
    if (!Number.isFinite(r.hp) || !Number.isFinite(r.satiety)) bad.push(`${r.name}の体 ${r.hp},${r.satiety}`);
    if (!r.trip && !g.settlement(r.sid)) bad.push(`${r.name}の集落 ${r.sid}`);
  }
  for (const u of g.undead) if (!Number.isFinite(u.x) || !Number.isFinite(u.y) || !Number.isFinite(u.hp)) bad.push(`死者の数 ${u.kind}`);
  for (const st of g.siteState) if (st.miasma != null && !(st.miasma >= 0 && st.miasma <= 100)) bad.push(`穢れ ${st.miasma}`);
  if (g.settlements.filter((s) => !s.fallen).length > MAX_SETTLEMENTS) bad.push('集落が多すぎる');
  // 建物どうしは体が重ならない（ほかの集落の建物とも）。
  for (const o of overlappingBuildings(g)) bad.push(`建物が重なっている：${o}`);
  return bad;
}

interface Run {
  g: Game;
  /** 毎朝見つけた、壊れている所（日ごと）。 */
  problems: string[];
  maxTick: number;
  maxTurn: number;
  maxDay: number;
}

/**
 * 主人公を決まった所に置いたまま days 日流すテストを並べる。
 *   away：主人公は世界の隅にいて、すべての集落を数字で進める。
 *   home：主人公は自分の集落を守り、住民は一人ずつ暮らす。
 */
export function longRunTests(title: string, seed: number, mode: 'away' | 'home', days: number): void {
  let r: Run;
  /** 主人公を決まった所に置き直す（毎フレーム）。 */
  const place = (g: Game) => {
    if (mode === 'home') { g.body.x = g.home.x; g.body.y = g.home.y + 30; guard(g); } else { g.body.x = 150; g.body.y = 150; g.body.hp = g.body.maxHp; }
  };
  beforeAll(() => {
    // 測る前に、別の世界を少し流して温めておく。走り始めの JIT（コードを速い形に作り直す一度きりの手間）は世界の重さではなく、
    // 数えると 1 日目だけ重く出る。1 日目を外すのではなく温めておくので、1 日目にだけある仕事（建て始めの並びなど）は今までどおり数える。
    const pre = new Game(seed + 1000);
    while (pre.clock.day <= WARM_DAYS) { place(pre); pre.update(STEP, null); }
    const g = new Game(seed);
    const problems: string[] = [];
    let maxTick = 0, maxTurn = 0, maxDay = 0, dayStart = now(), warm = 0;
    while (g.clock.day <= days) {
      place(g);
      const night = g.night, day = g.clock.day;
      const t = now();
      g.update(STEP, null);
      const ms = now() - t;
      if (warm++ > 5) {
        if (night !== g.night || day !== g.clock.day) maxTurn = Math.max(maxTurn, ms);
        else maxTick = Math.max(maxTick, ms);
      }
      if (g.clock.day !== day) {
        maxDay = Math.max(maxDay, now() - dayStart);
        dayStart = now();
        for (const p of broken(g)) problems.push(`${g.clock.day}日目：${p}`);
      }
    }
    r = { g, problems, maxTick, maxTurn, maxDay };
  }, 600_000);

  describe(`${title}（シード ${seed}・${days} 日）`, () => {
    test('何十日流しても壊れない（毎朝、数・位置・穢れ・集落の数を見る）', () => {
      expect(r.g.clock.day).toBeGreaterThan(days);
      if (mode === 'home') expect(r.g.home.fallen).toBe(false);
      // 隅の主人公が倒れると、詳しさが聖堂のまわりへ移り、数字で進めるテストではなくなる。
      else expect(r.g.body.dead).toBe(false);
      expect(r.problems).toEqual([]);
    });

    test('流した後の世界を保存して読み込める', () => {
      const g2 = reload(r.g);
      expect(g2.clock.day).toBe(r.g.clock.day);
      expect(g2.residents.length).toBe(r.g.residents.length);
      expect(g2.settlements.length).toBe(r.g.settlements.length);
      expect(broken(g2)).toEqual([]);
    });

    test(`負荷：保存データは 1 MB 以内で、${LIMIT.loadMs / 1000} 秒以内に読み込める`, () => {
      const text = JSON.stringify(r.g.save());
      const t = now();
      new Game(r.g.world.seed, JSON.parse(text));
      const ms = now() - t;
      recordLoad(`${title}：保存の大きさ（バイト）`, text.length, LIMIT.saveBytes);
      recordLoad(`${title}：保存の読み込み（ms）`, ms, LIMIT.loadMs);
      expect(text.length).toBeLessThan(LIMIT.saveBytes);
      expect(ms).toBeLessThan(LIMIT.loadMs);
    });

    test(`負荷：1 日分の進行は ${LIMIT.dayMs / 1000} 秒以内`, () => {
      recordLoad(`${title}：1 日分の進行（ms）`, r.maxDay, LIMIT.dayMs);
      expect(r.maxDay).toBeLessThan(LIMIT.dayMs);
    });

    test(`負荷：一番重い 1 フレーム（夜明け・夕暮れ以外）は ${LIMIT.tickMs} ms 以内`, () => {
      recordLoad(`${title}：一番重い 1 フレーム（ms）`, r.maxTick, LIMIT.tickMs);
      expect(r.maxTick).toBeLessThan(LIMIT.tickMs);
    });

    test(`負荷：一番重い 1 フレーム（夜明け・夕暮れの切り替わり）は ${LIMIT.tickMs} ms 以内`, () => {
      recordLoad(`${title}：夜明け・夕暮れの 1 フレーム（ms）`, r.maxTurn, LIMIT.tickMs);
      expect(r.maxTurn).toBeLessThan(LIMIT.tickMs);
    });

    test(`負荷：各集落が次に建てる物を選ぶ 1 回は ${LIMIT.chooseMs} ms 以内（場所をすべて浄化しても）`, () => {
      const g = r.g;
      for (const purified of [false, true]) {
        if (purified) for (const s of g.world.sites) s.purified = true;
        let max = 0;
        for (let rep = 0; rep < 5; rep++) {
          for (const s of g.settlements) {
            if (s.fallen) continue;
            s.stock.wood = 500;
            const t = now();
            const b = chooseConstruction(g, s);
            max = Math.max(max, now() - t);
            if (b && b.progress < 1 && !b.supplied) g.removeBuilding(b);
          }
        }
        recordLoad(`${title}：建てる物を選ぶ 1 回・${purified ? 'すべて浄化' : 'そのまま'}（ms）`, max, LIMIT.chooseMs);
        expect(max, purified ? 'すべて浄化' : 'そのまま').toBeLessThan(LIMIT.chooseMs);
      }
    });
  });
}

/** 負荷：世界を作るのにかかる時間（作り置きを通さずに作る）。 */
export function worldGenTest(seeds: number[]): void {
  test(`負荷：世界を作るのは ${LIMIT.genMs / 1000} 秒以内`, () => {
    let max = 0;
    for (const sd of seeds) { const t = now(); new RealWorld(sd); max = Math.max(max, now() - t); }
    recordLoad('世界を作る（ms）', max, LIMIT.genMs);
    expect(max).toBeLessThan(LIMIT.genMs);
  });
}
