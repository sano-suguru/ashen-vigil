// 谷の軍旗は風を受ける上布、持ち上がる骨の房、地に打った支柱。巨木の下では根だけが脈を打つ。
// どちらも王と巨木の技に対応する物が、先に見える。倒されると地面の物へ戻る。
import { hsh, type Model, type V3 } from './kit';
import type { BossArt } from './boss/body';
import { WILD_MATS, B, E, H, L, R, links, taper, mottled, Dye as C } from './wildkit';

// 地に根を張るものはよろめかない。walk は足を運ばず風や拍動で揺れる姿。
function rooted(r: number, half: number, height: number, make: BossArt['make']): BossArt {
  return { r, half, height, mats: WILD_MATS, make, n: { walk: 4, attack: 4, call: 4, down: 3 } };
}

const birch = mottled(C.Marrow, C.Sap, 0.27);
const bark = mottled(C.Oak, C.Mange, 0.48);
const dark = mottled(C.Char, C.Oak, 0.47);

function skull(m: Model, x: number, y: number, z: number, bright: boolean) {
  m.ell(H, [x,y,z], 2.6,2.45,2.7,C.Bone);
  m.ell(H, [x,y+1,z-1.7], 1.67,1.65,1.63,C.Marrow);
  m.ell(H, [x,y+1.7,z-1.5], 1.6,1.05,0.5,C.Pit);
  for (const i of [-1,1]) {
    m.ell(H,[x+i*1.13,y+1.84,z+0.2],1,0.95,1,C.Pit);
    if (bright) m.feature([x+i*1.13,y+2.51,z+0.26],[0,1,0.2],C.Wisp);
  }
}

