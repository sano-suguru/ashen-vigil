// 主人公（騎士でない住民が戦う姿。ドット絵の heroSprite）を積み重ねで作る。体と道具は住民の組み立て（resident.ts・
// resgear.ts）のまま、姿は騎士と同じ（立つ 2・歩き 4・攻撃 3・受ける・回避 4（跳び退く 2・前へ踏み込む 2）・怯む・倒れ）。片手武器なら左手に丸盾か松明。
import { laid, add, type Model, type V3 } from './kit';
import { buildRes, fitRig } from './resident';
import { rigHero } from './resgear';
import type { Look } from './resmats';

export type HeroOff = import('./knight').Off;
export const HERO_POSES: [string, number][] = [['idle', 2], ['walk', 4], ['attack', 4], ['attack2', 4], ['attack3', 4], ['block', 1], ['dodge', 4], ['hurt', 1], ['down', 1]];

const cache = new Map<string, Model>();
export type HeroWeapon = 'sword' | 'spear' | 'stick' | 'mace' | 'staff' | 'tool';
export function hero(l: Look, off: HeroOff, pose: string, f: number, r = 1, weapon: HeroWeapon = 'tool'): Model {
  const key = `${JSON.stringify(l)}:${off}:${pose}:${f}:${r}:${weapon}`;
  let m = cache.get(key);
  if (!m) {
    m = pose === 'down' ? laid(buildRes(l, { ...rigHero(l, off, 'down', 0, weapon), weapon }, r), 12) : buildRes(l, { ...rigHero(l, off, pose, f, weapon), weapon }, r);
    if (cache.size > 900) cache.delete(cache.keys().next().value!); // 武器を持つ住民もこの姿で描くので、住民と同じだけ持つ
    cache.set(key, m);
  }
  return m;
}



/** 松明の炎の根元。 */
export function heroFlame(l: Look, off: HeroOff, pose: string, f: number, weapon?: HeroWeapon): V3 | null {
  if (off !== 'torch' || pose === 'down') return null;
  const g = fitRig(l, rigHero(l, off, pose, f, weapon));
  return add(g.handL, [0, 0.2, l.age === 'child' ? 3.2 : 4.4]);
}
