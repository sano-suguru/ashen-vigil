// 作り込んだ人物を一体ずつ見る画面（model.html?kind=skeleton）。
//   ?view=sheet  すべての姿：今のドット絵 4 方向と、積み重ね 8 方向
//   ?view=scene  ゲームと同じ拡大率で並べた場面（左がドット絵、右が積み重ね）
//   ?view=spin   連番用（歩きながら回る）
//   なし        回して見る（姿を選べる）
import { bake, bakeTrail, flameSprite, project, type Model, type V3 } from '../../src/art/stack/kit';
import { skeleton, skTrail, bannerSkel, SK_POSES } from '../../src/art/stack/skeleton';
import { knight, knTrail, knFlame, knightCorpse, deadKnight, KN_POSES, type Off } from '../../src/art/stack/knight';
import { knightSprite, knightCorpseSprite } from '../../src/art/knight';
import { resident, corpse, RES_POSES, FARMER, HERBALIST, BOY } from '../../src/art/stack/resident';
import { LOOKS } from './reslooks';
import { wraith, WR_POSES } from '../../src/art/stack/wraith';
import { lord, ldTrail, LD_POSES } from '../../src/art/stack/lord';
import { bloated, BL_POSES } from '../../src/art/stack/bloat';
import { horse, HS_POSES } from '../../src/art/stack/horse';
import { dog, DG_POSES } from '../../src/art/stack/dog';
import { crow, CR_POSES } from '../../src/art/stack/crow';
import { cart, CT_POSES } from '../../src/art/stack/cart';
import { bell, BE_POSES } from '../../src/art/stack/bell';
import { wormHead, wormSeg, WM_POSES, SEG_POSES } from '../../src/art/stack/worm';
import { tree, root, TR_POSES, ROOT_POSES } from '../../src/art/stack/tree';
import { beetle, BT_POSES } from '../../src/art/stack/beetle';
import { armor, AR_POSES } from '../../src/art/stack/armor';
import { animal, AN_POSES, type AnKind } from '../../src/art/stack/animal';
import { hero, heroTrail, heroFlame, HERO_POSES, type HeroOff } from '../../src/art/stack/hero';
import { heroSprite, corpseSprite, risenSprite, wormSegSprite, rootSprite, animalSprite, type AnimalPose } from '../../src/art/pixels';
import type { Look } from '../../src/art/stack/resmats';
import { residentSprite, type ResidentPose } from '../../src/art/pixels';
import type { KnightPose } from '../../src/art/pixels';
import { undeadSprite, type Dir, type Sprite, type UndeadPose } from '../../src/art/pixels';
import { SQ } from '../../src/render/stack';

interface Entry {
  name: string;
  poses: [string, number][];
  model: (pose: string, f: number, r: number) => Model;
  sprite: (dir: Dir, pose: string, f: number) => Sprite;
  /** 姿の名前（日本語）。 */
  poseName: Record<string, string>;
  /** 動きの跡（画面の上に描く）。 */
  trail?: (pose: string, f: number) => { p: V3; w: number }[] | null;
  /** 炎（画面の上に描く）の根元。 */
  flame?: (pose: string, f: number) => V3 | null;
  /** 軌跡の色（既定はアンデッドの淡い赤）。 */
  trailColor?: string;
  /** 大きさ（表の升目・連番の高さの倍率。祭壇の主など大きな物）。 */
  size?: number;
  /** 地面に横たわる物（場面で影を描かない）。 */
  flat?: boolean;
  /** 色を一色へ寄せる（怯んだ時の赤み）。 */
  tint?: (pose: string) => [number, number] | [number, number, boolean] | undefined;
}

