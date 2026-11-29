// 夜の灯り。描画（闇の穴）と、死霊が弱る判定の両方で使う。
import type { Game } from './game';
import { isStanding } from './buildings';
import { lightRadius } from './knight';

export interface LightSource {
  x: number;
  y: number;
  /** 地面からの高さ（描画用）。 */
  z: number;
  r: number;
  /** 揺らぎの強さ。 */
  flicker: number;
  /** 暖色の強さ 0..1。 */
  warm: number;
  /** 死霊を弱らせるか（窓の灯りは弱い）。 */
  power: number;
}

let cache: LightSource[] = [];
let cacheFrame = -1;
let frame = 0;

export function nextLightFrame(): void {
  frame++;
}

export function lightSources(g: Game): LightSource[] {
  if (cacheFrame === frame) return cache;
  cacheFrame = frame;
  const out: LightSource[] = [];
  const k = g.knight;
  if (!k.dead) out.push({ x: k.x, y: k.y, z: 14, r: lightRadius(k), flicker: k.offhand === 'torch' ? 1 : 0.2, warm: k.offhand === 'torch' ? 1 : 0.3, power: k.offhand === 'torch' ? 1.2 : 0.3 });
  for (const b of g.buildings) {
    if (!isStanding(b)) continue;
    if (b.type === 'brazier') out.push({ x: b.x, y: b.y, z: 12, r: 115, flicker: 1, warm: 1, power: 1 });
    else if (b.type === 'watchtower') out.push({ x: b.x, y: b.y, z: 60, r: 140, flicker: 0.8, warm: 1, power: 0.8 });
    else if (b.type === 'chapel') out.push({ x: b.doorX, y: b.doorY - 6, z: 14, r: 105, flicker: 0.4, warm: 0.8, power: 0.7 });
    else if ((b.type === 'house' || b.type === 'storehouse') && b.occupants.length > 0) out.push({ x: b.doorX, y: b.doorY - 8, z: 12, r: 62, flicker: 0.3, warm: 0.9, power: 0.35 });
  }
  for (const r of g.residents) {
    if (!r.alive || r.inside != null) continue;
    if (r.job === 'watchman') out.push({ x: r.x, y: r.y, z: 12, r: 62, flicker: 0.9, warm: 1, power: 0.6 });
  }
  cache = out;
  return out;
}

/** その地点の明るさ（死霊への効き目）0..1。 */
export function lightAt(g: Game, x: number, y: number): number {
  let best = 0;
  for (const l of lightSources(g)) {
    const d = Math.hypot(l.x - x, l.y - y);
    if (d >= l.r) continue;
    best = Math.max(best, (1 - d / l.r) * l.power);
  }
  return Math.min(1, best);
}
