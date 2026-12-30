// 装備の画面に立つ主人公。戦いの画面と同じ立体を、装備を着けたまま大きく焼く。
import type { Game } from '../game/game';
import { paintFigure, shadeFigure } from '../art/stack/kit';
import { gearKey, warrior } from '../art/stack/warrior';
import { gearOf } from '../render/look';
import { noise, Pix, T, tone } from './draw';

const W = 104, H = 122;
let key = '', shown: HTMLCanvasElement | null = null;
export function portrait(g: Game, outfit = g.gear): HTMLCanvasElement {
  const gear = gearOf(g,outfit), k = `${g.origin}:${gearKey(gear)}`; if (shown && k === key) return shown; key = k;
  const m = warrior(g.origin, 'idle', 0, gear, 2.1), b = shadeFigure(m, 0.5), im = new ImageData(b.width, b.height); paintFigure(b, im, m.mats);
  const p = new Pix(W, H);
  p.fill(0, 0, W, H, (x, y) => { // 石の壁龕と、足元の台
    const u = (x - W / 2 + 0.5) / (W / 2 - 3), arch = y < 40 ? Math.hypot(u, (y - 40) / 37) : Math.abs(u), n = noise(x >> 1, y >> 1, 3) * 0.12;
    if (arch > 1) return tone(T.stone, 0.5 + n + (arch - 1) * 0.6, x + 0.5, y); if (arch > 0.93) return u + (y - 60) / 90 < 0 ? T.stone[4] : T.stone[1];
    const floor = Math.hypot((x - W / 2) / 38, (y - 108) / 8.5); if (floor < 1) return floor > 0.9 ? T.stone[1] : tone(T.stone, 0.44 + n + floor * 0.12, x + 0.5, y); if (y > 108 && Math.hypot((x - W / 2) / 38, (y - 113) / 8.5) < 1) return T.stone[3];
    return tone([0x3c3230, 0x2a2423, 0x1b1718, 0x100e10], Math.min(1, Math.hypot(u * 0.8, (y - 66) / 74) + n * 0.4), x + 0.5, y);
  });
  let x0 = 1e9, x1 = -1; for (let i = 0; i < im.width * im.height; i++) if (im.data[i * 4 + 3]) { x0 = Math.min(x0, i % im.width); x1 = Math.max(x1, i % im.width); }
  p.stamp(im, Math.round(W / 2 - b.ax + Math.max(-6, Math.min(6, b.ax - (x0 + x1) / 2)) * 0.5), 109 - Math.round(b.ay));
  shown = document.createElement('canvas'); shown.className = 'portrait'; shown.width = W; shown.height = H; shown.getContext('2d')!.putImageData(p.image(), 0, 0); return shown;
}
