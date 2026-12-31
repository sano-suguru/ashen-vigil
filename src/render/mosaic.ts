// 模様の上に残った手入れの跡。生成後の家具の位置で決める。床を焼き直しても境目は変えない。
import { hash2, valueNoise } from '../core/rng';
import type { Zone } from '../world/zone';

type Finish = (x: number, y: number, grain: number, rgb: number[]) => void;

export function mosaicWear(z: Zone, inside: (p: { x: number; y: number; r: number }) => boolean): Finish | undefined {
  if (z.id !== 'manordeep' && z.id !== 'abbeydeep') return;
  const room = z.marks.get('a');
  if (!room || !inside({ ...room, r: 360 })) return;
  const seed = z.seed;
  if (z.id === 'manordeep') {
    const door = z.marks.get('nurseryDoor'), bed = z.spots.find(s => s.data === 'md-bed');
    if (!door || !bed) return;
    const dx = bed.x - door.x, dy = bed.y - door.y, len = Math.max(1, Math.hypot(dx, dy));
    const u = dx / len, v = dy / len;
    return (x, y, grain, rgb) => {
      const distance = Math.hypot((x - room.x) * 0.68, y - room.y);
      if (distance > 229) return;
      const s = (x - door.x) * u + (y - door.y) * v;
      const t = (y - door.y) * u - (x - door.x) * v - Math.sin(Math.PI * s / len) * 11 - Math.sin(s * 0.076) * 2.7;
      const dust = valueNoise(x / 24, y / 24, seed + 23);
      const char = Math.min(1, Math.max(0, (188 - distance + 40 * dust) / 37));
      // 拭いた幅は揃わない。布の両端に煤が寄り、中央に石の模様が現れる。
      const drag = valueNoise(s / 28, t / 2, seed + 37);
      const d = Math.hypot(Math.max(0, -s, s - len), t);
      const side = d - 12 - 8 * drag - 3 * Math.cos(s * 0.15);
      const soot = char * Math.max(0, Math.min(1, (side + 6 + 3 * grain) / 8));
      const k = 1 - soot * Math.min(0.93, 0.34 + 0.34 * dust + 0.17 * grain + (Math.abs(side - 4) < 3 ? 0.17 : 0));
      const coal = grain < 0.045 ? 29 * soot : 0;
      rgb[0] = rgb[0] * k + coal;
      rgb[1] = rgb[1] * k + coal;
      rgb[2] = rgb[2] * k + (coal + 5 * soot);
    };
  }
  const stone = z.spots.find(s => s.data === 'ad-hymn');
  if (!stone) return;
  return (x, y, grain, rgb) => {
    // 石から引いた水。緑青と塩の縁、読める一行目の下に溜まった水が少しだけ残る。
    const dx = x - stone.x, dy = y - stone.y;
    if (Math.abs(dx) > 172 || Math.abs(dy) > 143) return;
    const salt = valueNoise(x / 18, y / 18, seed + 49);
    const d = Math.hypot(dx * 0.87, dy) + 26 * (salt - 0.5) + grain * 4
      + 33 * (valueNoise(x / 57, y / 32, seed + 66) - 0.5);
    if (d > 122) return;
    const k = Math.min(1, (122 - d) / 26), tide = Math.abs(d - 91) < 2.1 && salt > 0.48 ? 0.28 + grain * 0.46 : 0;
    const pool = Math.min(1, Math.max(0, (34 - d) / 12));
    const glint = pool * (hash2(x >> 3, y, seed) < 0.07 ? 42 : 0);
    rgb[0] = (rgb[0] * (1 - k * 0.39) + 42 * tide) * (1 - 0.68 * pool) + glint;
    rgb[1] = (rgb[1] * (1 - k * 0.17) + 65 * tide + salt * k * 16) * (1 - 0.46 * pool) + glint;
    rgb[2] = (rgb[2] * (1 - k * 0.28) + 64 * tide + k * 19) * (1 - 0.3 * pool) + glint;
  };
}
