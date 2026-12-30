import type { BankMark } from '../game/hordes';
import type { ArrowFlight, Incursion } from '../game/approach';
import type { Camera } from './camera';
import { SQ } from './voxel';
import type { Scene } from './scene';
import type { Color } from './brush';

// 一体を選んだ時だけ、パネルの上に初撃の位置と、そこへ至る足跡を入れる。
// 長い道を切り詰める時は遠い方から。寄せ具合は変えない。選んだ後はそのまま見回せる。
export function focusApproach(cam: Camera, q: Incursion, w: number, h: number, floor: number): void {
  const c = Math.cos(cam.angle), s = Math.sin(cam.angle);
  const top = Math.min(floor * 0.21, h * 0.12);
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  const path = q.arrow ? [...q.path, q.arrow.to] : q.path;
  for (let i = path.length - 1; i >= 0; i--) {
    const p = path[i], a = p.x*c - p.y*s, b = p.x*s + p.y*c;
    const left = Math.min(a, x0), right = Math.max(a, x1), up = Math.min(b, y0), down = Math.max(b, y1);
    if ((right-left)*cam.zoom > w*0.59 || (down-up)*cam.zoom*SQ > (floor-top)*0.72) break;
    x0 = left; x1 = right; y0 = up; y1 = down;
  }
  if (x0 > x1) return;
  const to = cam.screenDirToWorld((x0 + x1)/2, (y0 + y1)/2 + (h - floor - top)/(2 * SQ * cam.zoom));
  cam.jump(to.x, to.y);
}

// 前回の土と血の跡。建築時の射線（金）と重ねて読めるように、靴と爪の跡は鉄錆、宙に浮いた所は羽根形にする。
const rust: Color = [247, 123, 77], ash: Color = [173, 217, 220], bone: Color = [255, 219, 166];
const under: Color = [41, 19, 14];
// 見下ろした時に、赤い×は設置不可の斜線と紛れる。矢羽根の軸か、刃を下にした剣を打つ。
const blade = [
  '      ####   ', '      #..#   ', '      #**#   ', '      #++#   ',
  '      #++#   ', ' ##   #**# ##', ' #.####**##.#', ' #+...****++#', '  ####*.+### ',
  '     #..+#   ', '     #..+#   ', '     #..+#   ', '     #..+#   ', '     #..+#   ',
  '     #.*+#   ', '     #.*#    ', '      #*#    ', '      #*#    ', '       #     ',
];
const arrow = [
  '   ## ## ##  ', '   #.###..#  ', '   #..#..+#  ', '   #+..+++#  ',
  '    #+..+#   ', '     #.*#    ', '     #.*#    ', '     #.*#    ', '     #.*#    ',
  '     #.*#    ', '     #.*#    ', '   ###.*###  ', '   #......#  ', '   #*.**+##  ',
  '    #**+#    ', '    #**+#    ', '     #*#     ', '     #*#     ', '      #      ',
];
// 鳥が石を手放した地点と吐瀉物の出所。剣や矢に見えると壁を置ける場所を読み違える。
const stone = [
  '   ##    ##  ', '   #+##  #*# ', '#   #**#  ## ', '#*#  #*#     ',
  ' ##       ## ', '     ####  # ', '    #...+#   ', '   #..**.+#  ', '  #..**+++#  ',
  ' #..**+++*#  ', ' #.**++**+#  ', ' #.*+++*+#   ', '  #*++**+#   ', '   ######    ',
  '   #    #    ', '   #*###*#   ', '    #.*+#    ', '     #*#     ', '      #      ',
];
const drop = [
  '     ##      ', '     #.#   # ', '    #..#  #*#', '   #..*#   # ',
  '   #..*+#    ', '  #..**++#   ', '  #.**+++#   ', ' #..***+++#  ', ' #.***++++#  ',
  ' #.*+**+++#  ', ' #.*++**++#  ', '  #.*+++*#   ', '   #***+#    ', '    ####     ',
  '   #    #    ', '   #*###*#   ', '    #.*+#    ', '     #*#     ', '      #      ',
];
const tones: Record<string, Color> = { '#': under, '.': [255,249,203], '+': [166,59,37], '*': rust };

const buckler = [
  '      #      ', '   ###.###   ', '###...*...###', '#..*******..#',
  '#.*+++.+++*.#', '#.*+++.+++*.#', '#.*+..#..+*.#', '#.*+++.+++*.#',
  ' #.*++.++*.# ', ' #.*+++++*.# ', '  #.*+++*.#  ', '   #.***.#   ',
  '    #.*.#    ', '     #.#     ', '      #      ',
];
const steel: Record<string,Color> = {'#':under,'.':[245,251,231],'*':[124,205,201],'+':[31,90,99]};
type Point = { x:number; y:number };

