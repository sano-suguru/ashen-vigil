import type { Foe } from '../game/types';
import { GIANTS } from '../game/giants';

// カーソルで読める体の高さと、印や棒を置く高さを揃える。
export function crownHeight(f: Foe): number {
  const h = GIANTS[f.kind]?.height ?? (f.hunt === 'nolantern' ? 53 : f.kind === 'boneflag' ? 55 : f.kind === 'rootheart' ? 45 :
    f.kind === 'dog' || f.kind === 'beetle' ? 18 : f.r < 6 ? 14 :
    f.kind === 'stilt' || f.kind === 'organ' ? 50 : 35);
  return h * f.scale + f.z;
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
