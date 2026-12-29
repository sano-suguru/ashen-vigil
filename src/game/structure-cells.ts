// 建てる時と、攻城の一撃が手前の施設に届くか調べる時で、同じ輪郭を使う。
import type { BuildKind } from './types';
import { BUILDS } from './builds';
import { footprint, eachFootCell, roundOf } from './footprint';
import { CELL, GRID_W, GRID_H } from './constants';
import { hypot } from '../core/math';

export function structureCells(kind: BuildKind, x: number, y: number, rot: number, f: (k: number) => void): void {
  const d = BUILDS[kind], fp = footprint(`${d.model}:${d.variant}`);
  if (kind === 'spikes') return;
  if (fp) { eachFootCell(fp, x, y, rot, f); return; }
  // 弩や灯のような小さな物は、焼いた足あとを持たず、軸のまわりの円だけを占める（区画の小物と同じ決まり）。
  const r = roundOf({ kind: d.model, variant: d.variant }) ?? 5;
  for (let gy = Math.floor((y - r) / CELL); gy <= Math.floor((y + r) / CELL); gy++) for (let gx = Math.floor((x - r) / CELL); gx <= Math.floor((x + r) / CELL); gx++) if (hypot((gx + 0.5) * CELL - x, (gy + 0.5) * CELL - y) <= r + CELL * 0.4 && gx >= 0 && gy >= 0 && gx < GRID_W && gy < GRID_H) f(gx + gy * GRID_W);
}
