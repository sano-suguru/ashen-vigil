// 開発中に撮り直すためのメモリ上の写し。Game.save は矢・高い所の持ち場・戦闘の途中の判断を残さず、
// 読み込みで主人公や住民の位置も変わる。一時的な状態はこのページの中だけに置き、プレイヤーの保存には触れない。
import { deepClone, type CopyMemory } from '../core/deep-clone';
import type { Game } from '../game/game';
import { copyResidentMemory } from '../game/residents';
import { copyKnightMemory } from '../game/npc';
import { copyTrailMemory } from '../game/downed';
import { copyTripMemory } from '../game/travel';
import { copyFlowMemory, wallCostOf } from '../game/undead';
import { pathJobState, resumePathJob } from '../world/nav';
import type { World } from '../world/world';

export interface Checkpoint {
  readonly game: Game;
  readonly path: ReturnType<typeof pathJobState>;
}

// 生成後に値の変わらない地形・川・町の骨組みを共有する。ground と nav は開拓・伐採・門の開閉で、
// sceneItems は集落が広がった時に変わる。cliffs は写した props を指す必要がある。
const fixed: readonly (keyof World)[] = [
  'terrain', 'water', 'rivers', 'lakes', 'outlet', 'bridges', 'fords', 'oldRoads', 'terraces',
  'history', 'towns', 'starts', 'holy', 'anchors', 'scenes', 'siteLore', 'lore', 'traits', 'mods',
];

function copyGame(g: Game): Game {
  const next = Object.create(Object.getPrototypeOf(g)) as Game;
  const memo = new Map<unknown, unknown>([[g, next]]);
  const w = g.world;
  for (const k of fixed) memo.set(w[k], w[k]);
  // 木と岩の量や育ちは変わる。数の多い物は値だけでできているので、一つずつ対応表に入れずまとめて写す。
  memo.set(w.props, w.props.map((p) => ({ ...p })));
  // 計測・通知先は呼び出し側でつなぎ直す。人物と索引、飛翔中の矢と描画用の fx などは一度に写して参照を保つ。
  const state = { ...g, timing: null, onCapture: undefined, undeadPaths: undefined };
  const cost = wallCostOf.bind(undefined, next); // 対応表ごと元の世界を保持しない
  function bind(name: string) {
    // 計算途中のフローフィールドにも柵の体力を読む関数がある。元のゲームを参照し続けないようにする。
    if (name === 'wallCost') return cost;
    throw new Error(`撮影の保存対象に未対応の関数があります（${name}）。`);
  }
  Object.assign(next, deepClone(state, memo, { bind }));

  // WeakMap は列挙できない。次の判断に関わる値だけを、同じ対応表で写す。
  const copy: CopyMemory = (key, ...tables) => {
    const to = deepClone(key, memo);
    for (const table of tables) {
      if (!table.has(key)) continue;
      if (table instanceof WeakSet) table.add(to);
      else table.set(to, deepClone(table.get(key), memo));
    }
  };
  copyResidentMemory(g, copy);
  copyKnightMemory(g, copy);
  copyTrailMemory(g, copy);
  copyTripMemory(g, copy);
  copyFlowMemory(g, copy);
  if (g.undeadPaths) {
    next.undeadPaths = new WeakMap();
    for (const u of g.undead) {
      const route = g.undeadPaths.get(u);
      if (route) next.undeadPaths.set(deepClone(u, memo), deepClone(route, memo));
    }
  }
  return next;
}

/** Game.update の合間に呼ぶ。進行中の旅の経路探索だけは、Game の外にも作業中の値がある。 */
export function snapshot(game: Game): Checkpoint {
  return { game: copyGame(game), path: deepClone(pathJobState(game.tripPlan?.job)) };
}

/** 同じ写しから何度でも始められる。旅の経路探索の作業場所はページに一つなので、一度に一つのゲームを進める。 */
export function restore(checkpoint: Checkpoint): Game {
  const game = copyGame(checkpoint.game);
  resumePathJob(game.tripPlan?.job, deepClone(checkpoint.path));
  return game;
}
