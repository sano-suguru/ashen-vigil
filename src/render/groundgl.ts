// 地面の塊を、見た目の高さ（lift.ts）に持ち上げた網に貼って描く（WebGL）。崖の高い側は持ち上がり、壁は等高線の上に立つ。
// 画面に写す決まりはカメラと同じ（平らな地面の行列に、高さの分だけ画面の上へずらす）。奥を向いた崖の壁は、手前の台に
// 隠れて見えない（近さの絵で、カメラに近い面を残す）。焼いた塊の絵（地面・崖の日の影・照り返し・流れ）を同じ網に貼る。
// 描いた絵は、呼んだ側が drawImage で写す。
import { CHUNK } from './chunk';
import { CLIFF_WALL, type CliffWall } from '../world/cliffs';
import type { LiftField } from './lift';
import { SUN_DIR } from './sun';

/** 網の目の間隔（ワールドの単位）。崖の壁（幅 6）を二目以上で受ける。 */
const MESH = 2, MN = CHUNK / MESH + 1;
/** 壁の上と下の折れ目（等高線からの距離）。そこから SNAP より近い網の点を折れ目へ寄せる（立ち具合が SNAP_A より大きい壁だけ）。 */
const WALL_TOP = -CLIFF_WALL / 2, WALL_BOT = CLIFF_WALL / 2, SNAP = MESH * 0.5, SNAP_A = 0.05;
/** 網の頂点一つの数の個数：位置 x, y, 高さ、高さの傾き x, y、壁の近さと立ち具合（CliffWall）。 */
const STRIDE = 7;

const VS = `#version 300 es
in vec3 a_p;
in vec2 a_g;
in vec2 a_wall;
uniform vec3 u_r0;
uniform vec3 u_r1;
uniform float u_zk;
uniform vec2 u_size;
uniform vec2 u_org;
out vec2 v_uv;
out vec3 v_w;
out vec2 v_g;
out vec2 v_wall;
void main() {
  v_w = a_p;
  v_g = a_g;
  v_wall = a_wall;
  float sx = u_r0.x * a_p.x + u_r0.y * a_p.y + u_r0.z;
  float sf = u_r1.x * a_p.x + u_r1.y * a_p.y + u_r1.z;
  float sy = sf - u_zk * a_p.z;
  v_uv = (a_p.xy - u_org) / ${CHUNK.toFixed(1)};
  // 近さ：平らな地面の上で画面の下ほど（カメラに近いほど）手前。持ち上がった所の近さもこれで決まる。
  float depth = clamp(-(sf - u_size.y * 0.5) / (u_size.y * 16.0), -1.0, 1.0);
  gl_Position = vec4(sx / u_size.x * 2.0 - 1.0, 1.0 - sy / u_size.y * 2.0, depth, 1.0);
}`;

// 壁（高さが急に変わる所）は、焼いた地面の絵を引き伸ばすと柵のような縦縞になったので、ここで岩として塗る：
// 縦の筋（壁の上下で変わらない、場所ごとの明るさ）と横の岩の層（高さごと）、日の向きで明るさを変える。
const FS = `#version 300 es
precision highp float;
in vec2 v_uv;
in vec3 v_w;
in vec2 v_g;
in vec2 v_wall;
uniform sampler2D u_tex;
uniform float u_wall;
uniform vec2 u_sun;
out vec4 o;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
void main() {
  vec4 c = texture(u_tex, v_uv);
  // 壁かどうかは、壁の内側からの近さ（等高線からの距離で、網の上で直線に近い）で決め、縁を一画素で切る。
  // 傾きで決めると、縁が網の三角に沿ってのこぎりの歯になる。
  float s = length(v_g);
  float aa = max(fwidth(v_wall.x), 1e-3);
  float wall = u_wall * smoothstep(-aa, aa, v_wall.x) * smoothstep(0.15, 0.45, v_wall.y);
  if (wall > 0.0 && s > 1e-4) {
    vec2 n = -v_g / s;
    // 壁の上下で変わらない場所の値（ドット絵に合わせて 1 単位ごとに区切る）。
    vec2 cell = floor(v_w.xy);
    float col = noise(cell / 2.6);
    float streak = hash(cell);
    float zq = floor(v_w.z / 1.0);
    float layer = noise(vec2(zq / 3.2 + noise(cell / 23.0) * 4.0, 7.0));
    float lit = clamp(dot(n, u_sun) * 0.8 + 0.5, 0.0, 1.0);
    vec3 rock = vec3(132.0, 132.0, 128.0) / 255.0;
    float k = mix(0.58, 0.96, lit) * (col > 0.56 ? 1.12 : col > 0.36 ? 1.0 : 0.82) * (0.92 + streak * 0.12) * (layer < 0.2 ? 0.8 : 1.0);
    vec3 w = mix(c.rgb, rock, 0.75) * k;
    c.rgb = mix(c.rgb, w, wall);
  }
  o = vec4(c.rgb * c.a, c.a);
}`;

