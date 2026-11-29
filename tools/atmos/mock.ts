// 雰囲気（光と空気感）の見本。ゲーム本体には入れず、開発サーバーで動いているゲームに外から差し込む。
//   const m = await import('/tools/atmos/mock.ts'); m.install('a' | 'b' | 'off');
// 'off' = いまの描画、'a' = Canvas 2D だけで足す案、'b' = WebGL の後処理を足す案。
// 本番の実装ではなく、案を比べるための試作。
import { lightSources, type LightSource } from '/src/game/light.ts';
import { darkness } from '/src/game/time.ts';

type Mode = 'off' | 'a' | 'b';
type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

interface Mote { x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; max: number; kind: 'ember' | 'ash' | 'dust' }

const av = (window as Any).__av;
const R = av.renderer;
const origRender = R.render.bind(R);
const origDark = R.drawDarkness.bind(R);
const origVig = R.drawVignette.bind(R);

let mode: Mode = 'off';
/** 1 フレームの後処理にかかった時間（ミリ秒）の移動平均。 */
export const stats = { postMs: 0, frames: 0 };

// ---- 共通：灯りの地図・光る物・漂う粒 ----

const lightCv = document.createElement('canvas');
const lctx = lightCv.getContext('2d')!;
const glowCv = document.createElement('canvas');
const gctx = glowCv.getContext('2d')!;
const emisCv = document.createElement('canvas');
const ectx = emisCv.getContext('2d')!;
let motes: Mote[] = [];
let dk = 0;
let focusY = 0.5;
let lastT = 0;

function mix(a: number[], b: number[], t: number): number[] {
  return a.map((v, i) => v + (b[i] - v) * t);
}
function ambient(d: number): number[] {
  const day = [1, 0.99, 0.95], dusk = [0.92, 0.62, 0.46], night = [0.10, 0.12, 0.22];
  return d < 0.45 ? mix(day, dusk, d / 0.45) : mix(dusk, night, Math.min(1, (d - 0.45) / 0.55));
}
const rgb = (c: number[], k = 1, a = 1) => `rgba(${Math.round(Math.min(1, c[0] * k) * 255)},${Math.round(Math.min(1, c[1] * k) * 255)},${Math.round(Math.min(1, c[2] * k) * 255)},${a})`;

/** 灯りの地図を作る。scale=1 は 0..1（掛け算用）、scale=0.5 は 0..2 を半分にして入れる（WebGL 用）。 */
function buildLightMap(g: Any, time: number, scale: number): void {
  const cam = R.cam, W = lightCv.width, sc = W / R.canvas.width;
  lctx.globalCompositeOperation = 'source-over';
  lctx.fillStyle = rgb(ambient(dk), scale);
  lctx.fillRect(0, 0, W, lightCv.height);
  gctx.clearRect(0, 0, glowCv.width, glowCv.height);
  if (dk <= 0.02) return;
  lctx.globalCompositeOperation = 'lighter';
  gctx.globalCompositeOperation = 'lighter';
  lightSources(g).forEach((l: LightSource, i: number) => {
    const s = cam.toScreen(l.x, l.y, 0);
    const fl = 1 + Math.sin(time * 11 + i * 2.1) * 0.06 * l.flicker + Math.sin(time * 23 + i) * 0.03 * l.flicker;
    const r = l.r * cam.zoom * fl * sc * 1.15;
    const col = mix([0.55, 0.62, 0.82], [1.0, 0.64, 0.32], l.warm);
    const k = dk * (scale < 1 ? 1.25 : 1.0) * scale;
    for (const [c, kk] of [[lctx, k], [gctx, dk * l.warm * 0.5]] as const) {
    c.save();
    c.translate(s.x * sc, s.y * sc - l.z * cam.zoom * sc * 0.3);
    c.scale(1, 0.62);
    const grd = c.createRadialGradient(0, 0, 0, 0, 0, r);
    grd.addColorStop(0, rgb(col, kk));
    grd.addColorStop(0.35, rgb(col, kk * 0.62));
    grd.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = grd;
    c.beginPath();
    c.arc(0, 0, r, 0, Math.PI * 2);
    c.fill();
    c.restore();
    }
  });
}

function isFire(l: LightSource): boolean {
  return l.flicker >= 0.8 && l.warm >= 0.9;
}

