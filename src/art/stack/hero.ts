// 主人公（騎士でない住民が戦う姿。ドット絵の heroSprite）を積み重ねで作る。体と道具は住民の組み立て（resident3d.ts・
// resgear.ts）のまま、姿は騎士と同じ（立つ 2・歩き 4・攻撃 3・受ける・身をかわす・怯む・倒れ）。左手に丸盾か松明。
import { laid, add, type Model, type V3 } from './kit';
import { buildRes, sickSpots } from './resident';
import { rigHero } from './resgear';
import type { Look } from './resmats';

export type HeroOff = 'shield' | 'torch';
export const HERO_POSES: [string, number][] = [['idle', 2], ['walk', 4], ['attack', 3], ['block', 1], ['dodge', 1], ['hurt', 1], ['down', 1]];

const cache = new Map<string, Model>();
export type HeroWeapon = 'sword' | 'spear' | 'stick' | 'tool';
export function hero(l: Look, off: HeroOff, pose: string, f: number, r = 1, weapon: HeroWeapon = 'tool'): Model {
  const key = `${JSON.stringify(l)}:${off}:${pose}:${f}:${r}:${weapon}`;
  let m = cache.get(key);
  if (!m) {
    m = pose === 'down' ? laid(buildRes(l, { ...rigHero(l, off, 'down', 0), weapon }, r), 12) : buildRes(l, { ...rigHero(l, off, pose, f), weapon }, r);
    if (l.sick) sickSpots(m);
    if (cache.size > 400) cache.delete(cache.keys().next().value!);
    cache.set(key, m);
  }
  return m;
}

/** 攻撃 2 コマ目の軌跡：右の脇から、体の前を水平に左へ薙ぐ（騎士の軌跡を住民の背丈に合わせて小さく）。 */
export function heroTrail(l: Look, pose: string, f: number): { p: V3; w: number }[] | null {
  if (pose !== 'attack' || f !== 1) return null;
  const c: V3 = [0, 0.8, l.sex === 'f' ? 12.6 : 13.4];
  const n = (v: V3): V3 => { const k = Math.hypot(...v); return [v[0] / k, v[1] / k, v[2] / k]; };
  const e1 = n([-1, 0.05, 0.18]), e2 = n([0, 1, -0.12]);
  const out: { p: V3; w: number }[] = [];
  for (let i = 0; i <= 24; i++) {
    const t = i / 24, a = t * 2.9, th = 0.6 + 2.2 * Math.sin(t * Math.PI), rr = 8.2 - th / 2;
    out.push({ p: add(c, add(e1.map((v) => v * Math.cos(a) * rr) as V3, e2.map((v) => v * Math.sin(a) * rr) as V3)), w: th });
  }
  return out;
}

/** 松明の炎の根元。 */
export function heroFlame(l: Look, off: HeroOff, pose: string, f: number): V3 | null {
  if (off !== 'torch' || pose === 'down') return null;
  const g = rigHero(l, off, pose, f);
  return add(g.handL, [0, 0.2, 4.4]);
}
