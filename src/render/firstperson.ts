// 一人称の絵（雰囲気を見るための開発用の道具。ゲームの画面では使わない）。
// 描画の側が描く物を集める時に、焼いた絵の代わりに元の立体（ボクセル）と置き場所を拾い（Renderer.captureScene）、
// それを WebGL で小さな箱の集まりとして、主人公の目の高さから描く。地面は地面の塊の絵（ground.ts）をそのまま床に貼る。
// 素材の細かな模様・光のにじみ・影・天候・煙などは描かない。積み重ねの絵と色合いが違うのはそのため。
import type { Game } from '../game/game';
import { VoxelModel } from './voxel';
import type { Model } from '../art/stack/kit';
import type { Renderer } from './renderer';
import { CHUNK } from './ground';
import { darkness, seasonOf } from '../game/time';
import { lightSources, nextLightFrame } from '../game/light';

/** 拾った物ひとつ。rot はワールドでの向き（モデルの座標をこれだけ回してワールドへ）。 */
export interface FpItem {
  kind: 'model' | 'figure';
  m: VoxelModel | Model;
  x: number;
  y: number;
  z: number;
  rot: number;
  /** 1 ボクセルの大きさにかける倍率。 */
  scale: number;
  /** 建設の進み具合（0..1。下からこの割合の高さまで描く）。 */
  cut: number;
}

export interface FpOptions {
  /** 目の位置（省略時は主人公の頭の高さ）。 */
  x?: number;
  y?: number;
  z?: number;
  /** 向き（ワールドの角度。省略時は主人公の向き）と、上下の傾き（ラジアン。+ で上）。 */
  yaw?: number;
  pitch?: number;
  /** 横の視野角（度）。 */
  fov?: number;
  /** 描く距離（単位）。 */
  far?: number;
  width?: number;
  height?: number;
  /** 目のすぐそば（この距離より近く）の小さな物（人物・小物）は描かない。目が物の中に入った絵にならないように。 */
  clear?: number;
  /** 目からこの点（相手）までの帯（左右 w）にある小さな物（人物・小物）は描かない。群れの中で、相手の手前を他の物が塞がないように。 */
  corridor?: { x: number; y: number; w: number; keep?: (it: FpItem) => boolean };
  /** 思い出の一枚に仕上げる（夜を深く暗くし、窓・炎の灯りを暖かく置き、周りを暗く・色を褪せさせる）。 */
  memory?: boolean;
}

/** 物の大きさ（地面の上での半径と高さ。単位）。 */
export function itemSize(it: FpItem): { r: number; h: number } {
  if (it.m instanceof VoxelModel) return { r: (Math.max(it.m.w, it.m.d) * it.scale) / 2, h: it.m.h * it.scale * it.cut };
  const m = it.m as Model;
  return { r: (m.w / m.r) * it.scale * 0.25, h: (m.h / m.r) * it.scale };
}

/** view の範囲の物を拾う（主人公自身は入らない）。 */
export function sceneItems(g: Game, r: Renderer, x: number, y: number, far = 900): FpItem[] {
  return r.captureScene(g, { x0: x - far, y0: y - far, x1: x + far, y1: y + far }, { prompt: null, tracked: null, placing: null, time: performance.now() / 1000 })
    .filter((it) => Math.hypot(it.x - x, it.y - y) < far + 60);
}

/** (x, y) が、背の高い物（目の高さの半分より高い）の足もとの中か。建物は向きのついた四角、人物は丸で見る。 */
export function blockedAt(items: FpItem[], x: number, y: number, skip?: (it: FpItem) => boolean, pad = 0, minH = 14): boolean {
  for (const it of items) {
    if (skip?.(it)) continue;
    const { r, h } = itemSize(it);
    if (h < minH) continue; // 既定では、倒れた亡骸・小物・柵より低い物は遮らない
    const dx = x - it.x, dy = y - it.y;
    if (dx * dx + dy * dy > (r * 1.5 + pad) ** 2) continue;
    if (it.m instanceof VoxelModel) {
      // モデルの座標へ戻して、足もとの四角（w × d ボクセル）の中かを見る。
      const c = Math.cos(-it.rot), s = Math.sin(-it.rot);
      const lx = dx * c - dy * s, ly = dx * s + dy * c;
      if (Math.abs(lx) <= (it.m.w * it.scale) / 2 + pad && Math.abs(ly) <= (it.m.d * it.scale) / 2 + pad) return true;
    } else if (dx * dx + dy * dy <= (r + pad) ** 2) return true;
  }
  return false;
}

