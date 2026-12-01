// 住民の色の違い（髪 6・肌 4・服 6）を選んで、今のドット絵と積み重ねを見比べる画面（colors.html）。
//   上：住民と色を選ぶと、その色で回して見る。下：色ごとに並べた表（髪・肌・服）。
//   色は pixels.ts と同じ（resmats.ts の SKINS・HAIRS・CLOTHS・PANTS）。見た目の hair・skin・cloth の番号で選ぶ。
import { bake } from '../../src/art/stack/kit';
import { resident, RES_POSES, FARMER, HERBALIST, BOY } from '../../src/art/stack/resident';
import { LOOKS } from './reslooks';
import { SKINS, HAIRS, CLOTHS, type Look } from '../../src/art/stack/resmats';
import { residentSprite, type ResidentPose } from '../../src/art/pixels';
import { SQ } from '../../src/render/stack';

const BG = '#16151a', GROUND = '#2b2a22', INK = '#d8ceb8', GOLD = '#c8a860', DIM = '#8a8478';
const FONT = `'Hiragino Kaku Gothic ProN', 'Noto Sans JP', sans-serif`;
type Ctx = CanvasRenderingContext2D;

/** 住民の一覧（見本の色）。 */
export const PEOPLE: [string, string, Look][] = [
  ['farmer', '農夫（大人の男）', FARMER],
  ['herbalist', '薬師（大人の女）', HERBALIST],
  ['boy', '男の子', BOY],
  ...Object.entries(LOOKS).map(([k, [n, l]]) => [k, n, l] as [string, string, Look]),
];
const lookOf = (k: string) => PEOPLE.find((p) => p[0] === k)![2];
/** 見た目の色だけを差し替える（色の番号を選ぶ）。 */
export const withColors = (l: Look, hair: number, skin: number, cloth: number): Look => ({ ...l, hair, skin, cloth });

const hex = (c: number) => '#' + c.toString(16).padStart(6, '0');
const POSE_NAME: Record<string, string> = { idle: '立つ', walk: '歩き', work: '働く', attack: '攻撃', down: '倒れ' };

function shadow(ctx: Ctx, x: number, y: number, rx: number) {
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath(); ctx.ellipse(x, y, rx, rx * SQ, 0, 0, Math.PI * 2); ctx.fill();
}
function drawDot(ctx: Ctx, l: Look, pose: string, f: number, dir: 0 | 1 | 2 | 3, x: number, y: number, Z: number) {
  const s = residentSprite(l as never, dir, pose as ResidentPose, f);
  ctx.drawImage(s.canvas, Math.round(x - s.ax * Z), Math.round(y - s.ay * Z), s.canvas.width * Z, s.canvas.height * Z);
}
function drawStack(ctx: Ctx, l: Look, pose: string, f: number, angle: number, x: number, y: number, Z: number) {
  const key = `col:${l.sex}${l.age}${l.job}${l.hair}${l.skin}${l.cloth}:${pose}:${f}`;
  const b = bake(key, resident(l, pose as never, f, 1), angle);
  ctx.drawImage(b.canvas, Math.round(x - b.ax * Z / b.ppu), Math.round(y - b.ay * Z / b.ppu), b.canvas.width * Z / b.ppu, b.canvas.height * Z / b.ppu);
}
function dirOf(angle: number): 0 | 1 | 2 | 3 {
  const vx = -Math.sin(angle), vy = Math.cos(angle);
  return Math.abs(vx) > Math.abs(vy) ? (vx < 0 ? 1 : 2) : vy < 0 ? 3 : 0;
}

/** 色の表：行は住民、列は色。一つの升にドット絵（正面）と積み重ね（斜め前）を並べる。 */
function grid(c: HTMLCanvasElement, rows: string[], cols: { name: string; sw: number }[], look: (base: Look, i: number) => Look) {
  const Z = 3, cw = 44 * Z, rh = 40 * Z, lw = 150, top = 46;
  c.width = lw + cols.length * cw; c.height = top + rows.length * rh;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = BG; ctx.fillRect(0, 0, c.width, c.height);
  ctx.textBaseline = 'top';
  cols.forEach((col, i) => {
    const x = lw + i * cw;
    ctx.fillStyle = hex(col.sw); ctx.fillRect(x + 8, 10, 22, 22);
    ctx.strokeStyle = '#0b0a0c'; ctx.strokeRect(x + 8.5, 10.5, 21, 21);
    ctx.font = `14px ${FONT}`; ctx.fillStyle = INK; ctx.fillText(col.name, x + 36, 14);
  });
  rows.forEach((k, j) => {
    const y0 = top + j * rh;
    ctx.fillStyle = j % 2 ? '#1c1b21' : GROUND; ctx.fillRect(0, y0, c.width, rh);
    ctx.font = `14px ${FONT}`; ctx.fillStyle = INK;
    const name = PEOPLE.find((p) => p[0] === k)![1];
    name.split('（').forEach((t, i) => ctx.fillText(i ? '（' + t : t, 10, y0 + 12 + i * 18));
    cols.forEach((_, i) => {
      const l = look(lookOf(k), i), x = lw + i * cw, y = y0 + 34 * Z;
      shadow(ctx, x + 12 * Z, y, 4 * Z); shadow(ctx, x + 31 * Z, y, 4 * Z);
      drawDot(ctx, l, 'idle', 0, 0, x + 12 * Z, y, Z);
      drawStack(ctx, l, 'idle', 0, -0.55, x + 31 * Z, y, Z);
    });
  });
}

