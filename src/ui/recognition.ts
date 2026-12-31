// 旅先で見つけた端切れや金具。手記に書き留めた物だけを描く。
import { Brush } from './brush';
import { bell, C, hoop, type Draw } from './shapes';

const draw: Record<string, Draw> = {
  'swords-list'(p) {
    p.blob([[7,29,1],[8,21],[13,12],[16,15,1],[15,9,1],[24,5],[32,4,1],[31,11],[25,14,1],
      [29,14,1],[24,21],[17,22,1],[18,25],[12,28]],C.blood,{g:(x,y)=>0.45*Math.sin(x+y*1.5)});
    p.solid([[19,8],[26,4],[32,4],[30,10],[25,14],[22,12]],C.iron);
    p.sweep([[4,32],[9,25],[16,17],[27,8]],2.2,C.bone,{ink:false,w0:1.6,w1:0.6});
    p.rod(18,15,24,15,1.2,C.blood,{ink:false});
    p.rod(11,20,11,17,1.2,C.gold,{ink:false});
  },
  'swordsmid-b'(p) {
    p.solid([[2,12],[8,7],[21,4],[32,11],[28,29],[18,32],[8,27]], C.blue);
    p.solid([[5,11],[14,7],[21,10],[30,8],[27,25],[13,23],[7,27]], C.blood);
    p.sweep([[17,15],[24,14],[27,11],[26,7],[22,7]],2.4,C.gold,{w0:2,w1:2});
    p.blob([[8,11,1],[16,13],[21,15],[19,19],[23,21,1],[26,20],[25,24],[18,24],[16,18,1],
      [13,21],[9,23,1],[9,18],[14,17],[9,16,1]],C.gold);
    for (let i=0;i<4;i++) p.rod(11,10+i*4,6,12+i*4,1.2,C.bone,{ink:false});
  },
  'city-oath'(p) {
    p.solid([[6,10],[12,4],[26,6],[29,26],[11,31],[4,24]],C.iron);
    for(let i=0;i<3;i++) p.rod(10,9+i*4,18+i*2,10+i*4,1.3,C.earth,{base:4,ink:false});
    for(const [x,y] of [[23,14],[16,19],[27,19],[8,24],[18,27],[27,25]]) {
      p.orb(x,y,4.3,C.steel,3.5); p.rod(x,y-2,x,y+2,1.5,C.iron,{ink:false});
    }
  },
  'fort-order'(p) {
    p.solid([[5,7],[25,5],[30,26],[9,32]],C.bone);
    p.rod(10,22,24,19,1.4,C.earth,{ink:false});
    p.rod(12,26,20,24,1.4,C.earth,{ink:false});
    p.rod(14,19,21,9,4.3,C.iron);
    p.sweep([[15,15],[9,19],[6,13],[9,8],[16,12],[23,15],[28,11],[27,7],[22,7],[17,11]],3.8,C.blue,{w0:3,w1:2});
    p.solid([[18,13],[20,17],[13,30],[7,28],[13,24]],C.blue);
    p.orb(17,12,4,C.gold);
  },
  'bridge-fire'(p) {
    p.solid([[5,10],[23,3],[31,7],[28,17],[31,26],[16,32],[10,28]],C.wood,{g:(x,y)=>Math.sin(1.3*x+y*.4)*.55});
    p.solid([[19,6],[20,12],[24,16],[20,21],[16,23],[13,17],[16,14],[15,12]], C.earth,{base:3.9});
    p.rod(18,19,21,27,3,C.earth,{base:4});
    p.solid([[9,9],[14,18],[10,19],[15,23],[10,26],[6,25],[4,19]], C.steel);
    p.rod(10,23,12,31,4,C.iron);
  },
  'city-gate'(p) {
    p.solid([[6,3],[12,5],[22,3],[26,9],[31,24],[5,28]],C.bone);
    p.solid([[3,15],[6,11],[13,14],[14,20],[25,19],[29,30],[4,32]],C.wood,{base:2.8});
    p.solid([[12,16],[26,7],[32,15],[18,26]],C.bone);
    p.rod(18,15,25,10,1.4,C.earth,{ink:false});
    p.rod(20,18,24,15,1.4,C.earth,{ink:false});
    p.orb(26,16,2.6,C.blood);
    p.rod(6,21,20,22,1.4,C.gold,{ink:false});
  },
  'gallows-road'(p) {
    p.solid([[6,5],[23,3],[31,26],[16,31],[9,30]],C.bone,{r:4});
    p.solid([[11,15],[24,12],[27,24],[14,27]],C.blood);
    p.solid([[14,17],[22,15],[24,22],[15,25]],C.bone,{ink:false});
    p.rod(18,17,19,22,2,C.blood,{ink:false});p.rod(16,18,21,17,1.5,C.blood,{ink:false});
    p.solid([[5,5],[24,3],[17,10],[8,14],[4,12]],C.wood);
    p.orb(10,8,2.3,C.iron);
  },
  'abbey-order'(p) {
    p.solid([[4,6],[27,4],[33,20],[29,30],[6,30],[2,17]],C.iron,{base:1.5});
    p.solid([[5,6],[29,5],[30,10],[4,11]],C.steel);
    for (const [x,y] of [[9,18],[18,22],[26,17]]) {
      p.orb(x,y,3.8,C.steel,4.8);
      p.orb(x,y-1,3,C.iron,4);
      p.orb(x,y-1,2.2,C.earth,2.7).set(x,y-1,C.earth[5]);
    }
  },
  'crypt-list'(p) {
    p.solid([[4,7],[20,3],[26,13],[23,17],[29,27],[7,31]],C.bone);
    p.rod(9,13,18,10,2.1,C.earth,{ink:false,base:3});
    p.rod(10,18,16,16,1.4,C.earth,{ink:false,base:3});
    p.rod(13,7,12,21,2.4,C.blood);
    p.solid([[13,25],[15,16],[21,13],[24,18],[20,19],[22,24],[18,29]],C.blood);
    p.solid([[25,20],[30,19],[32,25],[26,29]],C.blood);
    for (const [x,y] of [[27,14],[24,30],[31,17]]) p.orb(x,y,1.5,C.blood);
  },
  'gallows-pit'(p) {
    p.solid([[3,26],[13,20],[26,21],[33,25],[21,31],[5,30]],C.earth);
    hoop(p,22,15,5,2,C.gold);
    p.sweep([[10,29],[8,10],[11,6],[24,5],[29,9],[28,15],[23,17]],3.6,C.gold,{w0:3,w1:2.5});
    p.rod(6,12,11,11,3,C.iron);
    p.rod(7,17,11,16,4,C.iron);
    p.rod(6,23,13,22,2.7,C.iron);
  },
  'marsh-graves'(p) {
    p.solid([[3,22],[24,17],[32,24],[16,30],[4,31]],C.earth,{base:3.2});
    bell(p,18,22,6,-.35,C.gold);
    p.solid([[3,13],[16,4],[28,5],[33,12],[24,16],[19,14],[12,20],[5,20]],C.iron);
    p.blob([[5,11],[16,4],[25,5],[28,8],[21,9],[16,11],[14,16],[8,14]],C.leaf,{base:2.9});
    p.rod(7,19,10,26,2,C.leaf).rod(22,27,29,25,2,C.teal);
  },
  'high-pyre'(p) {
    p.solid([[6,5],[29,4],[31,14],[7,17]],C.iron);
    p.solid([[3,16],[12,12],[30,13],[31,28],[23,32],[4,29]], C.iron);
    bell(p,13,19,6,-.6,C.gold);
    bell(p,23,17,5,.5,C.gold);
    p.rod(19,16,14,9,1.8,C.bone);
    p.solid([[4,23],[23,24],[31,19],[31,29],[24,32],[5,30]],C.iron);
    p.solid([[11,21],[17,22],[17,29],[10,29]], C.gold);
    p.orb(14,25,1.7,C.iron);
    p.rod(13,26,13,28,1.8,C.earth,{ink:false});
  },
  'field-farm'(p) {
    p.solid([[4,10],[27,4],[32,24],[14,30],[6,25]],C.wood,{g:(x,y)=>Math.cos(y*1.32+x*.5)*.57});
    p.rod(24,8,27,20,3,C.iron);
    p.orb(25,12,2,C.steel);
    for(const d of [0,4]){
      p.rod(9+d,10,15+d,24,3,C.earth,{base:4.4},1.1);
      p.rod(11+d,8,16+d,22,1.2,C.gold,{ink:false});
    }
    p.solid([[13,14],[18,15],[17,19]],C.wood);
  },
  'inn-doctor'(p) {
    p.solid([[4,7],[13,3],[27,6],[31,26],[12,31],[3,27]],C.teal,{base:3.1});
    p.solid([[6,8],[14,5],[25,6],[29,24],[13,27],[5,25]],C.bone);
    for(let i=0;i<3;i++) p.rod(8,11+i*4,17+i,9+i*4,1.4,C.earth,{ink:false});
    p.solid([[15,17],[24,12],[32,24],[22,31]],C.blue);
    p.rod(19,18,26,27,2,C.bone,{ink:false}).rod(26,16,20,22,2,C.bone,{ink:false});
    for(let i=0;i<4;i++) p.set(24+i*2,26-i,C.earth[5]);
  },
  'city-alms'(p) {
    p.solid([[4,13],[25,7],[33,24],[12,32]],C.bone,{base:1.6});
    for(let i=0;i<5;i++) p.rod(13+i*3,22-i,14+i*3,26-i,1.4,C.earth,{ink:false,base:3});
    p.rod(11,26,27,17,1.6,C.blood,{ink:false});
    p.blob([[5,12],[18,5],[26,9],[23,16],[17,18],[8,22],[4,19]],C.wood,{base:1.2,r:4});
    for(let i=0;i<3;i++) p.rod(7+i*5,12-i*2,11+i*5,17-i*2,1.6,C.bone,{ink:false});
  },
  'field-cross'(p) {
    p.solid([[9,6],[26,4],[30,10],[32,13],[28,17],[11,18],[4,15],[2,10]],C.wood);
    p.solid([[19,13],[25,14],[25,30],[18,32]],C.earth);
    p.solid([[6,10],[13,9],[21,11],[18,12],[9,14]], C.earth,{base:4.2});
    p.solid([[9,24],[19,23],[29,15],[28,23],[21,28],[11,30]],C.leaf);
    p.solid([[10,22],[14,15],[25,11],[27,14],[21,20]],C.bone);
    p.rod(5,26,29,14,2.6,C.wood).rod(24,16,30,13,2,C.bone);
    p.rod(9,23,7,19,2,C.gold);
  },
  'marsh-kiln'(p) {
    p.solid([[3,6],[28,5],[31,22],[26,30],[7,29]],C.bone);
    p.rod(8,11,22,10,2,C.earth,{ink:false});
    p.rod(8,15,16,14,1.6,C.earth,{ink:false});
    p.rod(10,20,19,19,1.5,C.earth,{ink:false});
    p.blob([[16,26],[21,21],[26,20],[29,26],[23,27],[20,26]],C.wood,{base:3.3});
    for (const [x,y] of [[16,20],[19,16],[24,15],[28,18]]) p.orb(x,y,1.6,C.earth,2.4);
  },
  'manor-dogs'(p) {
    p.rod(4,9,31,6,5,C.wood);
    for (let i=0;i<3;i++) {
      const x=8+i*9,y=10-i;
      p.rod(x,y-3,x,y+3,3,C.iron);
      p.sweep([[x,y],[x+3,y+8],[x+3,y+17],[x,y+19],[x-3,y+15],[x-4,y+6],[x-1,y]],2.9,C.wood,{w0:2.8,w1:2.3});
      p.rod(x-2,y+10,x+2,y+9,2,C.gold);
      p.rod(x-2,y+13,x+1,y+12,1.2,C.bone,{ink:false});
    }
  },
};

export const recognized = Object.keys(draw);
export function discoveryArt(key: string): Brush {
  const pen = new Brush(36);
  draw[key](pen);
  return pen;
}

const seen = new Map<string, string>();
export function discovery(key: string): string {
  let url = seen.get(key);
  if (!url) { url = discoveryArt(key).url(); seen.set(key, url); }
  return url;
}
