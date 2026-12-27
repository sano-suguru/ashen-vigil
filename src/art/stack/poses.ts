// 一度作った姿は、同じ立体を別の向きに焼く時だけ使う。腕や長い柄の周りの空白は持ち歩かない。
import { Model, type Sections } from './kit';

export interface Folded extends Sections {
  w: number; h: number; r: number;
  mats: Model['mats'];
  features: Model['features'];
  cells: Uint16Array;
}

/** 高さ順に、何かある行の両端を残す。透明な隙間のある行も始点と長さで一度に戻す。 */
export function fold(m: Model): Folded {
  const { w,h,r,mat,thin,part,mats,features } = m;
  const start = new Uint32Array(h+1), fine = new Uint8Array(h), spans: number[] = [];
  let count = 0;
  for (let z=0; z<h; z++) {
    start[z] = spans.length;
    for (let row=z*w*w, lim=row+w*w; row<lim; row+=w) {
      let a=row, b=row+w;
      while (a<b && !mat[a]) a++;
      if (a===b) continue;
      while (!mat[b-1]) b--;
      spans.push(a,b); count += b-a;
    }
  }
  start[h] = spans.length;
  const runs = Uint32Array.from(spans), cells = new Uint16Array(count);
  // 素材は8ビット、部位は4ビット、四隅でも拾う細い物の印は1ビット。
  for (let z=0, j=0; z<h; z++) for (let i=start[z]; i<start[z+1]; i+=2) {
    for (let q=runs[i]; q<runs[i+1]; q++) {
      if (thin[q]) fine[z]=1;
      cells[j++] = mat[q] | (part[q]<<8) | (thin[q]<<12);
    }
  }
  m.sections = {start,runs,fine};
  return {w,h,r,mats,features,start,runs,fine,cells};
}

function unfold(f: Folded, bytes: Uint8Array): Model {
  const {r, w, h, mats, cells, runs} = f;
  const m = new Model(r,mats,0,0,{w,h,bytes});
  m.features.push(...f.features);
  const {mat,part,thin} = m;
  for (let i=0, j=0; i<runs.length; i+=2) {
    for (let q=runs[i]; q<runs[i+1]; q++) {
      const p = cells[j++];
      mat[q] = p & 255;
      part[q] = (p>>8) & 15;
      thin[q] = p>>12;
    }
  }
  m.sections = {start:f.start, runs, fine:f.fine};
  return m;
}

function cost(f: Folded): number {
  return f.cells.byteLength + f.start.byteLength + f.runs.byteLength + f.fine.byteLength;
}

/** 巨体と鼠を同じ一枠と数えず、使ったバイト数で古い物から外す。 */
export class PoseCache {
  private readonly poses = new Map<string, Folded>();
  bytes = 0;
  constructor(readonly limit: number) {}
  has(key: string): boolean { return this.poses.has(key); }
  private page = new Uint8Array(0);
  /** 立体を渡すのは一方向の絵を描き終わるまで。描画後に保持するのは絵だけ。 */
  draw<T>(key: string, make: () => Model, paint: (m: Model) => T): T {
    const v = this.poses.get(key);
    if (!v) {
      const m = make();
      this.put(key,fold(m));
      return paint(m);
    }
    this.poses.delete(key);
    this.poses.set(key,v);
    const n = v.w*v.w*v.h*3;
    if (this.page.length<n) this.page = new Uint8Array(n);
    else this.page.fill(0,0,n);
    return paint(unfold(v,this.page));
  }
  put(key:string, f:Folded):void {
    if (this.poses.has(key)) return;
    this.poses.set(key,f);
    this.bytes += cost(f);
    while (this.bytes > this.limit && this.poses.size) {
      const [old,p] = this.poses.entries().next().value!;
      this.poses.delete(old);
      this.bytes -= cost(p);
    }
  }
}