const UNDEAD_POSE: Record<string, string> = { walk: '歩き', attack: '攻撃', guard: '構え', stagger: 'よろめき', down: '倒れ' };
const KNIGHT_POSE: Record<string, string> = { idle: '立つ', walk: '歩き', attack: '攻撃', block: '受ける', dodge: '転がる', hurt: '怯む', down: '倒れ' };
const RES_POSE: Record<string, string> = { idle: '立つ', walk: '歩き', work: '働く', attack: '攻撃', down: '倒れ' };
const knightEntry = (off: Off, name: string): Entry => ({
  name,
  poses: KN_POSES,
  model: (p, f, r) => knight(off, p as never, f, r),
  sprite: (d, p, f) => knightSprite(off, d, p as KnightPose, f),
  poseName: KNIGHT_POSE,
  trail: (p, f) => knTrail(p as never, f),
  flame: (p, f) => knFlame(off, p as never, f),
  tint: (p) => (p === 'hurt' ? [0xc84a38, 0.16] : undefined),
  trailColor: 'rgba(236,230,210,0.6)', // ドット絵の騎士の軌跡（ARC）と同じ白
});

const resEntry = (name: string, look: Look): Entry => ({
  name,
  poses: RES_POSES,
  model: (p, f, r) => resident(look, p as never, f, r),
  sprite: (d, p, f) => residentSprite(look as never, d, p as ResidentPose, f),
  poseName: RES_POSE,
});

const HERO_LOOK = LOOKS.gatherer[1];
const HERO_POSE: Record<string, string> = { idle: '立つ', walk: '歩き', attack: '攻撃', block: '受ける', dodge: '身をかわす', hurt: '怯む', down: '倒れ' };
const heroEntry = (off: HeroOff, name: string): Entry => ({
  name,
  poses: HERO_POSES,
  model: (p, f, r) => hero(HERO_LOOK, off, p, f, r),
  sprite: (d, p, f) => heroSprite(HERO_LOOK as never, off, 'tool', d, p as KnightPose, f),
  poseName: HERO_POSE,
  trail: (p, f) => heroTrail(HERO_LOOK, p, f),
  flame: (p, f) => heroFlame(HERO_LOOK, off, p, f),
  tint: (p) => (p === 'hurt' ? [0xc84a38, 0.16] : undefined),
  trailColor: 'rgba(236,230,210,0.6)', // ドット絵の主人公の軌跡は騎士と同じ白
});

// 亡骸：住民の倒れの姿を、血の気のない灰へ寄せる（ドット絵の corpseSprite の tint と同じ）。感染していれば病の色。
// 一体ずつの見た目を行に並べる（立体は向きで回るので、ドット絵の「頭が右か左か」は向きで選ぶ）。
const CORPSE_ROWS: [string, string, boolean][] = [['farmer', '農夫', false], ['herbalist', '薬師', false], ['boy', '男の子', false], ['blacksmith', '鍛冶屋', false], ['priest', '司祭', false], ['elderm', '老人の男', false], ['girl', '女の子', false], ['farmer', '農夫（感染）', true], ['watchman', '見張り（感染）', true]];
const lookOf = (k: string): Look => (k === 'farmer' ? FARMER : k === 'herbalist' ? HERBALIST : k === 'boy' ? BOY : LOOKS[k][1]);
const corpseEntry: Entry = {
  name: '住民の亡骸',
  poses: CORPSE_ROWS.map((_, i) => [`c${i}`, 1]),
  model: (p, _f, r) => { const [k, , inf] = CORPSE_ROWS[+p.slice(1)]; return corpse({ ...lookOf(k), sick: inf || undefined }, r); },
  sprite: (d, p) => { const [k, , inf] = CORPSE_ROWS[+p.slice(1)]; return corpseSprite(lookOf(k) as never, d === 2 || d === 3, inf); },
  poseName: Object.fromEntries(CORPSE_ROWS.map(([, n], i) => [`c${i}`, n])),
  tint: () => [0x7c7a74, 0.32, true],
  flat: true,
};

// 屍者：大人の男の体に、屍者の色・起き上がった者の傷み・屍者の姿（pixels.ts の ZOMBIE_G・RIG_ZOMBIE）。
const ZOMBIE: Look = { sex: 'm', age: 'adult', job: 'none', hair: 0, skin: 0, cloth: 0, zombie: true, risen: true };
/** アンデッド一体（ドット絵は undeadSprite）。 */
const undeadEntry = (kind: string, name: string, poses: [string, number][], model: (p: string, f: number, r: number) => Model, extra: Partial<Entry> = {}): Entry => ({
  name, poses, model,
  sprite: (d, p, f) => undeadSprite(kind as never, d, p as UndeadPose, f),
  poseName: UNDEAD_POSE,
  ...extra,
});
const risenEntry = (name: string, look: Look): Entry => ({
  name,
  poses: [['walk', 4], ['attack', 3], ['guard', 1], ['stagger', 2], ['down', 1]],
  model: (p, f, r) => resident({ ...look, risen: true }, p as never, f, r),
  sprite: (d, p, f) => risenSprite(look as never, d, p as UndeadPose, f),
  poseName: UNDEAD_POSE,
});

