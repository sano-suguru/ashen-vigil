// 攻撃の予兆よりも下に残す。触る、打つ、戻る物を、それぞれ違う道具で見分ける。
import { cel, rand, noise, Sheet, turnOf, type Cel, type P3 } from './cels';
import { twine, spearHead, STEEL, WOOD } from './strikes';

const ink = 0x1a1411;
const tau = Math.PI * 2;

/** 鐘綱はくぐる所を開けて置く。十分に離れると綱を引き、ほつれた端がつながる。 */
export function bellCord(away: boolean, angle: number): Cel | null {
  const q = turnOf(angle, 16);
  return cel(`bell-cord|${q}|${+away}`, () => {
    const s = new Sheet(q * tau / 16, 47, 12), end = away ? 0 : 0.64;
    const path: P3[] = [];
    for (let i = 0; i <= 36; i++) {
      const a = i * (tau - 2 * end) / 36 + end + 0.94;
      const d = away ? 32 + Math.sin(6*a) * 0.6 : 40 + Math.sin(7*a) * 2;
      path.push([Math.cos(a)*d, Math.sin(a)*d, 0]);
    }
    twine(s, path, 0.7);
    if (!away) for (const [x,y] of [path[0], path[36]]) {
      s.line([x,y,0],[x+3,y+4,0],ink,3);
      for (let j = -1; j <= 1; j++) s.line([x+2,y+1,0],[x+4+j*2,y+4-j,0],j ? 0xa28554 : 0xe5c482);
    }
    // 黄銅の小鈴と赤い房。投げ縄や敵の印に見えないようにする。
    // 主人公の奥に綱の結び目が隠れる構図でも、手前の弧に鈴を一つ残す。
    const [u,v] = path.slice(2,35).reduce((front,p) => s.at(front)[1] > s.at(p)[1] ? front : p);
    const [x,y] = s.at([u,v,-3]);
    const shape = ['    trr  ', '   trtdt ', '  kkkkttt', ' kkgbkk  ', ' kgypbk  ', ' kgypbk  ', 'kgyyppbk ', 'kbbbbbkk ', '  kpk    '];
    const palette: Record<string, number> = { k: ink, g: 0xffe09a, y: 0xdcaa4e, b: 0x6a3e18, p: 0x9f6929, t: 0x821a14, r: 0xd64a2c, d: 0x3f1712 };
    shape.forEach((row, j) => {
      for (let i = 0; i < row.length; i++) if (row[i] !== ' ') s.dot(Math.round(x)-4+i, Math.round(y)-7+j, palette[row[i]], away && row[i] === 'g' ? 0.5 : 0);
    });
    if (away) for (const [x,y] of path.filter((_,i) => i%9 === 5)) {
      s.put([x,y,1], 0x94653c, 0, 4);
      s.put([x-0.5,y,2], 0xf6d581, 0.18, 2);
    }
    return s;
  });
}

/** 炭は赤い内側を少しだけ見せる。敵に当てて初めて地面に火が走る。 */
export function liveCoals(time: number): Cel | null {
  const f = Math.floor(time * 8) % 10;
  return cel(`live-coals|${f}`, () => {
    const s = new Sheet(0, 54, 27);
    s.plane(0, 0, 0, 23, (x,y) => {
      const d = Math.hypot(x,y*1.25);
      if (d > 12+noise(x/7+3,y/7+3,9)*9 || noise(x*0.26+12,y*0.4+13,8) < (d-6)*0.055) return 0;
      return d < 10 ? 0x1e1713 : 0x3a271d;
    });
    for (let i=0; i<23; i++) {
      const a = i*2.4, d = i<16 ? 2+rand(i,4)*10 : 23+rand(i,4)*26;
      const x = Math.cos(a)*d, y = Math.sin(a)*d;
      const heat = Math.sin(i*2.4 + f*tau/10);
      const width = i<16 ? 2 + i%3 : 0.8, c = Math.cos(i), v = Math.sin(i);
      const p = (d: number, z: number): P3 => [x+c*d*width, y+v*d*width, z];
      s.line(p(-1,0),p(1,0),ink,width+2,width);
      s.line(p(-1,1),p(1,1),heat>0 ? 0xbe4311 : 0x671d11,width+0.4,0.9);
      if (i<16) {
        s.line(p(-1,2),p(0.35,2),i%2 ? 0x493a2b : 0x341e1b,width-0.2,0.6);
        if (heat > 0.1) s.line(p(-0.45,1),p(0.7,1),heat>0.65 ? 0xffb32c : 0xed6015,1.2,0.6);
      }
      if (heat > 0) s.put(p(0.4,1),0xffad42,0.45);
    }
    for (let i = 0; i<5; i++) {
      const u = (f+i*4)%10, x = Math.cos(i*4+u*0.24)*10;
      s.put([x, Math.sin(i)*12, 3 + 2*u], u<5 ? 0xffb948 : 0xc24b0d, 0.6, 1, u<6 ? 2 : 1);
    }
    return s;
  });
}

