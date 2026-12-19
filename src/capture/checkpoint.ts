// Game.save では飛翔中の矢や見張りの配置、戦闘中の AI の状態が失われ、ロード時に主人公や住民の位置も変わる。
// 撮影用チェックポイントはページのメモリ内に限定し、プレイヤーのセーブデータから分離する。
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

// 生成後に変化しない地形・川・町のレイアウトを共有する。ground と nav は開拓・伐採・門の開閉で変化する。
// sceneItems は集落の拡張で変化する。cliffs はコピー後の props を参照する必要がある。
const fixed: readonly (keyof World)[] = [
  'terrain', 'water', 'rivers', 'lakes', 'outlet', 'bridges', 'fords', 'oldRoads', 'terraces',
  'history', 'towns', 'starts', 'holy', 'anchors', 'scenes', 'siteLore', 'lore', 'traits', 'mods',
];

function copyGame(g: Game): Game {
  const next = Object.create(Object.getPrototypeOf(g)) as Game;
  const memo = new Map<unknown, unknown>([[g, next]]);
  const w = g.world;
  for (const k of fixed) memo.set(w[k], w[k]);
  // 木や岩の資源量は変化する。props の各要素はプリミティブ型の値しか持たないため、memo に登録せず浅くコピーする。
  memo.set(w.props, w.props.map((p) => ({ ...p })));
  // 計測とイベントのコールバックは呼び出し側で再設定する。人物とインデックス、矢と fx の参照関係は一括コピーで維持する。
  const state = { ...g, timing: null, onCapture: undefined, undeadPaths: undefined };
  const cost = wallCostOf.bind(undefined, next); // クロージャが memo を介して元の世界を保持するのを防ぐ。
  function bind(name: string) {
    // 計算中のフローフィールドも、コピー先の Game から柵の HP を取得するようにする。
    if (name === 'wallCost') return cost;
    throw new Error(`撮影の保存対象に未対応の関数があります（${name}）。`);
  }
  Object.assign(next, deepClone(state, memo, { bind }));

  // WeakMap は列挙できないため、次の AI の判断に必要なキーと値だけを同じ memo でコピーする。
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

/** Game.update の合間に呼ぶ。旅の経路探索は Game 外の作業バッファも保存する。 */
export function snapshot(game: Game): Checkpoint {
  return { game: copyGame(game), path: deepClone(pathJobState(game.tripPlan?.job)) };
}

/** 復元時もコピーし、同じチェックポイントを再利用する。経路探索のバッファはページ内で共有するため、同時に進めるゲームは一つに限る。 */
export function restore(checkpoint: Checkpoint): Game {
  const game = copyGame(checkpoint.game);
  resumePathJob(game.tripPlan?.job, deepClone(checkpoint.path));
  return game;
}