function live(c: HTMLCanvasElement) {
  const ctx = c.getContext('2d')!;
  const ui = document.getElementById('ui')!;
  const sw = (id: string, cols: number[], v: number) => `<span class="sw" id="${id}">${cols.map((col, i) => `<button type="button" data-i="${i}" aria-label="${i + 1}" style="background:${hex(col)}"${i === v ? ' aria-pressed="true"' : ''}>${i + 1}</button>`).join('')}</span>`;
  ui.innerHTML = `
    <label>住民 <select id="who">${PEOPLE.map(([k, n]) => `<option value="${k}">${n}</option>`).join('')}</select></label>
    <label>姿 <select id="pose">${RES_POSES.map(([p]) => `<option value="${p}">${POSE_NAME[p]}</option>`).join('')}</select></label>
    <div class="row"><b>髪</b>${sw('hair', HAIRS, 1)}</div>
    <div class="row"><b>肌</b>${sw('skin', SKINS, 1)}</div>
    <div class="row"><b>服</b>${sw('cloth', CLOTHS, 0)}</div>
    <label><input id="spin" type="checkbox" checked> 回す</label>`;
  const sel = { hair: 1, skin: 1, cloth: 0 };
  const $ = (id: string) => document.getElementById(id) as HTMLInputElement;
  const syncTo = (k: string) => { const l = lookOf(k); sel.hair = l.hair; sel.skin = l.skin; sel.cloth = l.cloth; mark(); };
  const mark = () => (['hair', 'skin', 'cloth'] as const).forEach((g) => document.querySelectorAll(`#${g} button`).forEach((b, i) => b.setAttribute('aria-pressed', String(i === sel[g]))));
  (['hair', 'skin', 'cloth'] as const).forEach((g) => $(g).addEventListener('click', (ev) => {
    const b = (ev.target as HTMLElement).closest('button'); if (!b) return;
    sel[g] = +b.dataset.i!; mark();
  }));
  $('who').addEventListener('change', () => syncTo($('who').value));
  syncTo('farmer');
  let angle = 0.4, last = performance.now(), t = 0, drag: number | null = null;
  c.addEventListener('pointerdown', (ev) => { drag = ev.clientX; $('spin').checked = false; });
  addEventListener('pointerup', () => (drag = null));
  addEventListener('pointermove', (ev) => { if (drag != null) { angle -= (ev.clientX - drag) * 0.012; drag = ev.clientX; } });
  const frame = (now: number) => {
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    if ($('spin').checked) angle -= dt * 0.5;
    t += dt;
    const pose = $('pose').value, n = RES_POSES.find((q) => q[0] === pose)![1];
    const f = Math.floor(t * (pose === 'walk' ? 6 : 3)) % n;
    const l = withColors(lookOf($('who').value), sel.hair, sel.skin, sel.cloth);
    const W = c.clientWidth, colW = W / 2;
    const Z = Math.max(2, Math.min(8, Math.floor(colW / 26)));
    const H = Math.round(38 * Z) + 30;
    const dpr = devicePixelRatio || 1;
    if (c.width !== Math.round(W * dpr) || c.height !== Math.round(H * dpr)) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); c.style.height = H + 'px'; }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = GROUND; ctx.fillRect(0, 0, W, H);
    const y = Math.round(34 * Z);
    ['今のドット絵（4 方向）', '積み重ね'].forEach((label, k) => {
      const x = Math.round(colW * (k + 0.5));
      if (pose !== 'down') shadow(ctx, x, y, 5 * Z);
      if (k === 0) drawDot(ctx, l, pose, f, dirOf(angle), x, y, Z);
      else drawStack(ctx, l, pose, f, angle, x, y, Z);
      ctx.font = `13px ${FONT}`; ctx.fillStyle = DIM; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
      ctx.fillText(label, x, y + 10);
      ctx.textAlign = 'left';
    });
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

const HAIR_NAMES = ['黒褐', '焦げ茶', '栗', '亜麻', '赤茶', '灰褐'];
const SKIN_NAMES = ['白', '淡褐', '褐', '濃褐'];
const CLOTH_NAMES = ['土', '藍', '苔', '黄土', '臙脂', '灰'];
export const GRIDS: { id: string; rows: string[]; cols: { name: string; sw: number }[]; look: (b: Look, i: number) => Look }[] = [
  { id: 'hair', rows: ['boy', 'girl', 'gatherer', 'blacksmith', 'elderm'], cols: HAIRS.map((sw, i) => ({ name: HAIR_NAMES[i], sw })), look: (b, i) => ({ ...b, hair: i }) },
  { id: 'skin', rows: ['farmer', 'herbalist', 'boy', 'gatherer', 'blacksmith'], cols: SKINS.map((sw, i) => ({ name: SKIN_NAMES[i], sw })), look: (b, i) => ({ ...b, skin: i }) },
  { id: 'cloth', rows: ['farmer', 'herbalist', 'boy', 'girl', 'elderf', 'elderm'], cols: CLOTHS.map((sw, i) => ({ name: CLOTH_NAMES[i], sw })), look: (b, i) => ({ ...b, cloth: i }) },
];

const q = new URLSearchParams(location.search), view = q.get('view');
if (view) {
  // 撮る用：?view=hair|skin|cloth
  const c = document.getElementById('c') as HTMLCanvasElement;
  const g = GRIDS.find((x) => x.id === view)!;
  grid(c, g.rows, g.cols, g.look);
  c.style.width = c.width + 'px';
} else {
  live(document.getElementById('c') as HTMLCanvasElement);
  for (const g of GRIDS) { const c = document.getElementById('g-' + g.id) as HTMLCanvasElement | null; if (c) grid(c, g.rows, g.cols, g.look); }
}
(window as any).done = true;
