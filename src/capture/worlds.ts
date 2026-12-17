// 育成直後か、育成した村のセーブデータをロードした直後に、シーン固有の人物や敵を配置する前の世界をキャッシュする。
import { Game, SAVE_VERSION, type SaveData } from '../game/game';
import { World } from '../world/world';
import { snapshot, restore, type Checkpoint } from './checkpoint';
import { grow, type Scene } from './stage';

export function keep<T>(map: Map<string, T>, key: string, value: T, capacity: number) {
  map.delete(key);
  map.set(key, value);
  if (map.size > capacity) map.delete(map.keys().next().value!);
}

export function measured(work: () => void) {
  const start = performance.now();
  work();
  return performance.now() - start;
}

export function worldKey(scene: Scene, day = scene.grow ?? 0) {
  return [scene.seed ?? 12345, scene.birth ?? 'knight', day].join('/') + (day && scene.resumeVillage ? '/save' : '');
}

function readVillage(text: string, seed: number, day: number) {
  try {
    const s: SaveData = JSON.parse(text);
    if (s.version === SAVE_VERSION && s.seed === seed && s.clock.day === day) return s;
  } catch { /* ロードできなければ育成からやり直す。 */ }
}

// シーンの配置に失敗した場合は、同じ村で次に配置が成功するまで書き込み待ちのセーブデータを保持する。
export interface PreparedWorld extends Checkpoint { pendingVillage?: string }

export function prepareWorld(cache: Map<string, PreparedWorld>, scene: Scene, saved?: string) {
  const seed = scene.seed ?? 12345, birth = scene.birth ?? 'knight', day = scene.grow ?? 0;
  const key = worldKey(scene), base = worldKey(scene, 0);
  let worldMs = 0, newGameMs = 0, growthMs = 0, restoreMs = 0, saveMs = 0;
  let game!: Game;
  function create(data?: SaveData) {
    let world!: World;
    worldMs += measured(() => { world = new World(seed); });
    newGameMs += measured(() => { game = new Game(seed, data, { birth }, world); });
  }
  const remember = (id: string, pendingVillage?: string) =>
    measured(() => keep(cache, id, { ...snapshot(game), pendingVillage }, 3));
  const loaded = scene.resumeVillage && saved ? readVillage(saved, seed, day) : undefined;
  const reuse = cache.has(key) ? 'world' : loaded ? 'village' : cache.has(base) ? 'seed' : 'none';
  if (reuse === 'world') {
    restoreMs = measured(() => { game = restore(cache.get(key)!); });
  } else if (loaded) {
    create(loaded);
    saveMs += remember(key);
  } else {
    if (reuse === 'seed') restoreMs = measured(() => { game = restore(cache.get(base)!); });
    else {
      create();
      saveMs += remember(base);
    }
    if (day) {
      growthMs = measured(() => grow(game, day));
      let villageData: string | undefined;
      if (scene.resumeVillage) {
        // ロード時に人物の位置や仕事が変わるため、初回もセーブデータをロードして同じ初期状態から撮影する。
        saveMs += measured(() => { villageData = JSON.stringify(game.save()); });
        create(JSON.parse(villageData!));
      }
      saveMs += remember(key, villageData);
    }
  }
  return { game, reuse, worldMs, newGameMs, growthMs, restoreMs, saveMs };
}
