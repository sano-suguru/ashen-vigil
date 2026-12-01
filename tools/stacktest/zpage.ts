// 屍者の作り込みの試しの画面。?view=sheet・scene・spin、何もなしで回して見る。
import { zombie, bakeZombie, ALL, NONE, type BakeOpts } from './zombie2';
import { person, bakePerson } from './people';
import { undeadSprite, type Dir, type Sprite } from '../../src/art/pixels';
import { SQ } from '../../src/render/stack';

const BG = '#16151a', GROUND = '#2b2a22', INK = '#d8ceb8', GOLD = '#c8a860', DIM = '#8a8478';
const FONT = `'Hiragino Kaku Gothic ProN', 'Noto Sans JP', sans-serif`;

type Ctx = CanvasRenderingContext2D;
function shadow(ctx: Ctx, x: number, y: number, rx: number) {
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath(); ctx.ellipse(x, y, rx, rx * SQ, 0, 0, Math.PI * 2); ctx.fill();
}
function blit(ctx: Ctx, cv: HTMLCanvasElement, ax: number, ay: number, x: number, y: number, k: number) {
  ctx.drawImage(cv, Math.round(x - ax * k), Math.round(y - ay * k), cv.width * k, cv.height * k);
}
const sprite = (d: Dir, f: number): Sprite => undeadSprite('zombie', d, 'walk', f);
function drawSprite(ctx: Ctx, d: Dir, f: number, x: number, y: number, Z: number) { const s = sprite(d, f); blit(ctx, s.canvas, s.ax, s.ay, x, y, Z); }
function drawV1(ctx: Ctx, angle: number, f: number, x: number, y: number, Z: number) { const b = bakePerson(person('zombie', 1, f), angle, 1); blit(ctx, b.canvas, b.ax, b.ay, x, y, Z / b.ppu); }
function drawV2(ctx: Ctx, angle: number, f: number, x: number, y: number, Z: number, o: BakeOpts = ALL, r = 1) { const b = bakeZombie(zombie(r, f), angle, o); blit(ctx, b.canvas, b.ax, b.ay, x, y, Z / b.ppu); }
/** 立体の角度から、ゲームと同じ考えで 4 方向を選ぶ。 */
function dirOf(angle: number): Dir {
  const vx = -Math.sin(angle), vy = Math.cos(angle);
  return Math.abs(vx) > Math.abs(vy) ? (vx < 0 ? 1 : 2) : vy < 0 ? 3 : 0;
}
function text(ctx: Ctx, t: string, x: number, y: number, col = INK, px = 16) {
  ctx.font = `${px}px ${FONT}`; ctx.fillStyle = col; ctx.textBaseline = 'top'; ctx.fillText(t, x, y);
}
const ANG = (i: number) => (-i * Math.PI) / 4;