const ANIMAL_POSE: Record<string, string> = { idle: '立つ', walk: '歩き', run: '走る', down: '倒れ' };
/** 野の動物一体（ドット絵は animalSprite）。 */
const animalEntry = (kind: AnKind, name: string, idle2: string, extra: Partial<Entry> = {}): Entry => ({
  name, poses: AN_POSES,
  model: (p, f, r) => animal(kind, p as never, f, r),
  sprite: (d, p, f) => animalSprite(kind, d, p as AnimalPose, f),
  poseName: { ...ANIMAL_POSE, idle: `立つ（二つ目は${idle2}）` },
  ...extra,
});

export const ENTRIES: Record<string, Entry> = {
  skeleton: {
    name: '骸骨兵',
    poses: SK_POSES,
    model: (p, f, r) => skeleton(p as never, f, r),
    sprite: (d, p, f) => undeadSprite('skeleton', d, p as UndeadPose, f),
    poseName: UNDEAD_POSE,
    trail: (p, f) => skTrail(p as never, f),
  },
  farmer: {
    name: '農夫（大人の男）',
    poses: RES_POSES,
    model: (p, f, r) => resident(FARMER, p as never, f, r),
    sprite: (d, p, f) => residentSprite(FARMER, d, p as ResidentPose, f),
    poseName: RES_POSE,
  },
  herbalist: {
    name: '薬師（大人の女）',
    poses: RES_POSES,
    model: (p, f, r) => resident(HERBALIST, p as never, f, r),
    sprite: (d, p, f) => residentSprite(HERBALIST, d, p as ResidentPose, f),
    poseName: RES_POSE,
  },
  boy: {
    name: '男の子（子ども・務めなし）',
    poses: RES_POSES,
    model: (p, f, r) => resident(BOY, p as never, f, r),
    sprite: (d, p, f) => residentSprite(BOY, d, p as ResidentPose, f),
    poseName: RES_POSE,
  },
  ...Object.fromEntries(Object.entries(LOOKS).map(([k, [name, look]]) => [k, resEntry(name, look)])),
  corpse: corpseEntry,
  zombie: {
    name: '屍者',
    poses: [['walk', 4], ['attack', 3], ['guard', 1], ['stagger', 2], ['down', 1]],
    model: (p, f, r) => resident(ZOMBIE, p as never, f, r),
    sprite: (d, p, f) => undeadSprite('zombie', d, p as UndeadPose, f),
    poseName: UNDEAD_POSE,
  },
  altarlord: undeadEntry('altarlord', '祭壇の主', LD_POSES, (p, f, r) => lord(p as never, f, r), { size: 1.45, trail: (p, f) => ldTrail(p as never, f) }),
  deadknight: undeadEntry('deadknight', '死せる騎士', [['walk', 4], ['attack', 3], ['guard', 1], ['stagger', 1], ['down', 1]], (p, f, r) => deadKnight(p as never, f, r),
    { trail: (p, f) => knTrail(p as never, f), trailColor: 'rgba(236,230,210,0.6)' }),
  bloated: undeadEntry('bloated', '膨れ屍', BL_POSES, (p, f, r) => bloated(p as never, f, r)),
  banner: undeadEntry('banner', '旗持ち', SK_POSES, (p, f, r) => bannerSkel(p as never, f, r), { size: 1.25 }),
  horse: undeadEntry('horse', '屍馬', HS_POSES, (p, f, r) => horse(p as never, f, r), { size: 1.35 }),
  dog: undeadEntry('dog', '屍犬', DG_POSES, (p, f, r) => dog(p as never, f, r)),
  crow: undeadEntry('crow', '屍烏', CR_POSES, (p, f, r) => crow(p as never, f, r), { poseName: { ...UNDEAD_POSE, walk: '飛ぶ', guard: 'とまる', stagger: 'ついばむ' } }),
  cart: undeadEntry('cart', '荷車', CT_POSES, (p, f, r) => cart(p as never, f, r), { size: 2.1, poseName: { ...UNDEAD_POSE, walk: '進む', guard: '空の荷台', down: '壊れる' } }),
  bell: undeadEntry('bell', '呪われた鐘', BE_POSES, (p, f, r) => bell(p as never, f, r), { size: 1.45, poseName: { ...UNDEAD_POSE, walk: '吊られる', attack: '鳴る（揺れる）', down: '崩れる' } }),
  worm: undeadEntry('worm', '背骨の長虫（頭）', WM_POSES, (p, f, r) => wormHead(p as never, f, r)),
  'worm-seg': {
    name: '背骨の長虫（節）',
    poses: SEG_POSES,
    // ドット絵の節は、頭からの番号 i で脚の前後がずれる（wrap(f + i, 2)）。黒ずんだ節は i=1 の物。
    model: (p, f, r) => wormSeg(p, p === 'stain' ? f + 1 : f, r),
    sprite: (_d, p, f) => wormSegSprite(p === 'stain' ? 1 : 0, f, p === 'segdown'),
    poseName: { seg: '節', stain: '黒ずんだ節', segdown: '崩れた節' },
  },
  tree: undeadEntry('tree', '穢れの樹', TR_POSES, (p, f, r) => tree(p as never, f, r), { size: 1.7, poseName: { ...UNDEAD_POSE, walk: '揺れる', attack: '根を突き出す（震える）', down: '倒れる' } }),
  'tree-root': {
    name: '穢れの樹（根）',
    poses: ROOT_POSES,
    model: (p, f, r) => root(p, f, r),
    sprite: (_d, p, f) => rootSprite(p === 'root' ? 1 : 0, f),
    poseName: { mound: '予兆（割れる土）', root: '突き出た根' },
    flat: true,
  },
  beetle: undeadEntry('beetle', '墓虫', BT_POSES, (p, f, r) => beetle(p as never, f, r)),
  armor: undeadEntry('armor', '中身のない鎧', AR_POSES, (p, f, r) => armor(p as never, f, r), { size: 1.3, poseName: { ...UNDEAD_POSE, stagger: '崩れる' } }),
  wraith: undeadEntry('wraith', '亡霊', WR_POSES, (p, f, r) => wraith(p as never, f, r)),
  deer: animalEntry('deer', '鹿', '草を食む', { size: 1.3 }),
  rabbit: animalEntry('rabbit', '兎', '耳を伏せる'),
  boar: animalEntry('boar', '猪', '鼻で掘る', { size: 1.15 }),
  hanged: {
    name: '吊られ屍',
    poses: [['walk', 4], ['attack', 3], ['guard', 1], ['stagger', 2], ['down', 1]],
    model: (p, f, r) => resident({ ...ZOMBIE, hanged: true }, p as never, f, r),
    sprite: (d, p, f) => undeadSprite('hanged', d, p as UndeadPose, f),
    poseName: { ...UNDEAD_POSE, guard: '吊られる' },
    size: 1.2,
  },
  'knight-corpse': {
    name: '騎士の亡骸',
    poses: [['down', 1]],
    model: (_p, _f, r) => knightCorpse(r),
    sprite: () => knightCorpseSprite(),
    poseName: { down: '亡骸' },
    tint: () => [0x6c6a64, 0.22, true],
    flat: true,
  },
  sick: {
    name: '病の色（採集人）',
    poses: RES_POSES,
    model: (p, f, r) => resident({ ...LOOKS.gatherer[1], sick: true }, p as never, f, r),
    sprite: (d, p, f) => residentSprite(LOOKS.gatherer[1] as never, d, p as ResidentPose, f, true),
    poseName: RES_POSE,
  },
  risen: risenEntry('起き上がった屍者（農夫）', FARMER),
  hero: heroEntry('shield', '主人公（採集人・丸盾）'),
  'hero-torch': heroEntry('torch', '主人公（採集人・松明）'),
  knight: knightEntry('shield', '騎士'),
  'knight-torch': knightEntry('torch', '騎士（松明）'),
};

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
function text(ctx: Ctx, t: string, x: number, y: number, col = INK, px = 16) {
  ctx.font = `${px}px ${FONT}`; ctx.fillStyle = col; ctx.textBaseline = 'top'; ctx.fillText(t, x, y);
}
/** 立体の角度から、ゲームと同じ考えで 4 方向を選ぶ。 */
export function dirOf(angle: number): Dir {
  const vx = -Math.sin(angle), vy = Math.cos(angle);
  return Math.abs(vx) > Math.abs(vy) ? (vx < 0 ? 1 : 2) : vy < 0 ? 3 : 0;
}
function drawStack(ctx: Ctx, e: Entry, kind: string, pose: string, f: number, angle: number, x: number, y: number, Z: number, r = 1) {
  const b = bake(`${kind}:${pose}:${f}:${r}`, e.model(pose, f, r), angle, e.tint?.(pose));
  blit(ctx, b.canvas, b.ax, b.ay, x, y, Z / b.ppu);
  const fl = e.flame?.(pose, f);
  if (fl) { const [px, py] = project(fl, angle), s = flameSprite(f); blit(ctx, s.canvas, s.ax, s.ay, x + Math.round(px) * Z, y + Math.round(py) * Z, Z); }
  const tr = e.trail?.(pose, f);
  if (tr) { const t = bakeTrail(`${kind}:${pose}:${f}`, tr, angle, r, e.trailColor); blit(ctx, t.canvas, t.ax, t.ay, x, y, Z / t.ppu); }
}
function drawSprite(ctx: Ctx, e: Entry, pose: string, f: number, d: Dir, x: number, y: number, Z: number) {
  const s = e.sprite(d, pose, f);
  blit(ctx, s.canvas, s.ax, s.ay, x, y, Z);
}

