// 技・装備・素材の小さな絵。16×16 の点へ、線・円・弧・箱だけで描き、縁を暗く取る。
// 絵の書き方：色の文字に続けて「命令 数…」。l 線（x0 y0 x1 y1 太さ）・d 円（x y r）・o 輪（x y r）・a 弧（x y r 始 終。度）・b 箱（x y w h）。
import { pixelURL } from './png';

const COL: Record<string, string> = { w: '#e8dcc0', s: '#b9b6ae', S: '#7f7d78', b: '#8a6238', B: '#5e4026', r: '#c4452f', R: '#7c2420', o: '#e08a34', y: '#f0c860', Y: '#b08a3c', g: '#7f9c4c', G: '#4d6630', p: '#9f86c8', P: '#5f4a86', c: '#8fb4d0', k: '#1b1716', n: '#d8c8a0' };
const SKILL: Record<string, string> = {
  lunge: 's l 3 13 12 4 2;b l 2 14 4 12 2;c l 8 14 14 8;c l 2 8 7 3', bash: 's d 8 8 5;S o 8 8 5;Y d 8 8 1.5;y l 14 3 15 1;y l 14 8 16 8;y l 13 13 15 15', riposte: 's l 3 3 12 12 2;b l 12 12 14 14 2;s l 13 3 4 12 2;b l 4 12 2 14 2;y d 8 8 1.5', whirl: 'c a 8 8 6 20 300;s a 8 8 4 200 480;s d 8 8 1.5',
  leap: 's l 8 1 8 9 3;b l 8 1 8 3;Y a 8 14 6 190 350;y l 3 11 1 9;y l 13 11 15 9', wave: 's l 3 3 6 7 2;Y l 2 13 5 10 2;Y l 5 10 9 13 2;Y l 9 13 14 9 2;y l 6 11 13 10', sweep: 's a 8 12 9 200 340;w a 8 12 7 210 330;b l 8 14 8 10 2', warcry: 'n d 5 8 3;r a 7 8 4 -50 50;r a 7 8 6.5 -45 45;r a 7 8 9 -40 40',
  pierce: 'b l 1 15 9 7 2;s l 9 7 14 2 2;c l 5 5 9 1;c l 11 15 15 11', hurl: 'b l 2 14 8 8;s l 8 8 11 5 2;c l 1 10 5 6;c l 6 15 10 11;w a 11 5 4 220 400', vault: 'b l 6 12 14 4;s l 12 6 15 3 2;c a 6 10 5 100 260;c l 2 13 1 10', flurry: 's l 1 4 14 4;s l 1 8 15 8;s l 1 12 14 12;w l 12 4 15 4;w l 13 8 16 8;w l 12 12 15 12',
  crush: 'S b 5 1 7 5;b l 8 6 8 12 2;y l 2 14 14 14;y l 3 11 1 9;y l 13 11 15 9', toll: 'Y a 8 7 3 180 360;Y b 5 7 7 4;o o 8 9 6;y d 8 12 1;o a 8 9 8 200 340', break: 'n l 2 5 7 7 2;n l 9 9 14 11 2;n d 2 5 1.5;n d 14 11 1.5;y l 8 2 8 5;y l 8 11 8 14;y l 11 3 9 6;y l 5 13 7 10', tremor: 'B b 5 2 4 7;B b 5 8 7 3;Y l 1 13 15 13;y a 8 13 4 190 350;y a 8 13 7 190 350',
  volley: 'w l 8 14 8 2;w l 7 14 3 3;w l 9 14 13 3;w l 6 14 0 7;w l 10 14 15 7;b l 8 14 8 10', longshot: 'n l 2 14 13 3;s l 11 5 15 1 2;r l 1 15 4 12 2;c l 6 14 10 10;c l 2 10 6 6', rain: 'w l 4 1 3 7;w l 8 3 7 10;w l 12 1 11 8;Y a 8 13 6 0 360', snare: 'S a 8 10 6 180 360;S a 8 10 6 0 180;w l 3 6 5 9;w l 8 4 8 7;w l 13 6 11 9;w l 5 15 6 12;w l 11 15 10 12',
  orbit: 'y d 8 1.5 2;y d 13.5 11 2;y d 2.5 11 2;Y o 8 8 6;w d 8 8 1.5', sending: 'y d 12 4 2;y d 8 8 1.5;y d 13 11 1.5;Y l 2 14 11 5;Y l 1 11 7 8;Y l 5 15 12 11', knell: 'Y a 8 6 4 180 360;Y b 4 6 9 5;y l 3 11 13 11;y d 8 13 1;w a 8 8 7 -30 30;w a 8 8 7 150 210', rope: 'n a 8 8 5 30 330;n a 8 8 3 200 480;n l 12 11 15 15 2;b l 11 5 13 3',
  oil: 'B d 8 10 4;b b 6 3 4 4;Y l 6 3 10 3;k l 4 15 12 15 2;S d 7 9 1', torch: 'B d 8 11 3.5;b b 7 6 3 3;o d 9 4 2.5;y d 9 4 1.2;r l 11 2 13 0', firewalk: 'o l 1 14 4 10 2;o l 5 13 8 8 2;o l 9 12 13 5 2;y l 2 14 4 11;y l 6 13 8 9;y l 10 12 13 6', keg: 'b b 4 5 9 9;S l 4 7 12 7;S l 4 11 12 11;y l 8 5 10 2;o d 11 1.5 1.5', smoke: 'S d 5 10 3;s d 9 8 3.5;S d 12 11 3;g l 8 15 8 12;g d 7 13 1.2',
  smite: 'y l 8 0 8 11 3;w l 8 0 8 11;y a 8 13 5 0 360;w d 8 12 1.5', aegis: 'y a 8 7 5 170 370;y l 3 7 8 14;y l 13 7 8 14;w l 8 5 8 10;w l 6 7 10 7', nova: 'y o 8 8 6.5;w d 8 8 2.5;y o 8 8 4', hammers: 'Y a 4 4 2.5 180 360;Y b 2 4 5 2;Y a 11 7 3 180 360;Y b 8 7 7 3;w l 4 8 4 11;w l 11 12 11 15', warden: 'c d 8 4 2.5;c b 5 7 7 7;w l 13 2 13 14;c l 5 14 4 16;c l 11 14 12 16',
  raise: 'n d 8 5 3;k d 7 5 .6;k d 9 5 .6;n l 8 8 8 13;n l 4 9 12 9;g a 8 14 6 180 360', lance: 'r l 2 14 13 3 2;R l 1 15 5 11 3;r d 14 2 1;r d 4 5 1;r d 12 11 1', mire: 'G d 8 11 6;g d 6 10 2;g d 11 12 1.5;g l 8 7 8 2;g a 8 4 3 200 340', bones: 'n l 8 8 8 1;n l 8 8 15 6;n l 8 8 12 14;n l 8 8 4 14;n l 8 8 1 6;R d 8 8 2', shadow: 'P d 5 6 3;P b 3 8 5 6;p d 12 5 2.2;p b 10 7 4 5;p l 6 13 11 11', corpseburst: 'n d 8 8 2.5;R o 8 8 5;r l 8 1 8 3;r l 8 13 8 15;r l 1 8 3 8;r l 13 8 15 8;r l 3 3 4 4;r l 12 12 13 13;r l 3 13 4 12;r l 12 4 13 3', shroud: 'G a 8 8 6 0 360;g a 8 8 4 30 300;g a 8 8 7 200 330;n d 8 8 1.5',
};
const BASE: Record<string, string> = {
  sword: 's l 9 1 9 10 2;Y l 6 10 12 10;b l 9 11 9 14 2;S d 4 9 3;Y d 4 9 1', great: 's l 4 12 13 3 3;w l 5 11 13 3;Y l 2 10 6 14;b l 1 15 4 12 2', spear: 'b l 1 15 11 5;s l 11 5 15 1 2;w l 12 4 14 2', mace: 'b l 2 14 9 7 2;S d 11 5 3;s d 11 4 1', bow: 'b a 4 8 8 -70 70;n l 7 1 7 15;w l 2 8 12 8', rite: 'b l 5 15 9 5;Y o 10 4 3;y d 10 4 1.5',
  helm: 'S a 8 8 5 180 360;S b 3 8 11 4;k l 5 9 11 9;s l 8 3 8 12', hood: 'B a 8 8 5 180 360;B b 3 8 11 5;k d 8 10 2.5', mail: 'S b 4 4 9 10;s b 6 5 5 8;S b 1 4 3 5;S b 13 4 3 5', leather: 'b b 4 4 9 10;B l 8 4 8 13;b b 1 4 3 5;b b 13 4 3 5;Y d 8 7 .5', robe: 'P b 5 3 7 12;P l 3 14 13 14 2;p l 8 3 8 14;P b 2 4 3 6;P b 12 4 3 6', gauntlets: 'S b 5 7 7 6;S l 5 7 5 3;s l 7 7 7 2;s l 9 7 9 2;S l 11 7 11 3;b b 5 13 7 2', boots: 'b b 5 2 4 9;b b 5 10 8 3;B l 4 13 13 13',
  ring: 'Y o 8 9 5;y d 8 4 1.6', charm: 'S a 8 4 5 0 180;Y d 8 11 3;y d 8 11 1',
};
const MISC: Record<string, string> = { wood: 'b l 2 11 12 5 4;B l 2 12 11 7;n d 13 5 2', stone: 'S d 6 9 4.5;s d 11 10 3.5;s d 5 7 2', iron: 'S b 2 8 12 5;s b 4 6 9 3;w l 5 6 11 6', dust: 'S d 8 12 4;s d 8 10 3;n d 7 7 1;s d 10 5 .7', flask: 'c l 7 1 9 1 2;r d 8 10 4.5;r b 7 3 3 4;o d 7 9 1.5', mod: 'p l 8 1 8 15 3;p l 1 8 15 8 3;w d 8 8 2', taint: 'G d 8 8 5.5;g a 8 8 4 20 260;k d 8 8 1.5', lock: 'S a 8 6 3 180 360;Y b 4 7 9 7', attack: 's l 3 13 13 3 2;b l 2 14 4 12 2' };

