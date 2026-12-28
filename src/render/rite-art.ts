import { cel, Sheet, GLOW, type Cel, type P3, turnOf } from './cels';
import { BLOOD, HEMP, HOLY, WAXFIRE, knot, twine, type Strike } from './strikes';
import { bellFrame, bellModel, watchStand } from '../art/stack/fxprops';

const dark = 0x181416;

export function riteBell(side: number, carry: boolean, angle: number, ring: number): Cel | null {
  const t = turnOf(angle, 8), frame = Math.min(9, Math.floor(ring * 18));
  return cel(`cantor|${t}|${frame}|${carry}|${side}`, () => {
    const s = new Sheet(t * Math.PI / 4, 24, 46);
    const swing = Math.sin(frame * 0.96) * (9 - frame) * 0.058;
    const h = (carry ? 13 : 22) - 3 * side;
    if (!carry) s.model(bellFrame(h, false), [0, 0, 0]);
    else {
      s.line([0, 0, h], [0, 0, h * 1.25 + 5], dark, 4, 3);
      s.line([0, 0, h + 3], [0, 0, h * 1.25 + 4], HEMP[1], 2, 1.3);
      s.put([0, 0, h * 1.25 + 6], 0xc09755, 0, 4, 3);
    }
    s.model(bellModel(h, frame === 1, swing, false), [0, 0, 0], 0);
    if (side) {
      const y = carry ? 4 : 11, z = h * 1.17;
      const ink = side < 0 ? [0x9f462c, 0x552519] : [0xdad2ad, 0x927a5b];
      for (const i of [-1, 1]) {
        const a: P3 = [0, i * y, z];
        const b: P3 = [swing * h * 0.54 + i * 2, i * (y + 4), z - (carry ? 8 : 12)];
        s.blade(a, b, t => 2.4 - 0.89 * t, (u, v) => ink[u > 0.81 || v < -0.2 ? 1 : 0], dark);
      }
    }
    if (frame < 3) {
      for (const sign of [-1, 1]) s.put([sign * (h * 0.46 + 2 * frame), 0, h * 0.47], HOLY[0], 0.83, 2.5, 1.5);
    }
    return s;
  });
}

export function candleStand(a: number, time: number, ready: boolean): Cel | null {
  const t = turnOf(a, 8), frame = Math.floor(time * 10) % 6;
  return cel(`lamp-stand|${t}|${frame}|${ready}`, () => {
    const s = new Sheet(t * Math.PI / 4, 21, 47);
    s.model(watchStand(), [0, 0, 0]);
    if (ready) s.tongue([0, 0, 34], 7 + frame % 3, 2.5, WAXFIRE, frame);
    return s;
  });
}

export function moth(s: Sheet, f: number): void {
  const k = Math.sin(f * Math.PI / 4), w = 8.7 - 4.1 * k;
  s.line([-7, 0, 0], [5, 0, 1], dark, 3.5, 5);
  for (const side of [-1, 1]) {
    const z = 3 + k * 7.7;
    s.blade([-4, 0, 0], [-6, side * (w - 1), z], u => Math.sin(Math.PI * u) * 3.1,
      u => u < 0.74 ? 0xb89972 : 0x513529, dark);
    s.blade([1, 0, 0], [4, side * w, z], u => Math.sin(Math.PI * u) * 4.8,
      (u, v) => u > 0.83 || v < -0.47 ? 0x937650 : 0xead49f, dark);
    s.put([3, side * w * 0.64, z * 0.64], dark, 0, 3.3, 3);
    s.put([3, side * w * 0.64, z * 0.64], HOLY[0], 0.86);
    s.line([5, 0, 1], [9, side * 3, 4], 0x7b6751);
  }
  s.line([-5, 0, 0], [4, 0, 2], 0x6f452e, 1.4, 2);
  s.put([5, 0, 1], HOLY[0], 0.9, 2);
}