function sheet(c: HTMLCanvasElement, kind: string, e: Entry) {
  const k = e.size ?? 1, Z = 4, colW = Math.round(26 * Z * k), rowH = Math.round(40 * Z * k), left = 130, top = 70, gap = 30;
  const rows = e.poses.flatMap(([p, n]) => Array.from({ length: n }, (_, f) => [p, f] as const));
  const W = left + 4 * colW + gap + 8 * colW + 10, H = top + rows.length * rowH + 10;
  c.width = W; c.height = H;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = BG; ctx.fillRect(0, 0, W, H);
  text(ctx, `${e.name}：すべての姿（同じ拡大率）`, 14, 14, GOLD, 20);
  text(ctx, '今のドット絵（4 方向）', left, 46, DIM, 14);
  text(ctx, '積み重ね（16 方向から 8 つ）', left + 4 * colW + gap, 46, DIM, 14);
  rows.forEach(([p, f], i) => {
    const y0 = top + i * rowH, by = y0 + rowH - 18;
    ctx.fillStyle = i % 2 ? '#1b1a20' : BG; ctx.fillRect(0, y0, W, rowH);
    const n = e.poses.find((q) => q[0] === p)![1];
    text(ctx, `${e.poseName[p] ?? p}${n > 1 ? ` ${f + 1}` : ''}`, 14, y0 + rowH / 2 - 10);
    let x = left + colW / 2;
    for (const d of [0, 2, 3, 1] as Dir[]) { shadow(ctx, x, by, 5 * Z); drawSprite(ctx, e, p, f, d, x, by, Z); x += colW; }
    x += gap;
    for (let j = 0; j < 8; j++) { shadow(ctx, x, by, 5 * Z); drawStack(ctx, e, kind, p, f, (-j * Math.PI) / 4, x, by, Z); x += colW; }
  });
}

