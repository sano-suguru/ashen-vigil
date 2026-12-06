// 場面を WebGL2 で描く器（開発時の ?gl2 で試す。renderer.ts）。
// 描画のコードは Canvas 2D の命令で書いてあるので、その命令のうち場面で使うものを同じ名前で受け、WebGL2 で描く。
// 焼いた絵（物・人物・地面の塊）は初めて使う時にテクスチャにして持ち、毎コマ GPU へ渡し直さない。
// 描き先（場面・面の向き・日の影）ごとに一つ作り、絵は溜めてまとめて描く。

/** 描き終えた後にも中身を書き換える絵（煙の格子・穴の下書きなど）。使うたびに GPU へ渡し直す。 */
export const dynamicCanvases = new WeakSet<object>();

/** 器が描いた絵を、ほかの器の drawImage の元として使うための形。 */
export interface GLImage {
  readonly glTex: WebGLTexture;
  readonly width: number;
  readonly height: number;
  /** 溜めている絵を描き終える（元として読む前に）。 */
  flush(): void;
}

type Src = CanvasImageSource | GLImage;
type Rgba = [number, number, number, number];

const UNITS = 8;
/** 1 頂点：位置 2・UV 2・色 4（透けぐあいを掛けた形）・テクスチャの番号 1。 */
const FLOATS = 9;
const MAX_QUADS = 4096;
/** この間使わなかったテクスチャは捨てる（コマ数）。 */
const TEX_IDLE = 600;

const VS = `#version 300 es
in vec2 aPos; in vec2 aUv; in vec4 aCol; in float aTex;
uniform vec2 uRes;
out vec2 vUv; out vec4 vCol; flat out int vTex;
void main() {
  vec2 p = aPos / uRes * 2.0 - 1.0;
  gl_Position = vec4(p.x, -p.y, 0.0, 1.0);
  vUv = aUv; vCol = aCol; vTex = int(floor(aTex + 0.5));
}`;

const FS = `#version 300 es
precision mediump float;
in vec2 vUv; in vec4 vCol; flat in int vTex;
uniform sampler2D uT[${UNITS}];
out vec4 o;
vec4 tex() {
${Array.from({ length: UNITS }, (_, i) => `  ${i ? 'else ' : ''}if (vTex == ${i}) return texture(uT[${i}], vUv);`).join('\n')}
  return vec4(1.0);
}
void main() { o = tex() * vCol; }`;

interface TexEntry { tex: WebGLTexture; w: number; h: number; used: number }

/** 一つの GL の文脈で共有する物（シェーダー・テクスチャの持ち置き）。 */
export class GLShared {
  readonly gl: WebGL2RenderingContext;
  readonly prog: WebGLProgram;
  readonly uRes: WebGLUniformLocation | null;
  readonly white: WebGLTexture;
  private texes = new WeakMap<object, TexEntry>();
  private live: { key: WeakRef<object>; e: TexEntry }[] = [];
  frame = 0;
  /** 毎コマ GPU へ渡した絵の数（確かめ用）。 */
  uploads = 0;