/** 火の粉・灰・塵を動かして描く。灰と塵は場面に、火の粉は光る物の層に。 */
function stepMotes(g: Any, time: number, dt: number, ctx: CanvasRenderingContext2D): void {
  const cam = R.cam;
  const view = cam.viewRect(0);
  const lights = lightSources(g);
  // 火の粉。
  if (dk > 0.05) for (const l of lights) {
    if (!isFire(l)) continue;
    if (Math.random() < dt * 9) motes.push({ x: l.x + (Math.random() - 0.5) * 4, y: l.y + (Math.random() - 0.5) * 4, z: l.z + 6, vx: (Math.random() - 0.5) * 6, vy: (Math.random() - 0.5) * 6, vz: 14 + Math.random() * 18, life: 0, max: 1.2 + Math.random() * 1.6, kind: 'ember' });
  }
  // 灰（いつも少し降る）と、昼の塵。
  const area = (view.x1 - view.x0) * (view.y1 - view.y0);
  const ashWant = area / 900, dustWant = dk < 0.3 ? area / 2600 : 0;
  let ash = 0, dust = 0;
  for (const m of motes) { if (m.kind === 'ash') ash++; else if (m.kind === 'dust') dust++; }
  for (; ash < ashWant; ash++) motes.push({ x: view.x0 + Math.random() * (view.x1 - view.x0), y: view.y0 + Math.random() * (view.y1 - view.y0), z: 40 + Math.random() * 120, vx: 4 + Math.random() * 4, vy: 2, vz: -(5 + Math.random() * 6), life: Math.random() * 4, max: 14 + Math.random() * 10, kind: 'ash' });
  for (; dust < dustWant; dust++) motes.push({ x: view.x0 + Math.random() * (view.x1 - view.x0), y: view.y0 + Math.random() * (view.y1 - view.y0), z: 6 + Math.random() * 30, vx: (Math.random() - 0.5) * 3, vy: (Math.random() - 0.5) * 3, vz: (Math.random() - 0.5) * 2, life: Math.random() * 5, max: 6 + Math.random() * 6, kind: 'dust' });
  const z = cam.zoom, esc = emisCv.width / R.canvas.width;
  motes = motes.filter((m) => {
    m.life += dt;
    m.x += m.vx * dt + (m.kind === 'ember' ? Math.sin(time * 3 + m.max * 9) * 6 * dt : Math.sin(time * 0.7 + m.max) * 3 * dt);
    m.y += m.vy * dt;
    m.z += m.vz * dt;
    if (m.life > m.max || m.z < 0) return false;
    if (m.x < view.x0 - 40 || m.x > view.x1 + 40 || m.y < view.y0 - 40 || m.y > view.y1 + 40) return false;
    const s = cam.toScreen(m.x, m.y, m.z);
    const fade = Math.min(1, m.life / 0.6, (m.max - m.life) / 1.2);
    if (m.kind === 'ember') {
      const a = fade * (0.6 + 0.4 * Math.sin(time * 20 + m.max * 30));
      ectx.fillStyle = `rgba(255,${150 + Math.round(70 * (1 - m.life / m.max))},70,${a})`;
      ectx.fillRect(s.x * esc - z * esc * 0.5, s.y * esc - z * esc * 0.5, z * esc, z * esc);
    } else if (m.kind === 'ash') {
      ctx.fillStyle = `rgba(196,190,182,${0.55 * fade})`;
      ctx.fillRect(s.x, s.y, z * 0.8, z * 0.8);
    } else {
      ctx.fillStyle = `rgba(240,226,180,${0.35 * fade * (0.5 + 0.5 * Math.sin(time * 2 + m.max * 7))})`;
      ctx.fillRect(s.x, s.y, z * 0.6, z * 0.6);
    }
    return true;
  });
}

/** 火の芯を光る物の層に描く（にじみの元）。 */
function drawFireCores(g: Any, time: number): void {
  if (dk <= 0.05) return;
  const cam = R.cam, sc = emisCv.width / R.canvas.width;
  ectx.globalCompositeOperation = 'lighter';
  lightSources(g).forEach((l: LightSource, i: number) => {
    if (!isFire(l)) return;
    const s = cam.toScreen(l.x, l.y, l.z + 4);
    const r = cam.zoom * sc * (7 + Math.sin(time * 13 + i) * 1.2);
    const grd = ectx.createRadialGradient(s.x * sc, s.y * sc, 0, s.x * sc, s.y * sc, r);
    grd.addColorStop(0, `rgba(255,200,120,${0.8 * dk})`);
    grd.addColorStop(1, 'rgba(0,0,0,0)');
    ectx.fillStyle = grd;
    ectx.fillRect(s.x * sc - r, s.y * sc - r, r * 2, r * 2);
  });
  ectx.globalCompositeOperation = 'source-over';
}

