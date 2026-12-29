// 生前の持ち物、棺の中身、その人だけが書き置きのそばに見つける物。
// 聖堂ではまだ旅先の手掛かりを見せない。手記には実際に目にした側を描く。
import { Brush, type Pt } from './brush';
import { C, bell, hoop, type Draw } from './shapes';
import type { OriginId } from '../game/origins';

function tassel(p: Brush, x: number, y: number, side: number): void {
  const q = (u: number, v: number, end?: 1): Pt => [x + u * side, y + v, end];
  p.blob([q(-4, 1), q(-1, 0), q(4, 2), q(2, 10), q(7, 19, 1), q(4, 18, 1),
    q(4, 22, 1), q(1, 20, 1), q(-1, 23, 1), q(-7, 19, 1), q(-4, 10)], C.blue, { r: 4 });
  p.sweep([[x, y], [x - side, y + 10], [x + side * 2, y + 19]], 2, C.blue, { ink: false, base: 0.3, w1: 1 });
  p.orb(x, y - 3, 4.6, C.gold).rod(x - 5, y + 1, x + 5, y + 1, 3, C.gold);
  p.orb(x + side, y - 4, 2, C.blue);
}

function key(p: Brush, x: number, y: number): void {
  hoop(p, x, y, 7, 2.6, C.gold);
  p.rod(x + 4, y + 4, x + 24, y + 24, 3.9, C.gold);
  p.rod(x + 5, y + 10, x + 10, y + 5, 2.6, C.gold);
  p.solid([[x + 18,y + 18],[x + 25,y + 25],[x + 20,y + 30],[x + 18,y + 28],
    [x + 21,y + 25],[x + 19,y + 23],[x + 16,y + 26],[x + 13,y + 23]], C.gold, { r: 2 });
}

function band(p: Brush, inside: boolean): void {
  // 皮の内には削られた名。表からでは首輪の持ち主は分からない。
  p.blob([[4,24],[6,15],[22,8],[39,10],[44,19],[40,27],[36,21],[19,20],[8,28]], C.wood, { base: inside ? 1.6 : 2.8 });
  if (inside) for (const x of [17,20,23,25,29,30]) p.rod(x, 15, x + 1, 18 - x % 3, 1.2, C.earth, { ink: false, base: 4 });
  p.blob([[4,20,1],[12,25],[27,24],[40,19],[43,15,1],[44,24],[40,31],[23,37],[10,35],[4,30]], C.wood);
  for (const x of [10,16,22,28,34,40]) p.orb(x, 30 - (x - 21) ** 2 * 0.011, 1.35, C.iron);
}

function wax(p: Brush, x: number, y: number, open: boolean): void {
  p.rod(x - 3, y + 3, x - 6, y + 14, 4, C.blood).rod(x + 1, y + 1, x + 4, y + 12, 4, C.blood);
  p.orb(x, y, 8, C.blood);
  p.solid([[x-5,y-4],[x+4,y-5],[x+5,y+4],[x-4,y+5]], C.blood, { r: 2, base: 2.6 });
  if (open) for (const i of [-1, 0, 1]) {
    p.set(x + i * 3, y + i, C.blood[5]);
    p.set(x + i * 3, y + i + 1, C.blood[0]);
  } else p.rod(x-3, y, x+3, y, 1.7, C.gold, { ink: false });
}

function chalk(p: Brush, x: number, y: number): void {
  p.rod(x-4, y-10, x+7, y+7, 4, C.bone, { ink: false, base: 0.85 }, 2);
  p.rod(x+6, y-9, x-8, y+8, 3.5, C.bone, { ink: false, base: 0.65 }, 1);
  p.rod(x+2, y-7, x-9, y+9, 1.2, C.bone, { ink: false });
}

function cuts(p: Brush, x: number, y: number): void {
  for (const i of [-2, 2]) {
    p.rod(x + i - 4, y - 9, x + i + 3, y + 10, 2.4, C.earth, { ink: false, base: 4.7 }, 0.9);
    p.rod(x + i - 2, y - 7, x + i + 4, y + 7, 1.1, C.wood, { ink: false, base: 0.4 });
  }
}