function sheet(c: HTMLCanvasElement) {
  const Z = 5, colW = 20 * Z, rowH = 30 * Z + 34, left = 200, top = 56;
  const W = left + 8 * colW + 20;
  const rows = 5, H = top + rows * rowH + 10;
  c.width = W; c.height = H;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = BG; ctx.fillRect(0, 0, W, H);
  text(ctx, '屍者を作り込んだ試し（歩き 2 コマ目・同じ拡大率）', 14, 14, GOLD, 20);
  const row = (i: number, title: string, sub: string, cell: (j: number, x: number, y: number) => string | void) => {
    const y0 = top + i * rowH;
    ctx.fillStyle = i % 2 ? '#1b1a20' : BG; ctx.fillRect(0, y0, W, rowH);
    text(ctx, title, 14, y0 + 40, INK, 16);
    text(ctx, sub, 14, y0 + 64, DIM, 13);
    for (let j = 0; j < 8; j++) {
      const x = left + colW * (j + 0.5), y = y0 + rowH - 34;
      const label = cell(j, x, y);
      if (label) { ctx.textAlign = 'center'; text(ctx, label, x, y + 12, DIM, 12); ctx.textAlign = 'left'; }
    }
  };
  row(0, '今のドット絵', '4 方向（8 つの角度に近い物）', (j, x, y) => { shadow(ctx, x, y, 5 * Z); drawSprite(ctx, dirOf(ANG(j)), 1, x, y, Z); });
  row(1, '前の試し', '急いで組んだ立体と素の焼き方', (j, x, y) => { shadow(ctx, x, y, 5 * Z); drawV1(ctx, ANG(j), 1, x, y, Z); });
  row(2, '作り込んだ立体', '焼き方は前と同じ（工夫なし）', (j, x, y) => { shadow(ctx, x, y, 5 * Z); drawV2(ctx, ANG(j), 1, x, y, Z, NONE); });
  row(3, '作り込み＋焼き方の工夫', '色の段・内側の線・細い物・目鼻', (j, x, y) => { shadow(ctx, x, y, 5 * Z); drawV2(ctx, ANG(j), 1, x, y, Z); });
  // 工夫を一つずつ足していく（斜め前を向いた 1 体）。
  const steps: [string, BakeOpts][] = [
    ['工夫なし', NONE],
    ['＋色の段', { ...NONE, ramp: true }],
    ['＋内側の線', { ...NONE, ramp: true, lines: true }],
    ['＋細い物', { ...NONE, ramp: true, lines: true, thin: true }],
    ['＋目鼻', ALL],
    ['倍の細かさ', ALL],
  ];
  row(4, '工夫を一つずつ', '斜め前（右）を向いた姿', (j, x, y) => {
    if (j >= steps.length) return;
    const [label, o] = steps[j];
    shadow(ctx, x, y, 5 * Z);
    drawV2(ctx, -Math.PI / 4 - Math.PI / 8, 1, x, y, Z, o, j === 5 ? 2 : 1);
    return label;
  });
}

/** ゲームと同じ拡大率（2.6 × 画面の倍率 2）で、屍者の群れ。左が今のドット絵、右が作り込んだ積み重ね。 */
function scene(c: HTMLCanvasElement) {
  const Z = 2.6 * 2, half = 620, H = 540;
  c.width = half * 2 + 10; c.height = H;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = BG; ctx.fillRect(0, 0, c.width, H);
  // 群れ：向きはばらばら（ゲームでは斜めにも歩く）。
  const crowd: [number, number, number, number][] = [
    [-60, -40, 0.3, 0], [-20, -52, -0.5, 1], [30, -36, 0.9, 2], [70, -46, 2.4, 3], [-75, 10, -1.2, 1],
    [-30, 4, 0.1, 2], [15, 18, -2.2, 0], [62, 8, 1.7, 3], [-45, 48, -0.8, 3], [10, 58, 0.6, 1], [55, 50, -0.3, 2],
  ];
  for (let side = 0; side < 2; side++) {
    const ox = side * (half + 10);
    ctx.save(); ctx.beginPath(); ctx.rect(ox, 0, half, H); ctx.clip();
    ctx.fillStyle = GROUND; ctx.fillRect(ox, 0, half, H);
    for (let i = 0; i < 160; i++) {
      const a = Math.sin(i * 12.9898) * 43758.5453, b = Math.sin(i * 78.233) * 12345.678;
      ctx.fillStyle = i % 3 ? '#34322a' : '#24231d';
      ctx.fillRect(ox + Math.floor((a - Math.floor(a)) * half / Z) * Z, Math.floor((b - Math.floor(b)) * H / Z) * Z, Z * 3, Z * 2);
    }
    const cx = ox + half / 2, cy = H / 2 + 70;
    [...crowd].sort((p, q) => p[1] - q[1]).forEach(([wx, wy, ang, f]) => {
      const x = cx + wx * Z * 0.7, y = cy + wy * Z * SQ * 1.3;
      shadow(ctx, x, y, 5 * Z);
      if (side === 0) drawSprite(ctx, dirOf(ang), f, x, y, Z);
      else drawV2(ctx, ang, f, x, y, Z);
    });
    ctx.restore();
    ctx.fillStyle = 'rgba(10,9,12,0.7)'; ctx.fillRect(ox, 0, half, 32);
    text(ctx, side === 0 ? '今のドット絵（4方向）' : '作り込んだ積み重ね（16方向）', ox + 12, 8, GOLD, 16);
  }
}