/** 描画の途中（闇を描く所）で呼ばれる。カメラの状態がそのまま使える。 */
function duringRender(g: Any, time: number): void {
  const dt = Math.min(0.05, Math.max(0, time - lastT));
  lastT = time;
  dk = darkness(g.clock);
  if (g.weather === 'storm') dk = Math.min(1, dk + 0.08);
  const W = Math.ceil(R.canvas.width / 2), H = Math.ceil(R.canvas.height / 2);
  for (const c of [lightCv, glowCv, emisCv]) if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
  ectx.clearRect(0, 0, W, H);
  stepMotes(g, time, dt, R.ctx);
  drawFireCores(g, time);
  buildLightMap(g, time, mode === 'b' ? 0.5 : 1);
  const k = R.cam.toScreen(g.knight.x, g.knight.y, 10);
  focusY = k.y / R.canvas.height;
}

// ---- 案A：Canvas 2D だけ ----

const smallCv = document.createElement('canvas');
const sctx = smallCv.getContext('2d')!;
const blurCv = document.createElement('canvas');
const bctx = blurCv.getContext('2d')!;
const fogCv = document.createElement('canvas');
const fctx = fogCv.getContext('2d')!;
let noise: HTMLCanvasElement | null = null;

function noiseTile(): HTMLCanvasElement {
  const N = 128, c = document.createElement('canvas');
  c.width = c.height = N;
  const x = c.getContext('2d')!, img = x.createImageData(N, N);
  const grid = (s: number) => { const a: number[] = []; for (let i = 0; i < s * s; i++) a.push(Math.random()); return a; };
  const octs = [4, 8, 16].map((s) => ({ s, g: grid(s) }));
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    let v = 0, w = 0, amp = 1;
    for (const o of octs) {
      const fx = (i / N) * o.s, fy = (j / N) * o.s, x0 = Math.floor(fx), y0 = Math.floor(fy);
      const tx = fx - x0, ty = fy - y0, sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
      const at = (a: number, b: number) => o.g[((b % o.s) * o.s) + (a % o.s)];
      const top = at(x0, y0) + (at(x0 + 1, y0) - at(x0, y0)) * sx, bot = at(x0, y0 + 1) + (at(x0 + 1, y0 + 1) - at(x0, y0 + 1)) * sx;
      v += (top + (bot - top) * sy) * amp; w += amp; amp *= 0.5;
    }
    v /= w;
    const p = (j * N + i) * 4;
    img.data[p] = img.data[p + 1] = img.data[p + 2] = 255;
    img.data[p + 3] = Math.max(0, Math.min(255, (v - 0.35) * 2.2 * 255));
  }
  x.putImageData(img, 0, 0);
  return c;
}

