import type { Game } from '../game/game';
import { WALL_BONE, WALL_BRICK, WALL_EARTH, WALL_HEWN, WALL_PLANK, WALL_SLAG, type Zone } from '../world/zone';

// 通りを舗装してもその下の土は畑と同じ。音は土の種類より、建物と実際に残っている物を優先する。
export type Room = 'street' | 'vault' | 'drain' | 'earth' | 'timber' | 'shaft' | 'brick' | 'kiln' | 'bones' | 'paper';
export type Source = 'tendon' | 'floats' | 'grit';
export interface Nearby { kind: Source; pan: number; volume: number }
export const reflection: Record<Room, number> = {
  street: 0.08, vault: 0.27, drain: 0.23, earth: 0.025, timber: 0.06,
  shaft: 0.18, brick: 0.12, kiln: 0.09, bones: 0.064, paper: 0.04,
};

export function chamber(z: Pick<Zone, 'id' | 'indoor' | 'wall'>, city: boolean): Room | undefined {
  switch (z.id) {
    case 'cistern': case 'inndeep': case 'fortmid': case 'abbeydeep': case 'bridgedeep': return 'drain';
    case 'namestore': case 'schoolhouse': case 'cryptmid': return 'paper';
    case 'cathedral': return 'vault';
  }
  if (!z.indoor) return city ? 'street' : undefined;
  switch (z.wall) {
    case WALL_PLANK: return 'timber';
    case WALL_HEWN: return 'shaft';
    case WALL_EARTH: return 'earth';
    case WALL_BRICK: return 'brick';
    case WALL_BONE: return 'bones';
    case WALL_SLAG: return 'kiln';
    default: return 'vault';
  }
}

// 街道の弩や網はカメラの外からも辿れる。回収したら音もなくなる。
// 聖都は葬列の車軸と鐘そのものが鳴るので、別の道しるべを足さない。
export function nearby(g: Pick<Game, 'zone' | 'hero' | 'flags' | 'mechState'>, pan: (x: number, y: number) => number): Nearby | undefined {
  const { zone, hero: h, flags: f } = g;
  let key: string, kind: Source, far: number;
  if (zone.id === 'field' && !f['field/slack'] && !f['salvage:field']) {
    // 発射の直前は引き絞る音を聞かせる。
    if (g.mechState.reload > 3.7) return;
    key = 'string'; kind = 'tendon'; far = 414;
  } else if (zone.id === 'marsh' && !f['salvage:marsh']) {
    key = 'fishnet'; kind = 'floats'; far = 477;
  } else if (zone.id === 'high' && !f['salvage:high']) {
    if (g.mechState.squall > 0.16) return;
    key = 'brick'; kind = 'grit'; far = 382;
  } else return;
  const p = zone.marks.get(key);
  if (!p) return;
  const d = Math.hypot(p.x - h.x, p.y - h.y);
  if (d >= far) return;
  return { kind, pan: pan(p.x, p.y) * 0.84, volume: 0.04 + (1 - d / far) * 0.127 };
}

interface Hiss {
  type: BiquadFilterType; start?: number; f0: number; f1?: number; f2?: number;
  dur: number; gain: number; attack: number; q: number; brown?: boolean;
}
interface Ring {
  type: OscillatorType; start?: number; f0: number; f1?: number; dur: number; gain: number; attack: number;
}

