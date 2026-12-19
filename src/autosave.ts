import type { Game } from './game/game';

// 空き時間が短ければ次へ譲る。重い場面が続いても期限を延ばさない。
function whenIdle(neededMs: number, run: () => void): void {
  if (typeof requestIdleCallback !== 'function') {
    setTimeout(run, 0);
    return;
  }
  const end = performance.now() + 500;
  function attempt(deadline: IdleDeadline): void {
    const left = end - performance.now();
    if (deadline.didTimeout || left <= 0 || deadline.timeRemaining() >= neededMs) run();
    else requestIdleCallback(attempt, { timeout: Math.ceil(left) });
  }
  requestIdleCallback(attempt, { timeout: 500 });
}

/** 定期保存だけを分割する。世界の切り替えや、タブを隠した時などの即時保存をまたいで古い記録を書かない。 */
export function scheduleAutosave(game: Pick<Game, 'prepareSave' | 'persist' | 'persists'>, allowed: () => boolean): void {
  const serial = game.persists;
  const current = () => serial === game.persists && allowed();
  whenIdle(6, () => {
    if (!current()) return;
    const snapshot = game.prepareSave();
    if (snapshot === undefined) return;
    whenIdle(3, () => {
      if (current()) game.persist(snapshot);
    });
  });
}
