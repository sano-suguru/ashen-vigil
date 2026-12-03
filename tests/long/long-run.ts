// 長く流す確かめの共通部分：世界を何十日も流しながら、毎朝「壊れていないか」を見て、重さを測る。
// 主人公の居場所ごとに一つのファイル（away.test.ts・home.test.ts）から呼び、同時に走らせる。
//
// 重さの上限：いまの値の 5〜10 倍ほどに置き、たまたまの揺れでは落ちず、桁が変わる重くなり方
// （以前の「浄化した場所が増えると、次に建てる物を選ぶ 1 回に最大 172 ミリ秒」など）を捕まえる。
// 上限と、決めた時の値（4 コアの開発環境・単独で走らせた時）：
//   次に建てる物を選ぶ 1 回（場所をすべて浄化した状態でも） 20 ms（1.7 ms）
//   1 日（600 秒）分の進行                                  4 秒（0.9〜1.1 秒）
//   一番重い 1 コマ（1/20 秒分の進行。夜明け・夕暮れ以外）      500 ms（30〜90 ms）
//   一番重い 1 コマ（夜明け・夕暮れの切り替わり）               500 ms（自分の集落 60〜70 ms・世界の隅 180〜190 ms）
//     ※ 以前は旅の人の長い道探し一回に 0.5 秒ほどかかり、超えていた（道探しの丸めの不具合。tests/rules/path.test.ts）。
//     ※ 自分の集落にいる時の重いコマ（100〜200 ms）は、ほぼすべてアンデッドの進路の計算だった。テストの中でだけ
//       ほかのファイルの値を読むのが遅く、ゲームの 10 倍ほどかかっていた（ゲームでは 10〜16 ms。src/world/nav.ts）。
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

/**
 * 世界の隅の主人公を、感染で死なせない。家に匿われた感染者は、離れた所にいる主人公にも移ることがあり（events.ts の onDawn）、
 * 主人公が倒れると詳しさが聖堂のまわりへ移って、「すべての集落を数字で進める」確かめではなくなる
 * （種 1 では 12 日目に移って 15 日目に倒れ、聖堂の集落の籠城を一人ずつ流していた）。
 */
function keepAway(g: Game): void {
  const h = g.residents.find((r) => r.id === g.heroRid);
  if (h) h.infectedDay = undefined;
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
 * 主人公を決まった所に置いたまま days 日流す確かめを並べる。
 *   away：主人公は世界の隅にいて、すべての集落を数字で進める。
 *   home：主人公は自分の集落を守り、住民は一人ずつ暮らす。
 */
export function longRunTests(title: string, seed: number, mode: 'away' | 'home', days: number): void {
  let r: Run;
  beforeAll(() => {
    const g = new Game(seed);
    const problems: string[] = [];
    let maxTick = 0, maxTurn = 0, maxDay = 0, dayStart = now(), warm = 0;
    while (g.clock.day <= days) {
      if (mode === 'home') { g.body.x = g.home.x; g.body.y = g.home.y + 30; guard(g); } else { g.body.x = 150; g.body.y = 150; g.body.hp = g.body.maxHp; keepAway(g); }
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
      expect(r.g.clock.day).toBeGreaterThan(days);
      if (mode === 'home') expect(r.g.home.fallen).toBe(false);
      // 隅の主人公が倒れると、詳しさが聖堂のまわりへ移り、数字で進める確かめではなくなる。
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

    test(`重さ：一番重い 1 コマ（夜明け・夕暮れ以外）は ${LIMIT.tickMs} ms 以内`, () => {
      expect(r.maxTick).toBeLessThan(LIMIT.tickMs);
    });

    test(`重さ：一番重い 1 コマ（夜明け・夕暮れの切り替わり）は ${LIMIT.tickMs} ms 以内`, () => {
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
