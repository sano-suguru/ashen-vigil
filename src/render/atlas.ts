import { Scene } from './scene';
import type { Post } from './post';

// 「切」と模型の撮影では Canvas、仕上げを使う場面では GPU にだけ絵を置く。
let device: Post | undefined;
let frame = 0;

export class TexturePage {
  readonly tex;
  private readonly gl = device?.gl;
  constructor(width: number, height: number) {
    const gl = this.gl;
    if (!gl) return;
    this.tex = gl.createTexture()!;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, width, height);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  }

  put(x: number, y: number, w: number, h: number, data: Uint8ClampedArray): void {
    const gl = this.gl;
    if (!gl) return;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.tex!);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, x, y, w, h, gl.RGBA, gl.UNSIGNED_BYTE, data);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  }

  dispose(): void { this.gl?.deleteTexture(this.tex!); }
}

type Brush = Scene | CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

export class ColorPage {
  readonly gpu?: TexturePage;
  readonly ctx?: CanvasRenderingContext2D;

  constructor(w: number, h: number) {
    if (device) this.gpu = new TexturePage(w, h);
    else {
      const cv = document.createElement('canvas');
      cv.width = w;
      cv.height = h;
      this.ctx = cv.getContext('2d')!;
    }
  }

  put(x: number, y: number, img: ImageData): void {
    if (this.gpu) this.gpu.put(x, y, img.width, img.height, img.data);
    else this.ctx!.putImageData(img, x, y);
  }

  draw(c: Brush, sx: number, sy: number, sw: number, sh: number, x: number, y: number, w: number, h: number): void {
    if (c instanceof Scene) c.image(this.gpu!.tex!, sx, sy, sw, sh, x, y, w, h);
    else c.drawImage(this.ctx!.canvas, sx, sy, sw, sh, x, y, w, h);
  }

  dispose(): void {
    this.gpu?.dispose();
    if (this.ctx) this.ctx.canvas.width = 0;
  }
}

export class Shelf {
  x = 0;
  y = 0;
  rowH = 0;

  fit(size: number, w: number, h: number): { x: number; y: number } | null {
    let { x, y, rowH } = this;
    if (x + w > size) {
      x = 0;
      y += rowH + 1;
      rowH = 0;
    }
    if (y + h > size || w > size) return null;
    this.x = x + w + 1;
    this.y = y;
    this.rowH = Math.max(rowH, h);
    return { x, y };
  }
}

class Page {
  readonly color;
  shelf = new Shelf();
  generation = 0;
  touched = frame;
  used = 0;
  count = 0;

  constructor(readonly size: number, readonly figure: boolean) {
    this.color = new ColorPage(size, size);
  }

  empty(): void {
    this.generation++;
    this.used = this.count = 0;
    this.shelf = new Shelf();
    this.color.ctx?.clearRect(0, 0, this.size, this.size);
  }
}

/** 同じページの同じ場所でも、詰め直したら別の絵。弱い参照の鍵にもこの切れを使う。 */
export class Tile {
  private readonly generation;
  constructor(private page: Page, readonly sx: number, readonly sy: number, readonly width: number, readonly height: number) {
    this.generation = page.generation;
    page.touched = frame;
    page.used += width * height;
    page.count++;
  }

  touch(): boolean {
    if (this.generation !== this.page.generation) return false;
    this.page.touched = frame;
    return true;
  }

  /** 面を描く時、人物は色の透明度を印に使う。建物のように別のページは持たない。 */
  get normal(): TexturePage { return this.page.color.gpu!; }
  get gpu(): boolean { return !!this.page.color.gpu; }

  /** 足元と頭の高さ、影、主人公の抜き型用。色は残さず、描かれた所だけを1画素1ビットで覚える。 */
  private bits?: Uint32Array;
  opaque(i: number): boolean { return !!(this.bits![i >> 5] & (1 << (i & 31))); }

  read(): ImageData {
    return this.page.color.ctx!.getImageData(this.sx, this.sy, this.width, this.height);
  }

  draw(ctx: Brush, x: number, y: number, w = this.width, h = this.height): void {
    this.page.color.draw(ctx, this.sx, this.sy, this.width, this.height, x, y, w, h);
  }

  image(): ImageData {
    return this.page.color.ctx?.createImageData(this.width, this.height) ?? new ImageData(this.width, this.height);
  }

