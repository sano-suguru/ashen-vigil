import { afterEach, expect, test, vi } from 'vitest';
import { scheduleAutosave } from '../../src/autosave';
import { loadSave } from '../../src/game/game';
import { newGame } from '../helpers/game';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function idleQueue() {
  const queue: IdleRequestCallback[] = [];
  vi.stubGlobal('requestIdleCallback', (cb: IdleRequestCallback) => queue.push(cb));
  return (ms = 10, didTimeout = false) => queue.shift()!({ timeRemaining: () => ms, didTimeout });
}

function fakeGame() {
  return { persists: 0, prepareSave: vi.fn(() => 'snapshot'), persist: vi.fn() };
}

test('項目別に変換しても、未定義の省略や引用符・改行を含めて従来の保存文字列と一致する', () => {
  const g = newGame();
  g.residents[0].name = '「雪」"\n\\';
  expect(g.prepareSave()).toBe(JSON.stringify(g.save()));
  g.update(1 / 30, null);
  expect(g.prepareSave()).toBe(JSON.stringify(g.save()));
});

test('記録を作る時と書き込む時を分け、間に住民が動いても作った時点の世界を残す', () => {
  const idle = idleQueue(), g = newGame(), r = g.residents[0];
  const before = g.persists, x = r.x;
  scheduleAutosave(g, () => true);
  idle();
  expect(g.persists).toBe(before);
  r.x += 10;
  idle();
  expect(g.persists).toBe(before + 1);
  expect(loadSave().save?.residents[0].x).toBe(x);
});

test.each([false, true])('世界を切り替えた後は古い記録を書かない（記録作成済み %s）', (prepared) => {
  const idle = idleQueue(), g = fakeGame();
  let allowed = true;
  scheduleAutosave(g, () => allowed);
  if (prepared) idle();
  allowed = false;
  idle();
  expect(g.prepareSave).toHaveBeenCalledTimes(prepared ? 1 : 0);
  expect(g.persist).not.toHaveBeenCalled();
});

test('タブを隠した時の即時保存を、それより古い予約で上書きしない', () => {
  const idle = idleQueue(), g = newGame();
  scheduleAutosave(g, () => true);
  idle();
  g.clock.t++;
  g.persist();
  const saved = g.persists;
  idle();
  expect(g.persists).toBe(saved);
  expect(loadSave().save?.clock.t).toBe(g.clock.t);
});

test('空きが少ない時は待ち、期限を過ぎたら記録と書き込みをそれぞれ一度だけ進める', () => {
  const idle = idleQueue(), g = fakeGame();
  const now = vi.spyOn(performance, 'now').mockReturnValue(0);
  scheduleAutosave(g, () => true);
  now.mockReturnValue(400);
  idle(1);
  expect(g.prepareSave).not.toHaveBeenCalled();
  now.mockReturnValue(501);
  idle(1);
  expect(g.prepareSave).toHaveBeenCalledOnce();
  idle(0);
  expect(g.persist).not.toHaveBeenCalled();
  idle(0, true);
  expect(g.persist).toHaveBeenCalledExactlyOnceWith('snapshot');
});

test('空き時間の通知がない環境でもフレームの中では保存しない', () => {
  vi.useFakeTimers();
  vi.stubGlobal('requestIdleCallback', undefined);
  const g = fakeGame();
  scheduleAutosave(g, () => true);
  expect(g.prepareSave).not.toHaveBeenCalled();
  vi.runAllTimers();
  expect(g.persist).toHaveBeenCalledExactlyOnceWith('snapshot');
});