function postA(time: number): void {
  const ctx: CanvasRenderingContext2D = R.ctx, W = R.canvas.width, H = R.canvas.height;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.imageSmoothingEnabled = true;
  // 灯り（掛け算）と、火のそばの照り返し（足し算）。
  ctx.globalCompositeOperation = 'multiply';
  ctx.drawImage(lightCv, 0, 0, W, H);
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = 0.3;
  ctx.drawImage(glowCv, 0, 0, W, H);
  ctx.globalAlpha = 1;
  ctx.drawImage(emisCv, 0, 0, W, H);
  // にじみ：光る物と灯りを縮めて引き伸ばし、足す。
  const sw = Math.ceil(W / 16), sh = Math.ceil(H / 16);
  if (smallCv.width !== sw) { smallCv.width = sw; smallCv.height = sh; }
  sctx.globalCompositeOperation = 'source-over';
  sctx.clearRect(0, 0, sw, sh);
  sctx.drawImage(emisCv, 0, 0, sw, sh);
  sctx.globalCompositeOperation = 'lighter';
  sctx.globalAlpha = 0.25;
  sctx.drawImage(glowCv, 0, 0, sw, sh);
  sctx.globalAlpha = 1;
  ctx.globalAlpha = 0.8;
  ctx.drawImage(smallCv, 0, 0, W, H);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  // 被写界深度：画面を縮めてぼかした絵を、上下ほど濃く重ねる。
  const bw = Math.ceil(W / 6), bh = Math.ceil(H / 6);
  if (blurCv.width !== bw) { blurCv.width = bw; blurCv.height = bh; }
  bctx.globalCompositeOperation = 'source-over';
  bctx.imageSmoothingEnabled = true;
  bctx.drawImage(R.canvas, 0, 0, bw, bh);
  bctx.globalCompositeOperation = 'destination-in';
  const grd = bctx.createLinearGradient(0, 0, 0, bh);
  const f = Math.max(0.2, Math.min(0.8, focusY));
  grd.addColorStop(0, 'rgba(0,0,0,1)');
  grd.addColorStop(Math.max(0, f - 0.26), 'rgba(0,0,0,0)');
  grd.addColorStop(Math.min(1, f + 0.24), 'rgba(0,0,0,0)');
  grd.addColorStop(1, 'rgba(0,0,0,1)');
  bctx.fillStyle = grd;
  bctx.fillRect(0, 0, bw, bh);
  ctx.drawImage(blurCv, 0, 0, W, H);
  // 霧：雲の模様を流し、奥（画面の上）ほど濃く。
  noise ??= noiseTile();
  const fw = Math.ceil(W / 4), fh = Math.ceil(H / 4);
  if (fogCv.width !== fw) { fogCv.width = fw; fogCv.height = fh; }
  fctx.globalCompositeOperation = 'source-over';
  fctx.clearRect(0, 0, fw, fh);
  const ts = fw * 0.7, ox = -((time * 6 + R.cam.x * 0.4) % ts) - ts, oy = -((R.cam.y * 0.3 * 0.62) % ts) - ts;
  for (let y = oy; y < fh; y += ts) for (let x = ox; x < fw; x += ts) fctx.drawImage(noise, x, y, ts, ts);
  fctx.globalCompositeOperation = 'source-in';
  const fog = mix([0.78, 0.76, 0.72], [0.16, 0.2, 0.3], dk);
  const fg = fctx.createLinearGradient(0, 0, 0, fh);
  fg.addColorStop(0, rgb(fog, 1, 0.5));
  fg.addColorStop(0.55, rgb(fog, 1, 0.16));
  fg.addColorStop(1, rgb(fog, 1, 0.1));
  fctx.fillStyle = fg;
  fctx.fillRect(0, 0, fw, fh);
  ctx.drawImage(fogCv, 0, 0, W, H);
  // 色調：彩度を少し落とし、暗部を青く。
  ctx.globalCompositeOperation = 'saturation';
  ctx.fillStyle = 'rgba(128,128,128,0.18)';
  ctx.fillRect(0, 0, W, H);
  ctx.globalCompositeOperation = 'soft-light';
  ctx.fillStyle = dk > 0.5 ? 'rgba(40,70,120,0.35)' : 'rgba(200,150,90,0.18)';
  ctx.fillRect(0, 0, W, H);
  ctx.globalCompositeOperation = 'source-over';
  origVig();
}

// ---- 案B：WebGL の後処理 ----

let gl: WebGLRenderingContext | null = null;
let glCv: HTMLCanvasElement | null = null;
interface Target { fb: WebGLFramebuffer; tex: WebGLTexture; w: number; h: number }
const progs: Record<string, WebGLProgram> = {};
const texs: Record<string, WebGLTexture> = {};
const targets: Record<string, Target> = {};