/** ゲームと同じ拡大率（2.6 × 画面の倍率 2）で、いろいろな姿と向きを並べる。左がドット絵、右が積み重ね。 */
function scene(c: HTMLCanvasElement, kind: string, e: Entry) {
  const Z = 2.6 * 2, half = 620, H = 640;
  c.width = half * 2 + 10; c.height = H;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = BG; ctx.fillRect(0, 0, c.width, H);
  const all = e.poses.flatMap(([p, n]) => Array.from({ length: n }, (_, f) => [p, f] as const));
  const spots: [number, number, number][] = [[-70, -50, 0.4], [-20, -60, -0.7], [35, -45, 1.1], [75, -55, 2.6], [-80, 5, -1.3], [-30, 0, 0.2], [20, 10, -2.3], [70, 0, 1.8], [-50, 55, -0.5], [5, 60, 0.9], [60, 55, -0.2]];
  for (let side = 0; side < 2; side++) {
    const ox = side * (half + 10);
    ctx.save(); ctx.beginPath(); ctx.rect(ox, 0, half, H); ctx.clip();
    ctx.fillStyle = GROUND; ctx.fillRect(ox, 0, half, H);
    for (let i = 0; i < 160; i++) {
      const a = Math.sin(i * 12.9898) * 43758.5453, b = Math.sin(i * 78.233) * 12345.678;
      ctx.fillStyle = i % 3 ? '#34322a' : '#24231d';
      ctx.fillRect(ox + Math.floor((a - Math.floor(a)) * half / Z) * Z, Math.floor((b - Math.floor(b)) * H / Z) * Z, Z * 3, Z * 2);
    }
    const cx = ox + half / 2, cy = H / 2 + 90;
    spots.map((s, i) => [s, all[i % all.length]] as const).sort((p, q) => p[0][1] - q[0][1]).forEach(([[wx, wy, ang], [p, f]]) => {
      const x = cx + wx * Z * 0.7, y = cy + wy * Z * SQ * 1.3;
      if (p !== 'down' && !e.flat) shadow(ctx, x, y, 5 * Z);
      if (side === 0) drawSprite(ctx, e, p, f, dirOf(ang), x, y, Z);
      else drawStack(ctx, e, kind, p, f, ang, x, y, Z);
    });
    ctx.restore();
    ctx.fillStyle = 'rgba(10,9,12,0.7)'; ctx.fillRect(ox, 0, half, 32);
    text(ctx, side === 0 ? '今のドット絵（4 方向）' : '積み重ね（16 方向）', ox + 12, 8, GOLD, 16);
  }
}

