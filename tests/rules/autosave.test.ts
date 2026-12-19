import { afterEach, expect, test, vi } from 'vitest';
import { scheduleAutosave } from '../../src/autosave';
import { readAutosave } from '../../src/save-store';
import { loadSave } from '../../src/game/game';
import { AUTOSAVE_KEY, SAVE_KEY } from '../../src/game/constants';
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
  return { persists: 0, prepareSaveParts: vi.fn(() => ['snap', 'shot']), persist: vi.fn() };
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
  expect(g.prepareSaveParts).toHaveBeenCalledTimes(prepared ? 1 : 0);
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
  expect(g.prepareSaveParts).not.toHaveBeenCalled();
  now.mockReturnValue(501);
  idle(1);
  expect(g.prepareSaveParts).toHaveBeenCalledOnce();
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
  expect(g.prepareSaveParts).not.toHaveBeenCalled();
  vi.runAllTimers();
  expect(g.persist).toHaveBeenCalledExactlyOnceWith('snapshot');
});

test('書き込みが確定してから番号を残し、待っている間の即時保存を優先する', () => {
  const idle = idleQueue(), g = newGame();
  vi.useFakeTimers();
  vi.stubGlobal('indexedDB', {});
  const worker = { postMessage: vi.fn(), terminate: vi.fn(), onmessage: null as ((e: { data: number }) => void) | null };
  vi.stubGlobal('Worker', class { constructor() { return worker; } });
  function queue() {
    scheduleAutosave(g, () => true);
    idle();
    idle();
  }
  try {
    g.persist();
    const first = localStorage.getItem(SAVE_KEY);
    g.clock.t++;
    queue();
    expect(localStorage.getItem(AUTOSAVE_KEY)).toBeNull();
    expect(worker.postMessage.mock.calls[0][0].parts.join('')).toBe(g.prepareSave());
    worker.onmessage!({ data: 1 });
    expect(localStorage.getItem(AUTOSAVE_KEY)).toBe('1');
    expect(localStorage.getItem(SAVE_KEY)).toBe(first);

    queue();
    expect(worker.postMessage.mock.calls[1][0].active).toBe(1);
    g.clock.t++;
    g.persist();
    worker.onmessage!({ data: 2 });
    expect(localStorage.getItem(AUTOSAVE_KEY)).toBeNull();
    expect(loadSave().save?.clock.t).toBe(g.clock.t);

    // 別のタブで新しい定期保存が確定した時は、遅れて届いた古い応答を無視する。
    queue();
    localStorage.setItem(AUTOSAVE_KEY, '4');
    worker.onmessage!({ data: 3 });
    expect(localStorage.getItem(AUTOSAVE_KEY)).toBe('4');

    // 応答がない場合も、作成時点の記録を即時保存と同じ方法で残す。
    g.clock.t++;
    queue();
    const saved = g.clock.t;
    g.clock.t++;
    vi.runAllTimers();
    expect(worker.terminate).toHaveBeenCalledOnce();
    expect(loadSave().save?.clock.t).toBe(saved);
  } finally {
    // 共有の Worker をテスト後に残さない。
    if (!worker.terminate.mock.calls.length) {
      if (!worker.onmessage) queue();
      vi.runAllTimers();
    }
  }
});

test('定期保存が壊れている場合は直前の即時保存から再開する', () => {
  const g = newGame();
  g.persist();
  g.clock.t++;
  localStorage.setItem(AUTOSAVE_KEY, '1');
  expect(loadSave(g.prepareSave()).save?.clock.t).toBe(g.clock.t);
  expect(loadSave('破損').save?.clock.t).toBe(g.clock.t - 1);
  expect(localStorage.getItem(AUTOSAVE_KEY)).toBeNull();
});

test('番号を書き込めなければ同じ記録を従来のキーに残す', () => {
  const g = newGame(), parts = g.prepareSaveParts()!;
  const put = localStorage.setItem.bind(localStorage);
  vi.spyOn(localStorage, 'setItem').mockImplementation((key, value) => {
    if (key === AUTOSAVE_KEY) throw new Error('容量不足');
    put(key, value);
  });
  g.persist({ parts, key: 3 });
  expect(localStorage.getItem(SAVE_KEY)).toBe(parts.join(''));
});

test('定期保存がない時はデータベースを開かず、開けない時も即時保存を失わない', async () => {
  const open = vi.fn(() => { throw new Error('利用不可'); });
  vi.stubGlobal('indexedDB', { open });
  localStorage.setItem(SAVE_KEY, '以前の記録');
  expect(await readAutosave()).toBeUndefined();
  expect(open).not.toHaveBeenCalled();
  localStorage.setItem(AUTOSAVE_KEY, '3');
  expect(await readAutosave()).toBeUndefined();
  expect(open).toHaveBeenCalledOnce();
  expect(localStorage.getItem(SAVE_KEY)).toBe('以前の記録');
});

test('読み込み中に別のタブが定期保存を更新したら新しい番号を読み直す', async () => {
  const get = vi.fn((key: number) => ({ result: '記録' + key }));
  vi.stubGlobal('indexedDB', {
    open() {
      const tx = { objectStore: () => ({ get }), oncomplete: () => {} };
      const request = { result: { transaction: () => tx, close() {} }, onsuccess: () => {} };
      queueMicrotask(() => {
        request.onsuccess();
        localStorage.setItem(AUTOSAVE_KEY, '2');
        tx.oncomplete();
      });
      return request;
    },
  });
  localStorage.setItem(AUTOSAVE_KEY, '1');
  expect(await readAutosave()).toBe('記録2');
  expect(get.mock.calls).toEqual([[1], [2]]);
});

test('住民の区切りと端数にかかわらず保存する順序・文字列が同じで、後からの変更が混ざらない', () => {
  const g = newGame();
  const residents = Array.from({ length: 257 }, (_, i) => ({ ...g.residents[i % g.residents.length], id: i + 1 }));
  residents[127].name = '雪の「町」🌙",]';
  residents[128].name = '木\\\n[海]';
  for (const count of [0, 1, 127, 128, 129, 256, residents.length]) {
    g.residents = residents.slice(0, count);
    expect(g.prepareSaveParts()?.join('')).toBe(JSON.stringify(g.save()));
  }
  const before = JSON.stringify(g.save());
  const parts = g.prepareSaveParts()!;
  g.residents[128].name = '別の名前';
  expect(parts.join('')).toBe(before);
});

test('探索済みの6マスを下位ビットから順に従来と同じ1文字にまとめる', () => {
  const g = newGame();
  g.explored.fill(0);
  for (let v = 0; v < 64; v++) {
    for (let bit = 0; bit < 6; bit++) g.explored[6 * v + bit] = (v >> bit) & 1;
  }
  g.explored[g.explored.length - 1] = 1;
  const encoded = g.save().explored;
  expect(encoded.length).toBe(Math.ceil(g.explored.length / 6));
  expect(encoded.slice(0, 64)).toBe(Array.from({ length: 64 }, (_, v) => String.fromCharCode(48 + v)).join(''));
  expect(encoded.charCodeAt(encoded.length - 1)).toBe(48 + (1 << ((g.explored.length - 1) % 6)));
});
