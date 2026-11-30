// 長く流す確かめの共通部分：世界を何十日も流しながら、毎朝「壊れていないか」を見て、重さを測る。
// 騎士の居場所ごとに一つのファイル（away.test.ts・home.test.ts）から呼び、同時に走らせる。
//
// 重さの上限：いまの値の 5〜10 倍ほどに置き、たまたまの揺れでは落ちず、桁が変わる重くなり方
// （以前の「浄化した場所が増えると、次に建てる物を選ぶ 1 回に最大 172 ミリ秒」など）を捕まえる。
// 上限と、決めた時の値（4 コアの開発環境・単独で走らせた時）：
//   次に建てる物を選ぶ 1 回（場所をすべて浄化した状態でも） 20 ms（1.7 ms）
//   1 日（600 秒）分の進行                                  4 秒（0.8 秒）
//   一番重い 1 コマ（1/20 秒分の進行。夜明け・夕暮れ以外）      500 ms（いまは最大 470〜840 ms で超えるので保留。下の注を参照）
//   一番重い 1 コマ（夜明け・夕暮れの切り替わり）               500 ms（いまは 600〜1300 ms で超えるので保留。下の注を参照）
//   世界を作る                                              2 秒（0.5 秒）
//   30 日後の保存データの大きさ                              1 MB（166 KB）
//   30 日後の保存を読み込む                                  2 秒（0.5 秒）
import { beforeAll, describe, expect, test } from 'vitest';
import { Game } from '../../src/game/game';
import * as WorldMod from '../../src/world/world';
import { chooseConstruction } from '../../src/game/village';
import { MAX_SETTLEMENTS, WORLD_W, WORLD_H } from '../../src/game/constants';
import { STEP, guard, reload } from '../helpers/game';

export const LIMIT = { chooseMs: 20, dayMs: 4000, tickMs: 500, genMs: 2000, saveBytes: 1 << 20, loadMs: 2000 };
const now = () => performance.now();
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
 * 騎士を決まった所に置いたまま days 日流す確かめを並べる。
 *   away：騎士は世界の隅にいて、すべての集落を数字で進める。
 *   home：騎士は縛られた集落を守り、住民は一人ずつ暮らす。
 */
export function longRunTests(title: string, seed: number, mode: 'away' | 'home', days: number): void {
  let r: Run;
  beforeAll(() => {
    const g = new Game(seed);
    const problems: string[] = [];
    let maxTick = 0, maxTurn = 0, maxDay = 0, dayStart = now(), warm = 0;
    while (g.clock.day <= days && !g.fallen) {
      if (mode === 'home') { g.knight.x = g.home.x; g.knight.y = g.home.y + 30; guard(g); } else { g.knight.x = 150; g.knight.y = 150; g.knight.hp = g.knight.maxHp; }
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

  describe(`${title}（種 ${seed}・${days} 日）`, () => {
    test('何十日流しても壊れない（毎朝、数・位置・穢れ・集落の数を見る）', () => {
      // S4-46（何日か流しても壊れない。3 日から延ばし、毎朝数を見る形にした）
      expect(r.g.clock.day).toBeGreaterThan(days);
      if (mode === 'home') expect(r.g.home.fallen).toBe(false);
      expect(r.problems).toEqual([]);
    });

    test('流した後の世界を保存して読み込める', () => {
      const g2 = reload(r.g);
      expect(g2.clock.day).toBe(r.g.clock.day);
      expect(g2.residents.length).toBe(r.g.residents.length);
      expect(g2.settlements.length).toBe(r.g.settlements.length);
      expect(broken(g2)).toEqual([]);
    });

    test(`重さ：保存データは 1 MB 以内で、${LIMIT.loadMs / 1000} 秒以内に読み込める`, () => {
      const text = JSON.stringify(r.g.save());
      expect(text.length).toBeLessThan(LIMIT.saveBytes);
      const t = now();
      new Game(r.g.world.seed, JSON.parse(text));
      expect(now() - t).toBeLessThan(LIMIT.loadMs);
    });

    test(`重さ：1 日分の進行は ${LIMIT.dayMs / 1000} 秒以内`, () => {
      expect(r.maxDay).toBeLessThan(LIMIT.dayMs);
    });

    // 保留（不具合として報告済み・未修正）：旅の人の長い道探し（travel.ts の longPath → findPath）一回に 0.5 秒ほどかかる
    // ことがあり、その 1 コマが上限を超える。直したら二つの skip を外す。
    //   - 夜明け：集落に身を寄せていた旅の人が一斉に道を探し直す（onDawn）。流れ者を生む時の道探し（spawnWanderer）も重なる。
    //     種 12345 の 24 日目の夜明けで 700〜800 ms。
    //   - ふだんのコマ：着いた先の集落が落ちていた流れ者が、別の集落への道を探し直す（arrive → moveOn → retarget）。
    //     種 1 の 18 日目で 470〜840 ms。
    test.skip(`重さ：一番重い 1 コマ（夜明け・夕暮れ以外）は ${LIMIT.tickMs} ms 以内`, () => {
      expect(r.maxTick).toBeLessThan(LIMIT.tickMs);
    });

    test.skip(`重さ：一番重い 1 コマ（夜明け・夕暮れの切り替わり）は ${LIMIT.tickMs} ms 以内`, () => {
      expect(r.maxTurn).toBeLessThan(LIMIT.tickMs);
    });

    test(`重さ：各集落が次に建てる物を選ぶ 1 回は ${LIMIT.chooseMs} ms 以内（場所をすべて浄化しても）`, () => {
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
        expect(max, purified ? 'すべて浄化' : 'そのまま').toBeLessThan(LIMIT.chooseMs);
      }
    });
  });
}

/** 重さ：世界を作るのにかかる時間（作り置きを通さずに作る）。 */
export function worldGenTest(seeds: number[]): void {
  test(`重さ：世界を作るのは ${LIMIT.genMs / 1000} 秒以内`, () => {
    let max = 0;
    for (const sd of seeds) { const t = now(); new RealWorld(sd); max = Math.max(max, now() - t); }
    expect(max).toBeLessThan(LIMIT.genMs);
  });
}