/**
 * (x, y) から yaw の向きに、どこまで見通せるか（単位。max まで）。目の高さの半分より背の高い物だけを遮る物として数え、
 * 視野の真ん中あたり（左右 width 単位の帯）を 3 本の線で 3 単位ずつ確かめる。
 */
export function openness(items: FpItem[], x: number, y: number, yaw: number, max = 200, width = 10, skip?: (it: FpItem) => boolean, minH = 14, ray?: { from: number; to: number }): number {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const near = items.filter((it) => Math.hypot(it.x - x, it.y - y) < max + itemSize(it).r * 1.5 + width);
  for (let t = 2; t < max; t += 3) {
    // ray を渡すと、目から相手へ下りて（上って）いく線の高さより低い物は遮らない（高い所から見下ろす時）。
    const h = ray ? Math.max(minH, ray.from + ((ray.to - ray.from) * t) / max) : minH;
    for (const w of [-width, 0, width])
      if (blockedAt(near, x + c * t - s * w, y + s * t + c * w, skip, 0, h)) return t;
  }
  return max;
}

const MAX_LIGHTS = 24;

/** 一人称の絵を描いた canvas を返す。 */
export function renderFirstPerson(g: Game, r: Renderer, opt: FpOptions = {}): HTMLCanvasElement {
  const k = g.body;
  const W = opt.width ?? 1600, H = opt.height ?? 900;
  const ex = opt.x ?? k.x, ey = opt.y ?? k.y, ez = opt.z ?? 24;
  const yaw = opt.yaw ?? k.facing, pitch = opt.pitch ?? -0.04;
  const far = opt.far ?? 900;
  const fovX = ((opt.fov ?? 80) * Math.PI) / 180;

  const clear = opt.clear ?? 0;
  const cor = opt.corridor;
  const inCorridor = (it: FpItem): boolean => {
    if (!cor || itemSize(it).r > 14 || cor.keep?.(it)) return false;
    const dx = cor.x - ex, dy = cor.y - ey, L = Math.hypot(dx, dy) || 1;
    const px = it.x - ex, py = it.y - ey, t = (px * dx + py * dy) / L, lat = Math.abs(px * dy - py * dx) / L;
    return t > 0 && t < L - 6 && lat < cor.w;
  };
  const items = sceneItems(g, r, ex, ey, far).filter((it) => (!clear || Math.hypot(it.x - ex, it.y - ey) >= clear || itemSize(it).r > 14) && !inCorridor(it));

  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const gl = cv.getContext('webgl2', { antialias: true, preserveDrawingBuffer: true });
  if (!gl) throw new Error('WebGL2 が使えない');

  // 空と霧の色：昼の灰がかった空から、夜の青黒へ。
  const dk = darkness(g.cal, g.clock);
  const winter = seasonOf(g.cal, g.clock.day) === 3;
  const mixc = (a: number[], b: number[], t: number) => a.map((v, i) => v + (b[i] - v) * t);
  const mem = !!opt.memory;
  const sky = mixc(winter ? [0.74, 0.76, 0.8] : [0.62, 0.66, 0.68], mem ? [0.015, 0.018, 0.03] : [0.04, 0.05, 0.08], dk);
  const sun = 1 - dk * (mem ? 0.95 : 0.88);

  // ---- 箱（ボクセル）の描き方 ----
  const vs = `#version 300 es
  layout(location=0) in vec3 aPos;      // 箱の角（-0.5..0.5）
  layout(location=1) in vec3 aNrm;
  layout(location=2) in vec3 aInst;     // モデルの中のボクセルの中心（ボクセル単位、中心合わせ済み）
  layout(location=3) in vec3 aCol;
  uniform mat4 uVP;
  uniform vec3 uOff;   // 置き場所（ワールド）
  uniform vec2 uRot;   // cos, sin
  uniform float uVox;  // 1 ボクセルの大きさ（単位）
  out vec3 vCol; out vec3 vNrm; out vec3 vW;
  void main() {
    vec3 p = (aInst + aPos) * uVox;
    vec3 w = vec3(p.x * uRot.x - p.y * uRot.y, p.x * uRot.y + p.y * uRot.x, p.z) + uOff;
    vNrm = vec3(aNrm.x * uRot.x - aNrm.y * uRot.y, aNrm.x * uRot.y + aNrm.y * uRot.x, aNrm.z);
    vCol = aCol; vW = w;
    gl_Position = uVP * vec4(w, 1.0);
  }`;
  const fsCommon = `
  uniform vec3 uEye; uniform vec3 uSky; uniform float uSun; uniform float uFar; uniform float uAmb; uniform float uLk; uniform float uCap;
  uniform int uNL; uniform vec4 uL[${MAX_LIGHTS}];
  vec3 shade(vec3 col, vec3 n, vec3 w) {
    vec3 L = normalize(vec3(-0.45, 0.35, 0.82));
    float d = max(dot(n, L), 0.0);
    vec3 c = col * (uSun * (0.42 + 0.68 * d) + uAmb);
    float acc = 0.0;
    for (int i = 0; i < ${MAX_LIGHTS}; i++) {
      if (i >= uNL) break;
      vec3 lp = uL[i].xyz; float rr = uL[i].w;
      vec3 dv = lp - w; float dist = length(dv);
      float a = pow(clamp(1.0 - dist / rr, 0.0, 1.0), 1.5);
      float f = 0.35 + 0.65 * max(dot(n, dv / max(dist, 0.001)), 0.0);
      acc += a * f;
    }
    // 灯りの重なりは上限で止める（火がいくつも近いと、白く飛ばないように）。
    c += col * vec3(1.0, 0.62, 0.32) * min(acc, uCap) * uLk * (1.0 - uSun * 0.7);
    c = c / (1.0 + max(c - 0.75, 0.0) * 1.6); // 明るすぎる所を柔らかく抑える
    float fd = length(w - uEye) / uFar;
    float fog = clamp(1.0 - exp(-fd * fd * 3.2), 0.0, 1.0);
    return mix(c, uSky, fog);
  }`;
  const fs = `#version 300 es
  precision highp float;
  in vec3 vCol; in vec3 vNrm; in vec3 vW;
  ${fsCommon}
  out vec4 o;
  uniform float uEmit;
  void main() { o = vec4(uEmit > 0.5 ? vCol : shade(vCol, normalize(vNrm), vW), 1.0); }`;
  // ---- 地面（塊の絵を貼る）----
  const gvs = `#version 300 es
  layout(location=0) in vec2 aXY;
  uniform mat4 uVP; uniform vec4 uRect; // x0, y0, size, 0
  out vec2 vUV; out vec3 vW;
  void main() {
    vec3 w = vec3(uRect.xy + aXY * uRect.z, 0.0);
    vUV = aXY; vW = w;
    gl_Position = uVP * vec4(w, 1.0);
  }`;
  const gfs = `#version 300 es
  precision highp float;
  in vec2 vUV; in vec3 vW;
  uniform sampler2D uTex;
  ${fsCommon}
  out vec4 o;
  void main() { o = vec4(shade(texture(uTex, vUV).rgb, vec3(0.0, 0.0, 1.0), vW), 1.0); }`;

  const prog = link(gl, vs, fs), gprog = link(gl, gvs, gfs);

  // 視点の行列（ワールドは x 東・y 南・z 上）。
  const cp = Math.cos(pitch);
  const fwd = [Math.cos(yaw) * cp, Math.sin(yaw) * cp, Math.sin(pitch)];
  const vp = mul(perspective(2 * Math.atan(Math.tan(fovX / 2) * (H / W)), W / H, 1, far * 1.6), lookAt([ex, ey, ez], [ex + fwd[0], ey + fwd[1], ez + fwd[2]], [0, 0, 1]));

  nextLightFrame(g); // 灯りの並びはコマごとに覚えているので、いまの主人公の灯りで数え直す
  const all: { x: number; y: number; z: number; r: number; fire: boolean }[] = lightSources(g).map((l) => ({ x: l.x, y: l.y, z: l.z ?? 10, r: l.r, fire: !!l.fire }));
  // 思い出の一枚では、建物の模型にある灯り（窓・戸口・炉）も、暖かい光として置く。
  if (mem) for (const it of items) {
    if (!(it.m instanceof VoxelModel) || !it.m.lights.length || it.cut < 1) continue;
    const c = Math.cos(it.rot), sn = Math.sin(it.rot), m = it.m;
    for (const lt of m.lights) {
      const ox = (lt.x + 0.5 - m.w / 2) * it.scale, oy = (lt.y + 0.5 - m.d / 2) * it.scale;
      all.push({ x: it.x + c * ox - sn * oy, y: it.y + sn * ox + c * oy, z: lt.z * it.scale, r: Math.max(30, Math.min(70, lt.radius * it.scale)), fire: false });
    }
  }
  const lights = all
    .filter((l) => !mem || Math.hypot(l.x - ex, l.y - ey, l.z - ez) > 14) // 目の前の火で絵が焼けないように
    .sort((a, b) => Math.hypot(a.x - ex, a.y - ey) - Math.hypot(b.x - ex, b.y - ey))
    .slice(0, MAX_LIGHTS);
  const lightArr = new Float32Array(MAX_LIGHTS * 4);
  lights.forEach((l, i) => lightArr.set([l.x, l.y, l.z, l.r], i * 4));

  const common = (p: WebGLProgram) => {
    gl.useProgram(p);
    gl.uniformMatrix4fv(gl.getUniformLocation(p, 'uVP'), false, new Float32Array(vp));
    gl.uniform3f(gl.getUniformLocation(p, 'uEye'), ex, ey, ez);
    gl.uniform3f(gl.getUniformLocation(p, 'uSky'), sky[0], sky[1], sky[2]);
    gl.uniform1f(gl.getUniformLocation(p, 'uSun'), sun);
    gl.uniform1f(gl.getUniformLocation(p, 'uFar'), far);
    gl.uniform1i(gl.getUniformLocation(p, 'uNL'), dk > 0.05 ? lights.length : 0);
    gl.uniform1f(gl.getUniformLocation(p, 'uAmb'), mem ? 0.015 + 0.045 * sun : 0.06);
    gl.uniform1f(gl.getUniformLocation(p, 'uLk'), mem ? 1.5 : 1.8);
    gl.uniform1f(gl.getUniformLocation(p, 'uEmit'), 0);
    gl.uniform1f(gl.getUniformLocation(p, 'uCap'), mem ? 0.75 : 8);
    gl.uniform4fv(gl.getUniformLocation(p, 'uL'), lightArr);
  };

  gl.viewport(0, 0, W, H);
  gl.clearColor(sky[0], sky[1], sky[2], 1);
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  gl.enable(gl.DEPTH_TEST);

  // 地面。
  if (r.ground) {
    common(gprog);
    const quad = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const uRect = gl.getUniformLocation(gprog, 'uRect');
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const g0 = r.ground;
    const cx0 = Math.max(0, Math.floor((ex - far) / CHUNK)), cx1 = Math.min(g0.cols - 1, Math.floor((ex + far) / CHUNK));
    const cy0 = Math.max(0, Math.floor((ey - far) / CHUNK)), cy1 = Math.min(g0.rows - 1, Math.floor((ey + far) / CHUNK));
    for (let cy = cy0; cy <= cy1; cy++)
      for (let cx = cx0; cx <= cx1; cx++) {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, g0.chunk(cx, cy));
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.uniform4f(uRect, cx * CHUNK, cy * CHUNK, CHUNK, 0);
        gl.drawArrays(gl.TRIANGLES, 0, 6);
      }
    gl.disableVertexAttribArray(0);
  }

  // 物と人物。
  common(prog);
  const cube = cubeData();
  const cubeBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, cubeBuf);
  gl.bufferData(gl.ARRAY_BUFFER, cube, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12);
  const instBuf = gl.createBuffer();
  gl.enableVertexAttribArray(2);
  gl.enableVertexAttribArray(3);
  gl.vertexAttribDivisor(2, 1);
  gl.vertexAttribDivisor(3, 1);
  const uOff = gl.getUniformLocation(prog, 'uOff'), uRot = gl.getUniformLocation(prog, 'uRot'), uVox = gl.getUniformLocation(prog, 'uVox');
  const cache = new Map<object, Map<number, Float32Array>>();
  for (const it of items) {
    const cutKey = Math.round(it.cut * 8);
    let byCut = cache.get(it.m);
    if (!byCut) { byCut = new Map(); cache.set(it.m, byCut); }
    let data = byCut.get(cutKey);
    if (!data) { data = it.m instanceof VoxelModel ? voxelSurface(it.m, it.cut) : figureSurface(it.m as Model); byCut.set(cutKey, data); }
    const n = data.length / 6;
    if (!n) continue;
    const vox = it.m instanceof VoxelModel ? it.scale : it.scale / (it.m as Model).r;
    gl.bindBuffer(gl.ARRAY_BUFFER, instBuf);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STREAM_DRAW);
    gl.vertexAttribPointer(2, 3, gl.FLOAT, false, 24, 0);
    gl.vertexAttribPointer(3, 3, gl.FLOAT, false, 24, 12);
    gl.uniform3f(uOff, it.x, it.y, it.z);
    gl.uniform2f(uRot, Math.cos(it.rot), Math.sin(it.rot));
    gl.uniform1f(uVox, vox);
    gl.drawArraysInstanced(gl.TRIANGLES, 0, 36, n);
  }
  // 炎：火の灯り（篝火・松明・炉）の所に、光る小さな箱を三つ重ねる（夜だけ）。
  if (dk > 0.05) {
    const flame = new Float32Array([0, 0, 0, 1, 0.55, 0.18, 0.35, -0.2, 1, 1, 0.72, 0.3, -0.1, 0.15, 2, 1, 0.9, 0.55]);
    gl.uniform1f(gl.getUniformLocation(prog, 'uEmit'), 1);
    gl.bindBuffer(gl.ARRAY_BUFFER, instBuf);
    gl.bufferData(gl.ARRAY_BUFFER, flame, gl.STATIC_DRAW);
    gl.vertexAttribPointer(2, 3, gl.FLOAT, false, 24, 0);
    gl.vertexAttribPointer(3, 3, gl.FLOAT, false, 24, 12);
    gl.uniform2f(uRot, 1, 0);
    gl.uniform1f(uVox, 2.2);
    for (const l of lights) {
      if (!l.fire || (l.x === k.x && l.y === k.y)) continue;
      gl.uniform3f(uOff, l.x, l.y, l.z - 2);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, 36, 3);
    }
  }
  if (!mem) return cv;
  // 仕上げ：色を少し褪せさせ、周りを暗く落とす（思い出の一枚に見えるように）。
  const out = document.createElement('canvas');
  out.width = W;
  out.height = H;
  const c2 = out.getContext('2d')!;
  c2.filter = 'saturate(0.72) sepia(0.2) contrast(1.06)';
  c2.drawImage(cv, 0, 0);
  c2.filter = 'none';
  const vg = c2.createRadialGradient(W / 2, H * 0.48, Math.min(W, H) * 0.32, W / 2, H * 0.48, Math.hypot(W, H) * 0.58);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(1, 'rgba(8,6,4,0.72)');
  c2.fillStyle = vg;
  c2.fillRect(0, 0, W, H);
  return out;
}