/** 連番用：上から 今のドット絵／前の試し／作り込み。64 コマで一回り。 */
function spin(c: HTMLCanvasElement) {
  const Z = 5, colW = 22 * Z, W = colW * 3, H = 34 * Z + 30;
  c.width = W; c.height = H;
  const ctx = c.getContext('2d')!;
  (window as any).spinFrame = (i: number) => {
    const angle = (-i / 64) * Math.PI * 2, f = Math.floor(i / 2) & 3;
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = GROUND; ctx.fillRect(0, 0, W, H);
    const y = 32 * Z;
    ['今のドット絵', '前の試し', '作り込み'].forEach((t, k) => {
      const x = colW * (k + 0.5);
      shadow(ctx, x, y, 5 * Z);
      if (k === 0) drawSprite(ctx, dirOf(angle), f, x, y, Z);
      else if (k === 1) drawV1(ctx, angle, f, x, y, Z);
      else drawV2(ctx, angle, f, x, y, Z);
      ctx.textAlign = 'center'; text(ctx, t, x, y + 10, DIM, 13); ctx.textAlign = 'left';
    });
  };
}

function live(c: HTMLCanvasElement) {
  const ctx = c.getContext('2d')!;
  const ui = document.getElementById('ui')!;
  ui.innerHTML = `
    <label><input id="ramp" type="checkbox" checked> 色の段</label>
    <label><input id="lines" type="checkbox" checked> 内側の線</label>
    <label><input id="thin" type="checkbox" checked> 細い物</label>
    <label><input id="features" type="checkbox" checked> 目鼻</label>
    <label><input id="fine" type="checkbox"> 倍の細かさ</label>
    <label><input id="spin" type="checkbox" checked> 回す</label>
    <label><input id="walk" type="checkbox" checked> 歩く</label>`;
  const $ = (id: string) => document.getElementById(id) as HTMLInputElement;
  let angle = 0.4, last = performance.now(), t = 0, drag: number | null = null;
  c.addEventListener('pointerdown', (e) => { drag = e.clientX; $('spin').checked = false; });
  addEventListener('pointerup', () => (drag = null));
  addEventListener('pointermove', (e) => { if (drag != null) { angle -= (e.clientX - drag) * 0.012; drag = e.clientX; } });
  const frame = (now: number) => {
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    if ($('spin').checked) angle -= dt * 0.5;
    if ($('walk').checked) t += dt;
    const o: BakeOpts = { ramp: $('ramp').checked, lines: $('lines').checked, thin: $('thin').checked, features: $('features').checked };
    const W = c.clientWidth, colW = W / 3;
    const Z = Math.max(2, Math.min(7, Math.floor(colW / 22)));
    const H = 32 * Z + 36;
    const dpr = devicePixelRatio || 1;
    if (c.width !== Math.round(W * dpr) || c.height !== Math.round(H * dpr)) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); c.style.height = H + 'px'; }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = GROUND; ctx.fillRect(0, 0, W, H);
    const f = Math.floor(t * 5) & 3, y = 30 * Z + 4;
    ['今のドット絵', '前の試し', '作り込み'].forEach((label, k) => {
      const x = Math.round(colW * (k + 0.5));
      shadow(ctx, x, y, 5 * Z);
      if (k === 0) drawSprite(ctx, dirOf(angle), f, x, y, Z);
      else if (k === 1) drawV1(ctx, angle, f, x, y, Z);
      else drawV2(ctx, angle, f, x, y, Z, o, $('fine').checked ? 2 : 1);
      ctx.font = `13px ${FONT}`; ctx.fillStyle = DIM; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
      ctx.fillText(label, x, y + 10);
      ctx.textAlign = 'left';
    });
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

const view = new URLSearchParams(location.search).get('view');
const c = document.getElementById('c') as HTMLCanvasElement;
if (view === 'sheet') sheet(c);
else if (view === 'scene') scene(c);
else if (view === 'spin') spin(c);
else live(c);
if (view) { c.style.width = c.width + 'px'; document.getElementById('ui')?.remove(); document.querySelector('p')?.remove(); }
(window as any).done = true;