  constructor(gl: WebGL2RenderingContext) {
    this.gl = gl;
    const p = gl.createProgram()!;
    for (const [type, src] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]] as const) {
      const sh = gl.createShader(type)!;
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh) ?? 'shader');
      gl.attachShader(p, sh);
    }
    gl.bindAttribLocation(p, 0, 'aPos');
    gl.bindAttribLocation(p, 1, 'aUv');
    gl.bindAttribLocation(p, 2, 'aCol');
    gl.bindAttribLocation(p, 3, 'aTex');
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) ?? 'link');
    this.prog = p;
    this.uRes = gl.getUniformLocation(p, 'uRes');
    gl.useProgram(p);
    for (let i = 0; i < UNITS; i++) gl.uniform1i(gl.getUniformLocation(p, `uT[${i}]`), i);
    this.white = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, this.white);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([255, 255, 255, 255]));
    this.params(gl.NEAREST);
  }

  private params(filter: number): void {
    const gl = this.gl;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }

  /** 絵のテクスチャ（なければ作って渡す。書き換わる絵は渡し直す）。 */
  texOf(src: CanvasImageSource): TexEntry {
    const gl = this.gl;
    let e = this.texes.get(src);
    const dyn = dynamicCanvases.has(src);
    const w = (src as HTMLCanvasElement).width, h = (src as HTMLCanvasElement).height;
    if (!e) {
      e = { tex: gl.createTexture()!, w, h, used: this.frame };
      this.texes.set(src, e);
      this.live.push({ key: new WeakRef(src), e });
      gl.bindTexture(gl.TEXTURE_2D, e.tex);
      this.params(gl.NEAREST);
      this.upload(src);
    } else if (dyn) {
      gl.bindTexture(gl.TEXTURE_2D, e.tex);
      this.upload(src);
      e.w = w; e.h = h;
    }
    e.used = this.frame;
    return e;
  }

  private upload(src: CanvasImageSource): void {
    const gl = this.gl;
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src as TexImageSource);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    this.uploads++;
  }

  /** コマの終わり：長く使わなかったテクスチャと、元の絵が捨てられたテクスチャを消す。 */
  endFrame(): void {
    this.frame++;
    if (this.frame % 60 !== 0) return;
    const gl = this.gl;
    this.live = this.live.filter(({ key, e }) => {
      const k = key.deref();
      if (k && this.frame - e.used < TEX_IDLE) return true;
      gl.deleteTexture(e.tex);
      if (k) this.texes.delete(k);
      return false;
    });
  }
}

interface State {
  m: number[]; // a b c d e f
  alpha: number;
  fill: string;
  stroke: string;
  lineWidth: number;
  dash: number[];
  op: string;
  clip: [number, number, number, number] | null;
}

const colorCache = new Map<string, Rgba>();
function parseColor(s: string): Rgba {
  let c = colorCache.get(s);
  if (c) return c;
  c = [0, 0, 0, 1];
  const t = s.trim();
  if (t[0] === '#') {
    const h = t.slice(1);
    const f = h.length <= 4 ? h.split('').map((x) => parseInt(x + x, 16)) : (h.match(/../g) ?? []).map((x) => parseInt(x, 16));
    c = [f[0] / 255, f[1] / 255, f[2] / 255, f.length > 3 ? f[3] / 255 : 1];
  } else {
    const m = /rgba?\(([^)]*)\)/.exec(t);
    if (m) {
      const v = m[1].split(/[ ,/]+/).filter(Boolean).map(Number);
      c = [v[0] / 255, v[1] / 255, v[2] / 255, v.length > 3 ? v[3] : 1];
    } else if (t === 'white') c = [1, 1, 1, 1];
    else if (t === 'transparent') c = [0, 0, 0, 0];
  }
  if (colorCache.size > 4000) colorCache.clear();
  colorCache.set(s, c);
  return c;
}

/**
 * 描き先一つ分の、Canvas 2D の命令を受ける器。
 * 場面（msaa）は縁をなめらかにするため 4 倍のマルチサンプルの描き先に描き、resolve でテクスチャへ写す。
 */
export class GLCanvas implements GLImage {
  readonly canvas: { width: number; height: number };
  private s: GLShared;
  private gl: WebGL2RenderingContext;
  private msaa: boolean;
  private fb: WebGLFramebuffer | null = null;
  private msFb: WebGLFramebuffer | null = null;
  private rb: WebGLRenderbuffer | null = null;
  private srb: WebGLRenderbuffer | null = null;
  private tex: WebGLTexture | null = null;
  private vao: WebGLVertexArrayObject;
  private vbo: WebGLBuffer;
  private data = new Float32Array(MAX_QUADS * 6 * FLOATS);
  private n = 0; // 溜めた頂点の数
  private units: (WebGLTexture | null)[] = [];
  private st: State = { m: [1, 0, 0, 1, 0, 0], alpha: 1, fill: '#000', stroke: '#000', lineWidth: 1, dash: [], op: 'source-over', clip: null };
  private stack: State[] = [];
  private path: number[][] = [];
  private cur: number[] | null = null;
  private curOp = '';
  private curClip = '';
  imageSmoothingEnabled = false;
  lineCap = 'butt';
  lineJoin = 'miter';
  font = '10px sans-serif';
  textAlign = 'start';
  textBaseline = 'alphabetic';
  private warned = new Set<string>();