/** 連番用：左がドット絵、右が積み重ね。歩きながら一回り、続けて攻撃。 */
function spin(c: HTMLCanvasElement, kind: string, e: Entry) {
  const k = e.size ?? 1, Z = 5, colW = Math.round(30 * Z * k), W = colW * 2, H = Math.round(38 * Z * k) + 30;
  c.width = W; c.height = H;
  const ctx = c.getContext('2d')!;
  (window as any).frameCount = 64;
  (window as any).spinFrame = (i: number) => {
    const angle = (-i / 64) * Math.PI * 2;
    const atk = i % 16 >= 12; // 一回りの間に、ときどき振る
    let pose = atk ? 'attack' : 'walk', f = atk ? Math.min(2, i % 16 - 12) : Math.floor(i / 2) & 3;
    if (atk && !e.poses.some((q) => q[0] === 'attack')) [pose, f] = ['run', i % 16 - 12]; // 攻撃のない動物は、ときどき駆ける
    if (!e.poses.some((q) => q[0] === 'walk')) { // 歩きのない絵（亡骸など）は、すべての姿を順に回す
      const rows = e.poses.flatMap(([p, n]) => Array.from({ length: n }, (_, k) => [p, k] as const));
      [pose, f] = rows[Math.floor(i / 8) % rows.length];
    }
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = GROUND; ctx.fillRect(0, 0, W, H);
    const y = Math.round(34 * Z * k);
    ['今のドット絵', '積み重ね'].forEach((t, j) => {
      const x = colW * (j + 0.5);
      shadow(ctx, x, y, 5 * Z);
      if (j === 0) drawSprite(ctx, e, pose, f, dirOf(angle), x, y, Z);
      else drawStack(ctx, e, kind, pose, f, angle, x, y, Z);
      ctx.textAlign = 'center'; text(ctx, t, x, y + 10, DIM, 13); ctx.textAlign = 'left';
    });
  };
}

