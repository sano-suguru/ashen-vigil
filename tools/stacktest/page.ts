// 試しの画面。?view=sheet（並べた比べ）・?view=scene（ゲームの大きさで並べた場面）・何もなし（回して見る）。
import { KINDS, person, bakePerson, type Kind } from './people';
import { residentSprite, undeadSprite, type Dir, type Sprite } from '../../src/art/pixels';
import { knightSprite } from '../../src/art/knight';
import { getBaked, BAKE, SQ } from '../../src/render/stack';

const BG = '#16151a', INK = '#d8ceb8', GOLD = '#c8a860', DIM = '#8a8478';
const FONT = `'Shinonome', 'Hiragino Kaku Gothic ProN', 'Noto Sans JP', monospace`;

export function spriteOf(kind: Kind, dir: Dir, frame: number): Sprite {
  switch (kind) {
    case 'knight': return knightSprite('shield', dir, 'walk', frame);
    case 'man': return residentSprite({ sex: 'm', age: 'adult', job: 'farmer', hair: 1, skin: 1, cloth: 0 }, dir, 'walk', frame);
    case 'woman': return residentSprite({ sex: 'f', age: 'adult', job: 'herbalist', hair: 2, skin: 0, cloth: 2 }, dir, 'walk', frame);
    case 'zombie': return undeadSprite('zombie', dir, 'walk', frame);
    case 'skeleton': return undeadSprite('skeleton', dir, 'walk', frame);
  }
}

