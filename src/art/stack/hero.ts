// 主人公（騎士でない住民が戦う姿。ドット絵の heroSprite）を積み重ねで作る。体と道具は住民の組み立て（resident.ts・
// resgear.ts）のまま、姿は騎士と同じ（立つ 2・歩き 4・攻撃 3・受ける・回避 4（跳び退く 2・前へ踏み込む 2）・怯む・倒れ）。片手武器なら左手に丸盾か松明。
import { laid, add, swingTrail, thrustTrail, type Model, type V3 } from './kit';
import { buildRes, sickSpots, wounded, fitRig } from './resident';
import { rigHero, swordLength } from './resgear';
import type { Look } from './resmats';

export type HeroOff = import('./knight').Off;
export const HERO_POSES: [string, number][] = [['idle', 2], ['walk', 4], ['attack', 4], ['attack2', 4], ['attack3', 4], ['block', 1], ['dodge', 4], ['hurt', 1], ['down', 1]];

const cache = new Map<string, Model>();
export type HeroWeapon = 'sword' | 'spear' | 'stick' | 'mace' | 'staff' | 'tool';
export function hero(l: Look, off: HeroOff, pose: string, f: number, r = 1, weapon: HeroWeapon = 'tool'): Model {
  const key = `${JSON.stringify(l)}:${off}:${pose}:${f}:${r}:${weapon}`;
  let m = cache.get(key);
  if (!m) {
    m = pose === 'down' ? laid(buildRes(l, { ...rigHero(l, off, 'down', 0, weapon), weapon }, r), 12) : buildRes(l, { ...(l.hurt ? wounded(l, pose, rigHero(l, off, pose, f, weapon)) : rigHero(l, off, pose, f, weapon)), weapon }, r);
    if (l.sick) sickSpots(m);
    if (cache.size > 900) cache.delete(cache.keys().next().value!); // 武器を持つ住民もこの姿で描くので、住民と同じだけ持つ
    cache.set(key, m);
  }
  return m;
}

/**
 * 攻撃 2 フレーム目の軌跡：振りかぶった姿から打つ姿まで、手の物の先が通った跡（騎士と同じ考え）。
 * 長さは手の物ごと（剣・槍・棒・務めの道具）。
 */
export function heroTrail(l: Look, off: HeroOff, weapon: HeroWeapon, pose: string, f: number): { p: V3; w: number }[] | null {
  if (!pose.startsWith('attack') || f !== 1) return null;
  const a = fitRig(l, rigHero(l, off, pose, 0, weapon)), b = fitRig(l, rigHero(l, off, pose, 1, weapon));
  if (b.thrust) return thrustTrail(b.handR, b.tool, heroTip(l, weapon, off));
  return swingTrail(a.handR, a.tool, b.handR, b.tool, heroTip(l, weapon, off), pose === 'attack3' ? 6 : 3.2); // 三段目の薙ぎは太く
}

/** 主人公の手の物の先までの長さ（resgear の heroGear で描く物と同じ）。 */
function heroTip(l: Look, weapon: HeroWeapon, off: HeroOff): number {
  const kid = l.age === 'child';
  if (weapon === 'sword') return swordLength(kid, off);
  if (weapon === 'spear') return 12.6;
  if (weapon === 'mace') return 10;
  if (weapon === 'staff') return 12;
  // 棒は resgear の stick：子どもは 9、大人は既定の 11.6（行商人の杖も同じ）。
  if (weapon === 'stick' || kid) return kid ? 9 : 11.6;
  switch (l.job) {
    case 'watchman': case 'knight': return 12.6;
    case 'farmer': case 'gravekeeper': return 8;
    case 'carpenter': case 'blacksmith': return 5.6;
    case 'herbalist': case 'bellringer': case 'exorcist': return 4.5;
    case 'peddler': return 11.6;
    default: return 7.6; // 斧（resgear の axe）の頭まで
  }
}

/** 松明の炎の根元。 */
export function heroFlame(l: Look, off: HeroOff, pose: string, f: number, weapon?: HeroWeapon): V3 | null {
  if (off !== 'torch' || pose === 'down') return null;
  const g = fitRig(l, rigHero(l, off, pose, f, weapon));
  return add(g.handL, [0, 0.2, l.age === 'child' ? 3.2 : 4.4]);
}