/** 旗竿を芯に巻き付く三本の肋骨。弓、合図の角笛、前衛の楯を掲げる。 */
function standard(band: number) {
  return rooted(1.12,24,58,(m,p,f) => {
    const fell = p === 'down', fall = fell ? [0.29,0.63,1][f] : 0;
    const lift = p === 'call' ? [0.26,1,0.62,0.12][f] : p === 'attack' ? [0.3,1,-0.55,0][f] : 0;
    const wave = Math.sin(f*Math.PI/2);
    const z = 41 + lift * 3 - fall*38, dx = fall*7, dy = -fall*5;
    const hung = (x:number, h:number, y=0): V3 => [dx+x,dy+y,z+h*(1-fall)];
    // 支えの石と骨束。竿の折れ口を残す。
    for (let i=0; i<8; i++) {
      const a = i*Math.PI/4;
      m.ell(B,[Math.cos(a)*5,Math.sin(a)*5,1],3.5,2.9,2.5+(i%2),i%2 ? C.Iron : C.Grey);
    }
    m.cap(B,[0,0,0],[0,0,11],1.88,C.Oak);
    for (let i=0; i<3; i++) {
      const a = i*2.09, co = Math.cos(a), si = Math.sin(a);
      const knee:V3 = [co*6,si*6,7], tip:V3 = [co*1.2,si*1.2,17-fall*13];
      m.cap(B,[8*co,8*si,1],knee,1.4,C.Marrow);
      m.cap(B,knee,tip,1.2,birch);
      m.ell(B,knee,1.6,1.6,1.7,C.Bone);
    }
    m.cap(B,[0,0,9],hung(0,5),1.27,bark);
    m.cap(B,hung(-13,0),hung(13,0),0.92,C.Oak);
    for (const i of [-12,-6,0,6,12]) m.ell(B,hung(i,0),1.5,1.24,1.46,C.Gilt);
    // 破れた垂れ布。攻撃前は縮み、旗に兵が呼び戻される時は吹き上がる。
    for (let i=-10; i<=10; i++) {
      const len = band === 0 ? 23-Math.abs(i)*0.8 : band === 1 ? 10+Math.abs(i)*0.78 : 14;
      const drop = len - hsh(i,0,7)*4;
      for (let j=0; j<drop; j++) {
        const roll = j/drop;
        const bulge = roll*(wave + 1.4*Math.sin(j*0.4+f+i*0.12) - Math.max(0,lift)*5);
        const v = j*(1-lift*0.24)*(1-fall), inset = Math.abs(i);
        const dye = inset >= 9 || j===1 || band === 0 && inset <= 1 ? C.Ochre : band===1 && inset < 1.2+roll*2 ? C.Flax : band===2 ? C.Turquoise : C.Blood;
        m.ell(E, [dx+i,dy+bulge-v*0.06+j*fall,z-1-v],0.84,0.84,1, dye);
      }
    }
    // 風でひねる布の手前には重い徽章が残る。
    if (band === 0) {
      m.cap(R,hung(-10,4,4),hung(10,-11,4),0.53,C.Sap,true);
      m.cap(R,hung(10,4,4),hung(-10,-11,4),0.53,C.Sap,true);
      for (const i of [-1,1]) {
        taper(m,R,hung(8*i,2.5,4),hung(12*i,6,4),1.95,0.32,C.Edge);
        m.cap(L,hung(11*i,-8,4.6),hung(7*i,-3,6),0.7,C.Bone,true);
        m.cap(L,hung(7*i,-3,6),hung(0,-1,6),0.85,C.Bone,true);
      }
      m.cap(L,hung(-11,-8,4.6),hung(11,-8,4.6),0.28,C.Flax,true);
    } else if (band === 1) {
      for (const i of [-1,1]) {
        const elbow = hung(i*9,5,2);
        m.cap(R,hung(i,0,2),elbow,2.5,birch);
        taper(m,R,elbow,hung(i*10,12,1),2.2,0.36,C.Bone);
      }
      skull(m,dx,dy+3,z+2,!fell);
    } else {
      m.disk(L,hung(0,-3,4),[0,1,0],7,1.75,(_x,_y,_z,d) => d>0.8 ? C.Edge : C.Iron);
      m.ell(L,hung(0,-3,5),2,1,2,C.Gilt);
      for (const i of [-1,1]) {
        m.cap(R,hung(i*6,-7,3),hung(i*8,6,3),0.63,C.Steel,true);
        taper(m,R,hung(i*8,4,3),hung(i*8,10,3),1.7,0.37,C.Edge);
      }
    }
    for (const i of [-1,1]) {
      const a = hung(12*i,0);
      const end:V3 = [a[0]+i*(wave+lift*4),dy+3+lift*5,Math.max(1,z-19+lift*5)];
      links(m,L,a,end,1);
      skull(m,...end,lift>0.2);
    }
  });
}

