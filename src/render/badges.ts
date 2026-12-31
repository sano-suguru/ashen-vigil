import type { Foe } from '../game/types';
import { GIANTS } from '../game/giants';

// 同じ姿が向きを変えるたびに印が上下すると、狙いをつけた所から外れてしまう。
// 16方向の構えで中央に重なる兜、角、旗、振り上げた武器までを含め、姿ごとに余白を取る。
const height:Readonly<Record<string,number>>={
  zombie:37,skeleton:43,archer:44,wraith:54,deadknight:48,bloated:32,banner:58,hanged:52,horse:50,
  dog:31,crow:23,cart:39,bell:42,worm:26,tree:59,beetle:14,armor:59,werewolf:45,eel:30,
  gleaner:43,pavise:44,coal:43,climber:55,penitent:48,organ:58,rat:16,leech:20,stilt:60,
  boglight:28,kite:44,hand:27,rootheart:61,boneflag:67,rammer:62,
};
// 飛び掛かる犬や垂れた鞭の上に、跳躍のための空白を常に取ると、後ろの個体の印に見える。
// 張り出した得物は構えから振り終わりまで同じ位置を使い、歩行中には頭へ寄せる。
const lowered: Readonly<Record<string,number>>={
  dog:20,zombie:32,hanged:32,banner:51,skeleton:36,archer:36,horse:36,armor:46,deadknight:37,
  rammer:52,worm:16,climber:45,leech:16,rootheart:55,
};
const named:Readonly<Record<string,number>>={twentieth:63,baker:63,nolantern:53};
export function crownHeight(f: Foe): number {
  const h = (f.hunt ? named[f.hunt] : undefined) ?? GIANTS[f.kind]?.height ?? height[f.kind] ?? 35;
  const low = f.state==='act' ? undefined : f.hunt==='baker' ? 49 : lowered[f.kind];
  return (low ?? h) * f.scale + f.z;
}

// 強敵の頭上と照準先に出る同じ小印。色を落としても、滴、足羽、角笛、二重の盾を輪郭で読めるようにする。
type Cut = { body: string; gleam: string; rows: string[] };
const dies: Record<string, Cut> = {
  hard: { body:'#9a958a', gleam:'#fff4dc', rows:[
    '   ###   ',
    '  #+++## ',
    ' #+++#+# ',
    ' +++#+++#',
    '#+++#+++#',
    '#++#+++# ',
    ' #+##+#  ',
    '  ####   ',
    '         ',
  ] },
  swift: { body:'#81ccb9', gleam:'#f6ffe0', rows:[
    '         ',
    '  #######',
    '  +++++# ',
    '   ###   ',
    '  +++++  ',
    '  ++#    ',
    ' ++##    ',
    '####     ',
    '         ',
  ] },
  burning: { body:'#ed6935', gleam:'#ffe291', rows:[
    '    #    ',
    '   ##    ',
    '  #### # ',
    ' # ##+## ',
    ' #####++#',
    '###++####',
    '##+++##  ',
    ' #++++## ',
    '  ####   ',
  ] },
  rotting: { body:'#acc659', gleam:'#ebfaaa', rows:[
    '  +####  ',
    ' +###### ',
    ' #    ## ',
    ' # # +## ',
    ' ## # ## ',
    '  #####  ',
    '  # # #  ',
    '  +   #  ',
    '      +  ',
  ] },
  warded: { body:'#81acc8', gleam:'#fff5d8', rows:[
    '  +    + ',
    ' +++#  ##',
    ' +### #++',
    ' +### +##',
    ' +### +##',
    ' ++## ++#',
    '  +##  +#',
    '  ##   # ',
    '   #     ',
  ] },
  calling: { body:'#d99238', gleam:'#ffe2a0', rows:[
    '    +    ',
    '   +##   ',
    '   +###  ',
    '#  +###  ',
    '++  #### ',
    ' ++  ##+#',
    '  +++##  ',
    '   ###   ',
    '         ',
  ] },
  drinking: { body:'#cc3941', gleam:'#ffc1b1', rows:[
    '    #    ',
    '   ##    ',
    '   ###   ',
    '  #+###  ',
    '  +##### ',
    ' +###### ',
    ' +#####  ',
    '  #####  ',
    '   ###   ',
  ] },
  unquiet: { body:'#b38abf', gleam:'#e8ddff', rows:[
    '    +    ',
    '   +++   ',
    '  +++++  ',
    ' +# + #+ ',
    '    #    ',
    '    #    ',
    ' ####### ',
    '  +++++  ',
    ' ####### ',
  ] },
};

export const BADGE_SIZE = 11;
interface Canvas { fillStyle: CanvasRenderingContext2D['fillStyle']; fillRect(x:number,y:number,w:number,h:number):void }

const blocks = new Map<string, [number, number, number][][]>();
function cut(id:string) {
  let shape = blocks.get(id);
  if (shape) return shape;
  // 同じ形は一度だけ彫る。斜め一画素の縁も確保して、明るい地面にも置ける形に。
  const rows = dies[id].rows;
  shape = [[],[],[]];
  const solid = (x:number,y:number) => !!rows[y]?.[x]?.trim();
  const palette = (x:number,y:number) => {
    if (solid(x,y)) return rows[y][x] === '+' ? 2 : 1;
    for (let i=-1; i<=1; i++) for (let j=-1; j<=1; j++) if (solid(x+i,y+j)) return 0;
    return -1;
  };
  for (let y=-1; y<=9; y++) for (let x=-1; x<=9;) {
    const c = palette(x,y), start = x++;
    while (x<=9 && palette(x,y)===c) x++;
    if (c>=0) shape[c].push([start+1,y+1,x-start]);
  }
  blocks.set(id,shape);
  return shape;
}

export function badge(ctx: Canvas, id: string, x: number, y: number, k: number, dim=false) {
  const mark = dies[id];
  if (!mark) return;
  const rows = cut(id);
  for (let i=0; i<3; i++) {
    ctx.fillStyle = i===0 ? '#150f10' : dim ? '#827563' : i===1 ? mark.body : mark.gleam;
    for (const [a,b,len] of rows[i]) ctx.fillRect(x+a*k,y+b*k,len*k,k);
  }
}
