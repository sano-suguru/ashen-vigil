import { MaskPath, Coverage } from './coverage';
import { GLOW_ALPHA } from '../art/stack/kit';
import { program } from './gl';
import type { Tile } from './atlas';
import { boundsOf } from './opaque';
import type { Target } from './post';

type Color = readonly [number, number, number, number];
const white: Color = [1, 1, 1, 1];
const black: Color = [0, 0, 0, 1];

// シーンで使う色は #rrggbb、rgb、rgba。パーティクルごとに変わる濃さを辞書にためない。
function rgba(s: string): Color {
  if (s[0] === '#') {
    const n = parseInt(s.slice(1), 16);
    return [(n >> 16) / 255, (n >> 8 & 255) / 255, (n & 255) / 255, 1];
  }
  const [r, g, b, a = 1] = s.slice(s.indexOf('(') + 1, -1).split(',').map(Number);
  return [r / 255, g / 255, b / 255, Math.min(1, Math.max(0, a))];
}

// 位置、元画像の四角、色、変形の二軸、平行移動とページ番号・描き方。
const STRIDE = 20, LIMIT = 2048, PAGES = 8;
const TRIM = 20; // 飾りや武器のための透明な余白を省く時だけ、描き方に加算する。
// 使わないテクスチャユニットは 0 番と同じテクスチャに向ける。描画先をテクスチャユニットに残さず、空のテクスチャを毎回 8 枚指定せずに済む。
const units = Array.from({ length: PAGES + 1 }, (_, count) =>
  Int32Array.from({ length: PAGES }, (_, i) => i < count ? i : 0));
const VS = `
  layout(location=0) in vec4 box;
  layout(location=1) in vec4 part;
  layout(location=2) in vec4 tint;
  layout(location=3) in vec4 basis;
  layout(location=4) in vec4 param;
  uniform vec2 size;
  uniform float flip;
  flat out vec4 rect, src, col, axes, info;
  void main() {
    vec2 corner = vec2(gl_VertexID & 1, gl_VertexID >> 1);
    rect = box; src = part; col = tint; info = param;
    vec4 transform = basis;
    vec2 p = box.xy + corner * box.zw;
    if (param.w == 1. || param.w == 2. || param.w == 11.) p = mix(floor(box.xy), ceil(box.xy + box.zw), corner);
    // 隣の人の輪郭を消さないように枠の中だけを塗る。元画像を切り直すと、端数で違う画素になる。
    if (param.w == 13.) { p = corner * tint.xy; info.w = 11.; col = vec4(1.); }
    // 透ける人物ごとの小さな枠。傾いた木も、枠の上端と下端で必要な幅だけ描く。
    vec2 offset = vec2(0.);
    if (param.w < 0.) {
      float top = param.x, bottom = top + basis.z * tint.w;
      p = clamp(p, vec2(-max(top, bottom), 0.), vec2(tint.z - min(top, bottom), tint.w));
      offset = tint.xy;
    }
    // 画像の四隅を狭める。元の四角・切り出し方を変えると、色と法線で拾う点がずれる。
    if (param.w >= ${TRIM}.) {
      p = clamp(mix(basis.xy, basis.zw, corner), box.xy, box.xy + box.zw);
      transform = vec4(1., 0., 0., 1.);
      info.w -= ${TRIM}.;
    }
    axes = transform;
    gl_Position = vec4(((mat2(transform) * p + param.xy + offset) * 2. / size - 1.) * vec2(1., flip), 0., 1.);
  }`;

// 法線と人物のフラグは、切り抜きの有無で色が変わらないよう同じ式で作る。
export function figureShader(): string {
  return `vec4 figure(vec4 v, int mark) {
    float a = round(v.a * 255.);
    bool eye = mark >= 3 && a == ${GLOW_ALPHA}.;
    vec3 rgb = eye ? vec3(128,204,200) : mark == 4 ? vec3(128,204,215) :
         mark == 1 ? vec3(128,204,230) : vec3(128,214,230);
    if (eye) a = 255.;
    return vec4(round(rgb * a / 255.), a) / 255.;
  }`;
}