// 矢の筋だけは足取りと逆に、飛んだ区間を描く。前夜の着弾点より先を赤く塗らない。
function drawFlight(ctx: Scene, cam: Camera, px: number, q: ArrowFlight, block?: Point): void {
  const a = cam.toScreen(q.from.x,q.from.y), at = block ?? q.to, b = cam.toScreen(at.x,at.y);
  const dx = b.x-a.x, dy = b.y-a.y, d = Math.max(1, Math.hypot(dx,dy)), u = dx/d, v = dy/d;
  const put = (x:number,y:number,c:Color) => ctx.dot(Math.round(x/px)*px, Math.round(y/px)*px, px, c[0]/255, c[1]/255, c[2]/255, 1);
  // 矢じりの向きはカメラを回しても照準と重なる。
  const dash = (t:number, side:number, c:Color) => put(a.x+(u*t-v*side)*px, a.y+(v*t+u*side)*px,c);
  const length = d/px-(block ? 9 : 0);
  for (let i=9;i<=length;i+=7) {
    for (let j=-1;j<=4;j++) for (let k=-1;k<=1;k++) dash(i+j,k,under);
    for (let j=0;j<4;j++) dash(i+j,0,rust);
    if ((i-9)%42 === 14 && i+6<length) {
      for (const side of [-1,1]) {
        for (let k=0;k<=3;k++) for (let j=-1;j<=1;j++) dash(i+4-k+j,side*k,under);
        for (let k=0;k<=3;k++) dash(i+4-k,side*k,k===0 ? bone : rust);
      }
    }
  }
  if (!block) return;
  for (let j=0;j<buckler.length;j++) for (let k=0;k<buckler[j].length;k++) {
    const c = steel[buckler[j][k]];
    if (c) put(b.x+(k-6)*px,b.y+(j-7)*px,c);
  }
}

export function drawApproach(ctx: Scene, cam: Camera, px: number, q: Incursion, block?: Point): void {
  const v = q.path, end = v.length - 1;
  if (end < 0) return;
  if (q.arrow) drawFlight(ctx,cam,px,q.arrow,block);
  // 点同士を線で結ばない。瞬間移動や地中の移動では、実際にいた両端だけが残る。
  for (let i = 0; i <= end; i++) {
    const here = v[i], p = cam.toScreen(here.x, here.y);
    if (p.x < -28 || p.y < -28 || p.x > ctx.canvas.width + 28 || p.y > ctx.canvas.height + 28) continue;
    const point = (x: number, y: number, c: Color) => {
      const X = Math.round(p.x / px + x) * px, Y = Math.round(p.y / px + y) * px;
      ctx.dot(X, Y, px, c[0] / 255, c[1] / 255, c[2] / 255, 1);
    };
    if (i === end) {
      // 刃の真下が攻撃位置。中心は罠を重ねるために空けておく。
      const stamp = !q.shot ? blade : q.kind === 'kite' ? stone : q.kind === 'bloated' ? drop : arrow;
      for (let j = 0; j < stamp.length; j++) for (let k = 0; k < stamp[j].length; k++) {
        const tone = tones[stamp[j][k]];
        if (tone) point(k - 6, j - 23, tone);
      }
      for (const k of [-1, 1]) for (let j = 0; j < 5; j++) {
        const x = k * (3 + Math.abs(2 - j) * 2), y = j - 2;
        point(x + k, y, under); point(x, y, j === 2 ? bone : rust);
      }
      continue;
    }
    if (here.below) continue;
    const to = cam.toScreen(v[i+1].x, v[i+1].y);
    const len = Math.hypot(to.x - p.x, to.y - p.y);
    if (len < 3*px || len > 60*cam.zoom) continue;
    const a = (to.x-p.x)/len, b = (to.y-p.y)/len;
    const ink = (u: number, w: number, c: Color) => point(u*a-w*b, u*b+w*a, c);
    const side = i%2 ? -1 : 1;
    if (here.air || q.kind === 'wraith') {
      for (const k of [-1, 1]) for (let j = 0; j <= 3; j++) ink(0.72-j*0.65, j*k, under);
      for (const k of [-1, 1]) for (let j = 0; j <= 2; j++) ink(1.75-j*0.65, j*k, ash);
    } else {
      for (let j = -2; j <= 2; j++) for (let k = 0; k <= 2; k++) ink(j, side*k, under);
      ink(-1.4,side,bone); ink(0.5,side,rust); ink(1.5,side,bone);
      ink(0.5,2*side,rust); ink(1.5,2*side,rust);
    }
  }
}

// 前に当たった所を初弾の予想線と区別する。見下ろしで両方重なっても形で読めるようにする。
const impact = [
  ' ##### ##### ', ' #.**# #**.# ', ' #*### ###*# ', ' #*# ### #*# ', ' ### #.# ### ',
  '    #.*.#    ', ' ### #.# ### ', ' #*# ### #*# ', ' #*### ###*# ', ' #.**# #**.# ',
  ' ##### ##### ',
];
const chip = [
  '   ###   ', ' ###.### ', ' #**.**# ', '#.*.+.*.#', ' #**.**# ', ' ###.### ', '   ###   ',
];
const blue: Record<string,Color> = { '#': [12,24,32], '.': [217,255,255], '*': [75,211,255], '+': [17,88,129] };

export function drawImpacts(ctx: Scene, cam: Camera, px: number, bank: BankMark): void {
  for (const mark of bank.marks) {
    const p = cam.toScreen(mark.x, mark.y), shape = mark.split ? chip : impact;
    const x = (Math.round(p.x / px) - (shape[0].length >> 1))*px, y = (Math.round(p.y / px) - (shape.length >> 1))*px;
    for (let j = 0; j < shape.length; j++) for (let k = 0; k < shape[j].length; k++) {
      const c = blue[shape[j][k]];
      if (c) ctx.dot(x+k*px, y+j*px, px, c[0]/255, c[1]/255, c[2]/255, 1);
    }
  }
}
