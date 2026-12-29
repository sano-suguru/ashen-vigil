// 傷の出所も一緒に覚える。討伐した時点では、既に別の装備や能力に替わっていることがある。
// 出所のない火は施設や地形。敵を倒しても主人公の能力を借りない。
import type { AttackKit, Foe } from './types';

/** 炎の強さは発火時に一度だけ決める。隣に燃え移るたびにクリティカルの分を重ねない。 */
export function burn(f: Foe, power: number, kit?: AttackKit): void {
  if (kit) {
    const s = kit.stats;
    power *= 1 + s.burn / 100;
    if (kit.statFlags.burncrit) power *= 1 + s.crit / 100 * (0.6 + s.critDmg / 100);
  }
  if (f.burnT <= 0 || power >= f.burn) {
    f.burn = power;
    f.burnKit = kit;
  }
  f.burnT = Math.max(f.burnT, 4);
}

/** 同じ傷で際限なく削れない。すでに上限まで達している所へかすり傷を重ねても、出所は替えない。 */
export function bleed(f: Foe, power: number, kit?: AttackKit): void {
  if (f.bleedT <= 0) f.bleed = 0;
  const d = Math.min(f.bleed + power * (1 + (kit?.stats.bleed ?? 0) / 100), power * 5);
  if (d > f.bleed) { f.bleed = d; f.bleedKit = kit; }
  f.bleedT = 5;
}

export function rot(f: Foe, power: number, kit?: AttackKit): void {
  if (f.rotT <= 0) f.rot = 0;
  const d = Math.min(f.rot + power * (1 + (kit?.stats.rot ?? 0) / 100), power * 8);
  if (d > f.rot) { f.rot = d; f.rotKit = kit; }
  f.rotT = 6;
}

/** 傷口を開く細工は一定の深さまで。出血の蓄積回数に数えない。 */
export function incise(f: Foe, power: number, duration: number, kit: AttackKit): void {
  if (f.bleedT <= 0 || power > f.bleed) { f.bleed = power; f.bleedKit = kit; }
  f.bleedT = Math.max(duration, f.bleedT);
}