// 描き方は info.w で渡す。-1 は物陰の型取り、0 は元画像、1 と 2 は四角と楕円、3 は雲、4 は影、5 は色替え。
// 6 は建物の面、7〜10 は人物の面（6 に layers の MARK を加える）、11 は輪郭の切り抜き、12 は文字。13 は 11 と同じ計算で、頂点だけ枠内に収める。
const fragment = () => `
  precision highp float;
  ${figureShader()}
  flat in vec4 rect, src, col, axes, info;
  uniform sampler2D pages[${PAGES}];
  uniform sampler2D mask;
  uniform vec2 maskOrigin;
  uniform bool masked;
  uniform vec2 size;
  uniform float flip;
  uniform vec3 glow;
  out vec4 color;
  // GLSL ES 3.00 では sampler 配列の添字は定数。
  vec4 pixel(int page, ivec2 p) {
    switch(page) {
      ${Array.from({length: PAGES}, (_, i) => `case ${i}: return texelFetch(pages[${i}], p, 0);`).join('\n')}
    }
    return vec4(0.);
  }
  void main() {
    vec2 q = gl_FragCoord.xy;
    if (flip < 0.) q.y = size.y - q.y;
    if (info.w < 0.) {
      q -= col.xy;
      // 傾きではみ出た分で隣の人物まで隠さない。
      if (q.x < 0. || q.x >= col.z) { color = vec4(0.); return; }
    }
    vec2 d = inverse(mat2(axes)) * (q - info.xy) - rect.xy;
    int mode = int(info.w);
    // 法線は傾きだけを戻す。境界の計算順を切り抜きのある場合と揃える。
    if (mode >= 6 && mode <= 10) d = vec2(q.x - (axes.z * q.y + info.x), q.y) - rect.xy;
    if (mode == 1 || mode == 2) {
      vec2 edge = clamp(min(d, rect.zw - d) + .5, 0., 1.);
      float a = edge.x * edge.y;
      if (mode == 2) {
        float r = length(2. * d / rect.zw - 1.);
        a = clamp((1. - r) / max(fwidth(r), .0001) + .5, 0., 1.);
      }
      color = vec4(col.rgb, 1.) * (col.a * a);
    } else {
      vec2 local = d * src.zw / rect.zw;
      // 輪郭も先に比を求める。掛けてから割ると、境目の整数をわずかに超えて隣の透明な点を拾う。
      if (mode == 6 || mode == 11) local = d / rect.zw * src.zw;
      int page = int(info.z);
      vec2 pt = clamp(mode == 6 ? floor(local) : ceil(local) - 1., vec2(0.), src.zw - 1.);
      vec4 v = pixel(page, ivec2(src.xy + pt));
      if (mode == 11) {
        // 輪郭を残す時、オフスクリーンの端に残る半端なピクセルも透明にする。
        if (any(lessThan(d, vec2(0.))) || any(greaterThanEqual(d, rect.zw))) v = vec4(0.);
      } else if (mode == 12) v = vec4(v.r); // 文字の濃さ（R8）
      else if (mode > 6) v = figure(v, mode - 6);
      if (mode == 3) {
        // 雲の影だけ補間する。0 番のテクスチャユニットに単独で渡す。
        v = texture(pages[0], (src.xy + local) / vec2(textureSize(pages[0], 0)));
      } else if (mode == 4) {
        v = vec4(v.a);
      } else if (mode == 5 && glow.x >= 0. && dot(v.rgb, vec3(1.)) > (450. / 255.) * v.a) {
        color = vec4(glow, 1.) * v.a;
        return;
      }
      color = mode < 0 ? vec4(v.a) : v * col;
      if (mode == 5) color.rgb = min(color.rgb, vec3(color.a));
    }
    if (masked) color *= texelFetch(mask, ivec2(q - maskOrigin), 0).r;
  }`;

// 同じページから絵を転写するだけの時は、全画面に及ぶ影にも文字・楕円・発光などの
// 分岐を通さない。四角の作り方・変形を戻す順・境目の丸めは通常の描き方（0）と揃える。
const COPY = `
  precision highp float;
  flat in vec4 rect, src, col, axes, info;
  uniform vec2 size;
  uniform float flip;
  out vec4 color;
  uniform sampler2D img;
  void main() {
    vec2 q = gl_FragCoord.xy;
    if (flip < 0.) q.y = size.y - q.y;
    vec2 d = inverse(mat2(axes)) * (q - info.xy) - rect.xy;
    vec2 pt = clamp(ceil(d * src.zw / rect.zw) - 1., vec2(0.), src.zw - 1.);
    color = texelFetch(img, ivec2(src.xy + pt), 0) * col;
  }`;