  put(img: ImageData): void {
    if (this.page.figure) {
      const bits = this.bits = new Uint32Array(Math.ceil(this.width * this.height / 32));
      for (let i = 0; i < this.width * this.height; i++) if (img.data[i * 4 + 3]) bits[i >> 5] |= 1 << (i & 31);
    }
    this.page.color.put(this.sx, this.sy, img);
  }

  /** 重ねる前の絵と同じページに入ることもある。別の描き先で合成し、最後に四角だけ写す。 */
  paint(fn: (ctx: Scene | CanvasRenderingContext2D) => void): void {
    if (device) {
      const c = device.bake, gl = device.gl;
      const tmp = device.scratch('bake', this.width, this.height);
      c.begin(tmp);
      fn(c);
      c.flush();
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, tmp.fb);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.normal.tex!);
      gl.copyTexSubImage2D(gl.TEXTURE_2D, 0, this.sx, this.sy, 0, 0, this.width, this.height);
      return;
    }
    const c = this.page.color.ctx!;
    c.save();
    c.translate(this.sx, this.sy);
    c.beginPath();
    c.rect(0, 0, this.width, this.height);
    c.clip();
    c.imageSmoothingEnabled = false;
    fn(c);
    c.restore();
  }

  compose(layers: { tile: Tile; x: number; y: number }[]): void {
    const bits = this.bits = new Uint32Array(Math.ceil(this.width * this.height / 32));
    this.paint(c => {
      for (const { tile, x, y } of layers) {
        tile.draw(c, x, y);
        for (let j = Math.max(0, -y); j < Math.min(tile.height, this.height - y); j++)
          for (let i = Math.max(0, -x); i < Math.min(tile.width, this.width - x); i++) {
            const k = (j + y) * this.width + i + x;
            if (tile.opaque(j * tile.width + i)) bits[k >> 5] |= 1 << (k & 31);
          }
      }
    });
  }

  tinted(src: Tile, tint: [number, number, number], glow?: number[]): void {
    this.bits = src.bits;
    this.paint(c => {
      if (!(c instanceof Scene)) throw new Error('色替えには WebGL2 が必要');
      c.image(src.normal.tex!, src.sx, src.sy, src.width, src.height, 0, 0, src.width, src.height, 5, [...tint, 1]);
      c.flush(glow);
    });
  }
}

export class Atlas {
  private pages: Page[] = [];
  private evicted = 0;

  constructor(private size: number, private limit: number, private figure = false) {}

  allocate(w: number, h: number): Tile {
    let old: Page | undefined;
    for (const p of this.pages) {
      const at = p.shelf.fit(p.size, w, h);
      if (at) return new Tile(p, at.x, at.y, w, h);
      // 影は前のフレームの姿を使う。取り出した切れを描き終えるまでは詰め直さない。
      if (p.touched < frame - 1 && (!old || p.touched < old.touched)) old = p;
    }
    const size = Math.max(this.size, w, h);
    if (old && this.pages.length >= this.limit) {
      this.evicted += old.count;
      old.empty();
      if (old.size === size) {
        old.shelf.fit(size, w, h);
        return new Tile(old, 0, 0, w, h);
      }
      this.drop(old);
    }
    const p = new Page(size, this.figure);
    this.pages.push(p);
    p.shelf.fit(size, w, h);
    return new Tile(p, 0, 0, w, h);
  }

  private drop(p: Page): void {
    p.generation++;
    p.color.dispose();
    this.pages.splice(this.pages.indexOf(p), 1);
  }

  trim(): void {
    for (const p of [...this.pages]) {
      if (this.pages.length <= this.limit) break;
      if (p.touched < frame - 1) {
        this.evicted += p.count;
        this.drop(p);
      }
    }
  }

  clear(): void {
    for (const p of [...this.pages]) this.drop(p);
    this.evicted = 0;
  }

  stats() {
    const sum = (f: (p: Page) => number) => this.pages.reduce((n, p) => n + f(p), 0);
    return { pages: this.pages.length, pixels: sum(p => p.size ** 2), used: sum(p => p.used), count: sum(p => p.count), evicted: this.evicted };
  }
}

// 歩く住民（47×59）は 512 四方に 80 枚。16 方向で 40 姿分。影は向きが頻繁に変わるため別に入れ替える。
export const figures = new Atlas(512, 8, true);
export const shades = new Atlas(512, 4);
export const masks = new Atlas(256, 4);

export function nextAtlasFrame(): void {
  frame++;
  for (const a of [figures, shades, masks]) a.trim();
}

export function resetAtlases(post?: Post): void {
  for (const a of [figures, shades, masks]) a.clear();
  device = post;
}
