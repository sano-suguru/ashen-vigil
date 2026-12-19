import { AUTOSAVE_KEY } from './game/constants';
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

// 大きな文字列は IndexedDB へ渡す時のコピーも重い。定期保存専用の Worker で書き込む。
let writer: Worker | undefined;
function writeLater(parts: string[], finish: (key?: number) => void): void {
  if (typeof Worker === 'undefined' || !('indexedDB' in globalThis)) return finish();
  try {
    const active = localStorage.getItem(AUTOSAVE_KEY);
    const w = writer ??= new Worker(new URL('./save-worker.ts', import.meta.url), { type: 'module' });
    if (w.onmessage) return finish();
    const timer = setTimeout(() => complete(), 3000);
    function complete(key?: number): void {
      clearTimeout(timer);
      w.onmessage = w.onerror = w.onmessageerror = null;
      if (!key) {
        w.terminate();
        writer = undefined;
      }
      finish(key);
    }
    w.onmessage = e => complete(Number.isSafeInteger(e.data) && e.data > 0 ? e.data : undefined);
    w.onerror = w.onmessageerror = () => complete();
    try { w.postMessage({ parts, active: Number(active) }); }
    catch { complete(); }
  } catch { finish(); }
}

/** 定期保存だけを分割する。世界の切り替えや、タブを隠した時などの即時保存をまたいで古い記録を書かない。 */
export function scheduleAutosave(game: Pick<Game, 'prepareSaveParts' | 'persist' | 'persists'>, allowed: () => boolean): void {
  const serial = game.persists;
  const current = () => serial === game.persists && allowed();
  whenIdle(6, () => {
    if (!current()) return;
    const parts = game.prepareSaveParts();
    if (parts === undefined) return;
    whenIdle(3, () => {
      if (!current()) return;
      writeLater(parts, key => {
        if (current()) game.persist(key === undefined ? parts.join('') : { parts, key });
      });
    });
  });
}
