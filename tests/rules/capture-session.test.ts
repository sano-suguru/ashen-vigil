import { afterEach, expect, test, vi } from 'vitest';
import { Session } from '../../src/capture/session';
import { lightTime } from '../../src/capture/stage';
import type { Game } from '../../src/game/game';
import { Camera } from '../../src/render/camera';
import type { FrameControl, Renderer } from '../../src/render/renderer';
import type { UI } from '../../src/ui/ui';

// ブラウザは立ち上げず、同じ撮影ページに繰り返し命令する。描画への受け渡しまでを調べる。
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
    paneHidden: () => false,
  } as unknown as Renderer;
  const ui = { closeModal() {}, resetWorld() {} } as unknown as UI;
  return { page: new Session(renderer, ui), seen };
}
afterEach(() => { vi.unstubAllGlobals(); });

test('途中の指示が失敗したら元の時点とカメラを保ち、再試行や保存後に指示が消えない', async () => {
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

test('光だけ夜にした時は、描かないコマでも夜の演出に進み、足跡とゲームは昼の時計を使う', async () => {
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

test('全面を覆う題字の背後の人物・建物は画面内に数えない', () => {
  const { page } = recording();
  vi.stubGlobal('getComputedStyle', () => ({ visibility: 'hidden' }));
  vi.stubGlobal('document', { querySelector: () => null });
  page.load({ name: 'title', duration: 1, preset: 'title', camera: { target: 'hero' } });
  expect(page.inspect({ visible: true })).toMatchObject({ heroVisible: false, visibleEnemies: 0,
    visibleResidents: 0, visibleBuildings: 0, actors: [], buildings: [] });
  expect(page.frame(30, 'page').meta).toMatchObject({ heroVisible: false, visibleEnemies: 0 });
  expect(page.seek(42, { peak: true }).peak?.count).toBe(0);
});

test('実時間の再生で失敗した後も、明示的な復元では前の失敗を持ち越さない', () => {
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

test('育成後の普通の保存から始める時は、作った回と再起動して読む回が同じ結果になる', async () => {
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

test('途中から半速で同じ区間を繰り返し、出来事を重ねずに最後のコマで止まる', async () => {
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