/** 倒れた味方の吐いた息が骨から抜ける。芯の青緑が気力の色。 */
export function lastBreath(time: number): Cel | null {
  const f = Math.floor(time * 9)%12;
  return cel(`last-breath|${f}`, () => {
    const s = new Sheet(0, 22, 28);
    for (let i = 0; i < 4; i++) {
      const a = i*1.34, c = Math.cos(a), v = Math.sin(a);
      const p: P3 = [c*9,v*8,1], q: P3 = [c*17,v*17,1];
      s.line(p,q,0x241e15,4.8,3.4);
      s.line(p,q,i%2 ? 0xc3b799 : 0xa69775,2.7,1.7);
      s.put([c*11,v*10,2],0xf8e7c7,0,2,1);
    }
    for (let j = 1; j >= 0; j--) {
      const pts = Array.from({ length: 9 }, (_,i) => {
        const a = (f-0.62*i)*tau/12 + j*3.14, x = Math.cos(a)*(3+i*0.36);
        return { p: [x,j*4-2,1+i*2.9-3*j] as P3, w: (i===0 ? 3 : 7-i*0.8)*(1-j*0.4) };
      });
      s.stroke(pts,(t,e) => e > 0.7 ? 0x1f4542 : j ? 0x439787 : t>0.75 ? 0x4b8f84 : 0x6ec9b1);
      for (const [i,p] of pts.entries()) if (i<6) s.put(p.p, 0xd8ffe3, 0.72, i<3 ? 2 : 1, 3);
    }
    return s;
  });
}

/** 短い戻り時間の目印。泥に残った二本の踵の跡と、ほどけた革紐。 */
export function heels(angle: number): Cel | null {
  const q = turnOf(angle, 16);
  return cel(`heels|${q}`, () => {
    const s = new Sheet(q*tau/16, 24, 4);
    for (const j of [-1,1]) {
      const x = j*4;
      const point = (u:number, v=0):P3 => [x+u,j*(4+0.13*u)+v,0];
      s.line(point(8),point(-15),0x4d3724,1.8,0.5);
      s.line(point(1),point(-8),0x281e19,6,3);
      s.line(point(0),point(-9),0xd0ad73,4.4,1.5);
      s.line(point(1),point(-5),0x46352b,3,2);
      s.line(point(2),point(6),0xe8d39a,4,5);
      s.line(point(2),point(6),0x52422e,2,3);
      s.put(point(-2,2),0xdcad61,0,2);
    }
    s.line([-5,0,1],[3,-3,0],0x2d1312,3.5);
    s.line([-5,0,2],[3,-3,1],0xc5422e,1.7);
    s.line([-8,5,0],[-5,0,1],0x931f19,2.4);
    return s;
  });
}

/** 追撃の着地点。巻き戻しの靴跡より先が細く、中心を空けた拍車。 */
export function spur(angle: number): Cel | null {
  const q = turnOf(angle, 24);
  return cel('spur|' + q, () => {
    const s = new Sheet(q * tau / 24, 17, 4);
    for (const sign of [-1, 1]) {
      const a: P3 = [-10, sign * 6, 0], b: P3 = [2, sign * 5, 0], c: P3 = [8, 0, 0];
      s.line(a, b, 0x241509, 3, 4);
      s.line(b, c, 0x241509, 4, 3);
      s.line(a, b, 0xaa7234, 1, 2);
      s.line(b, c, 0xf0ce7a, 1, 2);
      s.put([-8, sign * 6, 0], 0xebc281, 1, 1);
    }
    s.line([8,0,0], [13,0,0], 0x2b180d, 4, 1);
    s.line([8,0,0], [12,0,0], 0xffde98, 2, 1);
    return s;
  });
}