const cache = new Map<string, string>();
function draw(src: string, tint?: string): string {
  const S = 18, px: (string | null)[] = Array(S * S).fill(null);
  const set = (x: number, y: number, c: string): void => { const X = Math.round(x) + 1, Y = Math.round(y) + 1; if (X >= 0 && Y >= 0 && X < S && Y < S) px[X + Y * S] = c; };
  for (const op of src.split(';')) {
    const [col, cmd, ...n] = op.trim().split(' '), v = n.map(Number), c = COL[col] ?? '#fff';
    if (cmd === 'l') { const [x0, y0, x1, y1, w = 1] = v, k = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)))); for (let i = 0; i <= k; i++) for (let a = 0; a < w; a++) for (let b = 0; b < w; b++) set(x0 + ((x1 - x0) * i) / k + a - (w - 1) / 2, y0 + ((y1 - y0) * i) / k + b - (w - 1) / 2, c); }
    if (cmd === 'd') for (let y = -7; y <= 7; y++) for (let x = -7; x <= 7; x++) if (x * x + y * y <= v[2] * v[2] + 0.3) set(v[0] + x, v[1] + y, c);
    if (cmd === 'o' || cmd === 'a') { const [x, y, r, a0 = 0, a1 = 360] = v; for (let a = a0; a <= a1; a += 5) set(x + Math.cos((a * Math.PI) / 180) * r, y + Math.sin((a * Math.PI) / 180) * r, c); }
    if (cmd === 'b') for (let y = 0; y < v[3]; y++) for (let x = 0; x < v[2]; x++) set(v[0] + x, v[1] + y, c);
  }
  const img = new ImageData(S, S), put = (i: number, c: string, a = 255): void => { const q = parseInt(c.slice(1), 16); img.data.set([(q >> 16) & 255, (q >> 8) & 255, q & 255, a], i * 4); };
  for (let i = 0; i < S * S; i++) {
    const c = px[i];
    if (c) { put(i, tint && c === COL.s ? tint : c); continue; }
    const x = i % S, near = (x > 0 && px[i - 1]) || (x < S - 1 && px[i + 1]) || px[i - S] || px[i + S];
    if (near) put(i, '#14100e');
  }
  return pixelURL(img);
}
function get(kind: string, table: Record<string, string>, id: string): string {
  const k = `${kind}:${id}`; let u = cache.get(k);
  if (!u) cache.set(k, (u = draw(table[id] ?? 'S d 8 8 4')));
  return u;
}
export const skillIcon = (id: string): string => get('s', SKILL, id);
export const baseIcon = (id: string): string => get('b', BASE, id);
export const miscIcon = (id: string): string => get('m', MISC, id);