const VS = `attribute vec2 p; varying vec2 uv; void main(){ uv = p*0.5+0.5; gl_Position = vec4(p,0.,1.); }`;
const FS: Record<string, string> = {
  // 灯りを掛ける（0..2）＋光る物を足す。
  lit: `precision mediump float; varying vec2 uv; uniform sampler2D scene, light, emis;
    void main(){ vec3 c = texture2D(scene, uv).rgb * texture2D(light, uv).rgb * 2.0 + texture2D(emis, uv).rgb; gl_FragColor = vec4(c,1.); }`,
  // 明るい所だけ取り出して縮める。
  bright: `precision mediump float; varying vec2 uv; uniform sampler2D src; uniform vec2 px;
    void main(){ vec3 c = vec3(0.);
      for(int i=0;i<4;i++){ vec2 o = vec2(mod(float(i),2.), floor(float(i)/2.)) - 0.5; c += texture2D(src, uv + o*px).rgb; }
      c *= 0.25; float l = max(c.r, max(c.g, c.b)); gl_FragColor = vec4(c * smoothstep(0.78, 1.25, l), 1.); }`,
  copy: `precision mediump float; varying vec2 uv; uniform sampler2D src; void main(){ gl_FragColor = texture2D(src, uv); }`,
  blur: `precision mediump float; varying vec2 uv; uniform sampler2D src; uniform vec2 dir;
    void main(){ vec3 c = texture2D(src, uv).rgb * 0.2270;
      c += (texture2D(src, uv + dir*1.3846).rgb + texture2D(src, uv - dir*1.3846).rgb) * 0.3162;
      c += (texture2D(src, uv + dir*3.2308).rgb + texture2D(src, uv - dir*3.2308).rgb) * 0.0703;
      gl_FragColor = vec4(c,1.); }`,
  final: `precision mediump float; varying vec2 uv; uniform sampler2D lit, soft, bloom; uniform float focus, dk, time; uniform vec2 camOff, res;
    float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
    float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
      return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
    float fbm(vec2 p){ float v = 0., a = 0.5; for(int i=0;i<4;i++){ v += n(p)*a; p *= 2.03; a *= 0.5; } return v; }
    void main(){
      vec2 sv = vec2(uv.x, 1.-uv.y);
      // 被写界深度（ミニチュア風）：騎士の高さから離れるほどぼかす。
      float d = abs(sv.y - focus); float coc = smoothstep(0.12, 0.42, d);
      vec3 c = mix(texture2D(lit, uv).rgb, texture2D(soft, uv).rgb, coc);
      // 光のにじみ。
      c += texture2D(bloom, uv).rgb * (0.55 + 0.6*dk);
      // 霧：流れる雲の模様。奥（上）ほど濃い。
      vec2 fp = (sv*res/res.y)*3.0 + camOff + vec2(time*0.03, 0.);
      float fog = smoothstep(0.35, 0.85, fbm(fp)) * mix(0.38, 0.12, sv.y) + 0.04;
      vec3 fogc = mix(vec3(0.80,0.78,0.73), vec3(0.15,0.19,0.30), dk);
      c = mix(c, fogc, fog);
      // 色調：暗部を青く、明部を温かく。彩度を少し落とし、軽く締める。
      float l = dot(c, vec3(0.299,0.587,0.114));
      c = mix(vec3(l), c, 0.84);
      c += mix(vec3(-0.01,0.01,0.05), vec3(0.03,0.01,-0.03), smoothstep(0.1, 0.7, l)) * (0.6 + 0.6*dk);
      c = c / (1. + max(c - 1., 0.));
      c = mix(c, c*c*(3.-2.*c), 0.25);
      // 周辺を暗く、ほんの少し粒を。
      vec2 q = sv - 0.5; c *= 1. - dot(q*vec2(1.1,1.3), q*vec2(1.1,1.3)) * 0.9;
      c += (h(sv*res + time) - 0.5) * 0.02;
      gl_FragColor = vec4(c, 1.); }`,
};

function setupGL(): void {
  if (gl) return;
  glCv = document.createElement('canvas');
  glCv.className = 'view';
  glCv.style.pointerEvents = 'none';
  R.canvas.after(glCv);
  gl = glCv.getContext('webgl', { preserveDrawingBuffer: true, antialias: false, alpha: false })!;
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  for (const [k, src] of Object.entries(FS)) {
    const p = gl.createProgram()!;
    for (const [type, s] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, src]] as const) {
      const sh = gl.createShader(type)!;
      gl.shaderSource(sh, s);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(k + ': ' + gl.getShaderInfoLog(sh));
      gl.attachShader(p, sh);
    }
    gl.bindAttribLocation(p, 0, 'p');
    gl.linkProgram(p);
    progs[k] = p;
  }
  for (const k of ['scene', 'light', 'emis']) texs[k] = newTex();
}

function newTex(): WebGLTexture {
  const t = gl!.createTexture()!;
  gl!.bindTexture(gl!.TEXTURE_2D, t);
  for (const [p, v] of [[gl!.TEXTURE_MIN_FILTER, gl!.LINEAR], [gl!.TEXTURE_MAG_FILTER, gl!.LINEAR], [gl!.TEXTURE_WRAP_S, gl!.CLAMP_TO_EDGE], [gl!.TEXTURE_WRAP_T, gl!.CLAMP_TO_EDGE]]) gl!.texParameteri(gl!.TEXTURE_2D, p, v);
  return t;
}

function target(name: string, w: number, h: number): Target {
  const t = targets[name];
  if (t && t.w === w && t.h === h) return t;
  const tex = newTex();
  gl!.texImage2D(gl!.TEXTURE_2D, 0, gl!.RGBA, w, h, 0, gl!.RGBA, gl!.UNSIGNED_BYTE, null);
  const fb = gl!.createFramebuffer()!;
  gl!.bindFramebuffer(gl!.FRAMEBUFFER, fb);
  gl!.framebufferTexture2D(gl!.FRAMEBUFFER, gl!.COLOR_ATTACHMENT0, gl!.TEXTURE_2D, tex, 0);
  return (targets[name] = { fb, tex, w, h });
}

