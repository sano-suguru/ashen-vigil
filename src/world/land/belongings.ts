import { BUILDING_SCALE } from '../../game/constants';
import type { SpotLook } from '../zone';

// 偶数は拾う前、隣は誰かが持ち去った後。同じ位置と向きに品だけがなくなる。
const LOST = {
  ledger: ['名簿を拾う', 1.41, 0.22],
  ring: ['指輪を拾う', 1.36, -0.18],
  key: ['水門の鍵を拾う', 1.44, 0.29],
  doll: ['布の人形を拾う', 1.34, -0.27],
  tooth: ['巨人の歯を拾う', 1.4, 0.42],
  lens: ['星見の硝子を拾う', 1.49, 0.15],
  seal: ['市門の印を拾う', 1.42, -0.28],
} as const;

export type Belonging = keyof typeof LOST;
export const BELONGINGS = Object.keys(LOST) as Belonging[];
export const sizeOfBelonging = (v: number) => LOST[BELONGINGS[v >> 1]][1];

export function belonging(id: Belonging) {
  const v = BELONGINGS.indexOf(id) * 2, [label, , turn] = LOST[id];
  const look: SpotLook = ['belonging', v, turn], after: SpotLook = ['belonging', v + 1, turn];
  return { label, look, after };
}

// 祭壇は近付ける足元と、品を置ける天板が離れている。仕掛け、灯り、描画で位置を揃える。
export const ALTAR_STEP = 34;
export const ALTAR_TOP = 7 * BUILDING_SCALE;
export const SACRA = ['helm', 'lamp', 'sword'] as const;
export const offering = (i: number, hollow = false): SpotLook => ['offering', i + (hollow ? SACRA.length : 0), 0];
