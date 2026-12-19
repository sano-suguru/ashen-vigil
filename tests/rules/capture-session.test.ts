import { afterEach, expect, test, vi } from 'vitest';
import { Session } from '../../src/capture/session';
import { lightTime } from '../../src/capture/stage';
import type { Game } from '../../src/game/game';
import { Camera } from '../../src/render/camera';
import type { FrameControl, Renderer } from '../../src/render/renderer';
import type { UI } from '../../src/ui/ui';

// ブラウザを起動せずに同じ撮影セッションで複数のコマンドを実行し、描画処理に渡される値を検証する。
function recording() {
  vi.stubGlobal('innerWidth', 640);
  vi.stubGlobal('innerHeight', 360);
  const seen: { display: number; clock: number; night: number }[] = [];
  const renderer = {
    cam: Object.assign(new Camera(), { w: 640, h: 360 }),
    setWorld(g: Game, control: FrameControl) {
      control.step = (_time: number, _dt: number, clock = g.clock.t) => {
        seen.push({ display: g.clock.t, clock, night: lightTime(g, 'night') });
      };
      control.save = () => () => {};
    },
    newCameraMotion: () => ({ activate() {}, retain() {} }),
    paneHidden: () => false,
  } as unknown as Renderer;
  const ui = { closeModal() {}, resetWorld() {} } as unknown as UI;
  return { page: new Session(renderer, ui), seen };
}
afterEach(() => { vi.unstubAllGlobals(); });

test('途中のアクションが失敗しても元の時刻とカメラ設定が保たれ、再試行や保存後もアクションが残る', async () => {
  const { page } = recording();
  page.load({ name: 'mistake', duration: 2, actions: [
    { at: 0.1, building: { id: 99999999, op: 'break' } },
  ] });
  page.setCamera({ target: 'hero', angle: 35 });
  page.seek(3);
  const before = page.recipe(), digest = await page.digest();
  expect(() => page.seek(12)).toThrow(/建物/);
  expect(page.recipe()).toEqual(before);
  expect(await page.digest()).toBe(digest);
  page.save('previous');
  expect(() => page.seek(6)).toThrow(/建物/);
  expect(page.restore('previous')?.tick).toBe(3);
  expect(() => page.seek(6)).toThrow(/建物/);
  expect(page.seek(5).tick).toBe(5);
});

test('照明だけ夜にすると、描画を省いたフレームでも夜の演出が進み、足跡とゲームの更新には昼の時刻が使われる', async () => {
  const { page, seen } = recording();
  page.load({ name: 'light', duration: 1, time: 'noon', light: 'night' });
  page.seek(6);
  const digest = await page.digest();
  expect(seen).toHaveLength(7);
  expect(seen.every(s => s.display === s.night && s.clock < s.night)).toBe(true);
  expect(seen[6].clock).toBeGreaterThan(seen[0].clock);
  page.load({ name: 'light', duration: 1, time: 'noon' });
  page.seek(6);
  expect(await page.digest()).toBe(digest);
});

test('同じ時刻の構図をまとめて準備しても追従・演出の更新回数・シミュレーション結果が単独撮影と一致する', async () => {
  const { page, seen } = recording();
  const scene = { name: 'cameras', duration: 2, camera: { target: 'hero', lag: 0.15, keys: [{ time: 1, frame: 0.4 }] } };
  const cameras = [{ angle: 38 }, { angle: 152, anchor: [0.4, 0.6] as [number, number] }];
  const expected = [];
  for (const camera of cameras) {
    page.load(scene);
    page.setCamera(camera);
    page.seek(18);
    expected.push(page.inspect());
  }
  const digest = await page.digest(), original = page.recipe();
  seen.length = 0;
  page.prepareCameras(18, scene.camera, cameras);
  expect(seen).toHaveLength(19 * 2);
  for (const [index, info] of expected.entries()) {
    page.useCamera(index);
    expect(page.inspect()).toEqual(info);
    expect(await page.digest()).toBe(digest);
  }
  expect(() => page.useCamera(0)).toThrow(/準備/);
  expect(() => page.prepareCameras(60, scene.camera, [{ target: 'enemy:9999999' }, {}])).toThrow();
  expect(page.recipe()).toEqual(original);
  expect(await page.digest()).toBe(digest);
  page.prepareCameras(18, scene.camera, cameras);
  page.seek(19);
  expect(() => page.useCamera(0)).toThrow(/準備/);
  page.prepareCameras(18, scene.camera, cameras);
  page.load(scene);
  expect(() => page.useCamera(1)).toThrow(/準備/);
});

test('全面を覆う題字の背後の人物・建物は画面内に数えない', () => {
  const { page } = recording();
  vi.stubGlobal('getComputedStyle', () => ({ visibility: 'hidden' }));
  vi.stubGlobal('document', { querySelector: () => null });
  page.load({ name: 'title', duration: 1, preset: 'title', camera: { target: 'hero' } });
  expect(page.inspect({ visible: true })).toMatchObject({ heroVisible: false, visibleEnemies: 0, enemyOverlap: 0,
    visibleResidents: 0, visibleBuildings: 0, actors: [], buildings: [] });
  expect(page.frame(30, 'page').meta).toMatchObject({ heroVisible: false, visibleEnemies: 0, enemyOverlap: 0 });
  expect(page.seek(42, { peak: true }).peak?.count).toBe(0);
});