function plainImages(data: Float32Array, count: number): boolean {
  for (let i = STRIDE - 1; i < STRIDE * count; i += STRIDE)
    if (data[i] !== 0 && data[i] !== TRIM) return false;
  return true;
}

/** シーンとオフスクリーンが共有する頂点の並びとバッファ。描画先ごとに順番を保って送る。 */
export class Quads {
  private readonly prog;
  private readonly copy;
  private readonly vao;
  private readonly buf;
  private readonly blank;
  private readonly size;
  private readonly flip;
  private readonly masked;
  private readonly origin;
  private readonly glow;
  private readonly mask;
  private readonly pageUnits;
  private readonly maskUnit;
  private readonly maskData = new Coverage();
  calls = 0;
  instances = 0;

  constructor(readonly gl: WebGL2RenderingContext) {
    const prog = program(gl, VS, COPY);
    // 転写時の sampler は 0 番だけ。既定値を変えない。
    this.copy = { prog, size: gl.getUniformLocation(prog, 'size'), flip: gl.getUniformLocation(prog, 'flip') };
    this.prog = program(gl, VS, fragment());
    this.vao = gl.createVertexArray()!;
    this.buf = gl.createBuffer()!;
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);
    gl.bufferData(gl.ARRAY_BUFFER, LIMIT * STRIDE * 4, gl.STREAM_DRAW);
    for (let i = 0; i < STRIDE / 4; i++) {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, 4, gl.FLOAT, false, STRIDE * 4, i * 16);
      gl.vertexAttribDivisor(i, 1);
    }
    gl.bindVertexArray(null);
    gl.useProgram(this.prog);
    const loc = (name: string) => gl.getUniformLocation(this.prog, name);
    this.pageUnits = loc('pages');
    this.maskUnit = loc('mask');
    this.masked = loc('masked');
    this.origin = loc('maskOrigin');
    this.size = loc('size');
    this.flip = loc('flip');
    this.glow = loc('glow');
    this.mask = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, this.mask);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    this.blank = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, this.blank);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, 1, 1);
  }

  // 切り口の被覆率だけを、画像の大きさに切り詰めて渡す。シーンの色は通さない。
  coverage(paths: Clip[], x: number, y: number, w: number, h: number): void {
    const gl = this.gl;
    this.maskData.begin(w, h);
    for (const { path, m } of paths) this.maskData.clip(path, m, x, y);
    gl.activeTexture(gl.TEXTURE0 + PAGES);
    this.maskData.upload(gl, this.mask);
    gl.useProgram(this.prog);
    gl.uniform2f(this.origin, x, y);
  }

  send(out: Target | null, mode: GlobalCompositeOperation, data: Float32Array, count: number, pages: WebGLTexture[], clipped: boolean, glow?: number[]): void {
    const gl = this.gl;
    const w = out?.w ?? gl.drawingBufferWidth, h = out?.h ?? gl.drawingBufferHeight;
    gl.bindFramebuffer(gl.FRAMEBUFFER, out?.fb ?? null);
    gl.viewport(0, 0, w, h);
    gl.disable(gl.SCISSOR_TEST);
    gl.disable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    switch (mode) {
      case 'source-over': gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); break;
      case 'source-in': gl.blendFunc(gl.DST_ALPHA, gl.ZERO); break;
      case 'source-atop': gl.blendFunc(gl.DST_ALPHA, gl.ONE_MINUS_SRC_ALPHA); break;
      case 'destination-out': gl.blendFunc(gl.ZERO, gl.ONE_MINUS_SRC_ALPHA); break;
      case 'lighter': gl.blendFunc(gl.ONE, gl.ONE); break;
      default: throw new Error(mode);
    }
    if (pages.length === 1 && !clipped && plainImages(data, count)) {
      gl.useProgram(this.copy.prog);
      gl.uniform2f(this.copy.size, w, h);
      gl.uniform1f(this.copy.flip, out ? 1 : -1);
    } else {
      gl.useProgram(this.prog);
      gl.uniform2f(this.size, w, h);
      gl.uniform1f(this.flip, out ? 1 : -1);
      gl.uniform1i(this.masked, +clipped);
      gl.uniform3f(this.glow, glow ? glow[0] / 255 : -1, glow ? glow[1] / 255 : 0, glow ? glow[2] / 255 : 0);
      gl.uniform1iv(this.pageUnits, units[pages.length]);
      // 切り口は直前の coverage が PAGES 番に置いている。
      gl.uniform1i(this.maskUnit, clipped ? PAGES : 0);
    }
    for (let i = Math.max(pages.length - 1, 0); i >= 0; i--) {
      gl.activeTexture(gl.TEXTURE0 + i);
      gl.bindTexture(gl.TEXTURE_2D, pages[i] ?? this.blank);
    }
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, data, 0, count * STRIDE);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);
    this.calls++;
    this.instances += count;
  }
}

