// 一団が通った跡。終点の印を繰り返さず、歩幅に合わせて左右の足、切れた轍、散った持ち物を描く。
import { cel, Sheet, turnOf, noise, rand, type P3 } from './cels';

const earth=0x291d18, cut=0x180f11, rim=0x987245, dust=0x7a6548;
const night=0x181922, bone=0xdbca93;
const red=0x793423;

function imprint(s:Sheet,x:number,y:number,length:number,r=3) {
  // 留め金の跡と踵の間は土を残す。
  s.put([x+length/3,y+1,0],rim,0,2);
  s.put([x+length/3,y,0],earth,0,r-1,r);
  s.put([x+length/2,y,0],cut,0,1);
  s.put([x-length*0.43,y,0],0x362823,0,r-1,Math.max(1,r-1));
}

function paw(s:Sheet,x:number,y:number) {
  imprint(s,x,y,2);
  for (let i=-1;i<=1;i++) s.put([x+3-Math.abs(i),y+i*2,0],earth,0,2);
}

function grain(s:Sheet) {
  // 破れた布から銀の金具と麦。紐は遠くからでも鎌の先と見分けられるように。
  for (let n=0;n<32;n++) {
    const d=n*2.39, r=8+n%11;
    s.put([Math.cos(d)*r, Math.sin(d)*r*0.75,0],n%3?0xa27131:0xc6a356,0,n%2+1,1);
  }
  s.line([-8,-1,0],[9,1,0],earth,11);
  for (let i=0;i<15;i++) {
    const w=0.5+Math.sqrt(1-((i-6)/9)**2), end=4*w;
    s.line([-end-2,0,i],[end,0,i],i<5?0x472b1e:i>10?0x937843:0x795a3a,6*w,8*w);
  }
  s.line([-8,0,4],[3,0,13],0x533419,2);
  for(let i=0;i<5;i++) s.line([-9+i*2,-1,5+i*1.6],[-6+i*2,1,4+i*1.6],0xf2d49a,1);
  s.line([-4,1,13],[6,0,13],0x3c2920,3);
  s.line([-3,1,15],[7,1,16],0x664428,5);
  s.line([-3,0,16],[5,1,17],0xc6a978,2);
  s.line([6,2,6],[12,1,11],night,6);
  s.line([7,2,7],[11,1,12],0x879296,4);
  s.line([8,2,8],[11,1,12],0xe9f2e5,1);
  s.put([11,1,12],0xfff6c7,0.46,2);
}