/** 塊の絵（焼いた canvas）と、その網。 */
export interface GlChunk {
  cx: number;
  cy: number;
  /** 塊を焼き直すたびに変わる番号（絵と網を作り直す）。 */
  gen: number;
  img: HTMLCanvasElement | null;
}

type Tex = { tex: WebGLTexture; gen: number; src: HTMLCanvasElement };
type Mesh = { buf: WebGLBuffer; idx: WebGLBuffer; gen: number };

export class GroundGL {
  readonly canvas: HTMLCanvasElement;
  private readonly gl: WebGL2RenderingContext;
  private readonly prog: WebGLProgram;
  private readonly nIdx = (MN - 1) * (MN - 1) * 6;
  /** 網を作る時の下書き（塊ごとに作り直すので使い回す）。 */
  private readonly vtx = new Float32Array(MN * MN * STRIDE);
  private readonly ix = new Uint32Array((MN - 1) * (MN - 1) * 6);
  private readonly loc: Record<string, WebGLUniformLocation | null> = {};
  private readonly aP: number;
  private readonly aG: number;
  private readonly aW: number;
  private readonly meshes = new Map<number, Mesh>();
  private readonly texes = new Map<string, Tex>();
  private used = new Set<string>();
  private usedMesh = new Set<number>();

  static create(lift: LiftField): GroundGL | null {
    try {
      const cv = document.createElement('canvas');
      const gl = cv.getContext('webgl2', { antialias: false, alpha: true, depth: true, stencil: false, premultipliedAlpha: true, preserveDrawingBuffer: false });
      if (!gl) return null;
      return new GroundGL(cv, gl, lift);
    } catch {
      return null;
    }
  }