function live(c: HTMLCanvasElement, kind: string, e: Entry) {
  const ctx = c.getContext('2d')!;
  const ui = document.getElementById('ui')!;
  ui.innerHTML = `
    <label>姿 <select id="pose">${e.poses.map(([p]) => `<option value="${p}">${e.poseName[p] ?? p}</option>`).join('')}</select></label>
    <label><input id="fine" type="checkbox"> 倍の細かさ</label>
    <label><input id="spin" type="checkbox" checked> 回す</label>
    <label><input id="anim" type="checkbox" checked> 動かす</label>`;
  const $ = (id: string) => document.getElementById(id) as HTMLInputElement;
  let angle = 0.4, last = performance.now(), t = 0, drag: number | null = null;
  c.addEventListener('pointerdown', (ev) => { drag = ev.clientX; $('spin').checked = false; });
  addEventListener('pointerup', () => (drag = null));
  addEventListener('pointermove', (ev) => { if (drag != null) { angle -= (ev.clientX - drag) * 0.012; drag = ev.clientX; } });
  const frame = (now: number) => {
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    if ($('spin').checked) angle -= dt * 0.5;
    if ($('anim').checked) t += dt;
    const pose = $('pose').value, n = e.poses.find((q) => q[0] === pose)![1];
    const f = Math.floor(t * (pose === 'walk' ? 6 : 3)) % n;
    const W = c.clientWidth, colW = W / 2;
    const sz = e.size ?? 1, Z = Math.max(2, Math.min(8, Math.floor(colW / 26 / sz)));
    const H = Math.round(38 * Z * sz) + 30;
    const dpr = devicePixelRatio || 1;
    if (c.width !== Math.round(W * dpr) || c.height !== Math.round(H * dpr)) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); c.style.height = H + 'px'; }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = GROUND; ctx.fillRect(0, 0, W, H);
    const y = Math.round(34 * Z * sz);
    ['今のドット絵（4 方向）', '積み重ね'].forEach((label, k) => {
      const x = Math.round(colW * (k + 0.5));
      if (pose !== 'down') shadow(ctx, x, y, 5 * Z);
      if (k === 0) drawSprite(ctx, e, pose, f, dirOf(angle), x, y, Z);
      else drawStack(ctx, e, kind, pose, f, angle, x, y, Z, $('fine').checked ? 2 : 1);
      ctx.font = `13px ${FONT}`; ctx.fillStyle = DIM; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
      ctx.fillText(label, x, y + 10);
      ctx.textAlign = 'left';
    });
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

/** 確かめ用：一つの姿を、ドット絵と積み重ねの 4 つの角度で大きく。?view=big&pose=idle&f=0 */
function big(c: HTMLCanvasElement, kind: string, e: Entry, pose: string, f: number) {
  const k = e.size ?? 1, Z = 10, colW = Math.round(26 * Z * k), H = Math.round(38 * Z * k);
  c.width = colW * 6; c.height = H;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = GROUND; ctx.fillRect(0, 0, c.width, H);
  const y = Math.round(34 * Z * k);
  drawSprite(ctx, e, pose, f, 0, colW * 0.5, y, Z);
  drawSprite(ctx, e, pose, f, 2, colW * 1.5, y, Z);
  [0, -Math.PI / 4, -Math.PI / 2, Math.PI].forEach((a, i) => drawStack(ctx, e, kind, pose, f, a, colW * (i + 2.5), y, Z));
}

const q = new URLSearchParams(location.search);
const view = q.get('view'), kind = q.get('kind') || (window as any).KIND || 'skeleton', entry = ENTRIES[kind];
const c = document.getElementById('c') as HTMLCanvasElement;
if (view === 'sheet') sheet(c, kind, entry);
else if (view === 'scene') scene(c, kind, entry);
else if (view === 'spin') spin(c, kind, entry);
else if (view === 'big') big(c, kind, entry, q.get('pose') || 'walk', +(q.get('f') || 0));
else live(c, kind, entry);
if (view) { c.style.width = c.width + 'px'; document.getElementById('ui')?.remove(); document.querySelector('p')?.remove(); }
(window as any).done = true;
