// 仕上げに渡す絵は、場面を上下反転せずに送った時と同じく左上を (0,0) とする。
import { program } from './gl';
import type { Target } from './post';
import type { Baked } from './stack';

function begin(gl: WebGL2RenderingContext, out: Target): void {
  gl.disable(gl.DEPTH_TEST);
  gl.disable(gl.SCISSOR_TEST);
  gl.bindFramebuffer(gl.FRAMEBUFFER, out.fb);
  gl.viewport(0, 0, out.w, out.h);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
}

function clear(gl: WebGL2RenderingContext, out: Target, r = 0, b = 0, a = 0): void {
  begin(gl, out);
  gl.clearColor(r, 0, b, a);
  gl.clear(gl.COLOR_BUFFER_BIT);
}

const CORNER = 'vec2 corner = vec2(gl_VertexID & 1, gl_VertexID >> 1);';

// 火の粉・蛾・煙の照り返しなどの四角と、火の芯の丸いグラデーション。
// 粒は順に上から重ね、最後の drawGlows の分だけ足す。
export class Emission {
  private readonly prog;
  private readonly vao;
  private readonly buf;
  private data = new Float32Array(12 * 256);
  private count = 0;
  private addFrom = 0;
  private previous = false;

  constructor(private gl: WebGL2RenderingContext) {
    this.prog = program(gl, `
      layout(location=0) in vec4 box;
      layout(location=1) in vec4 core;
      layout(location=2) in vec4 edge;
      uniform vec2 size;
      flat out vec4 rect, c, e;
      void main() {
        ${CORNER}
        rect = box; c = core; e = edge;
        vec2 p = mix(floor(box.xy), ceil(box.zw), corner);
        gl_Position = vec4(p / size * 2. - 1., 0., 1.);
      }`, `
      precision highp float;
      flat in vec4 rect, c, e;
      out vec4 color;
      void main() {
        vec2 p = gl_FragCoord.xy;
        vec4 v = c;
        if (e.a < 0.) {
          // 四角が画素を覆う面積。煙のマスはあらかじめ画素に揃えてある。
          vec2 cover = min(rect.zw, p + .5) - max(rect.xy, p - .5);
          v.a *= cover.x * cover.y;
        } else {
          float t = min(1., length((p - rect.xy) / (rect.zw - rect.xy) * 2. - 1.));
          if (e.a > 0.) {
            v = t < .3 ? mix(c, vec4(c.rgb, e.a), t / .3) : mix(vec4(c.rgb, e.a), vec4(0.), (t - .3) / .7);
          } else v = mix(c, e, t);
        }
        color = vec4(v.rgb * v.a / 255., v.a);
      }`);
    this.vao = gl.createVertexArray()!;
    gl.bindVertexArray(this.vao);
    this.buf = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);
    for (let i = 0; i < 3; i++) {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 48, i * 16);
      gl.vertexAttribDivisor(i, 1);
    }
  }

  rect(x: number, y: number, w: number, h: number, rgb: number[], a: number, end = rgb, mid = -1): void {
    if (this.count * 12 === this.data.length) {
      const next = new Float32Array(this.data.length * 2);
      next.set(this.data);
      this.data = next;
    }
    this.data.set([x, y, x + w, y + h, ...rgb, Math.min(1, a), ...end, mid], this.count++ * 12);
  }

  halo(x: number, y: number, r: number, rgb: number[], a: number, end: number[], mid = 0): void {
    this.rect(x - r, y - r, r * 2, r * 2, rgb, a, end, mid);
  }

  additive(): void { this.addFrom = this.count; }

  draw(out: Target): boolean {
    const gl = this.gl;
    if (this.count || this.previous) clear(gl, out);
    this.previous = this.count > 0;
    if (!this.count) return false;
    gl.bindVertexArray(this.vao);
    gl.useProgram(this.prog);
    gl.uniform2f(gl.getUniformLocation(this.prog, 'size'), out.w, out.h);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);
    const draw = (start: number, n: number) => {
      if (!n) return;
      gl.bufferData(gl.ARRAY_BUFFER, this.data.subarray(start * 12, (start + n) * 12), gl.STREAM_DRAW);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n);
    };
    draw(0, this.addFrom);
    gl.blendFunc(gl.ONE, gl.ONE);
    draw(this.addFrom, this.count - this.addFrom);
    this.count = 0;
    return true;
  }
}

