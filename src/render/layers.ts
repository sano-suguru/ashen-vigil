import { MaskPath, Coverage } from './coverage';
import { Tile } from './atlas';
import { Scene, type Quads, figureShader } from './scene';
// ポストプロセスに渡すテクスチャは、シーンを上下反転せずに送った時と同じく左上を (0,0) とする。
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
// パーティクルは順に上から重ね、最後の drawGlows の分だけ足す。
export class Emission {
  private readonly prog;
  private readonly vao;
  private readonly buf;
  private data = new Float32Array(12 * 256);
  private count = 0;
  private addFrom = 0;
  private previous = false;
  private readonly batch: Scene;
  private tiles: { t: Tile; x: number; y: number; w: number; h: number; a: number }[] = [];

  constructor(private gl: WebGL2RenderingContext, quads: Quads) {
    this.batch = new Scene(quads);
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
          // 四角がピクセルを覆う面積。煙のマスはあらかじめピクセルに揃えてある。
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

  /** 自分で光る画像（エフェクトの光る画素）。闇の中でも、描いたままの色で見せる。 */
  tile(t: Tile, x: number, y: number, w: number, h: number, a: number): void { this.tiles.push({ t, x, y, w, h, a }); }

  additive(): void { this.addFrom = this.count; }

  draw(out: Target): boolean {
    const gl = this.gl;
    const any = this.count > 0 || this.tiles.length > 0;
    if (any || this.previous) clear(gl, out);
    this.previous = any;
    if (!any) return false;
    if (this.tiles.length) {
      const b = this.batch;
      b.begin(out, false);
      for (const q of this.tiles) { b.globalAlpha = q.a; q.t.draw(b, q.x, q.y, q.w, q.h); }
      b.globalAlpha = 1; b.flush();
      this.tiles.length = 0;
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    }
    if (!this.count) return true;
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

// 人物の向きは一定。フラグを立てない土、這い出す死者の目、体にもフラグを立てる死者を区別する。
const MARK = { person: 1, plain: 2, eyes: 3, dead: 4 };

/** 法線と穢れの元の形。手前の物で形を抜くため、どちらもシーンの順に描く。 */
export class Surfaces {
  private readonly prog;
  private readonly vao;
  private readonly height;
  private readonly batch: Scene;
  private readonly mask;
  private readonly maskData = new Coverage();
  readonly clips: MaskPath[] = [];
  lean = 0;
  base = 0;
  private scale = 1;
  private normal!: Target;
  private mark: Target | null = null;

  constructor(private gl: WebGL2RenderingContext, quads: Quads) {
    this.batch = new Scene(quads);
    this.vao = gl.createVertexArray()!;
    this.prog = program(gl, IMAGE, `
      precision highp float;
      uniform sampler2D img;
      uniform float alpha;
      uniform int mark;
      ${figureShader()}
      uniform vec4 part;
      uniform bool smoothEdge;
      uniform sampler2D mask;
      uniform vec2 maskOrigin;
      uniform bool masked;
      uniform bool hole;
      uniform sampler2D cut;
      uniform float scale;
      uniform vec4 box;
      uniform vec2 shear;
      out vec4 color;
      void main() {
        // 四角の頂点がピクセルの端に丸められても、テクスチャの中の点はシーンと同じ座標で選ぶ。
        vec2 p = gl_FragCoord.xy;
        p.x -= shear.x * p.y + shear.y;
        vec2 local = mark > 0 ? (p - box.xy) * part.zw / box.zw : ((p - box.xy) / box.zw) * part.zw;
        if (masked) {
          float a = texelFetch(mask, ivec2(gl_FragCoord.xy - maskOrigin), 0).r;
          if (a == 0.) discard;
          color = vec4(a);
        } else color = vec4(1.);
        // 主人公の形に抜く時は、先にシーンのピクセルに合わせてから法線マップの大きさに縮める。
        if (hole) {
          vec2 at = floor(p / scale);
          float a = texelFetch(cut, ivec2(at - floor(box.xy / scale)), 0).a;
          if (a == 0.) discard;
          color *= a;
          local = (at + .5 - box.xy / scale) * part.zw * scale / box.zw;
        }
        vec4 v;
        if (smoothEdge) {
          vec2 uv = part.xy + clamp(local, vec2(.5), part.zw - .5);
          v = texture(img, uv / vec2(textureSize(img, 0)));
        } else {
          // 境目では人物のスプライトの左上を選ぶ。ページ内の位置を足す前に丸め、隣のスプライトを拾わない。
          vec2 pt = mark > 0 || hole ? ceil(local) - 1. : floor(local);
          v = texelFetch(img, ivec2(part.xy + clamp(pt, vec2(0.), part.zw - 1.)), 0);
        }
        if (mark > 0) {
          v = figure(v, mark);
        }
        color *= v * alpha;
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
    this.mask = this.texture();
  }

  private texture(): WebGLTexture {
    const gl = this.gl, t = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    return t;
  }

  start(out: Target, scale: number, red: number): void {
    this.batch.begin(out, false);
    this.normal = out;
    this.mark = null;
    this.scale = scale;
    clear(this.gl, out, red / 255, 1, 1);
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

  flush(): void { this.batch.flush(); }

  /** 元画像はページから読む。人物のフラグは色のテクスチャのアルファから取る。 */
  draw(src: Tile | Baked | Target, x: number, y: number, w: number, h: number,
       mode: 'normal' | 'mark' | 'erase', mark: keyof typeof MARK = 'person', alpha = 1, hole?: Target): void {
    const gl = this.gl, p = this.prog, k = this.scale;
    // 切り抜きのない面はシーンと同じ四角でまとめる。別のレイヤーの消し込みは順番を妨げない。
    if (mode === 'normal') {
      if (!hole && !this.clips.length && !('fb' in src)) {
        const c = this.batch;
        if (this.lean) {
          c.save();
          c.setTransform(1, 0, -this.lean, 1, this.lean * this.base * k, 0);
        }
        c.globalAlpha = alpha;
        const tile = src instanceof Tile;
        c.image(src.normal.tex!, src.sx, src.sy, tile ? src.width : src.sw, tile ? src.height : src.sh,
          x * k, y * k, w * k, h * k, 6 + (tile ? MARK[mark] : 0));
        if (this.lean) c.restore();
        return;
      }
      this.flush();
    }
    const out = mode === 'normal' ? this.normal : this.mark!;
    begin(gl, out);
    if (mode === 'erase') gl.blendFunc(gl.ZERO, gl.ONE_MINUS_SRC_ALPHA);
    gl.bindVertexArray(this.vao);
    gl.useProgram(p);
    gl.uniform2f(gl.getUniformLocation(p, 'size'), out.w, out.h);
    gl.uniform2f(gl.getUniformLocation(p, 'shear'), -this.lean, this.lean * this.base * k);
    gl.uniform4f(gl.getUniformLocation(p, 'box'), x * k, y * k, w * k, h * k);
    gl.uniform1f(gl.getUniformLocation(p, 'alpha'), alpha);
    gl.uniform1f(gl.getUniformLocation(p, 'scale'), k);
    gl.uniform1i(gl.getUniformLocation(p, 'mark'), src instanceof Tile ? MARK[mark] : 0);
    gl.uniform1i(gl.getUniformLocation(p, 'smoothEdge'), +(mode !== 'normal'));
    gl.uniform1i(gl.getUniformLocation(p, 'hole'), +!!hole);
    // 切り抜かない時は二番目のテクスチャユニットを参照しない。前の処理が描画先のテクスチャを残していることがある。
    gl.uniform1i(gl.getUniformLocation(p, 'cut'), hole ? 2 : 0);
    if (hole) {
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, hole.tex);
    }
    const masked = this.clips.length > 0;
    gl.uniform1i(gl.getUniformLocation(p, 'mask'), +masked);
    gl.uniform1i(gl.getUniformLocation(p, 'masked'), +masked);
    if (masked) {
      const shift = this.lean * (this.base - y);
      const ox = Math.floor((x + shift + Math.min(0, -this.lean * h)) * k), oy = Math.floor(y * k);
      const W = Math.ceil((x + shift + Math.max(0, -this.lean * h) + w) * k) - ox, H = Math.ceil((y + h) * k) - oy;
      this.maskData.begin(W, H);
      const m = { a: k, b: 0, c: 0, d: k, e: 0, f: 0 };
      for (const path of this.clips) this.maskData.clip(path, m, ox, oy);
      // 切り口の内側でも、風で傾けた元画像の四角の外は塗らない。
      const box = new MaskPath();
      box.rect(x, y, w, h);
      this.maskData.clip(box, { ...m, c: -this.lean * k, e: this.lean * this.base * k }, ox, oy);
      gl.activeTexture(gl.TEXTURE1);
      this.maskData.upload(gl, this.mask);
      gl.uniform2f(gl.getUniformLocation(p, 'maskOrigin'), ox, oy);
    }
    gl.activeTexture(gl.TEXTURE0);
    const part = gl.getUniformLocation(p, 'part');
    if ('fb' in src) {
      gl.bindTexture(gl.TEXTURE_2D, src.tex);
      gl.uniform4f(part, 0, 0, w, h);
    } else {
      gl.bindTexture(gl.TEXTURE_2D, src.normal.tex!);
      if (src instanceof Tile) gl.uniform4f(part, src.sx, src.sy, src.width, src.height);
      else gl.uniform4f(part, src.sx, src.sy, src.sw, src.sh);
    }
    const filter = mode === 'normal' ? gl.NEAREST : gl.LINEAR;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
}