function pass(prog: string, out: Target | null, inputs: Record<string, WebGLTexture>, uni: Record<string, number[]> = {}): void {
  const g = gl!, p = progs[prog];
  g.bindFramebuffer(g.FRAMEBUFFER, out ? out.fb : null);
  g.viewport(0, 0, out ? out.w : glCv!.width, out ? out.h : glCv!.height);
  g.useProgram(p);
  g.enableVertexAttribArray(0);
  g.vertexAttribPointer(0, 2, g.FLOAT, false, 0, 0);
  Object.entries(inputs).forEach(([n, t], i) => {
    g.activeTexture(g.TEXTURE0 + i);
    g.bindTexture(g.TEXTURE_2D, t);
    g.uniform1i(g.getUniformLocation(p, n), i);
  });
  for (const [n, v] of Object.entries(uni)) {
    const loc = g.getUniformLocation(p, n);
    if (v.length === 1) g.uniform1f(loc, v[0]); else g.uniform2f(loc, v[0], v[1]);
  }
  g.drawArrays(g.TRIANGLE_STRIP, 0, 4);
}

function postB(time: number): void {
  setupGL();
  const g = gl!, W = R.canvas.width, H = R.canvas.height;
  if (glCv!.width !== W || glCv!.height !== H) { glCv!.width = W; glCv!.height = H; }
  glCv!.style.width = R.canvas.style.width;
  glCv!.style.height = R.canvas.style.height;
  glCv!.style.display = '';
  g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL, true);
  for (const [k, cv] of [['scene', R.canvas], ['light', lightCv], ['emis', emisCv]] as const) {
    g.bindTexture(g.TEXTURE_2D, texs[k]);
    g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, cv);
  }
  const lit = target('lit', W, H);
  pass('lit', lit, { scene: texs.scene, light: texs.light, emis: texs.emis });
  // ぼかした版（被写界深度用）：1/4 に縮めて 2 回ぼかす。
  const w4 = Math.ceil(W / 4), h4 = Math.ceil(H / 4);
  const s1 = target('s1', w4, h4), s2 = target('s2', w4, h4);
  pass('copy', s1, { src: lit.tex });
  for (let i = 0; i < 2; i++) {
    pass('blur', s2, { src: s1.tex }, { dir: [1 / w4, 0] });
    pass('blur', s1, { src: s2.tex }, { dir: [0, 1 / h4] });
  }
  // にじみ：明るい所を 1/8 に縮めて広くぼかす。
  const w8 = Math.ceil(W / 8), h8 = Math.ceil(H / 8);
  const b1 = target('b1', w8, h8), b2 = target('b2', w8, h8);
  pass('bright', b1, { src: lit.tex }, { px: [1 / w8 * 0.5, 1 / h8 * 0.5] });
  for (let i = 0; i < 3; i++) {
    pass('blur', b2, { src: b1.tex }, { dir: [1.5 / w8, 0] });
    pass('blur', b1, { src: b2.tex }, { dir: [0, 1.5 / h8] });
  }
  const cam = R.cam;
  pass('final', null, { lit: lit.tex, soft: s1.tex, bloom: b1.tex }, {
    focus: [Math.max(0.2, Math.min(0.8, focusY))], dk: [dk], time: [time],
    camOff: [cam.x / 260, cam.y / 260 * 0.62], res: [W, H],
  });
}

// ---- 差し込み ----

R.drawDarkness = function (g: Any, time: number) {
  if (mode === 'off') return origDark(g, time);
  duringRender(g, time);
};
R.drawVignette = function () {
  if (mode === 'off') origVig();
};
R.render = function (g: Any, dt: number, ex: Any) {
  origRender(g, dt, ex);
  if (mode === 'off') return;
  const t0 = performance.now();
  if (mode === 'a') postA(ex.time);
  else postB(ex.time);
  if (mode === 'b') gl!.finish();
  stats.postMs = stats.postMs * 0.9 + (performance.now() - t0) * 0.1;
  stats.frames++;
};

export function install(m: Mode): void {
  mode = m;
  motes = [];
  stats.postMs = 0;
  stats.frames = 0;
  if (glCv) glCv.style.display = m === 'b' ? '' : 'none';
}