const IMAGE = `
  uniform vec2 size, shear;
  uniform vec4 box;
  void main() {
    ${CORNER}
    vec2 p = box.xy + corner * box.zw;
    p.x += shear.x * p.y + shear.y;
    gl_Position = vec4(p / size * 2. - 1., 0., 1.);
  }`;

interface Cached {
  tex: WebGLTexture;
  frame: number;
}

/** 面の向きと穢れの元の形。手前の物で形を抜くため、どちらも場面の順に描く。 */
export class Surfaces {
  private readonly prog;
  private readonly vao;
  private readonly height;
  private readonly scratch;
  private readonly cache = new Map<Baked | HTMLCanvasElement, Cached>();
  private frame = 0;
  private clipped?: CanvasRenderingContext2D;
  readonly clips: Path2D[] = [];
  lean = 0;
  base = 0;
  private scale = 1;
  private normal!: Target;
  private mark: Target | null = null;

  constructor(private gl: WebGL2RenderingContext) {
    this.vao = gl.createVertexArray()!;
    this.prog = program(gl, IMAGE, `
      precision highp float;
      uniform sampler2D img;
      uniform float alpha;
      uniform bool figure;
      uniform vec4 box;
      uniform vec2 shear;
      out vec4 color;
      void main() {
        // 四角の頂点が画素の端に丸められても、絵の中の点は場面と同じ座標で選ぶ。
        vec2 p = gl_FragCoord.xy;
        p.x -= shear.x * p.y + shear.y;
        if (figure) {
          // 人物一枚の原点は (0,0)。境目で一つ右や下の点を取ると、光る目が体の印に替わる。
          ivec2 size = textureSize(img, 0);
          ivec2 pt = ivec2(ceil((p - box.xy) * vec2(size) / box.zw)) - 1;
          color = texelFetch(img, clamp(pt, ivec2(0), size - 1), 0);
        } else color = texture(img, (p - box.xy) / box.zw) * alpha;
      }`);
    this.height = program(gl, `
      void main() {
        ${CORNER}
        gl_Position = vec4(corner * 2. - 1., 0., 1.);
      }`, `
      precision highp float;
      uniform sampler2D img;
      uniform float scale;
      out vec4 color;
      void main() {
        // 二点の境に来たら、縮める前の左上を取る。上下を返してから丸めると下の点を拾う。
        ivec2 p = ivec2(ceil(gl_FragCoord.xy / scale)) - 1;
        ivec2 size = textureSize(img, 0);
        if (any(greaterThanEqual(p, size))) discard;
        color = texelFetch(img, ivec2(p.x, size.y - 1 - p.y), 0);
      }`);
    this.scratch = this.texture();
  }

  private texture(): WebGLTexture {
    const gl = this.gl, t = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  }

  reset(): void {
    for (const v of this.cache.values()) this.gl.deleteTexture(v.tex);
    this.cache.clear();
  }

  start(out: Target, scale: number, red: number): void {
    this.normal = out;
    this.mark = null;
    this.scale = scale;
    this.frame++;
    // 人物の姿とまとめ絵の切れは短い間だけ使い回す。ページを詰め直すと Baked も替わる。
    for (const [key, v] of this.cache) if (v.frame < this.frame - 30) {
      this.gl.deleteTexture(v.tex);
      this.cache.delete(key);
    }
    clear(this.gl, out, red / 255, 1, 1);
  }

  markTarget(out: Target): void {
    if (!this.mark) clear(this.gl, out);
    this.mark = out;
  }