type Clip = { path: MaskPath; m: DOMMatrix };
type State = {
  m: DOMMatrix; clips: number; alpha: number; blend: GlobalCompositeOperation;
  fill: string; stroke: string; line: number;
};

/** シーンの描画順のまま四角を詰める。別のレイヤーが途中で GL を使っても、送る時に描画先とテクスチャユニットを決め直す。 */
export class Scene {
  private data = new Float32Array(STRIDE * 64);
  private count = 0;
  private pages: WebGLTexture[] = [];
  private blend: GlobalCompositeOperation = 'source-over';
  private out: Target | null = null;
  private empty = false;
  private stack: State[] = [];
  private clips: Clip[] = [];
  private m = new DOMMatrix();
  private path = new MaskPath();
  private points: number[] = [];
  private oval?: number[];
  private rects: number[] = [];
  private ink = black;
  private style = '#000000';
  globalAlpha = 1;
  strokeStyle = '#000000';
  lineWidth = 1;
  readonly canvas = { width: 0, height: 0 };

  constructor(readonly batch: Quads) {}

  begin(out: Target | null, clear = true): void {
    this.flush();
    const gl = this.batch.gl;
    this.out = out;
    this.empty = clear;
    this.canvas.width = out?.w ?? gl.drawingBufferWidth;
    this.canvas.height = out?.h ?? gl.drawingBufferHeight;
    this.m = new DOMMatrix();
    this.stack.length = this.clips.length = 0;
    this.globalAlpha = 1;
    this.blend = 'source-over';
    this.fillStyle = '#000000';
    if (clear) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, out?.fb ?? null);
      gl.disable(gl.SCISSOR_TEST);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
    }
  }

  /** シーンに下地がない時だけ、最初の地面をそのままコピーできる。 */
  takeEmptyTarget(): Target | null {
    if (!this.empty) return null;
    this.empty = false;
    return this.out;
  }

  flush(glow?: number[]): void {
    if (!this.count) return;
    this.batch.send(this.out, this.blend, this.data, this.count, this.pages, !!this.clips.length, glow);
    this.count = 0;
    this.pages.length = 0;
  }

  set fillStyle(s: string) {
    if (this.style !== s) { this.ink = rgba(s); this.style = s; }
  }

  set globalCompositeOperation(mode: GlobalCompositeOperation) {
    if (mode !== this.blend) { this.flush(); this.blend = mode; }
  }

  save(): void {
    this.stack.push({ m: this.m, clips: this.clips.length, alpha: this.globalAlpha, blend: this.blend,
      fill: this.style, stroke: this.strokeStyle, line: this.lineWidth });
  }

  restore(): void {
    const s = this.stack.pop()!;
    this.m = s.m;
    this.clips.length = s.clips;
    this.globalAlpha = s.alpha;
    this.globalCompositeOperation = s.blend;
    this.fillStyle = s.fill;
    this.strokeStyle = s.stroke;
    this.lineWidth = s.line;
  }

  setTransform(a: number, b: number, c: number, d: number, x: number, y: number): void {
    this.m = new DOMMatrix([a, b, c, d, x, y]);
  }

  transform(a: number, b: number, c: number, d: number, x: number, y: number): void {
    this.m = this.m.multiply(new DOMMatrix([a, b, c, d, x, y]));
  }

  clip(): void;
  clip(path: MaskPath): void;
  clip(path?: MaskPath): void {
    this.flush();
    if (!path) {
      path = this.path;
      const r = this.rects;
      for (let i = 0; i < r.length; i += 4) path.rect(r[i], r[i + 1], r[i + 2], r[i + 3]);
    }
    this.clips.push({ path, m: this.m });
  }

  image(tex: WebGLTexture, sx: number, sy: number, sw: number, sh: number, x: number, y: number, w: number, h: number, mode = 0, color = white): void {
    if (mode === 0 && this.blend === 'source-in') mode = 11;
    if (mode === 3) this.flush();
    this.quad(tex, sx, sy, sw, sh, x, y, w, h, mode, color);
    if (mode === 3) this.flush();
  }

  /** 人物の色と法線。足を軸にした反り、斜面や水面での切り口は元の四角を使う。 */
  figure(t: Tile, x: number, y: number, w: number, h: number, mode = 0): void {
    const m = this.m;
    if (m.a !== 1 || m.b || m.c || m.d !== 1 || w <= 0 || h <= 0 || this.clips.length || this.blend !== 'source-over')
      return this.image(t.normal.tex!, t.sx, t.sy, t.width, t.height, x, y, w, h, mode);
    const ink = boundsOf(t);
    if (ink[2] > ink[0]) this.quad(t.normal.tex!, t.sx, t.sy, t.width, t.height, x, y, w, h, mode, white, ink);
  }

  /** 色を使わない物陰の型だけ、色の欄に描き先の小さい枠を渡す。 */
  silhouette(tex: WebGLTexture, sx: number, sy: number, sw: number, sh: number, x: number, y: number,
             w: number, h: number, u: number, v: number, width: number, height: number): void {
    this.quad(tex, sx, sy, sw, sh, x, y, w, h, -1, [u, v, width, height]);
  }

  /** 物陰の型と同じ枠だけ、元の倍率のまま姿を抜く。 */
  outlinePatch(tex: WebGLTexture, sx: number, sy: number, sw: number, sh: number, x: number, y: number,
               w: number, h: number, width: number, height: number): void {
    this.quad(tex, sx, sy, sw, sh, x, y, w, h, 13, [width, height, 0, 1]);
  }

  glyph(tex: WebGLTexture, sx: number, sy: number, w: number, h: number, x: number, y: number): void {
    this.quad(tex, sx, sy, w, h, x, y, w, h, 12, this.ink);
  }

  private quad(tex: WebGLTexture | null, sx: number, sy: number, sw: number, sh: number, x: number, y: number, w: number, h: number, mode: number, color: Color,
               ink?: readonly number[]): void {
    const m = this.m;
    if (!w || !h || !this.globalAlpha || !color[3] || m.a * m.d === m.b * m.c) return;
    this.empty = false;
    if (this.count === LIMIT) this.flush();
    let id = tex ? this.pages.indexOf(tex) : 0;
    if (tex && id < 0) {
      if (this.pages.length === PAGES) this.flush();
      id = this.pages.push(tex) - 1;
    }
    let i = this.count * STRIDE;
    if (i === this.data.length) {
      const next = new Float32Array(i * 2);
      next.set(this.data);
      this.data = next;
    }
    const v = this.data;
    v[i++] = x; v[i++] = y; v[i++] = w; v[i++] = h;
    v[i++] = sx; v[i++] = sy; v[i++] = sw; v[i++] = sh;
    const a = color[3] * this.globalAlpha;
    const k = mode < 0 || mode === 1 || mode === 2 ? 1 : a;
    v[i++] = color[0] * k; v[i++] = color[1] * k; v[i++] = color[2] * k; v[i++] = a;
    if (ink) {
      // 回転・伸縮・せん断のない時、二軸の欄を借りる。丸めで縁を欠かないように外へ 1px ずつ。
      const dx = w / sw, dy = h / sh;
      v[i++] = x + ink[0] * dx - 1; v[i++] = y + ink[1] * dy - 1;
      v[i++] = x + ink[2] * dx + 1; v[i++] = y + ink[3] * dy + 1;
      mode += TRIM;
    } else {
      v[i++] = m.a; v[i++] = m.b; v[i++] = m.c; v[i++] = m.d;
    }
    v[i++] = m.e; v[i++] = m.f; v[i++] = id; v[i++] = mode;
    this.count++;
    if (this.clips.length) {
      const x0 = m.a * x + m.c * y + m.e, y0 = m.b * x + m.d * y + m.f;
      const ox = Math.floor(x0 + Math.min(0, m.a * w) + Math.min(0, m.c * h)) - 1;
      const oy = Math.floor(y0 + Math.min(0, m.b * w) + Math.min(0, m.d * h)) - 1;
      this.batch.coverage(this.clips, ox, oy, Math.ceil(Math.abs(m.a * w) + Math.abs(m.c * h)) + 3, Math.ceil(Math.abs(m.b * w) + Math.abs(m.d * h)) + 3);
      this.flush();
    }
  }

  fillRect(x: number, y: number, w: number, h: number): void {
    this.quad(null, 0, 0, 0, 0, x + Math.min(0, w), y + Math.min(0, h), Math.abs(w), Math.abs(h), 1, this.ink);
  }

  /** 一粒の四角。色も濃さも 0〜1 で渡す。 */
  dot(x: number, y: number, size: number, r: number, g: number, b: number, a: number): void {
    this.quad(null, 0, 0, 0, 0, x, y, size, size, 1, [r, g, b, a]);
  }

  /** 色を文字列でなく 0〜1 の値の組で渡して、四角を塗る（色を多く替えながら塗る所で、fillStyle の文字列を作って読む手間を省く）。 */
  tint(x: number, y: number, w: number, h: number, color: Color): void {
    this.quad(null, 0, 0, 0, 0, x, y, w, h, 1, color);
  }

  beginPath(): void {
    this.path = new MaskPath();
    this.points.length = this.rects.length = 0;
    this.oval = undefined;
  }

  rect(x: number, y: number, w: number, h: number): void {
    this.rects.push(x, y, w, h);
  }

  moveTo(x: number, y: number): void {
    this.points.push(NaN, NaN, x, y);
    this.path.moveTo(x, y);
  }

  lineTo(x: number, y: number): void {
    this.points.push(x, y);
    this.path.lineTo(x, y);
  }

  fill(): void;
  fill(path: MaskPath): void;
  fill(path?: MaskPath): void {
    if (path || this.points.length) {
      this.save();
      this.clip(path ?? this.path);
      if (path) {
        // 指定のパスを塗るのは輪郭のオフスクリーンだけ。
        this.fillRect(0, 0, this.canvas.width, this.canvas.height);
      } else {
        let l = Infinity, r = -Infinity, t = Infinity, b = -Infinity;
        for (let i = 0; i < this.points.length; i += 2) {
          const x = this.points[i], y = this.points[i + 1];
          if (Number.isNaN(x)) continue;
          l = Math.min(l, x); r = Math.max(r, x);
          t = Math.min(t, y); b = Math.max(b, y);
        }
        this.fillRect(Math.floor(l), Math.floor(t), Math.ceil(r) - Math.floor(l), Math.ceil(b) - Math.floor(t));
      }
      this.restore();
    } else if (this.oval) {
      const [x, y, w, h] = this.oval;
      this.quad(null, 0, 0, 0, 0, x, y, w, h, 2, this.ink);
    } else {
      const r = this.rects;
      for (let i = 0; i < r.length; i += 4) this.fillRect(r[i], r[i + 1], r[i + 2], r[i + 3]);
    }
  }

  stroke(): void {
    const p = this.points, ink = rgba(this.strokeStyle), m = this.m;
    for (let i = 2; i < p.length; i += 2) {
      const x = p[i - 2], y = p[i - 1], dx = p[i] - x, dy = p[i + 1] - y;
      const len = Math.hypot(dx, dy);
      if (!len) continue;
      this.transform(dx / len, dy / len, -dy / len, dx / len, x, y);
      this.quad(null, 0, 0, 0, 0, 0, -this.lineWidth / 2, len, this.lineWidth, 1, ink);
      this.m = m;
    }
  }
}