function shadow(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number) {
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(x, y, rx, rx * SQ, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawSprite(ctx: CanvasRenderingContext2D, sp: Sprite, x: number, y: number, k: number) {
  ctx.drawImage(sp.canvas, Math.round(x - sp.ax * k), Math.round(y - sp.ay * k), sp.canvas.width * k, sp.canvas.height * k);
}

function drawStack(ctx: CanvasRenderingContext2D, kind: Kind, r: number, P: number, angle: number, frame: number, x: number, y: number, zoom: number) {
  const b = bakePerson(person(kind, r, frame), angle, P);
  const k = zoom / b.ppu;
  ctx.drawImage(b.canvas, Math.round(x - b.ax * k), Math.round(y - b.ay * k), b.canvas.width * k, b.canvas.height * k);
}

/** 画面の向き（0 正面・1 左・2 右・3 背）を立体の角度へ。 */
const DIR_ANGLE: Record<Dir, number> = { 0: 0, 1: Math.PI / 2, 2: -Math.PI / 2, 3: Math.PI };

function text(ctx: CanvasRenderingContext2D, t: string, x: number, y: number, col = INK, px = 16) {
  ctx.font = `${px}px ${FONT}`;
  ctx.fillStyle = col;
  ctx.textBaseline = 'top';
  ctx.fillText(t, x, y);
}

/** 並べた比べ：行ごとに 1 人。今のドット絵 4 方向／積み重ね（粗さを揃えた）8 方向／積み重ね（倍の細かさ）8 方向。 */
function sheet(c: HTMLCanvasElement) {
  const Z = 4, colW = 22 * Z, rowH = 36 * Z, left = 110, top = 70;
  const groups = [
    { title: '今のドット絵（4方向）', n: 4 },
    { title: '積み重ね：1単位＝1ボクセル（ドットと同じ粗さ）・16方向から8つ', n: 8 },
    { title: '積み重ね：1単位＝2ボクセル（倍の細かさ）', n: 8 },
  ];
  const gap = 30;
  const W = left + groups.reduce((a, g) => a + g.n * colW + gap, 0) + 10, H = top + KINDS.length * rowH + 20;
  c.width = W; c.height = H;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = BG; ctx.fillRect(0, 0, W, H);
  text(ctx, '人物とアンデッドをスプライトスタッキングで描いた試し（歩き 2 コマ目・同じ拡大率）', 14, 12, GOLD, 18);
  let gx = left;
  for (const g of groups) { text(ctx, g.title, gx, 44, DIM, 14); gx += g.n * colW + gap; }
  KINDS.forEach(({ kind, name }, row) => {
    const by = top + row * rowH + rowH - 14;
    text(ctx, name, 14, by - rowH / 2 - 8);
    let x = left + colW / 2;
    for (const d of [0, 2, 3, 1] as Dir[]) { shadow(ctx, x, by, 5 * Z); drawSprite(ctx, spriteOf(kind, d, 1), x, by, Z); x += colW; }
    x += gap;
    for (const [r, P] of [[1, 1], [2, 1]]) {
      for (let i = 0; i < 8; i++) { shadow(ctx, x, by, 5 * Z); drawStack(ctx, kind, r, P, (-i * Math.PI) / 4, 1, x, by, Z); x += colW; }
      x += gap;
    }
  });
}

/** ゲームと同じ拡大率（2.6 × 画面の倍率 2）で、家の前に並べた場面。左が今のドット絵、右が積み重ね。 */
function scene(c: HTMLCanvasElement, r: number) {
  const Z = 2.6 * 2;
  const half = 760, H = 700;
  c.width = half * 2 + 10; c.height = H;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = BG; ctx.fillRect(0, 0, c.width, H);
  const people: [Kind, number, number, Dir, number][] = [
    ['knight', 0, 18, 2, 0], ['man', -38, 8, 0, 1], ['woman', -22, 30, 2, 2], ['zombie', 40, 26, 1, 3], ['skeleton', 60, 6, 1, 0], ['zombie', 70, 34, 1, 1],
  ];
  for (let side = 0; side < 2; side++) {
    const ox = side * (half + 10);
    ctx.save();
    ctx.beginPath(); ctx.rect(ox, 0, half, H); ctx.clip();
    ctx.fillStyle = '#2b2a22'; ctx.fillRect(ox, 0, half, H);
    // 地面のむら。
    for (let i = 0; i < 260; i++) {
      const h = Math.sin(i * 12.9898) * 43758.5453, fx = h - Math.floor(h), g = Math.sin(i * 78.233) * 12345.678, fy = g - Math.floor(g);
      ctx.fillStyle = i % 3 ? '#34322a' : '#24231d';
      ctx.fillRect(ox + Math.floor(fx * half / Z) * Z, Math.floor(fy * H / Z) * Z, Z * 3, Z * 2);
    }
    const cx = ox + half / 2, cy = 500;
    const items: { y: number; draw: () => void }[] = [];
    const hb = getBaked('house', 2, 0);
    const hk = (Z / BAKE) * 2.5;
    items.push({ y: cy - 60 * Z * SQ, draw: () => ctx.drawImage(hb.canvas, cx - 10 * Z - hb.ax * hk, cy - 60 * Z * SQ - hb.ay * hk, hb.canvas.width * hk, hb.canvas.height * hk) });
    for (const [kind, wx, wy, d, f] of people) {
      const x = cx + wx * Z, y = cy + wy * Z * SQ;
      items.push({ y, draw: () => {
        shadow(ctx, x, y, 5 * Z);
        if (side === 0) drawSprite(ctx, spriteOf(kind, d, f), x, y, Z);
        else drawStack(ctx, kind, r, 1, DIR_ANGLE[d] + (kind === 'woman' ? -0.4 : kind === 'skeleton' ? 0.4 : 0), f, x, y, Z);
      } });
    }
    items.sort((a, b) => a.y - b.y).forEach((it) => it.draw());
    ctx.restore();
    ctx.fillStyle = 'rgba(10,9,12,0.7)'; ctx.fillRect(ox, 0, half, 34);
    text(ctx, side === 0 ? '今のドット絵' : `積み重ね（1単位＝${r}ボクセル）`, ox + 12, 9, GOLD, 16);
  }
}

/** 回して見る：全員がゆっくり回りながら歩く。 */
function live(c: HTMLCanvasElement) {
  const ctx = c.getContext('2d')!;
  const ui = document.getElementById('ui')!;
  ui.innerHTML = `
    <label>細かさ <select id="res"><option value="1,1">1単位＝1ボクセル（ドットと同じ）</option><option value="2,1">1単位＝2ボクセル</option><option value="1,3">1単位＝1ボクセル・建物と同じ焼き方（3画素）</option></select></label>
    <label>拡大 <input id="zoom" type="range" min="2" max="8" step="1" value="5"></label>
    <label><input id="spin" type="checkbox" checked> 回す</label>
    <label><input id="walk" type="checkbox" checked> 歩く</label>
    <label><input id="cmp" type="checkbox" checked> 今のドット絵も並べる</label>`;
  const $ = (id: string) => document.getElementById(id) as HTMLInputElement;
  let angle = 0, last = performance.now(), t = 0;
  let drag: number | null = null;
  c.addEventListener('pointerdown', (e) => { drag = e.clientX; $('spin').checked = false; });
  addEventListener('pointerup', () => (drag = null));
  addEventListener('pointermove', (e) => { if (drag != null) { angle += (e.clientX - drag) * 0.012; drag = e.clientX; } });
  const frame = (now: number) => {
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    if ($('spin').checked) angle += dt * 0.6;
    if ($('walk').checked) t += dt;
    const [r, P] = $('res').value.split(',').map(Number);
    const W = c.clientWidth, cmp = $('cmp').checked;
    // 狭い画面では、隣とぶつからない大きさまで下げる。
    const Z = Math.min(Number($('zoom').value), Math.max(2, Math.floor(W / KINDS.length / 18)));
    const H = cmp ? 36 * Z * 2 + 40 : 36 * Z + 30;
    const dpr = devicePixelRatio || 1;
    if (c.width !== Math.round(W * dpr) || c.height !== Math.round(H * dpr)) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); c.style.height = H + 'px'; }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = '#2b2a22'; ctx.fillRect(0, 0, W, H);
    const f = Math.floor(t * 6) & 3;
    const colW = W / KINDS.length;
    // 画面上の向き（4 方向）は、立体の角度から近いものを選ぶ（ゲームの dirOf と同じ考え）。
    const vx = -Math.sin(angle), vy = Math.cos(angle);
    const dir: Dir = Math.abs(vx) > Math.abs(vy) ? (vx < 0 ? 1 : 2) : vy < 0 ? 3 : 0;
    KINDS.forEach(({ kind, name }, i) => {
      const x = Math.round(colW * (i + 0.5));
      const y1 = 34 * Z + 10;
      shadow(ctx, x, y1, 5 * Z);
      drawStack(ctx, kind, r, P, angle, f, x, y1, Z);
      ctx.font = `13px ${FONT}`; ctx.fillStyle = DIM; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
      ctx.fillText(name, x, y1 + 8);
      if (cmp) {
        const y2 = y1 + 36 * Z + 14;
        shadow(ctx, x, y2, 5 * Z);
        drawSprite(ctx, spriteOf(kind, dir, f), x, y2, Z);
      }
      ctx.textAlign = 'left';
    });
    if (cmp) {
      ctx.font = `13px ${FONT}`; ctx.fillStyle = GOLD;
      ctx.fillText('上：積み重ね　下：今のドット絵（4方向）', 10, 8);
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

/** 連番用：i コマ目（64 コマで一回り、歩きは 4 コマ×16）。上が積み重ね、下が今のドット絵。 */
function spin(c: HTMLCanvasElement) {
  const Z = 4, colW = 22 * Z, W = colW * KINDS.length, H = 36 * Z * 2 + 20;
  c.width = W; c.height = H;
  const ctx = c.getContext('2d')!;
  (window as any).spinFrame = (i: number) => {
    const angle = (-i / 64) * Math.PI * 2, f = Math.floor(i / 2) & 3;
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = '#2b2a22'; ctx.fillRect(0, 0, W, H);
    const vx = -Math.sin(angle), vy = Math.cos(angle);
    const dir: Dir = Math.abs(vx) > Math.abs(vy) ? (vx < 0 ? 1 : 2) : vy < 0 ? 3 : 0;
    KINDS.forEach(({ kind }, k) => {
      const x = colW * (k + 0.5), y1 = 34 * Z, y2 = y1 + 36 * Z + 6;
      shadow(ctx, x, y1, 5 * Z); drawStack(ctx, kind, 1, 1, angle, f, x, y1, Z);
      shadow(ctx, x, y2, 5 * Z); drawSprite(ctx, spriteOf(kind, dir, f), x, y2, Z);
    });
  };
}

const view = new URLSearchParams(location.search).get('view');
const c = document.getElementById('c') as HTMLCanvasElement;
if (view === 'sheet') sheet(c);
else if (view === 'scene') scene(c, 1);
else if (view === 'scene2') scene(c, 2);
else if (view === 'spin') spin(c);
else live(c);
if (view) { c.style.width = c.width + 'px'; document.getElementById('ui')!.remove(); document.querySelector('p')?.remove(); }
(window as any).done = true;