// 祭壇を挟む二つの油皿。柄を外側へ、嘴を敵を押す側へ向ける。
export function sideCup(dir: number, i: number, time: number): Cel | null {
  const t = turnOf(dir, 32), frame = Math.floor(time*9 + i*2)%5;
  return cel(`sideCup|${t}|${i}|${frame}`, () => {
    const s = new Sheet(t*Math.PI/16,22,28,9), sign = i ? -1 : 1;
    s.line([0,-10*sign,4],[0,sign,0],dark,4,6);
    s.line([0,-10*sign,4],[0,sign,0],0xbc8e4c,1.8,3);
    s.line([0,-2*sign,-2],[2,4*sign,1],dark,9,8);
    s.line([0,-2*sign,-1],[2,5*sign,2],0x935a29,6,6);
    s.line([0,-4*sign,2],[5,8*sign,4],dark,3,5);
    s.line([0,-4*sign,3],[5,8*sign,5],0xe7bb67,2,2.6);
    s.line([0,0,-1],[-1,0,-6],0x1d1714,2.5);
    s.put([-1,0,-6],0xdba363,0,2,2);
    s.tongue([3,4*sign,4],9+frame%3,4,WAXFIRE,frame,0.13);
    s.tongue([5,7*sign,5],5+frame%2,2,WAXFIRE,frame+2);
    return s;
  });
}

export const RITE_ART: Record<string, Strike> = {
  sidelight: { n:7,fps:26,turn:16,reach:() => 40,up:32,ahead:9,
    air(s,f) {
      const t = f/7;
      // 火芯が先へ伸びて消え、皿が傾きながら落ちる。
      for (const i of [-1,0,1]) {
        const x = 27*t + 7*(1-Math.abs(i)), y = i*(2+9*Math.sin(t*3.14)), z = 13-6*t;
        s.blade([x-13*(1-t),y,z+1], [x+5,y*0.6,z-1],
          q => (1-t)*(0.6+Math.sin(q*3.14)*(i ? 1.3 : 3.6)),
          (q,v) => q > 0.8 || Math.abs(v)>0.65 ? HOLY[1] : q>0.4 ? 0xe19134 : 0x863315);
      }
      const x = -6*t, z = 13-15*t*t, dx = 6*Math.cos(6*t), dz = 6*Math.sin(6*t);
      s.line([x-dx,0,z-dz],[x+dx,0,z+dz],dark,4.4,3);
      s.line([x-dx,0,z-dz],[x+dx,0,z+dz],0xca954d,2.4,1.3);
    }
  },
  handChime: { n: 6, fps: 22, turn: 1, up: 8, reach: r => r + 7,
    ground(s, f, r) {
      // 腰の鈴は据えた鐘より頻繁に鳴る。輪を描き切らず、足元を空ける。
      const d = r * (0.34 + 0.13 * f);
      for (let n = 0; n < 6; n++) {
        const a = Math.PI * n / 3 + f * 0.13;
        const span = 0.6 - f * 0.067;
        const p = (a: number): P3 => [Math.cos(a) * d, Math.sin(a) * d, 1];
        s.line(p(a), p(a + span * 0.5), 0xb79255, 1, 2);
        s.line(p(a + span * 0.5), p(a + span), 0xd1b370, 2, 1);
        s.put(p(a + span * 0.5), HOLY[1], 0.22, 2, 1);
      }
    } },
  knotBurn: { n: 6, fps: 23, turn: 1, up: 32, reach: () => 21,
    air(s, f) {
      const r = 12 - f * 1.4;
      twine(s, Array.from({ length: 17 }, (_, i) => [Math.cos(i * 0.393) * r, Math.sin(i * 0.393) * r, 21 + Math.cos(i * 0.71)] as P3), 1.2);
      knot(s, [0, r, 21]);
      for (let i = 0; i < 5; i++) {
        const x = (i - 2) * 2;
        s.line([x, r, 19 - f], [x - f, r + f, 16 - f * 2], BLOOD[i % 3], 2, 1);
      }
    } },
  candleFoot: { n: 7, fps: 19, turn: 1, up: 34, reach: () => 28,
    air(s, f) {
      for (let i = 0; i < 6; i++) {
        const a = i * Math.PI / 3, x = Math.cos(a), y = Math.sin(a);
        s.line([x * (f + 8), y * (f + 8), 4], [x * (14 + f * 2), y * (14 + f * 2), 10 + 12 * Math.sin(f / 2)], HOLY[1] + GLOW, 1.4, 1);
      }
    } },
};
