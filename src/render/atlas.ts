// 場面の色と影は drawImage が読む間だけ Canvas に置く。面の向きと人物の印は同じ位置に GPU だけで持つ。
// ゲームは描き場を一つ共有する。模型の一覧やテストでは色だけを作る。
let device: WebGL2RenderingContext | undefined;
let frame = 0;

export class NormalPage {
  readonly tex;
  private readonly gl = device;
  constructor(width: number, height: number, private alphaOnly = false) {
    const gl = this.gl;
    if (!gl) return;
    this.tex = gl.createTexture()!;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.texStorage2D(gl.TEXTURE_2D, 1, alphaOnly ? gl.R8 : gl.RGBA8, width, height);
  }

  put(x: number, y: number, w: number, h: number, data: Uint8ClampedArray): void {
    const gl = this.gl;
    if (!gl) return;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.tex!);
    if (this.alphaOnly) {
      const a = new Uint8Array(w * h);
      for (let i = 0; i < a.length; i++) a[i] = data[i * 4 + 3];
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, x, y, w, h, gl.RED, gl.UNSIGNED_BYTE, a);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    } else {
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, x, y, w, h, gl.RGBA, gl.UNSIGNED_BYTE, data);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    }
  }

  dispose(): void { this.gl?.deleteTexture(this.tex!); }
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
  readonly ctx;
  readonly normal?: NormalPage;
  shelf = new Shelf();
  generation = 0;
  touched = frame;
  used = 0;
  count = 0;

  constructor(readonly size: number, figure: boolean) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    this.ctx = canvas.getContext('2d')!;
    if (figure && device) this.normal = new NormalPage(size, size, true);
  }

  empty(): void {
    this.generation++;
    this.used = this.count = 0;
    this.shelf = new Shelf();
    this.ctx.clearRect(0, 0, this.size, this.size);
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

  get normal(): NormalPage { return this.page.normal!; }

  read(): ImageData {
    return this.page.ctx.getImageData(this.sx, this.sy, this.width, this.height);
  }

  draw(ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D, x: number, y: number, w = this.width, h = this.height): void {
    ctx.drawImage(this.page.ctx.canvas, this.sx, this.sy, this.width, this.height, x, y, w, h);
  }

  image(): ImageData {
    return this.page.ctx.createImageData(this.width, this.height);
  }

  put(img: ImageData): void {
    this.page.ctx.putImageData(img, this.sx, this.sy);
    this.page.normal?.put(this.sx, this.sy, this.width, this.height, img.data);
  }

  /** 合成や変形が要る絵だけ。隣にはみ出さず、変形や切り抜きを次の絵に残さない。 */
  paint(fn: (ctx: CanvasRenderingContext2D) => void): void {
    const c = this.page.ctx;
    c.save();
    c.translate(this.sx, this.sy);
    c.beginPath();
    c.rect(0, 0, this.width, this.height);
    c.clip();
    c.imageSmoothingEnabled = false;
    fn(c);
    c.restore();
    if (this.page.normal) this.page.normal.put(this.sx, this.sy, this.width, this.height, this.read().data);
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
    p.normal?.dispose();
    p.ctx.canvas.width = 0;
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

export function resetAtlases(gl?: WebGL2RenderingContext): void {
  for (const a of [figures, shades, masks]) a.clear();
  device = gl;
}
