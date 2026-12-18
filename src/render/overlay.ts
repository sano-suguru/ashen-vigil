// ポストプロセスの後の文字と図形。文字は色を持たず、同じ一字を本文にも影にも使う。
import { Shelf, TexturePage } from './atlas';
import type { Scene } from './scene';

// 通常の14ドットの字なら1枚に約千字。倍率が高くても2枚（R8で計512 KiB）まで。
const SIZE = 512;
interface Glyph {
  x: number; y: number; w: number; h: number;
  left: number; top: number; advance: number;
}
interface Page {
  texture: WebGLTexture;
  shelf: Shelf;
  glyphs: Map<string, Glyph>;
}

export class Overlay {
  private readonly pen: CanvasRenderingContext2D;
  private mini?: TexturePage;
  private pages: Page[] = [];
  private readonly gl;
  textAlign: 'left' | 'center' | 'right' = 'left';

  constructor(private scene: Scene) {
    this.gl = scene.batch.gl;
    const c = document.createElement('canvas');
    // 最大の文字は14ドット×UI倍率4×ピクセル比2。左右と上下に字のはみ出し分を取る。
    c.width = c.height = 160;
    this.pen = c.getContext('2d', { willReadFrequently: true })!;
  }

  set font(font: string) { this.pen.font = font; }
  set textBaseline(b: 'alphabetic' | 'top') { this.pen.textBaseline = b; }
  set fillStyle(color: string) { this.scene.fillStyle = color; }
  fillRect(x: number, y: number, w: number, h: number): void { this.scene.fillRect(x, y, w, h); }
  measureText(s: string): TextMetrics { return this.pen.measureText(s); }

  clear(): void {
    this.scene.flush();
    for (const page of this.pages) this.gl.deleteTexture(page.texture);
    this.pages.length = 0;
    this.mini?.dispose();
    this.mini = undefined;
  }

  /** UI の枠の内側に、ポストプロセスやぼかしの掛からないミニマップを重ねる。 */
  minimap(img: ImageData, box: DOMRect, scale: number): void {
    const { width: w, height: h } = img;
    const mini = this.mini ??= new TexturePage(w, h);
    mini.put(0, 0, w, h, img.data);
    this.scene.image(mini.tex!, 0, 0, w, h, Math.round(box.left * scale), Math.round(box.top * scale),
      Math.round(box.width * scale), Math.round(box.height * scale));
    this.scene.flush();
  }

  private page(): Page {
    const gl = this.gl;
    const texture = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.R8, SIZE, SIZE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    return { texture, shelf: new Shelf(), glyphs: new Map() };
  }

  private bake(ch: string, key: string, offset: number): Glyph {
    const p = this.pen, gl = this.gl, m = p.measureText(ch);
    const left = -Math.ceil(m.actualBoundingBoxLeft) - 1, top = -Math.ceil(m.actualBoundingBoxAscent) - 1;
    const w = Math.ceil(m.actualBoundingBoxRight + offset) - left + 1, h = Math.ceil(m.actualBoundingBoxDescent) - top + 1;
    // 古いページにも、まだ送っていない文字がある。上書きする前に描き終える。
    let page = this.pages[0], at = page?.shelf.fit(SIZE, w, h);
    if (!at) {
      if (this.pages.length === 2) {
        this.scene.flush();
        page = this.pages.pop()!;
        page.glyphs.clear();
        page.shelf = new Shelf();
      } else page = this.page();
      this.pages.unshift(page);
      at = page.shelf.fit(SIZE, w, h)!;
    }
    p.clearRect(0, 0, w, h);
    p.fillText(ch, offset - left, -top);
    const rgba = p.getImageData(0, 0, w, h).data;
    const alpha = new Uint8Array(w * h);
    for (let i = 0; i < alpha.length; i++) alpha[i] = rgba[i * 4 + 3];
    gl.bindTexture(gl.TEXTURE_2D, page.texture);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, at.x, at.y, w, h, gl.RED, gl.UNSIGNED_BYTE, alpha);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    const glyph = { ...at, w, h, left, top, advance: m.width };
    page.glyphs.set(key, glyph);
    return glyph;
  }

  fillText(text: string, x: number, y: number): void {
    if (this.textAlign !== 'left') x -= this.pen.measureText(text).width * (this.textAlign === 'center' ? 0.5 : 1);
    const prefix = this.pen.font + '/' + this.pen.textBaseline + '/';
    for (const ch of text) {
      // ピクセル比が端数の時や半角の後は、同じ字でも横位置の端数で縁の濃さが変わる。
      const q = Math.round(x * 4), ix = Math.floor(q / 4), phase = q - ix * 4;
      const key = prefix + phase + ch;
      const page = this.pages.find(p => p.glyphs.has(key));
      const g = page ? page.glyphs.get(key)! : this.bake(ch, key, phase / 4);
      this.scene.glyph((page ?? this.pages[0]).texture, g.x, g.y, g.w, g.h, ix + g.left, Math.round(y) + g.top);
      x += g.advance;
    }
  }
}