/** 外に面したボクセルだけを、中心の位置（ボクセル単位・底の中心が原点）と色にして並べる。 */
function voxelSurface(m: VoxelModel, cut: number): Float32Array {
  const top = Math.max(1, Math.ceil(m.h * cut));
  const hw = m.w / 2, hd = m.d / 2;
  const at = (x: number, y: number, z: number) => x >= 0 && y >= 0 && z >= 0 && x < m.w && y < m.d && z < top && (m.vox[m.idx(x, y, z)] & 0xffffff) !== 0;
  const out: number[] = [];
  for (let z = 0; z < top; z++)
    for (let y = 0; y < m.d; y++)
      for (let x = 0; x < m.w; x++) {
        const v = m.vox[m.idx(x, y, z)] & 0xffffff;
        if (!v) continue;
        if (at(x - 1, y, z) && at(x + 1, y, z) && at(x, y - 1, z) && at(x, y + 1, z) && at(x, y, z - 1) && at(x, y, z + 1)) continue;
        out.push(x + 0.5 - hw, y + 0.5 - hd, z + 0.5, ((v >> 16) & 255) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255);
      }
  return new Float32Array(out);
}

/** 人物の立体（kit.ts の Model）を同じ形に。色は素材の中の段。 */
function figureSurface(m: Model): Float32Array {
  const at = (x: number, y: number, z: number) => x >= 0 && y >= 0 && z >= 0 && x < m.w && y < m.d && z < m.h && m.mat[m.idx(x, y, z)] !== 0;
  const out: number[] = [];
  for (let z = 0; z < m.h; z++)
    for (let y = 0; y < m.d; y++)
      for (let x = 0; x < m.w; x++) {
        const mt = m.mat[m.idx(x, y, z)];
        if (!mt) continue;
        const def = m.mats[mt];
        if (!def || def.dither) continue;
        if (at(x - 1, y, z) && at(x + 1, y, z) && at(x, y - 1, z) && at(x, y + 1, z) && at(x, y, z - 1) && at(x, y, z + 1)) continue;
        const v = def.flat ?? def.r[1];
        out.push(x + 0.5 - m.c, y + 0.5 - m.c, z + 0.5, ((v >> 16) & 255) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255);
      }
  return new Float32Array(out);
}