  private constructor(cv: HTMLCanvasElement, gl: WebGL2RenderingContext, private readonly lift: LiftField) {
    this.canvas = cv;
    this.gl = gl;
    const sh = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? 'shader');
      return s;
    };
    const p = gl.createProgram()!;
    gl.attachShader(p, sh(gl.VERTEX_SHADER, VS));
    gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FS));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) ?? 'program');
    this.prog = p;
    for (const k of ['u_r0', 'u_r1', 'u_zk', 'u_size', 'u_org', 'u_tex', 'u_wall', 'u_sun']) this.loc[k] = gl.getUniformLocation(p, k);
    this.aP = gl.getAttribLocation(p, 'a_p');
    this.aG = gl.getAttribLocation(p, 'a_g');
    this.aW = gl.getAttribLocation(p, 'a_wall');
  }

  /**
   * 塊の絵（layer ごとに chunks[i].img）を、網に貼って w×h の大きさで描く。m はワールド→描く先の画素の行列、zk は高さ 1 を何画素に写すか。
   * 描いた絵は canvas の左上 w×h にある。
   */
  render(layer: string, chunks: readonly GlChunk[], m: readonly number[], zk: number, w: number, h: number): void {
    const gl = this.gl, cv = this.canvas;
    w = Math.max(1, Math.round(w)); h = Math.max(1, Math.round(h));
    if (cv.width < w || cv.height < h) { cv.width = Math.max(cv.width, w); cv.height = Math.max(cv.height, h); }
    gl.viewport(0, cv.height - h, w, h);
    gl.disable(gl.SCISSOR_TEST);
    gl.clearColor(0, 0, 0, 0);
    gl.clearDepth(1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.disable(gl.BLEND);
    gl.useProgram(this.prog);
    gl.uniform3f(this.loc.u_r0, m[0], m[2], m[4]);
    gl.uniform3f(this.loc.u_r1, m[1], m[3], m[5]);
    gl.uniform1f(this.loc.u_zk, zk);
    gl.uniform2f(this.loc.u_size, w, h);
    gl.uniform1i(this.loc.u_tex, 0);
    gl.activeTexture(gl.TEXTURE0);
    gl.enableVertexAttribArray(this.aP);
    gl.enableVertexAttribArray(this.aG);
    gl.enableVertexAttribArray(this.aW);
    gl.uniform1f(this.loc.u_wall, layer === 'c' ? 1 : 0);
    gl.uniform2f(this.loc.u_sun, SUN_DIR[0], SUN_DIR[1]);
    for (const c of chunks) {
      if (!c.img) continue;
      const key = c.cx + c.cy * 4096;
      const mm = this.mesh(key, c);
      gl.bindBuffer(gl.ARRAY_BUFFER, mm.buf);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, mm.idx);
      gl.vertexAttribPointer(this.aP, 3, gl.FLOAT, false, STRIDE * 4, 0);
      gl.vertexAttribPointer(this.aG, 2, gl.FLOAT, false, STRIDE * 4, 12);
      gl.vertexAttribPointer(this.aW, 2, gl.FLOAT, false, STRIDE * 4, 20);
      gl.bindTexture(gl.TEXTURE_2D, this.texture(`${layer}:${key}`, c.gen, c.img));
      gl.uniform2f(this.loc.u_org, c.cx * CHUNK, c.cy * CHUNK);
      gl.drawElements(gl.TRIANGLES, this.nIdx, gl.UNSIGNED_INT, 0);
    }
  }

  /** このフレームに使わなかった塊の絵と網を捨てる（呼ぶ側が一フレームに一度）。 */
  sweep(): void {
    const gl = this.gl;
    for (const [k, t] of this.texes) if (!this.used.has(k)) { gl.deleteTexture(t.tex); this.texes.delete(k); }
    for (const [k, mm] of this.meshes) if (!this.usedMesh.has(k)) { gl.deleteBuffer(mm.buf); gl.deleteBuffer(mm.idx); this.meshes.delete(k); }
    this.used.clear();
    this.usedMesh.clear();
  }

  private mesh(key: number, c: GlChunk): Mesh {
    this.usedMesh.add(key);
    let mm = this.meshes.get(key);
    if (mm && mm.gen === c.gen) return mm;
    const gl = this.gl;
    const v = this.vtx, w: CliffWall = { d: 0, a: 0, v: 0, nx: 0, ny: 0 };
    const x0 = c.cx * CHUNK, y0 = c.cy * CHUNK, lift = this.lift;
    let n = 0;
    for (let j = 0; j < MN; j++)
      for (let i = 0; i < MN; i++) {
        let x = x0 + i * MESH, y = y0 + j * MESH, z = lift.atGrid(x, y);
        // 高さの傾き（壁の向き）。
        const gx = (lift.atGrid(x + MESH, y) - lift.atGrid(x - MESH, y)) / (MESH * 2);
        const gy = (lift.atGrid(x, y + MESH) - lift.atGrid(x, y - MESH)) / (MESH * 2);
        lift.wallGrid(x, y, w);
        // 壁の上と下の折れ目の近くの点は、折れ目の上へ寄せる。網の三角が折れ目をまたぐと、壁の縁がのこぎりの歯になる。
        // 寄せるのは等高線に直角に、目の間隔の半分より短く：並びは入れ替わらず、三角は裏返らない。
        if (i > 0 && j > 0 && i < MN - 1 && j < MN - 1 && w.a > SNAP_A) {
          const crease = Math.abs(w.v - WALL_TOP) < SNAP ? WALL_TOP : Math.abs(w.v - WALL_BOT) < SNAP ? WALL_BOT : NaN;
          if (crease === crease) {
            x += w.nx * (w.v - crease); y += w.ny * (w.v - crease);
            z = lift.exact(x, y, w);
          }
        }
        v[n++] = x; v[n++] = y; v[n++] = z; v[n++] = gx; v[n++] = gy; v[n++] = w.d; v[n++] = w.a;
      }
    // 目ごとの二つの三角は、高さの差の小さい方の対角線で分ける（壁では等高線に沿う向き）。
    // 等高線を横切る対角線で分けると、三角が壁の折れ目をまたいで、縁が歯のようにぎざぎざになる。
    const ix = this.ix;
    let m = 0;
    for (let j = 0; j < MN - 1; j++)
      for (let i = 0; i < MN - 1; i++) {
        const a = i + j * MN, b = a + 1, c2 = a + MN, d = c2 + 1;
        if (Math.abs(v[a * STRIDE + 2] - v[d * STRIDE + 2]) < Math.abs(v[b * STRIDE + 2] - v[c2 * STRIDE + 2])) {
          ix[m++] = a; ix[m++] = b; ix[m++] = d;
          ix[m++] = a; ix[m++] = d; ix[m++] = c2;
        } else {
          ix[m++] = a; ix[m++] = b; ix[m++] = c2;
          ix[m++] = b; ix[m++] = d; ix[m++] = c2;
        }
      }
    if (!mm) this.meshes.set(key, (mm = { buf: gl.createBuffer()!, idx: gl.createBuffer()!, gen: c.gen }));
    mm.gen = c.gen;
    gl.bindBuffer(gl.ARRAY_BUFFER, mm.buf);
    gl.bufferData(gl.ARRAY_BUFFER, v, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, mm.idx);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, ix, gl.STATIC_DRAW);
    return mm;
  }

  private texture(key: string, gen: number, img: HTMLCanvasElement): WebGLTexture {
    this.used.add(key);
    const gl = this.gl;
    let t = this.texes.get(key);
    if (t && t.gen === gen && t.src === img) return t.tex;
    if (!t) {
      const tex = gl.createTexture()!;
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      this.texes.set(key, (t = { tex, gen, src: img }));
    }
    t.gen = gen; t.src = img;
    gl.bindTexture(gl.TEXTURE_2D, t.tex);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    return t.tex;
  }
}