export function buildingSound(kind: Room | Source, noise: (p: Hiss) => void, tone: (p: Ring) => void): void {
  const r = 0.88 + Math.random() * 0.24;
  switch (kind) {
    case 'street': {
      // 上階の雨戸。錆びた軸が静かになったところで風が戸を戻す。
      noise({ type: 'bandpass', f0: 415 * r, f1: 991, f2: 664, q: 17, gain: 0.24, attack: 0.28, dur: 0.73 });
      for (const start of [0.65, 0.74]) {
        const first = start < 0.7;
        noise({ start, type: 'lowpass', f0: 1230, f1: 340, q: 1, gain: first ? 0.49 : 0.16, attack: 0.018, dur: 0.19 });
        tone({ start, type: 'sine', f0: 166 * r, f1: 113, gain: first ? 0.28 : 0.09, attack: 0.009, dur: 0.21 });
      }
      break;
    }
    case 'vault':
      // 石造の丸天井から落ちた漆喰が、床で細かく砕ける。
      for (const [start, n] of [[0.03, 1], [0.32, 0.5], [0.61, 0.23]]) {
        noise({ start, type: 'highpass', f0: 2060, f1: 590, q: 0.8, attack: 0.017, dur: 0.42, gain: 0.24 * n });
        noise({ start: start + 0.03, type: 'bandpass', f0: 590 * r, f1: 241, q: 1.4, attack: 0.026, dur: 0.43, gain: 0.61 * n });
      }
      break;
    case 'paper':
      noise({ type: 'highpass', f0: 3400, f1: 1400, q: 0.7, attack: 0.41, dur: 0.94, gain: 0.13 });
      for (const start of [0.52, 0.68, 0.86, 1.16]) noise({ start, type: 'bandpass', f0: 760, f1: 3020 * r, q: 1.6, attack: 0.036, dur: 0.13, gain: 0.22 });
      break;
    case 'drain':
      // 低い唸りの後に、水圧が抜けて空気が逃げる。
      noise({ type: 'lowpass', f0: 127, f1: 448, f2: 169, q: 3.8, attack: 0.8, dur: 2.1, gain: 0.6, brown: true });
      noise({ start: 0.84, type: 'bandpass', f0: 349, f1: 1914, q: 0.57, gain: 0.48, attack: 0.08, dur: 0.62 });
      for (const start of [1.08, 1.11, 1.16, 1.32]) {
        const f = 101 + Math.random() * 108;
        tone({ start, type: 'sine', f0: f, f1: f * 1.94, attack: 0.006, dur: 0.081, gain: 0.29 });
      }
      break;
    case 'earth':
      for (let i = 0; i < 8; i++)
        noise({ start: i ** 1.25 * 0.074 * r, type: 'bandpass', f0: 815 + Math.random() * 1531, f1: 439, q: 1, gain: 0.29 - i * 0.023, attack: 0.024, dur: 0.18 });
      break;
    case 'timber':
      // 支えの木が撓み、板が一本ずつ軋む。
      for (const start of [0, 0.31, 0.88]) {
        const f = 277 * r - start * 109;
        noise({ start: start + 0.026, type: 'lowpass', f0: 668, f1: 222, q: 2, dur: 0.16, attack: 0.013, gain: 0.52 });
        noise({ start, type: 'bandpass', f0: f, f1: f * 1.11, q: 10, gain: 1.19, attack: 0.11, dur: 0.65, brown: true });
        for (let i = 0; i < 7; i++) {
          const voice = f * (1.72 - 0.027 * i);
          noise({ start: start + i * 0.025 * r, type: 'bandpass', f0: voice, f1: voice * 0.91, q: 2.9 + i, gain: 0.82 - i * 0.087, dur: 0.076, attack: 0.007 });
        }
      }
      break;
    case 'shaft':
      noise({ type: 'lowpass', f0: 190, f1: 470, f2: 210, q: 1.63, brown: true, dur: 1.67, gain: 0.61, attack: 0.46 });
      for (const start of [0.47, 0.67, 1.44]) noise({ start, type: 'bandpass', f0: 583 * r, f1: 153, q: 2, gain: 0.52, attack: 0.04, dur: 0.43 });
      break;
    case 'brick':
      for (const start of [0, r * 0.67, r * 0.86]) {
        const f = 475 + 370 * Math.random();
        tone({ start, type: 'sine', f0: f, f1: f * 1.93, dur: 0.049, gain: 0.154, attack: 0.003 });
        noise({ start, type: 'bandpass', f0: f * 1.72, q: 0.61, gain: 0.36, dur: 0.081, attack: 0.006 });
        noise({ start: start + 0.052, type: 'highpass', f0: 2471, q: 0.7, gain: 0.065, dur: 0.099, attack: 0.007 });
      }
      break;
    case 'kiln':
      noise({ type: 'bandpass', f0: 308 * r, f1: 760 * r, f2: 151, q: 4.7, gain: 0.29, dur: 1.91, attack: 0.87 });
      for (const start of [0.84, 0.88, 1.06, 1.47]) noise({ start, type: 'highpass', f0: 2411, q: 0.6, gain: 0.21, dur: 0.054, attack: 0.003 });
      break;
    case 'bones':
      for (const start of [0.02, 0.19, 0.29, 0.52, 0.58]) {
        const f = 661 + Math.random() * 577;
        const knock = start * r + Math.random() * 0.023;
        noise({ start: knock, type: 'bandpass', f0: 2100, f1: 710, q: 1, gain: 0.55, dur: 0.044, attack: 0.002 });
        noise({ start: knock + 0.011, type: 'bandpass', f0: f * 0.59, q: 2.4, gain: 0.41, dur: 0.095, attack: 0.002 });
        tone({ start: knock, type: 'sine', f0: f * 1.89, dur: 0.034, gain: 0.067, attack: 0.001 });
      }
      break;
    case 'tendon':
      noise({ type: 'bandpass', f0: 513, f1: 1079, q: 6, gain: 0.24, attack: 0.21, dur: 0.53 });
      for (const f of [72, 147, 214]) tone({ start: 0.34, type: 'triangle', f0: f * r, f1: f * r * 0.94, attack: 0.009, dur: 0.87, gain: 0.14 });
      break;
    case 'floats':
      for (const start of [0, 0.48, 0.61]) {
        tone({ start, type: 'sine', f0: 254 * r, f1: 237, dur: 0.068, gain: 0.134, attack: 0.004 });
        noise({ start: start + 0.011, type: 'bandpass', f0: 936, f1: 427, q: 1.3, dur: 0.08, gain: 0.51, attack: 0.002 });
      }
      noise({ start: 0.65, type: 'highpass', f0: 4618, f1: 1492, q: 0.5, dur: 0.39, gain: 0.11, attack: 0.043 });
      break;
    case 'grit':
      noise({ type: 'highpass', f0: 2080, f1: 811, q: 0.56, dur: 0.92, gain: 0.16, attack: 0.19 });
      noise({ start: 0.23, type: 'bandpass', f0: 454, f1: 1860, q: 1.21, dur: 0.44, gain: 0.24, attack: 0.17 });
      noise({ start: 0.52, type: 'bandpass', f0: 2300 * r, q: 0.95, dur: 0.043, gain: 0.28, attack: 0.001 });
      for (const [f0, gain] of [[673, 0.11], [1863, 0.065], [3917, 0.027]]) tone({ start: 0.52, type: 'sine', f0: f0 * r, dur: 0.19, attack: 0.002, gain });
      break;
  }
}