/** 箱の 36 頂点（位置と面の向き）。 */
function cubeData(): Float32Array {
  const f: number[] = [];
  const faces: [number[], number[], number[]][] = [
    [[1, 0, 0], [0, 1, 0], [0, 0, 1]], [[-1, 0, 0], [0, 0, 1], [0, 1, 0]],
    [[0, 1, 0], [0, 0, 1], [1, 0, 0]], [[0, -1, 0], [1, 0, 0], [0, 0, 1]],
    [[0, 0, 1], [1, 0, 0], [0, 1, 0]], [[0, 0, -1], [0, 1, 0], [1, 0, 0]],
  ];
  for (const [n, u, v] of faces) {
    const c = (a: number, b: number) => n.map((ni, i) => ni * 0.5 + u[i] * a + v[i] * b);
    for (const [a, b] of [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]]) f.push(...c(a, b), ...n);
  }
  return new Float32Array(f);
}

function link(gl: WebGL2RenderingContext, vs: string, fs: string): WebGLProgram {
  const sh = (t: number, src: string) => {
    const s = gl.createShader(t)!;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? 'shader');
    return s;
  };
  const p = gl.createProgram()!;
  gl.attachShader(p, sh(gl.VERTEX_SHADER, vs));
  gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) ?? 'link');
  return p;
}

// 列優先の 4×4 行列。
function perspective(fovY: number, aspect: number, near: number, far: number): number[] {
  const f = 1 / Math.tan(fovY / 2), nf = 1 / (near - far);
  return [f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) * nf, -1, 0, 0, 2 * far * near * nf, 0];
}
function lookAt(e: number[], c: number[], up: number[]): number[] {
  const norm = (v: number[]) => { const l = Math.hypot(v[0], v[1], v[2]); return v.map((x) => x / l); };
  const cross = (a: number[], b: number[]) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const dot = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const z = norm([e[0] - c[0], e[1] - c[1], e[2] - c[2]]);
  const x = norm(cross(up, z));
  const y = cross(z, x);
  return [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, e), -dot(y, e), -dot(z, e), 1];
}
function mul(a: number[], b: number[]): number[] {
  const o = new Array(16).fill(0);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) for (let k = 0; k < 4; k++) o[j * 4 + i] += a[k * 4 + i] * b[j * 4 + k];
  return o;
}