test('リアルタイム再生で失敗しても、明示的に復元すると再生エラーがクリアされる', () => {
  const { page } = recording();
  let play!: () => void, now = 0;
  vi.stubGlobal('window', { clearInterval() {}, setInterval(cb: () => void) { play = cb; return 1; } });
  vi.stubGlobal('performance', { now: () => now });
  const start = page.load({ name: 'good', duration: 1 });
  expect(start.generationMs).toBe(start.worldMs + start.newGameMs);
  expect(page.load(start.scene)).toMatchObject({ reuse: 'scene', worldMs: 0, newGameMs: 0, growthMs: 0 });
  page.save('safe');
  page.load({ name: 'mistake', duration: 1, actions: [{ at: 0.1, building: { id: 99999999, op: 'break' } }] });
  page.resume(1);
  now = 150;
  play();
  expect(page.info().playing).toBe(false);
  expect(page.restore('safe')?.scene.name).toBe('good');
  expect(page.seek(7).tick).toBe(7);
});

test('再生の停止理由を取得でき、メモリ上にスナップショットがなくても保存した条件から再撮影できる', async () => {
  const { page } = recording();
  const runtime = { call: (name: keyof Session, ...args: unknown[]) => Reflect.apply(page[name], page, args) };
  const { visit } = await vi.importActual<{
    visit(rt: typeof runtime, recipe: ReturnType<Session['recipe']>): Promise<unknown>;
  }>('../../tools/capture/explore.mjs');
  let play!: () => void, now = 0;
  vi.stubGlobal('window', { clearInterval() {}, setInterval(cb: () => void) { play = cb; return 1; } });
  vi.stubGlobal('performance', { now: () => now });
  page.load({ name: 'good', duration: 1 });
  page.seek(7);
  const saved = page.recipe();
  page.load({ name: 'mistake', duration: 1, actions: [{ at: 0.1, building: { id: 99999999, op: 'break' } }] });
  page.resume(1);
  now = 150;
  play();
  const status = page.info();
  expect(page.restore('safe')).toBeNull();
  // ディスクからの restore、候補を選ぶ pick、撮り直す replay は、どれも visit から再開する。
  await visit(runtime, saved);
  expect(status).toMatchObject({ playing: false, playError: expect.stringMatching(/建物/) });
  expect(page.recipe()).toEqual(saved);
  expect(page.info()).toMatchObject({ playError: undefined });
});

test('育成済みの村を通常のセーブデータから読み込む場合、初回と再起動後の結果が一致する', async () => {
  const scene = { name: 'grown', duration: 2, grow: 1, resumeVillage: true };
  const { page } = recording();
  expect(() => page.load({ ...scene, grow: 0 })).toThrow(/grow/);
  const first = page.load(scene);
  expect(first.villageData).toBeTypeOf('string');
  expect(first.reuse).toBe('none');
  page.seek(60);
  const digest = await page.digest();
  const again = recording().page;
  const second = again.load(scene, first.villageData);
  expect(second).toMatchObject({ reuse: 'village', growthMs: 0 });
  expect(second.villageData).toBeUndefined();
  again.seek(60);
  expect(await again.digest()).toBe(digest);
  expect(again.load({ ...scene, time: 'noon' })).toMatchObject({ reuse: 'world', worldMs: 0, growthMs: 0 });
  // 育てた時点からそのまま続ける指定とは区別する。
  expect(page.load({ ...scene, resumeVillage: false })).toMatchObject({ reuse: 'seed' });
  expect(page.load(scene)).toMatchObject({ reuse: 'world', growthMs: 0 });
});

test('配置に失敗しても育成済みの村が一度だけ返され、キャッシュを削除した後は同じシーンでも村が再生成される', () => {
  const { page } = recording();
  const scene = { name: 'grown', duration: 2, grow: 1, resumeVillage: true };
  const key = page.villageKey(scene);
  expect(key).toBeTypeOf('string');
  expect(() => page.load({ ...scene, buildings: [{ id: 99999999, op: 'break' }] })).toThrow(/建物/);
  // 撮影プロセスでは villageKey が返された場合だけ村のセーブデータを受け取り、ディスクに保存する。
  expect(page.villageKey(scene)).toBe(key);
  const corrected = page.load(scene);
  expect(corrected).toMatchObject({ reuse: 'world', growthMs: 0, villageData: expect.any(String) });
  expect(page.villageKey(scene)).toBeUndefined();
  expect(page.load(scene).villageData).toBeUndefined();
  page.clear();
  expect(page.villageKey(scene)).toBe(key);
  expect(page.load(scene)).toMatchObject({ reuse: 'none', villageData: expect.any(String) });
});

test('同じ区間を途中から半速で繰り返し再生してもイベントが重複せず、最終フレームで停止する', async () => {
  const { page } = recording();
  let play!: () => void, now = 0;
  vi.stubGlobal('window', { clearInterval() {}, setInterval(cb: () => void) { play = cb; return 1; } });
  vi.stubGlobal('performance', { now: () => now });
  page.load({ name: 'loop', duration: 2, actions: [{ at: 0.6, die: true }] });
  page.seek(30);
  page.resume(0.5, 2, 0.5);
  now = 500;
  play();
  expect(page.info()).toMatchObject({ playing: true, tick: 45 });
  const middle = await page.digest();
  expect(page.events().some(e => e.type === 'death')).toBe(true);
  now = 1000;
  play();
  expect(page.info()).toMatchObject({ playing: true, tick: 30 });
  expect(page.events().some(e => e.type === 'death')).toBe(false);
  now = 1500;
  play();
  expect(await page.digest()).toBe(middle);
  now = 2000;
  play();
  expect(page.info()).toMatchObject({ playing: false, tick: 60 });
  expect(page.events().filter(e => e.type === 'death')).toHaveLength(1);
});