const carried: Record<OriginId, Draw> = {
  knight(p) {
    // 獅子の前脚と胴まで。布の切り口を外套の裏へ縫い留める。
    p.solid([[5,7],[23,11],[36,5],[42,33],[30,41],[13,38],[6,43]], C.blue, { g: (x,y) => Math.sin((x-y*0.2)*0.42) });
    p.solid([[10,9],[37,14],[38,20],[29,23],[34,26],[26,27],[20,35],[10,33]], C.blood, { g: x => Math.cos(x*0.35)*0.7 });
    p.blob([[14,24],[17,20],[14,18,1],[10,17,1],[11,14,1],[15,14],[15,12,1],[19,14],[22,13,1],
      [20,17],[22,22],[26,26,1],[18,30,1],[19,24],[14,29,1],[12,28,1]], C.gold);
    p.rod(23,22,28,18,2.6,C.gold); p.set(15,16,C.blood[5]);
    for (let i=0;i<6;i++) p.rod(13+i*4, 31-i*1.9, 15+i*4, 35-i*2.1, 1.2, C.bone, { ink:false });
  },
  watch(p) {
    p.sweep([[23,17],[15,10],[20,5],[32,5],[38,10],[40,16],[36,23],[30,21],[30,15]], 2.8, C.blue, { w0:2, w1:1 });
    p.orb(32,14,2.4,C.gold);
    tassel(p, 19, 19, -1);
  },
  cleanser(p) {
    p.solid([[6,10],[35,4],[40,31],[11,36]], C.bone, { r:6, base:1.2 });
    p.solid([[9,21],[36,15],[40,31],[11,36]], C.bone, { base:1.7 });
    p.solid([[6,10],[35,4],[37,16],[24,24],[8,20]], C.bone);
    p.rod(21,7,27,33,3.2,C.blood);
    wax(p, 25, 23, false);
  },
  sexton(p) {
    hoop(p, 16, 15, 11, 2, C.iron);
    p.rod(7,21,10,41,3.4,C.iron).rod(9,38,15,37,3.8,C.iron);
    p.rod(18,25,24,39,3,C.steel).rod(23,37,19,39,4,C.steel);
    key(p, 15, 12);
  },
  herbalist(p) {
    p.solid([[11,6],[29,7],[35,36],[14,41]], C.wood, { g: x => Math.cos(x * 0.7) * 0.5 });
    p.solid([[6,8],[14,6],[18,40],[8,42]], C.earth);
    p.rod(7,12,28,10,3,C.iron);
    chalk(p, 21, 26);
    p.rod(38,10,27,41,3.8,C.wood);
    p.solid([[32,7],[42,11],[39,18],[35,17],[29,22],[26,16],[27,9]], C.iron);
    p.solid([[27,8],[27,16],[30,22],[26,23],[22,16],[24,8]], C.steel);
  },
  hunter(p) {
    band(p, true);
    p.rod(11,26,14,35,4,C.gold);
    p.rod(19,27,21,35,2,C.iron);
    p.blob([[23,27],[31,25],[33,32],[32,38],[27,42],[22,37]], C.gold);
    p.rod(25,32,30,31,1,C.earth,{ink:false});
    p.rod(26,35,31,34,1,C.earth,{ink:false});
    p.orb(27,28,1.6,C.steel);
  },
};

const buried: Record<OriginId, Draw> = {
  knight(p) {
    p.solid([[3,14],[19,9],[28,12],[43,7],[39,30],[35,29],[32,36],[27,30],[20,39],[15,34],[8,39]], C.blood,
      { g: (x,y) => Math.sin(x*0.43+y*0.22)*0.87 + Math.max(0,y-19)*0.22 });
    p.rod(7,17,18,14,2,C.gold,{ink:false}).rod(18,14,27,16,2,C.gold,{ink:false}).rod(27,16,40,11,2,C.gold,{ink:false});
    p.blob([[12,34],[13,30],[19,25],[16,21],[24,23],[28,28],[33,24],[37,23],[33,35],[15,39]], C.iron);
    p.hole([[16,34],[18,28],[22,31],[19,39]],C.iron[5]);
    p.orb(32,20,2.1,C.iron); p.orb(10,28,1.6,C.iron);
    for (const [x,y] of [[9,42],[26,38],[29,41],[32,38],[39,34]]) p.orb(x,y,1.3,C.iron);
  },
  watch(p) {
    p.sweep([[12,14],[17,7],[21,5],[25,6],[29,10],[35,6],[39,10],[31,18]], 2.2, C.blue,{w0:2,w1:2});
    tassel(p, 13, 17, 1);
    tassel(p, 32, 20, -1);
  },
  cleanser(p) {
    p.solid([[6,8],[38,5],[42,31],[37,30],[35,38],[8,41]], C.bone);
    p.solid([[7,23],[40,19],[42,31],[37,30],[35,38],[8,41]], C.bone,{base:1.6});
    for (let i=0;i<5;i++) p.rod(12,13+4*i, i===3?23:32-i%3*6, 11+4*i, 1.1,C.earth,{ink:false,base:3});
    wax(p,31,28,true);
  },
  sexton(p) {
    for (let i=0;i<5;i++) p.rod(5+i*3, 36+i, 42-i, 33-i*3, 1.4,C.wood,{base:1.6});
    p.sweep([[8,8],[15,5],[23,5],[30,8],[30,12],[26,13]],2.2,C.bone,{w0:2,w1:1.4});
    p.rod(22,13,25,19,2.2,C.bone);
    hoop(p,23,18,3.8,1.9,C.gold);
    bell(p,24,29,10.4,-0.17,C.gold);
    p.rod(18,33,32,31,1.3,C.wood,{ink:false,base:3});
  },
  herbalist(p) {
    p.solid([[11,5],[38,12],[38,20],[33,23],[35,34],[28,31],[23,42],[21,35],[16,40],[15,33],[6,37]], C.wood,
      { g: (x,y)=> Math.cos((x+y*0.28)*1.3)*0.65 });
    chalk(p, 24, 22);
    cuts(p, 24, 21);
    p.orb(14,12,2.3,C.iron);
    p.rod(10,30,6,42,1.6,C.wood);
  },
  hunter(p) {
    band(p, false);
    p.solid([[24,24],[34,21],[37,34],[26,37]],C.gold);
    p.solid([[26,26],[32,24],[34,32],[28,34]],C.earth);
    p.rod(25,31,32,30,2,C.gold);
    p.rod(29,14,30,22,2,C.bone);
    p.blob([[22,24],[19,18],[23,15],[32,13],[37,14],[38,23],[34,24]], C.bone);
    for (let i=0;i<3;i++) p.rod(24+i*4,17-i*0.7,25+i*4,23-i*0.7,1.3,C.earth,{ink:false});
  },
};

export function memoryArt(who: OriginId, coffin: boolean): Brush {
  const pen = new Brush(48);
  (coffin ? buried : carried)[who](pen);
  return pen;
}

const pieces = new Map<string, string>();
export function memory(who: OriginId, coffin = false): string {
  const key = who + Number(coffin);
  let url = pieces.get(key);
  if (url === undefined) { url = memoryArt(who, coffin).url(); pieces.set(key, url); }
  return url;
}