/** 肋骨のような根が心臓を囲む。生垣を刺す棘、縄を垂らした二股、折れかかった高枝。 */
function heart(bud: number) {
  return rooted(1.04,26,52,(m,p,f) => {
    const fell = p === 'down', fall = fell ? [0.32,0.72,1][f] : 0;
    const wind = p === 'call' ? [0.42,1,0.33,0][f] : p === 'attack' ? [0.25,0.75,1,0.1][f] : 0;
    const beat = p === 'walk' ? [0,0.22,0.05,0][f] : wind;
    const h = 16 + beat*4 - fall*13;
    for (let i = 0; i < 9; i++) {
      const a = i*0.698, reach = 13+Math.sin(i*4)*4;
      const foot: V3 = [reach*Math.cos(a),reach*Math.sin(a),1];
      const p: V3 = [Math.cos(a-0.55)*8,Math.sin(a-0.55)*8,5+(i%4)+beat*3];
      taper(m,B,p,foot,3.1,0.7,i%2 ? C.Oak : C.Mange);
      m.cap(B,[0,-1,h*0.54],p,2.1,dark);
      if (i%2===0) taper(m,E,foot,[foot[0]*1.25,foot[1]*1.2,4+(i%4)+6*wind],1.7,0.24,C.Sap);
    }
    // ぶら下がる肉から滴る樹液と、動脈に食い込む木の指。
    m.ell(B,[0,0,h],6+beat*1.7,5+beat,7+beat,mottled(C.Blood,C.Rust,0.23));
    m.ell(B,[0,0,h-4],4,3,6,C.Blood);
    if (!fell) {
      for (let i=0; i<3; i++) {
        const x = (i-1)*3.1;
        m.cap(E,[x,5+beat,h+1],[x*0.5,3.5,h-4-i],0.76,i===1 && beat>0.1 ? C.Eye : C.Wound,true);
      }
      m.ell(E,[0,3,h-8],0.9,0.96,1.7,C.Ochre);
    }
    for (const d of [-1,1]) {
      const shoulder: V3 = [d*(7+beat),-3,h+1];
      m.cap(B,[d*3,0,3],shoulder,2.9,bark);
      for (let i=0; i<3; i++) {
        const palm: V3 = [d*(5+beat*2),4,h-6+i*4];
        m.cap(L,shoulder,palm,1.34,bark);
        taper(m,L,palm,[d*(1.7+beat*5),5+beat,h-4+i*4],1.4,0.25,C.Sap);
      }
      const top: V3 = [d*(10+fall*7),-4,(26+(d===1?4:0)+wind*3)*(1-fall)+2];
      m.cap(B,shoulder,top,2.33,dark);
      if (bud===0) {
        for (let k=0; k<3; k++) {
          const span = [3,13,21][k];
          const spike:V3 = [d*(span + wind*2),k*2-6,([38,41,34][k] + wind*7)*(1-fall)+2];
          taper(m,L,top,spike,1.8,0.18,k === 1 ? C.Sap : C.Marrow);
        }
      } else if (bud===1) {
        const hook: V3 = [d*7,-2,(38+wind*4)*(1-fall)+2];
        m.cap(L,top,hook,1.6,bark);
        m.cap(L,hook,[0,0,hook[2]+1],1.2,C.Mange);
        const bottom = Math.max(1,hook[2]-9+wind*3);
        m.cap(R,hook,[d*0.52,1,bottom+6],0.63,C.Flax,true);
        m.cap(R,[d*0.52,1,bottom+6],[d*3.45,1,bottom],0.79,C.Ochre,true);
        m.cap(R,[d*3.45,1,bottom],[0,1,Math.max(0,bottom-2)],0.55,C.Flax,true);
        // 打ち込まれた鉄の釘。
        m.ell(R,[hook[0],1,hook[2]],0.98,1.27,1.14,C.Steel);
      } else {
        // 脇枝の上に引っかかる横木。
        const b:V3 = [d*14,-7,Math.max(2,34+d*4-fall*33-wind*6)];
        taper(m,L,top,b,2.9,1.2,C.Oak);
        m.cap(L,b,[d*17,-5,Math.max(1,b[2]+6)],1.2,C.Mange);
        m.cap(L,b,[d*18,-6,b[2]-1],1.76,dark);
        m.ell(E,[d*18,-6,b[2]-1],2,1.8,1.54,C.Sap);
        m.cap(L,b,[0,-5,Math.max(1,34-fall*32-wind*6)],3.2,bark);
        taper(m,L,b,[d*8,-7,b[2]+8],2,0.31,C.Mange);
      }
    }
  });
}

const ROOT = ['rootheart','rootheart-noose','rootheart-bough'];
const FLAG = ['boneflag','boneflag-horn','boneflag-shield'];

export const sentinelArt = (kind: string, tint: number): string =>
  (kind === 'rootheart' ? ROOT[tint] : kind === 'boneflag' ? FLAG[tint] : undefined) ?? kind;

export const STANDARDS: Record<string, BossArt> = Object.fromEntries([
  ...ROOT.map((id,i) => [id,heart(i)]),
  ...FLAG.map((id,i) => [id,standard(i)]),
]);