export function trackCel(kind:string, a:number, v:number) {
  const dir=turnOf(a,24);
  return cel(`trail|${kind}|${dir}|${v}`,()=>{
    const s=new Sheet(dir*Math.PI/12,29,41,6), k=v%2?-1:1;
    const point=(x:number,y:number,z=0):P3=>[x,y*k,z];
    switch(kind) {
      case 'grain': grain(s); break;
      case 'climber':
        for(let y=0;y<2;y++) {
          const b=y?4:-1;
          for(let i=0;i<9;i++) {
            if(rand(i,v,y)<0.19)continue;
            const x=-12+i*3,w=2*Math.sin(i*0.31+v*2.1);
            s.put([x,b+w,0],cut,0,4,2);
            s.put([x,b+1+w,0],i%3?0x756757:0xbcb7a4,0,2,1);
          }
        }
        if (v%4===1) {
          s.line(point(8,8),point(-4,9),night,3,5);
          s.line(point(7,8,1),point(-5,9,2),0x9b9080,1,2);
          s.line(point(-3,6,1),point(-5,12,3),night,3);
          s.line(point(-4,6,3),point(-6,12,4),0xe0cfa4,1);
        } else imprint(s,-4,8*k,6);
        break;
      case 'link':
        s.put([0,0,10],night,0,15,9);
        s.put([0,0,10],0xbb7526,0,11,7);
        s.put([0,0,10],cut,0,5,3);
        s.put([-2,0,13],0xffebae,0.27,7,2);
        s.put([-5,0,11],0xfff1ad,0.36,2,4);
        s.put([4,0,8],0xebbc64,0.18,2,2);
        break;
      case 'coal':
        for(let i=0;i<6;i++) {
          const x=rand(i,v)*24-12, y=rand(v,i)*13-7;
          s.put([x,y,0],cut,0,i%4+4,i%2+2);
          s.put([x-1,y,1],i%3?0x423738:0x645757,0,i%3+1,2);
          if(i===0&&v%3>0)s.put([x,y,1],0xdb5625,0.17,2,1);
        }
        if(v%3)imprint(s,-3,8*k,5);
        break;
      case 'powder':
        for(let i=0;i<31;i++) {
          const x=rand(v,i,2)*27-13, y=rand(i+1,v)*9-5+Math.sin(x*0.18+v*2);
          s.put([x,y,0],(i+v)%3?0x251b1c:night,0,2+i%4,2);
          if(i%4===1)s.put([x,y,1],0x67595a,0,2,1);
          if(i%6===0)s.put([x-1,y+1,1],i%12===0?0xffb646:0xc35724,0.18,2,1);
        }
        break;
      case 'blasting':
        // 丸い樽の金輪は全周に掛かる。照明側の二枚だけ反射を拾う。
        s.plane(0,0,0,16,(x,y,X,Y)=>x*x+y*y+(rand(X,Y)-0.5)*25<123?0x22181b:0);
        const wood=[0x421d18,0x813026,0xad4631,0xca5a34,0xaa4129,0x883320,0x6e2b26,0x512322,0x311d1e];
        for(let z=0;z<21;z++) {
          const rad=8.4+1.8*Math.sin(z*Math.PI/20), belt=(z>=3&&z<=5||z>=15&&z<=17);
          for(let x=-10;x<=10;x++) {
            if(Math.abs(x)>rad)continue;
            const h=Math.floor(3.4*Math.sqrt(1-(x/rad)**2));
            const shade=wood[Math.floor((x/rad+1)*4.1)];
            s.dot(x,h-z,Math.abs(x)>rad-1||!z?night:belt?z===3||z===15?0x302528:x===-5||x===3?0xe3cb89:x<1?0x978678:0x706457:
              x%5===2||x%5===-3?0x4e2318:shade);
          }
        }
        for(let y=-4;y<=4;y++) for(let x=-9;x<=9;x++) {
          const r=(x/9)**2+(y/4.4)**2;
          if(r<=1)s.dot(x,y-20,r>0.78?0x29181b:r>0.51?(y>0?0xb6824b:0x74472c):night);
        }
        s.line([0,0,20],[3,0,25],0x4b3526,3);
        s.line([3,0,25],[9,0,23],0xc29655,2);
        s.put([9,0,23],v?0xffd480:0xac4127,v?0.45:0,v?6:3);
        if (v) {
          s.line([8,0,23],[11,0,28],0xdb5417,4,1);
          s.put([9,0,25],0xfff1ab,0.65,3);
          for(let i=-1;i<2;i++)s.put([9+i*4,0,30+i],0xfdb245,0.44,2);
        }
        break;
      case 'armor':
        imprint(s,-7,-5,7,4);
        imprint(s,6,6,7,4);
        if(v%3===1) {
          s.line(point(-10,-9),point(6,-4),0x462420,3,1);
          s.line(point(-9,-9),point(6,-4),0xa9814c);
          s.line(point(6,-4),point(9,-5),0xaca899,3,1);
          s.line(point(8,-5,1),point(2,-13,4),0x8b633c,2);
          s.line(point(2,-13,4),point(0,-16,5),bone,3,1);
          s.put(point(9,-6,1),0x56432d,0,5);
          s.put(point(10,-6,2),bone,0,3);
        }
        break;
      case 'kite':
        if(v%3===0) {
          for(let j=-1;j<3;j++) {
            const x=j*3-1,y=j%2?-4:3;
            s.put([x,y,1],0x332c24,0,7,4);
            s.put([x-1,y,2],0x958574,0,5,3);
            s.put([x,y,3],0xc6b896,0,2,1);
          }
          s.line(point(-6,3,2),point(8,-3,2),night,2);
          s.line(point(-1,0,3),point(-5,6,3),cut);
        } else {
          const y=v%3===1?-3:9;
          s.blade(point(-6,y,0),point(9,y+4,2),t=>Math.sin(t*3.14)*3.1,t=>t>0.72?0x352333:0x836545,night);
          s.line(point(-9,y-1,0),point(7,y+4,2),0xc6af81);
          s.line(point(5,y-7,0),point(-2,y-10,0),night,6,1);
          s.put(point(4,y-7,1),0x978e83,0,3,2);
          s.put(point(1,y-9,1),0xb9d3e4,0.1,2);
        }
        break;
      case 'stilt': {
        const x=rand(3,v)*9-4;
        for (let i=-1;i<=1;i++) {
          s.line(point(x-3,2),point(x+5-i*i*2,2+i*7),0x192015,2,1);
          s.put(point(x+1,3+i*4),0x747756);
        }
        s.line(point(x-3,2),point(x-8,3),earth,2,1);
        if (v%4===0) {
          s.blade(point(-3,8),point(9,12),t=>Math.sin(t*3.14)*2,()=>bone,earth);
          s.line(point(-8,7),point(6,11),0x837a5a);
        }
        break;
      }
      case 'werewolf':
        if (v%4===0) {
          imprint(s,4,6,7,4);
          for(let i=-1;i<3;i++) s.put([10-i*i*0.5,6+i,0],earth);
        } else paw(s,-3,k*(6+v%3));
        paw(s,6,-9*k);
        if(v%3!==0)paw(s,-6,2);
        break;
      case 'bloated':
        for(let i=0;i<4;i++) {
          const x=rand(i,v,1)*22-11,y=rand(i,v,2)*13-7,w=2+rand(v,i)*4;
          s.put([x,y,0],0x2e3419,0,w+1,w*0.8);
          s.put([x,y,1],0x596235,0,w,w*0.65);
          s.put([x+1,y,2],0xb8bd81,0,i%2+1,1);
        }
        if (v%2) s.line([-9,-10,0],[6,-7,1],0x45452a,3,1);
        break;
      case 'hanged': {
        const rope=(j:number):P3=>point(-13+2*j,Math.cos(j*0.35)*2+2,0);
        for(let j=0;j<13;j++) if (rand(j,v)>0.19) {
          s.line(rope(j),rope(j+1),earth,3);
          s.put(rope(j),j%3 ? 0x55432b:0x967c58);
        }
        if(v%3) imprint(s,6,-8*k,4);
        break;
      }
      case 'satchel':
        s.line([-7,-1,2],[8,1,2],night,13,15);
        s.line([-6,-1,6],[7,1,6],0x713a20,12,14);
        s.line([-5,-1,10],[6,1,10],0x9a532a,10,11);
        for(const i of [-4,4]) {
          s.line([i,-4,7],[i,4,12],0x35251e,3);
          s.put([i,3,11],0xbd9852,0,3);
          s.put([i,3,12],0xffe494,0,1);
        }
        break;
      case 'peg':
        s.line([0,0,0],[k,0,15],earth,5,4);
        s.line([1,0,3],[k+1,0,15],0x9a7353,2,1);
        s.put([k,0,15],0xdab584,0,4,2);
        s.put([k,0,12],0xb99357,0,6,2);
        break;
      case 'clapper':
        s.line([0,0,5],[0,0,11],night,11,5);
        s.line([0,0,6],[0,0,10],0xb77a27,9,4);
        s.put([0,0,4],night,0,9,2);
        s.put([0,0,3],0xd69634,0,3);
        s.put([-1,1,8],0xffda77,0.09,2,2);
        break;
      case 'deadknight':
        imprint(s,-7,-3-v%3,6,4); if (v%4!==1) imprint(s,6,3,6,4);
        if (v%3===1 && v<10) {
          const y=(15+v*0.84)*k;
          s.line([0,y,0],[3,y,22],night,4,2);
          s.line([1,y,3],[4,y,20],0x8b897f,2,1);
          s.line([0,y,17],[6,y,16],earth,4);
          s.line([-2,y,17],[8,y,16],0xb39251,1);
          s.line([2,y,19],[-7,y,19-v%3],night,5,4);
          s.line([-6,y,19-v%3],[-12,y,14-v%5],night,4,1);
          s.line([2,y,20],[-8,y,20-v%3],0x4d4740,1);
        }
        break;
      case 'pavise':
        if (v%4===1) {
          s.line([-1,-11,0],[0,11,0],dust,5);
          s.line([-2,-11,0],[-1,11,0],cut,3);
          s.line([7,-4,0],[11,6,0],earth,2);
          s.put([9,4,0],red,0,4); s.put([9,3,1],0xe47d3c,0,2);
        } else {
          paw(s,0,k*10); imprint(s,-7,1,4); paw(s,5,-k*9);
        }
        break;
      case 'cart':
        s.plane(0,0,0,21,(x,y,X,Y)=>{
          if (Math.abs(x)>13.4) return 0;
          const n = noise((x+v*26)*0.11,y*0.35), grit=rand(X,Y,v);
          // 壊れた側は車軸が地面をえぐり、無事な側は輪の跡だけ。
          const d = Math.abs(Math.abs(y) - (y>0 ? 10 : 8) + (n-0.5)*3);
          if (d> (y>0 ? 2 : 4) || grit+n*(y>0?0.7:0.25) < 0.29 + (v===6 || v===9 ? 0.37:0)) return 0;
          if (y>0) return d<1 ? earth : grit>0.45 ? dust : 0;
          return d<1.25 ? grit>0.23 ? earth : 0x462b1d : d<2.5 ? (grit<0.5 ? 0x583622:0x765235) : grit>0.67 ? 0xa47947 : 0;
        });
        if (v===2 || v===7) {
          s.line([1,-3,0],[6,-12,3],earth,4,2);
          s.line([1,-3,1],[6,-12,4],0xa36331,2,1);
          s.line([3,-5,1],[7,-8,2],0xb58451,1);
        }
        break;
      case 'gleaner':
        imprint(s,3,-3*k,4);
        for(let i=0;i<3+(v*7)%8;i++) {
          const p=point(-12+rand(v,i)*23, rand(i,v,1)*16-8);
          s.put(p,earth,0,2); s.put(p,i%3?0xa27328:0xd9ac4d,0,1);
        }
        if (v===1 || v===7) {
          s.line([5,7,1],[-9,10,0],0x886127,2,1);
          s.line([4,6,1],[-4,8,1],bone,1);
        }
        break;
    }
    return s;
  });
}