  constructor(shared: GLShared, msaa: boolean) {
    this.s = shared;
    this.gl = shared.gl;
    this.msaa = msaa;
    this.canvas = { width: 0, height: 0 };
    const gl = this.gl;
    this.vao = gl.createVertexArray()!;
    this.vbo = gl.createBuffer()!;
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
    gl.bufferData(gl.ARRAY_BUFFER, this.data.byteLength, gl.DYNAMIC_DRAW);
    const B = FLOATS * 4;
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, B, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, B, 8);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.FLOAT, false, B, 16);
    gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 1, gl.FLOAT, false, B, 32);
    gl.bindVertexArray(null);
  }

  get glTex(): WebGLTexture { return this.tex!; }
  get width(): number { return this.canvas.width; }
  get height(): number { return this.canvas.height; }

  /** 大きさを合わせる（変わった時だけ作り直す）。 */
  resize(w: number, h: number): void {
    if (w === this.canvas.width && h === this.canvas.height && this.tex) return;
    const gl = this.gl;
    this.canvas.width = w;
    this.canvas.height = h;
    if (this.tex) gl.deleteTexture(this.tex);
    if (this.fb) gl.deleteFramebuffer(this.fb);
    if (this.msFb) gl.deleteFramebuffer(this.msFb);
    if (this.rb) gl.deleteRenderbuffer(this.rb);
    if (this.srb) gl.deleteRenderbuffer(this.srb);
    this.tex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    this.fb = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.tex, 0);
    // 形の塗りはステンシルで数えるので、描き先にはステンシルを付ける。
    const samples = this.msaa ? Math.min(4, gl.getParameter(gl.MAX_SAMPLES) as number) : 0;
    this.srb = gl.createRenderbuffer()!;
    gl.bindRenderbuffer(gl.RENDERBUFFER, this.srb);
    if (samples) gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.DEPTH24_STENCIL8, w, h);
    else gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH24_STENCIL8, w, h);
    if (samples) {
      this.rb = gl.createRenderbuffer()!;
      gl.bindRenderbuffer(gl.RENDERBUFFER, this.rb);
      gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.RGBA8, w, h);
      this.msFb = gl.createFramebuffer()!;
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.msFb);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, this.rb);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_STENCIL_ATTACHMENT, gl.RENDERBUFFER, this.srb);
    } else {
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_STENCIL_ATTACHMENT, gl.RENDERBUFFER, this.srb);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  private bindTarget(): void {
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.msFb ?? this.fb);
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
  }

  /** 溜めた絵を描き、マルチサンプルならテクスチャへ写す（元として読む前・仕上げの前に呼ぶ）。 */
  flush(): void {
    this.draw();
    if (this.msFb && this.dirtyMs) {
      const gl = this.gl, w = this.canvas.width, h = this.canvas.height;
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.msFb);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.fb);
      gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null);
      this.dirtyMs = false;
    }
  }
  private dirtyMs = false;

  /** ステンシルなどの状態を毎回そろえて、溜めた頂点を描く。 */
  private draw(): void {
    if (this.n === 0) return;
    const gl = this.gl;
    this.bindTarget();
    gl.useProgram(this.s.prog);
    gl.uniform2f(this.s.uRes, this.canvas.width, this.canvas.height);
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.data, 0, this.n * FLOATS);
    for (let i = 0; i < UNITS; i++) {
      gl.activeTexture(gl.TEXTURE0 + i);
      gl.bindTexture(gl.TEXTURE_2D, this.units[i] ?? this.s.white);
    }
    this.applyState();
    gl.drawArrays(gl.TRIANGLES, 0, this.n);
    gl.bindVertexArray(null);
    this.n = 0;
    this.units.length = 0;
    this.dirtyMs = true;
  }

  private applyState(): void {
    const gl = this.gl, st = this.st;
    gl.enable(gl.BLEND);
    if (st.op === 'lighter') gl.blendFunc(gl.ONE, gl.ONE);
    else if (st.op === 'destination-out') gl.blendFunc(gl.ZERO, gl.ONE_MINUS_SRC_ALPHA);
    else gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.disable(gl.STENCIL_TEST);
    if (st.clip) {
      gl.enable(gl.SCISSOR_TEST);
      const [x0, y0, x1, y1] = st.clip;
      const H = this.canvas.height;
      gl.scissor(Math.floor(x0), Math.floor(H - y1), Math.max(0, Math.ceil(x1 - x0)), Math.max(0, Math.ceil(y1 - y0)));
    } else gl.disable(gl.SCISSOR_TEST);
    this.curOp = st.op;
    this.curClip = st.clip ? st.clip.join(',') : '';
  }

  /** 状態が変わったら、それまで溜めた物を先に描く。 */
  private sync(): void {
    const clip = this.st.clip ? this.st.clip.join(',') : '';
    if (this.n && (this.st.op !== this.curOp || clip !== this.curClip)) this.draw();
    this.curOp = this.st.op;
    this.curClip = clip;
  }

  private unit(tex: WebGLTexture | null): number {
    if (!tex) return -1;
    let i = this.units.indexOf(tex);
    if (i >= 0) return i;
    if (this.units.length >= UNITS) this.draw();
    this.units.push(tex);
    return this.units.length - 1;
  }

  private quad(x: number[], y: number[], u0: number, v0: number, u1: number, v1: number, c: Rgba, a: number, tex: WebGLTexture | null): void {
    this.sync();
    if (this.n + 6 > MAX_QUADS * 6) this.draw();
    const t = this.unit(tex);
    const k = c[3] * a;
    const r = c[0] * k, g = c[1] * k, b = c[2] * k;
    const uv = [u0, v0, u1, v0, u1, v1, u0, v1];
    const D = this.data;
    for (const i of [0, 1, 2, 0, 2, 3]) {
      let o = this.n * FLOATS;
      D[o++] = x[i]; D[o++] = y[i]; D[o++] = uv[i * 2]; D[o++] = uv[i * 2 + 1];
      D[o++] = r; D[o++] = g; D[o++] = b; D[o++] = k; D[o] = t < 0 ? -1 : t;
      this.n++;
    }
  }

  private tri(pts: number[], c: Rgba, a: number): void {
    // pts は 3 点ずつの三角形（x, y の並び）。
    this.sync();
    if (this.n + pts.length / 2 > MAX_QUADS * 6) this.draw();
    const k = c[3] * a, r = c[0] * k, g = c[1] * k, b = c[2] * k;
    const D = this.data;
    for (let i = 0; i < pts.length && this.n < MAX_QUADS * 6; i += 2) {
      let o = this.n * FLOATS;
      D[o++] = pts[i]; D[o++] = pts[i + 1]; D[o++] = 0; D[o++] = 0;
      D[o++] = r; D[o++] = g; D[o++] = b; D[o++] = k; D[o] = -1;
      this.n++;
    }
  }

  private xf(x: number, y: number): [number, number] {
    const m = this.st.m;
    return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
  }

  // ---- Canvas 2D の命令 ----

  get globalAlpha(): number { return this.st.alpha; }
  set globalAlpha(v: number) { this.st.alpha = v; }
  get fillStyle(): string { return this.st.fill; }
  set fillStyle(v: string | CanvasGradient | CanvasPattern) {
    if (typeof v === 'string') this.st.fill = v;
    else this.warn('fillStyle(グラデーション)');
  }
  get strokeStyle(): string { return this.st.stroke; }
  set strokeStyle(v: string | CanvasGradient | CanvasPattern) { if (typeof v === 'string') this.st.stroke = v; else this.warn('strokeStyle(グラデーション)'); }
  get lineWidth(): number { return this.st.lineWidth; }
  set lineWidth(v: number) { this.st.lineWidth = v; }
  get globalCompositeOperation(): string { return this.st.op; }
  set globalCompositeOperation(v: string) {
    if (v !== 'source-over' && v !== 'lighter' && v !== 'destination-out') this.warn(`globalCompositeOperation=${v}`);
    this.st.op = v;
  }

  save(): void { this.stack.push({ ...this.st, m: this.st.m.slice(), dash: this.st.dash.slice() }); }
  restore(): void { const s = this.stack.pop(); if (s) this.st = s; }
  setTransform(a: number | DOMMatrix2DInit, b?: number, c?: number, d?: number, e?: number, f?: number): void {
    if (typeof a === 'object') this.st.m = [a.a ?? 1, a.b ?? 0, a.c ?? 0, a.d ?? 1, a.e ?? 0, a.f ?? 0];
    else this.st.m = [a, b!, c!, d!, e!, f!];
  }
  resetTransform(): void { this.st.m = [1, 0, 0, 1, 0, 0]; }
  getTransform(): DOMMatrix { const m = this.st.m; return new DOMMatrix([m[0], m[1], m[2], m[3], m[4], m[5]]); }
  transform(a: number, b: number, c: number, d: number, e: number, f: number): void {
    const m = this.st.m;
    this.st.m = [m[0] * a + m[2] * b, m[1] * a + m[3] * b, m[0] * c + m[2] * d, m[1] * c + m[3] * d, m[0] * e + m[2] * f + m[4], m[1] * e + m[3] * f + m[5]];
  }
  translate(x: number, y: number): void { this.transform(1, 0, 0, 1, x, y); }
  scale(x: number, y: number): void { this.transform(x, 0, 0, y, 0, 0); }
  rotate(r: number): void { const c = Math.cos(r), s = Math.sin(r); this.transform(c, s, -s, c, 0, 0); }
  setLineDash(d: number[]): void { this.st.dash = d.slice(); }
  getLineDash(): number[] { return this.st.dash.slice(); }

  clearRect(x: number, y: number, w: number, h: number): void {
    // 描き先全体を消す時だけに使う（場面の中では使わない）。
    this.draw();
    const gl = this.gl;
    this.bindTarget();
    const full = x <= 0 && y <= 0 && x + w >= this.canvas.width && y + h >= this.canvas.height;
    if (!full) this.warn('clearRect(一部)');
    gl.disable(gl.SCISSOR_TEST);
    gl.clearColor(0, 0, 0, 0);
    gl.clearStencil(0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.STENCIL_BUFFER_BIT);
    this.dirtyMs = true;
  }

  fillRect(x: number, y: number, w: number, h: number): void {
    const p = [this.xf(x, y), this.xf(x + w, y), this.xf(x + w, y + h), this.xf(x, y + h)];
    this.quad(p.map((q) => q[0]), p.map((q) => q[1]), 0, 0, 1, 1, parseColor(this.st.fill), this.st.alpha, null);
  }

  strokeRect(x: number, y: number, w: number, h: number): void {
    this.beginPath(); this.rect(x, y, w, h); this.stroke();
  }

  drawImage(img: Src, a: number, b: number, c?: number, d?: number, e?: number, f?: number, g?: number, h?: number): void {
    let sx = 0, sy = 0, sw: number, sh: number, dx: number, dy: number, dw: number, dh: number;
    const iw = (img as { width: number }).width, ih = (img as { height: number }).height;
    if (e !== undefined) { sx = a; sy = b; sw = c!; sh = d!; dx = e; dy = f!; dw = g!; dh = h!; }
    else if (c !== undefined) { sw = iw; sh = ih; dx = a; dy = b; dw = c; dh = d!; }
    else { sw = iw; sh = ih; dx = a; dy = b; dw = iw; dh = ih; }
    if (!iw || !ih || !dw || !dh) return;
    let tex: WebGLTexture, tw = iw, th = ih, flipV = false;
    if ('glTex' in img) {
      img.flush();
      tex = img.glTex;
      flipV = true; // 器の描き先は下から上へ並ぶ
    } else {
      const e2 = this.s.texOf(img);
      tex = e2.tex; tw = e2.w; th = e2.h;
    }
    const p = [this.xf(dx, dy), this.xf(dx + dw, dy), this.xf(dx + dw, dy + dh), this.xf(dx, dy + dh)];
    let v0 = sy / th, v1 = (sy + sh) / th;
    if (flipV) { v0 = 1 - v0; v1 = 1 - v1; }
    this.quad(p.map((q) => q[0]), p.map((q) => q[1]), sx / tw, v0, (sx + sw) / tw, v1, [1, 1, 1, 1], this.st.alpha, tex);
  }

  // ---- 形 ----

  beginPath(): void { this.path = []; this.cur = null; }
  moveTo(x: number, y: number): void { this.cur = [...this.xf(x, y)]; this.path.push(this.cur); }
  lineTo(x: number, y: number): void {
    if (!this.cur) { this.moveTo(x, y); return; }
    this.cur.push(...this.xf(x, y));
  }
  closePath(): void {
    if (this.cur && this.cur.length >= 4) { this.cur.push(this.cur[0], this.cur[1]); (this.cur as number[] & { closed?: boolean }).closed = true; }
  }
  rect(x: number, y: number, w: number, h: number): void {
    this.moveTo(x, y); this.lineTo(x + w, y); this.lineTo(x + w, y + h); this.lineTo(x, y + h); this.closePath();
  }
  quadraticCurveTo(cx: number, cy: number, x: number, y: number): void {
    if (!this.cur) this.moveTo(cx, cy);
    const m = this.st.m, cur = this.cur!;
    // 今の点を、変換の前の座標へ戻す。
    const det = m[0] * m[3] - m[1] * m[2];
    const px = cur[cur.length - 2] - m[4], py = cur[cur.length - 1] - m[5];
    const x0 = (m[3] * px - m[2] * py) / det, y0 = (-m[1] * px + m[0] * py) / det;
    for (let i = 1; i <= 12; i++) {
      const t = i / 12, u = 1 - t;
      this.lineTo(u * u * x0 + 2 * u * t * cx + t * t * x, u * u * y0 + 2 * u * t * cy + t * t * y);
    }
  }
  bezierCurveTo(c1x: number, c1y: number, c2x: number, c2y: number, x: number, y: number): void {
    this.warn('bezierCurveTo');
    this.lineTo(c1x, c1y); this.lineTo(c2x, c2y); this.lineTo(x, y);
  }
  ellipse(x: number, y: number, rx: number, ry: number, rot: number, a0: number, a1: number, ccw = false): void {
    let span = a1 - a0;
    if (ccw) span = -(((a0 - a1) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2) || -Math.PI * 2;
    else if (span > Math.PI * 2) span = Math.PI * 2;
    // 画面の上の大きさに合わせて刻む。
    const m = this.st.m, sc = Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2]));
    const segs = Math.max(8, Math.min(96, Math.ceil(Math.sqrt(Math.max(rx, ry) * sc) * 4 * Math.abs(span) / (Math.PI * 2))));
    const cr = Math.cos(rot), sr = Math.sin(rot);
    for (let i = 0; i <= segs; i++) {
      const t = a0 + (span * i) / segs;
      const ex = Math.cos(t) * rx, ey = Math.sin(t) * ry;
      const px = x + ex * cr - ey * sr, py = y + ex * sr + ey * cr;
      if (i === 0 && !this.cur) this.moveTo(px, py);
      else this.lineTo(px, py);
    }
  }
  arc(x: number, y: number, r: number, a0: number, a1: number, ccw = false): void { this.ellipse(x, y, r, r, 0, a0, a1, ccw); }
  clip(): void {
    // 軸にそった四角だけを扱う（場面では胸壁より下を切るのに使う）。
    const p = this.path[this.path.length - 1];
    if (!p) return;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let i = 0; i < p.length; i += 2) { x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); y0 = Math.min(y0, p[i + 1]); y1 = Math.max(y1, p[i + 1]); }
    const W = this.canvas.width, H = this.canvas.height;
    let c: [number, number, number, number] = [Math.max(0, x0), Math.max(0, y0), Math.min(W, x1), Math.min(H, y1)];
    if (this.st.clip) { const o = this.st.clip; c = [Math.max(c[0], o[0]), Math.max(c[1], o[1]), Math.min(c[2], o[2]), Math.min(c[3], o[3])]; }
    this.st.clip = c;
  }

  /** 塗り：ステンシルで重なりを数えて（nonzero）、数が 0 でない所を塗る。 */
  fill(): void {
    const subs = this.path.filter((p) => p.length >= 6);
    if (!subs.length) return;
    const c = parseColor(this.st.fill), a = this.st.alpha;
    // 凸な形（点が 8 以上の楕円など一つの形）は、扇形にそのまま並べて描く（溜めて一度に描ける）。
    if (subs.length === 1 && convex(subs[0])) {
      const p = subs[0], t: number[] = [];
      for (let i = 2; i + 3 < p.length + 2 && i + 3 < p.length; i += 2) t.push(p[0], p[1], p[i], p[i + 1], p[i + 2], p[i + 3]);
      this.tri(t, c, a);
      return;
    }
    this.draw();
    const gl = this.gl;
    this.bindTarget();
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    const t: number[] = [];
    for (const p of subs) {
      for (let i = 0; i < p.length; i += 2) { x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); y0 = Math.min(y0, p[i + 1]); y1 = Math.max(y1, p[i + 1]); }
      for (let i = 2; i + 3 < p.length; i += 2) t.push(p[0], p[1], p[i], p[i + 1], p[i + 2], p[i + 3]);
      t.push(p[0], p[1], p[p.length - 2], p[p.length - 1], p[0], p[1]);
    }
    // 1. 数える
    this.tri(t, [0, 0, 0, 1], 1);
    gl.useProgram(this.s.prog);
    gl.uniform2f(this.s.uRes, this.canvas.width, this.canvas.height);
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.data, 0, this.n * FLOATS);
    this.applyState();
    gl.enable(gl.STENCIL_TEST);
    gl.colorMask(false, false, false, false);
    gl.stencilFunc(gl.ALWAYS, 0, 0xff);
    gl.stencilOpSeparate(gl.FRONT, gl.KEEP, gl.KEEP, gl.INCR_WRAP);
    gl.stencilOpSeparate(gl.BACK, gl.KEEP, gl.KEEP, gl.DECR_WRAP);
    gl.drawArrays(gl.TRIANGLES, 0, this.n);
    this.n = 0;
    // 2. 塗る（塗った所のステンシルは 0 に戻す）
    gl.colorMask(true, true, true, true);
    gl.stencilFunc(gl.NOTEQUAL, 0, 0xff);
    gl.stencilOp(gl.ZERO, gl.ZERO, gl.ZERO);
    const k = c[3] * a, r = c[0] * k, g2 = c[1] * k, b = c[2] * k;
    const q = [x0, y0, x1, y0, x1, y1, x0, y0, x1, y1, x0, y1];
    const D = this.data;
    for (let i = 0; i < 12; i += 2) {
      let o = this.n * FLOATS;
      D[o++] = q[i]; D[o++] = q[i + 1]; D[o++] = 0; D[o++] = 0; D[o++] = r; D[o++] = g2; D[o++] = b; D[o++] = k; D[o] = -1;
      this.n++;
    }
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.data, 0, this.n * FLOATS);
    gl.drawArrays(gl.TRIANGLES, 0, this.n);
    gl.disable(gl.STENCIL_TEST);
    gl.bindVertexArray(null);
    this.n = 0;
    this.dirtyMs = true;
  }

  /** 線：区切りごとに細い四角にして描く（線の端は切りっぱなし）。 */
  stroke(): void {
    const c = parseColor(this.st.stroke), a = this.st.alpha;
    const m = this.st.m, sc = Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2])) || 1;
    const hw = (this.st.lineWidth * sc) / 2;
    const dash = this.st.dash.length ? this.st.dash.map((d) => d * sc) : null;
    const t: number[] = [];
    const seg = (ax: number, ay: number, bx: number, by: number) => {
      const dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy);
      if (len < 1e-6) return;
      const nx = (-dy / len) * hw, ny = (dx / len) * hw;
      t.push(ax + nx, ay + ny, bx + nx, by + ny, bx - nx, by - ny, ax + nx, ay + ny, bx - nx, by - ny, ax - nx, ay - ny);
    };
    for (const p of this.path) {
      let di = 0, dleft = dash ? dash[0] : Infinity, on = true;
      for (let i = 2; i < p.length; i += 2) {
        let ax = p[i - 2], ay = p[i - 1];
        const bx = p[i], by = p[i + 1];
        if (!dash) { seg(ax, ay, bx, by); continue; }
        let len = Math.hypot(bx - ax, by - ay);
        const ux = (bx - ax) / (len || 1), uy = (by - ay) / (len || 1);
        while (len > 0) {
          const step = Math.min(len, dleft);
          if (on) seg(ax, ay, ax + ux * step, ay + uy * step);
          ax += ux * step; ay += uy * step; len -= step; dleft -= step;
          if (dleft <= 1e-6) { di = (di + 1) % dash.length; dleft = dash[di]; on = !on; }
        }
      }
    }
    if (t.length) this.tri(t, c, a);
  }

  fillText(): void { this.warn('fillText'); }
  strokeText(): void { this.warn('strokeText'); }
  measureText(t: string): TextMetrics { return { width: t.length * 6 } as TextMetrics; }
  getImageData(): ImageData { this.warn('getImageData'); return new ImageData(1, 1); }
  putImageData(): void { this.warn('putImageData'); }
  createRadialGradient(): CanvasGradient { this.warn('createRadialGradient'); return { addColorStop() { /* なし */ } } as CanvasGradient; }
  createLinearGradient(): CanvasGradient { this.warn('createLinearGradient'); return { addColorStop() { /* なし */ } } as CanvasGradient; }

  private warn(what: string): void {
    if (this.warned.has(what)) return;
    this.warned.add(what);
    console.warn(`[gl2] 場面の器が扱わない命令：${what}`);
  }
}

/** 点の並び（x, y, …）が凸な一つの形か。 */
function convex(p: number[]): boolean {
  const n = p.length / 2;
  if (n < 3) return false;
  let sign = 0;
  for (let i = 0; i < n; i++) {
    const ax = p[i * 2], ay = p[i * 2 + 1];
    const bx = p[((i + 1) % n) * 2], by = p[((i + 1) % n) * 2 + 1];
    const cx = p[((i + 2) % n) * 2], cy = p[((i + 2) % n) * 2 + 1];
    const cr = (bx - ax) * (cy - by) - (by - ay) * (cx - bx);
    if (Math.abs(cr) < 1e-9) continue;
    const s = cr > 0 ? 1 : -1;
    if (sign === 0) sign = s;
    else if (s !== sign) return false;
  }
  return true;
}