/** 迎撃を続けている位置。鉄の穂先と斜めに立てた支えを残す。 */
export function guardPoint(dir: number, left: number): Cel | null {
  const a = turnOf(dir,32), catchLight = left >= 0.57 || left < 0.14;
  return cel(`standing-tip|${a}|${+catchLight}`, () => {
    const s = new Sheet(a*tau/32, 45, 28);
    for (const side of [-1,1]) {
      const foot: P3 = [-5,side*6,0];
      s.line(foot, [-9,side,10], ink, 4.2,3.8);
      s.line(foot, [-9,side,10], WOOD[0], 2.4,1.5);
    }
    s.line([-39,0,5], [-7,0,12], ink, 4.8,4);
    s.line([-39,0,6], [-7,0,13], WOOD[0], 2,2.7);
    s.line([-15,0,10], [-10,0,12], 0x7c2d24,4);
    s.line([-12,0,11], [-16,-3,4], 0xae3f22,3,1.1);
    spearHead(s,[-9,0,12],[11,0,17],3.4);
    if (catchLight) s.line([2,0,15],[10,0,17],STEEL[0],1.8,0.2);
    return s;
  });
}

/** 光の糸の留め具。糸が通る穴を中心に、次の一本まで短い糸端を残す。 */
export function filamentEye(time: number): Cel | null {
  const q = Math.floor(time*11)%8;
  return cel(`filament|${q}`, () => {
    const s = new Sheet(0,23,16), t = q*tau/8;
    const hook: P3[] = [[-9,0,0],[-4,-6,2],[6,-6,2],[10,0,0],[4,5,2],[-4,6,2],[-9,0,0]];
    for (let i=1; i<hook.length; i++) {
      s.line(hook[i-1],hook[i],ink,3.2,3);
      s.line(hook[i-1],hook[i],i === q ? 0xfff2cd : 0xd7ac59,1.4);
    }
    const x = 2*Math.sin(t), z = 8+Math.cos(t);
    s.line([9,0,0],[14,0,z],0xf1c878,2.1,1.4);
    s.line([14,0,z],[14+x,3,z+3],0xffeed1,1.4,0.7);
    s.put([-4,-6,3],0xf8f3d9,0,3,2);
    return s;
  });
}

/** 刃が地面を擦った二筋の焼け跡。次に振るまで燃え上がらず、溝の底がくすぶる。 */
export function firesteel(time: number, a: number): Cel | null {
  const f = Math.floor(time*7)%6, q = turnOf(a,8);
  return cel(`firesteel|${q}|${f}`, () => {
    const s = new Sheet(q*tau/8,24,15);
    for (let i=0; i<=2; i++) {
      const x = i*5-6, reach = i===1 ? 14 : i ? 6 : 9;
      const p = (y:number, z:number):P3 => [x+(y*y)*0.019,y,z];
      s.line(p(-reach,0),p(2,0),ink,5,3);
      s.line(p(2,0),p(reach+1,0),ink,5,2);
      s.line(p(-reach,1),p(1,1),0x993413,3,2);
      s.line(p(1,1),p(reach,1),0x6c2414,2.8,1.5);
      const t = (f+i*2)%6;
      s.line(p(-reach+3,1),p(0,1),t<3 ? 0xffb128 : 0xf26915,1.35,2);
      s.line(p(2,1),p(reach-2,1),t<2 ? 0xf05513 : 0xff921d,1.2);
      if (i !== 2) s.put(p(1-t,1+t*1.8), t<3 ? 0xffd449 : 0xfd7d12,0.3,t<3 ? 2 : 1);
    }
    return s;
  });
}

/** 盾を出す向きへ、留め釘のある真鍮の縁。二秒で両側からすり減る。 */
export function shieldRim(angle: number, left: number): Cel | null {
  const q = turnOf(angle, 32), n = Math.min(8, Math.max(1, Math.ceil(left * 4)));
  return cel(`retort|${q}|${n}`, () => {
    const s = new Sheet(q * tau / 32, 28, 6);
    for (let i = -n; i < n; i++) {
      const at = (step: number): P3 => [22 * Math.cos(step * 0.103), 22 * Math.sin(step * 0.103), 0];
      s.line(at(i), at(i + 1), ink, 4);
      s.line(at(i), at(i + 1), i % 2 ? 0xf2cb72 : 0xb9792d, 2.1);
    }
    s.put([22,0,1], ink, 0, 6, 5);
    s.put([22,0,1], 0xf5d689, 0, 4, 3);
    s.put([22,0,2], 0xfff6cc, 0, 2, 1);
    return s;
  });
}