  /** 地面の高さは画面用の向きで描いてあるので上下を返す。 */
  lift(tex: WebGLTexture): void {
    const gl = this.gl;
    begin(gl, this.normal);
    gl.bindVertexArray(this.vao);
    gl.useProgram(this.height);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.uniform1f(gl.getUniformLocation(this.height, 'scale'), this.scale);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  private quad(out: Target, tex: WebGLTexture, x: number, y: number, w: number, h: number, a: number, erase: boolean, figure: boolean): void {
    const gl = this.gl, p = this.prog, k = this.scale;
    begin(gl, out);
    if (erase) gl.blendFunc(gl.ZERO, gl.ONE_MINUS_SRC_ALPHA);
    gl.bindVertexArray(this.vao);
    gl.useProgram(p);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.uniform2f(gl.getUniformLocation(p, 'size'), out.w, out.h);
    gl.uniform2f(gl.getUniformLocation(p, 'shear'), -this.lean, this.lean * this.base * k);
    gl.uniform4f(gl.getUniformLocation(p, 'box'), x * k, y * k, w * k, h * k);
    gl.uniform1f(gl.getUniformLocation(p, 'alpha'), a);
    gl.uniform1i(gl.getUniformLocation(p, 'figure'), +figure);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  /** まとめ絵からの切れか人物一枚。抜き型を当てた下書きは同じ canvas が書き替わるので覚えない。 */
  draw(src: HTMLCanvasElement, x: number, y: number, w: number, h: number, mode: 'normal' | 'mark' | 'erase', part?: Baked, temporary = false, alpha = 1): void {
    const out = mode === 'normal' ? this.normal : this.mark!;
    const gl = this.gl, k = this.scale;
    let sx = part?.sx ?? 0, sy = part?.sy ?? 0;
    let sw = part?.sw ?? (temporary ? w : src.width), sh = part?.sh ?? (temporary ? h : src.height);
    // 崖や胸壁などの Path2D は場面と共通。切る時だけ、一枚分の絵に切り抜きを施す。
    const lean = this.lean;
    if (this.clips.length) {
      const c = this.clipped ??= document.createElement('canvas').getContext('2d')!;
      const shift = lean * (this.base - y);
      const ox = Math.floor((x + shift + Math.min(0, -lean * h)) * k), oy = Math.floor(y * k);
      const W = Math.ceil((x + shift + Math.max(0, -lean * h) + w) * k) - ox, H = Math.ceil((y + h) * k) - oy;
      if (c.canvas.width < W) c.canvas.width = W;
      if (c.canvas.height < H) c.canvas.height = H;
      c.clearRect(0, 0, W, H);
      c.save();
      c.setTransform(k, 0, 0, k, -ox, -oy);
      for (const path of this.clips) c.clip(path);
      c.transform(1, 0, -lean, 1, lean * this.base, 0);
      c.imageSmoothingEnabled = mode !== 'normal';
      c.drawImage(src, sx, sy, sw, sh, x, y, w, h);
      c.restore();
      src = c.canvas;
      sx = sy = this.lean = 0;
      sw = W; sh = H;
      x = ox / k; y = oy / k; w = W / k; h = H / k;
      temporary = true;
    }
    const key = part ?? src, old = temporary ? null : this.cache.get(key);
    gl.activeTexture(gl.TEXTURE0);
    const tex = old?.tex ?? (temporary ? this.scratch : this.texture());
    gl.bindTexture(gl.TEXTURE_2D, tex);
    if (old) old.frame = this.frame;
    else {
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, sx);
      gl.pixelStorei(gl.UNPACK_SKIP_ROWS, sy);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, sw, sh, 0, gl.RGBA, gl.UNSIGNED_BYTE, src);
      gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, 0);
      gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 0);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      if (!temporary) this.cache.set(key, { tex, frame: this.frame });
    }
    const filter = mode === 'normal' ? gl.NEAREST : gl.LINEAR;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    this.quad(out, tex, x, y, w, h, alpha, mode === 'erase', mode === 'normal' && !part && !temporary);
    this.lean = lean;
  }
}
