import type { Post } from './post';
import { ColorPage, TexturePage, Shelf, shades, nextAtlasFrame, resetAtlases, type Tile } from './atlas';
// スプライトスタッキング。ボクセルモデルを層ごとに回して重ね、1 枚の画像に焼き込む。
// 角度（16 方向）・傷み・建設の進み具合ごとにキャッシュする。焼いた画像は、大きな画像（アトラス）に敷き詰めて持つ。
import { VoxelModel, hash3 as hash3_, shade as shade_, matOf as matOf_, MAT as MAT_, LIT_PANE_HI } from './voxel';
import { buildModel, snowCover, pieceOf, cutPiece, type ModelName } from '../art/models';
import { ferryPierPart } from '../art/landmarks';
import { SNOW_STEPS, type ShadeMask } from './snow';
// 焼く処理の重いループで使うので、import した値はローカル変数にコピーする（Vitest では import した値を使うたびにプロパティ参照に変換され、何倍も遅くなる）。
const hash3 = hash3_, matOf = matOf_, shade = shade_, MAT = { ...MAT_ } as typeof MAT_;

/** 画面の縦のつぶれ（見下ろしの角度）。 */
export const SQ = 0.5;
// 焼き込みの細かさ：焼いた画像の 1 ピクセルが、ワールドの 1 単位（人物のドット 1 つ）になるように焼く。
// 1 ボクセルを scale 単位の大きさで描くモデル（建物は 2.5）は、1 ボクセルを scale ピクセルで焼く。
// こうして、建物・木・人物のドットの太さを画面の上でそろえる（設計書 §10）。
export const ANGLE_STEPS = 16;

/** 灯るガラスのマスクの一枚（灯るピクセルを囲む四角）。src の (sx, sy) から w × h の所を、画像の左上から (ox, oy) ずらして重ねる。 */
export interface PaneMask {
  /** 夜明けまで灯る窓は 0、夜半までの窓は 1。 */
  group: number;
  src: ColorPage;
  sx: number;
  sy: number;
  w: number;
  h: number;
  ox: number;
  oy: number;
}

export interface Baked {
  /** 灯るガラスのマスク（灯る窓のある家だけ）。アトラスでは、画像の真下に並べて同じアトラスに入れ、一緒に空ける。 */
  panes?: PaneMask[];
  /**
   * スプライトの入っている画像。ふつうは、たくさんのスプライトを敷き詰めた大きな 1 枚（アトラス）で、このスプライトはその中の (sx, sy) から sw × sh の所。
   * 描く時は、この四角だけを切り出して描く（drawImage の 9 引数の形）。
   */
  color: ColorPage;
  /**
   * 面の向きの画像（色と同じ並びで、同じ所に入れる）。ピクセルごとに面の向きを色にして入れる（R：画面の右、G：手前、B：上。-1..1 を 0..255 に）。
   * 仕上げで、灯りに向いた面だけを照らすのに使う（post.ts）。
   */
  normal: TexturePage;
  sx: number;
  sy: number;
  sw: number;
  sh: number;
  /** 地面の中心が来るピクセル位置（画像の左上から）。 */
  ax: number;
  ay: number;
  /** モデルの高さ（単位）。 */
  h: number;
}

const models = new Map<string, VoxelModel>();
/** 足場のモデル（最近使った順。焼き直す時にまた組めばよいので、多くは持たない）。 */
const scaffoldModels = new Map<string, VoxelModel>();
const MAX_SCAFFOLD_MODELS = 12;
/** 焼いた画像（キー → 画像と、入っているアトラス）。 */
const baked = new Map<string, { b: Baked; page: Page }>();
/** 崩れ落ちる途中の画像は一秒ほどしか使わないので、アトラスに入れず、別の小さな置き場に一枚ずつ持つ（長く使う画像を押し出さないように）。影も同じ。 */
const fallBaked = new Map<string, Baked>(), fallShadows = new Map<string, Shadow>();
/** 崩れ落ちる途中の画像の置き場の数。坂の柵・石壁は切れごとに焼くので数は多いが、一枚ずつは小さい（render/pieces.ts）。 */
export const MAX_FALL = 96;
/** アトラスより大きな画像（今のモデルにはない）は、一枚ずつ別に持つ。 */
const bigBaked = new Map<string, Baked>();
const MAX_BIG = 64;

// アトラス：焼いた画像を大きな画像に敷き詰める。一枚ずつ別の画像だと、GPU は画像を替えるたびに描くのを区切るので、
// 同じ画像から切り出して描く物を増やし、続けて描けるようにする。
// 画像は一枚ずつ捨てられない（空いた所を詰め直さない）ので、いっぱいになったら、アトラスを丸ごと空ける。
// - 描くために要る時は、このフレームにも前のフレームにも描いていない中で、最後に使った（描いた・先に焼いた）のがいちばん前のものを空ける
//   （見えている物の画像を捨てて焼き直さない。このフレームに描いた画像は、人物の透かしでフレームの終わりにもう一度描く）。どれも空けられなければ、上限を越えて作る。
// - 先に焼く時は、しばらく誰も使っていないものしか空けない（空けて焼いた分をまた先に焼いて空ける、の繰り返しにしない）。
//   空けられなければ、空きができるまで先に焼くのをやめる。
// - 上限を越えた分は、しばらく描いていないものから、フレームの始めに捨てる（見えている物を捨てて焼き直すのを、毎フレーム繰り返さない）。
const PAGE = 1024;
// 見えている物（ふつう 1〜2 枚）と、カメラを回した時に通る隣の向きを先に焼く分。
const MAX_PAGES = 6;
/** 上限を越えても、これより多くは持たない（越えたら、見えている物の画像でも捨てる）。 */
const HARD_PAGES = MAX_PAGES * 2;
/** 「しばらく」のフレーム数（先に焼く時に空けてよい・上限を越えた分を捨ててよい）。 */
const STALE = 300;
/** 先に焼く画像の置き場があると見る、アトラスの下に残った空きの高さ（いちばん背の高い画像が入る。焼く前には画像の大きさが分からないので）。 */
const ROOM_ROW = 256;
/** 先に焼く場所がない時に、次に試すまでのフレーム数。 */
const AHEAD_RETRY = 60;
/** 画像と画像の間の空き（隣の画像の縁を拾わないように。焼いた画像自体にも透明な縁がある）。 */
const GAP = 1;
interface Page {
  color: ColorPage;
  normal: TexturePage;
  shelf: Shelf;
  keys: string[];
  /** 最後に描くのに取り出したフレーム（-1 はまだ描いていない）。 */
  drawn: number;
  /** 最後に焼いた・取り出したフレーム（先に焼いた分も含む）。空けるものを選ぶ順に使う。 */
  touched: number;
}
const pages: Page[] = [];
/** いまのフレームの番号（renderer が毎フレーム beginBakeFrame で進める）。 */
let frameNo = 0;
/** 先に焼いている間か（描くための取り出しではない）。 */
let ahead = false;
/** 先に焼く場所がなく、このフレームまでやめている（アトラスが空くか増えれば、すぐ再開する）。 */
let aheadBlockedUntil = 0;
export function resetBakes(post?: Post): void {
  resetAtlases(post);
  for (const p of pages) release(p);
  releaseRetired();
  pages.length = 0;
  baked.clear();
  for (const store of [fallBaked, bigBaked]) {
    for (const b of store.values()) release(b);
    store.clear();
  }
  shadows.clear();
  fallShadows.clear();
  pending.clear();
  shadowPending.clear();
  fallPending.length = 0;
  aheadBlockedUntil = 0;
}

// 個別の画像も、このフレームのシーンと輪郭がすべて描き終わるまで捨てない。
const retired: Baked[] = [];
function release(p: Page | Baked): void {
  p.normal.dispose();
  p.color.dispose();
}
function releaseRetired(): void {
  for (const p of retired) release(p);
  retired.length = 0;
}

export function beginBakeFrame(): void {
  releaseRetired();
  nextAtlasFrame();
  frameNo++;
  swapMs = 0;
  overlayMs = 0;
  // 上限を越えた分は、まだ何も描いていないフレームの始めに捨てる。
  while (pages.length > MAX_PAGES) {
    // 天井までは、しばらく描いても先に焼いてもいないものだけ捨てる。天井を越えたら、前のフレームに描いた物の入ったものだけ残す
    // （捨ててもすぐ焼き直して、毎フレーム繰り返すだけなので）。その中で、最後に使ったのがいちばん前のものから。
    const over = pages.length > HARD_PAGES;
    let old: Page | null = null;
    for (const p of pages) {
      const keep = over ? p.drawn >= frameNo - 1 : p.touched >= frameNo - STALE;
      if (!keep && (!old || p.touched < old.touched)) old = p;
    }
    if (!old) break;
    emptyPage(old);
    release(old);
    pages.splice(pages.indexOf(old), 1);
  }
}

/** アトラスの中の画像を、すべて捨てる。 */
function emptyPage(p: Page): void {
  for (const k of p.keys) baked.delete(k);
  p.keys.length = 0;
  p.color.ctx?.clearRect(0, 0, PAGE, PAGE);
  p.shelf = new Shelf();
  aheadBlockedUntil = 0;
}

function newPage(): Page {
  aheadBlockedUntil = 0;
  return { color: new ColorPage(PAGE, PAGE), normal: new TexturePage(PAGE, PAGE), shelf: new Shelf(), keys: [], drawn: -1, touched: frameNo };
}

/** 先に焼く画像の置き場がありそうか（アトラスを増やせる・しばらく使っていないものがある・どれかに空きが残っている）。 */
function roomAhead(): boolean {
  if (pages.length < MAX_PAGES) return true;
  for (const p of pages) if (p.touched < frameNo - STALE || p.shelf.y + p.shelf.rowH + GAP < PAGE - ROOM_ROW) return true;
  return false;
}

/** 先に焼くのを、しばらくやめる。アトラスが古くなれば空けられるようになるので、しばらくしたらまた試す。
 * それまでに積まれていた物は、その時にはもう要らない向きや姿のことが多いので捨てる。 */
function blockAhead(): void {
  aheadBlockedUntil = frameNo + AHEAD_RETRY;
  pending.clear();
}

/** W × H（アトラスに収まる大きさ）の空きを、アトラスの中に取る。先に焼く時に空きが作れなければ null。 */
function allocate(W: number, H: number): { page: Page; x: number; y: number } | null {
  const fit = (p: Page): { page: Page; x: number; y: number } | null => {
    const at = p.shelf.fit(PAGE, W, H);
    return at && { page: p, ...at };
  };
  for (const p of pages) {
    const at = fit(p);
    if (at) return at;
  }
  let victim: Page | null = null;
  if (pages.length >= MAX_PAGES) {
    for (const p of pages) {
      // 描く時も、前のフレームに描いた物（いまも見えている物）の入ったアトラスは空けない（空けると、そのフレームのうちに見えている物を焼き直し続ける）。
      const ok = ahead ? p.touched < frameNo - STALE : p.drawn < frameNo - 1;
      if (ok && (!victim || p.touched < victim.touched)) victim = p;
    }
    if (!victim && ahead) {
      blockAhead();
      return null;
    }
  }
  if (victim) emptyPage(victim);
  else {
    victim = newPage();
    pages.push(victim);
  }
  return fit(victim);
}

/** 先に焼く物の待ち行列（キー → 焼き方）。影は別の行列（アトラスが空かずに物を先に焼けない間も、影は作る）。 */
const pending = new Map<string, () => void>(), shadowPending = new Map<string, () => void>();
const MAX_PENDING = 600;
/** これまでに焼いた数（テストのツールが、回した直後に焼いた数を数えるのに使う）。 */
export let bakeCount = 0;

/**
 * 冬の間は、どの物にも上に雪を積もらせて焼く（§33 の 32）。値は地面と同じ雪の深さの段（0 は雪がない。snow.ts）で、
 * 地面が薄い雪の時は物の上も薄い。renderer が毎フレーム決める。
 */
let snow = 0;
/** 一つ前の雪の段（段が変わった後、新しい段の画像が焼けるまでは前の段の画像を描く。焼くのは一フレーム SNOW_SWAP_MS まで）。 */
let snowWas = 0;
/** 雪の段が変わった後、前の段の画像があるのに新しい段を焼くのに、一フレームで使ってよい時間（ms）と、このフレームで使った時間。 */
const SNOW_SWAP_MS = 3;
let swapMs = 0, swapBaking = false;
/** このフレームに、雪の段の替わり目に重ねる画像を焼くのに使った時間（bakedFor）。 */
let overlayMs = 0;
export function setSnow(step: number): void {
  if (step === snow) return;
  snowWas = snow;
  snow = step;
  // 今の段と前の段のほかの、雪のモデルは捨てる（冬のうちに段が上下して、同じモデルを幾つも持たないように）。
  for (const key of models.keys()) {
    const m = /:s(\d+)$/.exec(key);
    if (m && +m[1] !== snow && +m[1] !== snowWas) models.delete(key);
  }
}

/**
 * 雪の段 sn の画像（いまの段の画像と同じキーの、雪だけ違う画像）。焼いてあれば返し、なければ一フレーム SNOW_SWAP_MS まで焼いて、間に合わなければ null。
 * 重ねない物（崩れ落ちる途中）は false。
 * 地面の雪の段の替わり目に、前の段の画像の上へ新しい段の画像を重ねて溶かす時と、溶かし始める前に新しい段の画像を焼いておく時に使う（renderer.ts の drawModel）。
 * 焼く時間は、いまの段の画像を焼き直す分（SNOW_SWAP_MS）と別に数える（重ねる画像を焼いて、いまの段の画像が二つ前の段の画像のまま残らないように）。
 * 雪は色だけで形を変えないので、二つの画像は同じ所に重なる。
 */
export function bakedFor(name: ModelName, variant: number, angle: number, ruin: number, cut: number, scale: number, sn: number): Baked | null | false {
  if (sn === snow || name === 'drop') return getBaked(name, variant, angle, ruin, cut, scale);
  // 崩れ落ちる途中の画像は短い間しか描かないので、重ねない（false）。足場はモデルを最近使った幾つかしか持たず、
  // 二つの段のモデルを交互に組み直すことになるので、重ねない（替わり目を終えた時に替わる）。
  if (ruinCode(ruin) > 4 || name === 'scaffold') return false;
  const key = bakedKey(name, variant, angleIndex(angle), ruin, cut, scale, sn);
  const e = baked.get(key);
  if (e) { touch(e.page); return e.b; }
  const big = bigBaked.get(key);
  if (big) { bigBaked.delete(key); bigBaked.set(key, big); return big; }
  if (overlayMs >= SNOW_SWAP_MS) return null;
  // いまの段を一時 sn にして焼く（焼く時のキーとモデルが sn になる）。前の段の画像を探す分かれ道には入らない。
  const t0 = performance.now(), keep = snow;
  snow = sn;
  swapBaking = true;
  try {
    return lookupOrBake(name, variant, angle, ruin, cut, scale);
  } finally {
    snow = keep;
    swapBaking = false;
    overlayMs += performance.now() - t0;
  }
}

/** いまの雪の段と一つ前の段（雪の段を変えるテストが、始めに記録して終わりに restoreSnow で戻す）。 */
export function snowState(): { snow: number; was: number } {
  return { snow, was: snowWas };
}
export function restoreSnow(st: { snow: number; was: number }): void {
  snow = st.snow;
  snowWas = st.was;
}

/** モデル。snowy は雪の深さの段（false は雪なし。影の形や煙突の位置のように、雪で変わらない所を見る時）。 */
export function model(name: ModelName, variant: number, snowy: number | false = snow): VoxelModel {
  // 落とし物には雪を積もらせない（落ちて間もなく、雪で中身の色が消えると何が落ちているか分からない）。冬も同じモデルを使う。
  const sn = name === 'drop' ? 0 : snowy || 0;
  const key = `${name}:${variant}${sn ? ':s' + sn : ''}`;
  // 足場は建物ごと・段ごと・向きごとに組む大きなモデルなので、決まったモデルと分けて、最近使った幾つかだけを持つ。
  const store = name === 'scaffold' ? scaffoldModels : models;
  let m = store.get(key);
  if (m) {
    if (store === scaffoldModels) { store.delete(key); store.set(key, m); }
    return m;
  }
  if (name === 'wallpiece') {
    // 切れは、雪を積もらせた元のモデルから切る（雪の吹き溜まりが切れ目で途切れず、切る数が変わっても同じ所に積もる）。
    const pc = pieceOf(variant);
    m = cutPiece(model(pc.base, pc.v, snowy), pc.base, pc.n, pc.p, pc.tight);
  } else if (name === 'landing' && variant > 0) {
    // 桟橋の分けた型も、雪を積もらせた全体から切る（art/landmarks.ts の ferryPierPart）。
    m = ferryPierPart(model('landing', 0, snowy), variant);
  } else {
    m = buildModel(name, variant);
    if (sn) snowCover(m, name.length * 131 + variant, sn / SNOW_STEPS);
  }
  store.set(key, m);
  if (store === scaffoldModels && store.size > MAX_SCAFFOLD_MODELS) store.delete(store.keys().next().value!);
  return m;
}

export function angleIndex(angle: number): number {
  const step = (Math.PI * 2) / ANGLE_STEPS;
  return ((Math.round(angle / step) % ANGLE_STEPS) + ANGLE_STEPS) % ANGLE_STEPS;
}

/**
 * 焼き込み済みの画像を返す。
 * ruin: 0..1 の傷み（0.95 以上は瓦礫）。1 を超える値は崩れ落ちる途中（1 + 進み。瓦礫の高さまで沈んでいく）。SCORCHED は崩さず焦げだけ。
 * cut: 0..1 建設の進み具合（1 で完成）。
 */
export function getBaked(name: ModelName, variant: number, angle: number, ruin = 0, cut = 1, scale = 1): Baked {
  return lookupOrBake(name, variant, angle, ruin, cut, scale)!;
}

/** 先に焼いている間（ahead）に、アトラスに置き場がなければ、焼いた分を捨てて null を返す。描く時は null にならない。 */
function lookupOrBake(name: ModelName, variant: number, angle: number, ruin: number, cut: number, scale: number): Baked | null {
  const ai = angleIndex(angle);
  const rq = ruinCode(ruin);
  const cq = cut >= 1 ? 8 : Math.max(1, Math.floor(cut * 8));
  const key = bakedKey(name, variant, ai, ruin, cut, scale);
  const e = baked.get(key);
  if (e) {
    touch(e.page);
    return e.b;
  }
  const store = rq > 4 ? fallBaked : bigBaked;
  const f = store.get(key);
  if (f) {
    store.delete(key);
    store.set(key, f);
    return f;
  }
  // 雪の段が変わった後は、見えている物がみな焼き直しになる。前の段の画像がある物は、一フレームに SNOW_SWAP_MS まで焼き、
  // 越えた分は前の段の画像を描いて次のフレームへ回す（一度に焼いて画面が止まらないように。時間で打ち切らないので、いつかは焼き終わる）。
  // 崩れ落ちる途中の画像は短い間しか描かないので、そのまま焼く。
  if (!ahead && !swapBaking && snowWas !== snow && rq <= 4) {
    const oldKey = bakedKey(name, variant, ai, ruin, cut, scale, snowWas);
    const old = baked.get(oldKey), big = old ? undefined : bigBaked.get(oldKey);
    if (old || big) {
      if (swapMs >= SNOW_SWAP_MS) {
        if (old) touch(old.page);
        prefetchBaked(name, variant, angle, ruin, cut, scale);
        return old ? old.b : big!;
      }
      const t0 = performance.now();
      swapBaking = true;
      try {
        return lookupOrBake(name, variant, angle, ruin, cut, scale);
      } finally {
        swapBaking = false;
        swapMs += performance.now() - t0;
      }
    }
  }
  // 先に焼く場所がない（ないと分かっている）間は、焼かない（焼いてから置き場がないと分かると、焼いた分が無駄になる）。
  if (ahead && rq <= 4 && (frameNo < aheadBlockedUntil || !roomAhead())) {
    blockAhead();
    return null;
  }
  const px = bake(model(name, variant, snow), (ai / ANGLE_STEPS) * Math.PI * 2, ruinOfCode(rq), cq / 8, scale);
  if (rq > 4 || px.W > PAGE || px.H + paneRoom(px) > PAGE) {
    bakeCount++;
    // アトラスに入れない画像（崩れ落ちる途中の画像と、アトラスより大きな画像）は、一枚ずつの画像で別の置き場に持つ。
    const one = standalone(px);
    store.set(key, one);
    if (store.size > (rq > 4 ? MAX_FALL : MAX_BIG)) {
      const [old, b] = store.entries().next().value!;
      retired.push(b);
      store.delete(old);
    }
    return one;
  }
  const at = allocate(px.W, px.H + paneRoom(px));
  if (!at) return null;
  bakeCount++;
  const { page, x, y } = at;
  // 灯るガラスのマスクは色の画像の下の行に入っているので、色と一緒に一度で書く（GPU へ送る回数を増やさない）。
  page.color.put(x, y, px.color);
  page.normal.put(x, y, px.W, px.H, px.normal.data);
  page.keys.push(key);
  touch(page);
  const panes = px.panes?.map((p): PaneMask => ({ group: p.group, src: page.color, sx: x, sy: y + p.row, w: p.w, h: p.h, ox: p.ox, oy: p.oy }));
  const b: Baked = { color: page.color, normal: page.normal, sx: x, sy: y, sw: px.W, sh: px.H, ax: px.ax, ay: px.ay, h: px.h, panes };
  baked.set(key, { b, page });
  return b;
}

/** 先に焼く（描くためではない）として fn を走らせる。 */
function aheadOf(fn: () => void): void {
  ahead = true;
  try {
    fn();
  } finally {
    ahead = false;
  }
}

function touch(p: Page): void {
  p.touched = frameNo;
  if (!ahead) p.drawn = frameNo;
}

/** 焼いたピクセルを、一枚ずつの画像にする（アトラスに入れない画像）。 */
function standalone(px: BakedPixels): Baked {
  const color = new ColorPage(px.color.width, px.color.height);
  color.put(0, 0, px.color);
  const panes = px.panes?.map((p): PaneMask => ({ group: p.group, src: color, sx: 0, sy: p.row, w: p.w, h: p.h, ox: p.ox, oy: p.oy }));
  const normal = new TexturePage(px.W, px.H);
  normal.put(0, 0, px.W, px.H, px.normal.data);
  return { color, normal, sx: 0, sy: 0, sw: px.W, sh: px.H, ax: px.ax, ay: px.ay, h: px.h, panes };
}

/** 色の画像の下に並べた、灯るガラスのマスクの行の高さ。 */
function paneRoom(px: BakedPixels): number {
  return px.color.height - px.H;
}

/**
 * 傷みを、焼いて持つ段に丸める：0〜3 は傷みの段、4 は瓦礫、5〜7 は崩れ落ちる途中の段。
 * 崩れ落ちる途中は、初めの四半分は傷みのいちばん深い段のまま立っていて、そこから段ごとに沈み、最後に瓦礫になる（高さが等しく刻まれる）。
 * 時とともにどう沈むかは fallingRuin。
 */
function ruinCode(ruin: number): number {
  if (ruin > 1) {
    const step = Math.floor((ruin - 1) * 4);
    return step <= 0 ? 3 : 4 + Math.min(3, step);
  }
  return ruin >= 0.95 ? 4 : Math.min(3, Math.floor(ruin * 4));
}
/** 崩れ落ち始めてから、途中の段の画像を焼き上げるまで待つ秒（数フレーム。焼けていない段を描く所で焼くと、引っかかる）。 */
export const FALL_BAKE = 0.06;
/**
 * 崩れ落ちる途中の傷みの値（1 を超える値）。sec は崩れ始めてからの秒、total は崩れ落ちるのにかかる秒。
 * 破られた一撃のすぐ後に一段大きく沈み、あとは崩れ落ちる間じゅうゆっくり沈んで瓦礫に落ち着く
 * （初めにゆっくりだと、破られて通れるのに立って見える。途中で沈み切ると、終わりまで止まって見える）。
 */
export function fallingRuin(sec: number, total: number): number {
  if (sec < FALL_BAKE) return 1.01;
  const k = Math.min(1, (sec - FALL_BAKE) / (total - FALL_BAKE));
  return 1.26 + 0.5 * k;
}

/**
 * 崩さずに焦げだけをかける傷み（火で落ちた町の目印・壺・木箱など。崩すと何の物か分からなくなる物に）。
 * 負の値なので崩れの決まり（正の傷みだけを見る）にかからず、段も 0〜4 と重ならない。
 */
export const SCORCHED = -1;
/** 焦げだけの時の、焦げの広さ（傷みの段の焦げと同じ式に入れる値）。 */
const SCORCH_BURN = 0.8;

/** 段から、焼く時の傷みの値へ。 */
function ruinOfCode(code: number): number {
  return code <= 4 ? code / 4 : 1 + (code - 4) / 4;
}

function bakedKey(name: ModelName, variant: number, ai: number, ruin: number, cut: number, scale: number, sn = snow): string {
  const rq = ruinCode(ruin);
  const cq = cut >= 1 ? 8 : Math.max(1, Math.floor(cut * 8));
  return `${name}:${variant}:${ai}:${rq}:${cq}:${scale}${sn && name !== 'drop' ? ':s' + sn : ''}`; // 落とし物は冬も同じモデル（model）
}

/**
 * 先に焼いておく物として登録する（カメラを回した直後に、焼くのが重なって引っかからないように）。
 * 実際に焼くのは bakeIdle で、時間の余った時に少しずつ。
 */
export function prefetchBaked(name: ModelName, variant: number, angle: number, ruin = 0, cut = 1, scale = 1): void {
  // 崩れ落ちる途中の画像は、隣の向きまでは焼かない（崩れ始めに prefetchFall で頼む）。
  // 先に焼くのをやめている間は積まない（積んでも、再開する頃には要らない物が多い）。
  if (ruinCode(ruin) > 4 || frameNo < aheadBlockedUntil) return;
  const key = bakedKey(name, variant, angleIndex(angle), ruin, cut, scale);
  if (baked.has(key) || bigBaked.has(key) || pending.has(key) || pending.size >= MAX_PENDING) return;
  const snowy = snow;
  pending.set(key, () => {
    if (baked.has(key) || bigBaked.has(key)) return;
    // 積んだ時と焼く時で冬かどうかが変わっていれば、焼かない（違う画像を同じキーで持たないように）。
    if (snowy === snow) lookupOrBake(name, variant, angle, ruin, cut, scale);
  });
}

/** 崩れ落ちる途中の画像の待ち行列（崩れ始めてから使うまでの短い間に焼く。浅い段から先に。期限を過ぎた物は焼かない）。 */
const fallPending: { key: string; code: number; until: number; fn: () => void }[] = [];

/**
 * 崩れ落ちる途中の画像を、崩れ始めた時に頼む。カメラが動いていても毎フレーム fallIdle で焼く（ふつうの先焼きの行列に並べると、
 * 隣の向きの物の後ろで待たされたり、溢れて捨てられたりして、結局描く所で焼くことになった）。
 */
export function prefetchFall(name: ModelName, variant: number, angle: number, ruin: number, cut: number, scale: number, untilMs: number): void {
  const key = bakedKey(name, variant, angleIndex(angle), ruin, cut, scale);
  if (fallBaked.has(key) || fallPending.some((p) => p.key === key)) return;
  const snowy = snow;
  fallPending.push({ key, code: ruinCode(ruin), until: untilMs, fn: () => { if (!fallBaked.has(key) && snowy === snow) getBaked(name, variant, angle, ruin, cut, scale); } });
}

/**
 * 崩れ落ちる途中の傷みの値を、もう焼けている段に下げる（まだ焼けていない段は一つ浅い段で描き、描く所で焼いて引っかからない）。
 * 集落が落ちて一度にいくつも崩れると、焼くのが沈む速さに追いつかないことがある。
 */
export function bakedFall(name: ModelName, variant: number, angle: number, ruin: number, cut: number, scale: number): number {
  const ai = angleIndex(angle);
  // 欲しい段が焼けていなければ、先に焼く物に入れる（崩れ始めた後にカメラを回した時も、すぐ焼ける）。
  if (ruinCode(ruin) > 4 && !fallBaked.has(bakedKey(name, variant, ai, ruin, cut, scale))) prefetchFall(name, variant, angle, ruin, cut, scale, performance.now() + 1000);
  let r = ruin;
  while (ruinCode(r) > 4 && !fallBaked.has(bakedKey(name, variant, ai, r, cut, scale))) r = Math.max(1.01, r - 0.25); // 1 ちょうどは瓦礫の段
  return r;
}

/** 崩れ落ちる途中の画像を、budgetMs ミリ秒まで焼く（毎フレーム）。 */
export function fallIdle(budgetMs: number): void {
  const t0 = performance.now();
  while (fallPending.length && performance.now() - t0 < budgetMs) {
    let best = 0;
    for (let i = 1; i < fallPending.length; i++) if (fallPending[i].code < fallPending[best].code) best = i;
    const [p] = fallPending.splice(best, 1);
    if (t0 <= p.until) aheadOf(p.fn);
  }
}

/** 描く傷みの値（崩れ落ちる途中は、焼いて持つ段の値に直す）。影や付きものを、建物の画像と同じ段で描くのに使う。 */
export function shownRuin(ruin: number): number {
  return ruin > 1 ? ruinOfCode(ruinCode(ruin)) : ruin;
}

/** 先に焼く物を、budgetMs ミリ秒まで焼く。 */
export function bakeIdle(budgetMs: number): void {
  const t0 = performance.now();
  // 影と物で時間を分ける（影は物より先に描くので先に作るが、半分まで。物を先に焼けない時は、残りも影に使う）。
  const shadows = (until: number): void => {
    for (const [key, fn] of shadowPending) {
      if (performance.now() - t0 >= until) return;
      shadowPending.delete(key);
      fn();
    }
  };
  shadows(budgetMs / 2);
  for (const [key, fn] of pending) {
    if (frameNo < aheadBlockedUntil || performance.now() - t0 >= budgetMs) break;
    pending.delete(key);
    aheadOf(fn);
  }
  shadows(budgetMs);
}

/** 焼いたピクセル（色と面の向き）。アトラスか一枚の画像に書き込む前の形。 */
export interface BakedPixels {
  /** 灯るガラスのマスク（灯るピクセルを囲む四角に切ったもの）。color の下の行（row から h 行）に入れてある。 */
  panes?: { group: number; row: number; w: number; h: number; ox: number; oy: number }[];
  color: ImageData;
  normal: ImageData;
  W: number;
  H: number;
  ax: number;
  ay: number;
  h: number;
}

/** アトラスにもキャッシュにも入れずに焼いたピクセル（テストが、焼いた画像そのものを確かめるため）。 */
export function bakePixels(m: VoxelModel, angle: number, res: number): BakedPixels {
  return bake(m, angle, 0, 1, res);
}

/** res：1 ボクセルを何ピクセルで焼くか（ボクセルの大きさ＝ワールドの単位数）。 */
function bake(m: VoxelModel, angle: number, ruin: number, cut: number, res: number): BakedPixels {
  const c = Math.cos(angle), s = Math.sin(angle);
  const hw = m.w / 2, hd = m.d / 2;
  let minx = 1e9, maxx = -1e9, miny = 1e9, maxy = -1e9;
  for (const [x, y] of [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]]) {
    const rx = (x * c - y * s) * res, ry = (x * s + y * c) * res * SQ;
    minx = Math.min(minx, rx); maxx = Math.max(maxx, rx);
    miny = Math.min(miny, ry); maxy = Math.max(maxy, ry);
  }
  const topZ = Math.max(1, Math.ceil(m.h * cut));
  const W = Math.ceil(maxx - minx) + 4;
  const lift = (z: number) => Math.round(z * res); // 層 z の底を持ち上げるピクセル
  const H = Math.ceil(maxy - miny + lift(topZ)) + 4;
  const ax = -minx + 2, ay = -miny + lift(topZ) + 2;
  const keepH = keptHeight(m, ruin);
  // 崩れ落ちる途中はモデルが下へずれているので、焦げの模様も元の層で決める（建物と一緒に沈む）。
  const drop = fallDrop(m, ruin, keepH);
  // 層の色（上面と側面）。ブラウザの描画を通さず、自前で 1 枚のピクセル列に組み立てる。
  // （層ごとの小さな canvas を書き換えて drawImage で重ねる方式は、環境によって
  //   書き換え前の古い画像が重ねられ、上の層が同じ画像の繰り返しになることがあった。）
  const td = new Uint32Array(m.w * m.d), sd = new Uint32Array(m.w * m.d);
  const sn = new Uint32Array(m.w * m.d), tn = new Uint32Array(m.w * m.d);
  // 側面のうち、上へ傾けた向き（石の上の縁。火の光を拾う）。
  const su = new Uint32Array(m.w * m.d);
  // 上にボクセルが積まれているか（厚みが 1 ピクセルの層では、上が塞がった所は側面の色で描く）。
  const cov = new Uint8Array(m.w * m.d);
  // 素材（matOf）と、壁の伸びる向き（1：y に沿う＝東西に開いた面。模様の横の座標に ly を使う）。
  const mt = new Uint8Array(m.w * m.d), along = new Uint8Array(m.w * m.d);
  const od = new Uint8ClampedArray(W * H * 4), nd = new Uint8ClampedArray(W * H * 4);
  const n32 = new Uint32Array(nd.buffer);

  const present = presence(m, ruin, topZ, keepH);

  // 層の画像（m.w × m.d）を、回して縦につぶし、off ピクセルだけ持ち上げて置く。最も近いピクセルを取る。
  // 画面 (X, Y) から層の座標へ：変換 [a c; b d] の逆。
  const a = c * res, b = s * res * SQ, cc = -s * res, d = c * res * SQ;
  const det = a * d - cc * b;
  const corners: [number, number][] = [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]];
  const ia = d / det, ib = -cc / det, ic = -b / det, id = a / det;
  const o32 = new Uint32Array(od.buffer);
  // 1 層ぶんの対応（書くピクセルの位置と、層の中の位置）。層の厚み（lift の差、res が端数なら層ごとに 1 ピクセル違う）は、これを縦にずらして書く。
  // ボクセルの中の細かさ：1 ボクセルを 2 ピクセル以上で焼く大きなモデル（建物など）だけ、ボクセルの中に模様を足す。
  const detail = res >= 2;
  const roof = m.shingleRoof;
  const courses = roof && res >= 2 ? shingleCourses(roof, res) : null;
  const hold = roof?.rafters && courses ? rafterHold(roof, res) : null;
  const tilt = roof ? Math.atan(roof.slope) : 0;
  // 棟が東西に通る屋根は、棟を横切る向き（across）が y、棟に沿う向きが x になる。
  // 視線は層の中を (s, c) の向きに進むので、その成分も入れ替える。
  const ridgeAlongX = roof?.axis === 'x';
  const rayA = ridgeAlongX ? c : s, rayL = ridgeAlongX ? s : c;
  // 斜面の向き（画面の向きに回した、棟から軒へ下る向き）。棟を横切る座標の小さい側（lo）と大きい側（hi）。
  const nx = (ridgeAlongX ? -s : c) * Math.sin(tilt), ny = (ridgeAlongX ? c : s) * Math.sin(tilt);
  const slopeLo = roof ? packNormal(-nx, -ny, Math.cos(tilt)) : 0;
  const slopeHi = roof ? packNormal(nx, ny, Math.cos(tilt)) : 0;
  const mapDst = new Int32Array(W * H), mapSrc = new Int32Array(W * H);
  // 層の中の位置（ボクセル単位の小数）。ボクセルより細かい模様に使う。
  const mapLx = new Float32Array(W * H), mapLy = new Float32Array(W * H);
  // 素材の模様をあとで描くための、ピクセルごとの記録（素材・面のフラグ・模様の座標・ボクセル・中心の色の明るさ・上へ傾けた向き）。
  const dMat = new Uint8Array(detail ? W * H : 0), dFlag = new Uint8Array(detail ? W * H : 0);
  const dU = new Int32Array(detail ? W * H : 0), dV = new Int32Array(detail ? W * H : 0), dVox = new Int32Array(detail ? W * H : 0);
  const dShade = new Float32Array(detail ? W * H : 0), dUp = new Uint32Array(detail ? W * H : 0);
  // 層ごとの投影は、層 0 の投影を lift(z) ピクセルだけ上へずらしたものになる（lift は整数なので、層の座標の値も同じ）。
  // 層 0 の投影（モデルの範囲のピクセルと、その層の座標）を一度だけ作り、層ごとにはずらして埋まった所だけ拾う。
  // 下の端では切らない（ずらすと画像の中へ上がってくる行がある）。上の端は層ごとに切る。
  let baseN = 0;
  let baseO: Int32Array, baseSi: Int32Array, baseLx: Float32Array, baseLy: Float32Array;
  {
    const e = ax, f = ay;
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (const [lx, ly] of corners) {
      const X = a * lx + cc * ly + e, Y = b * lx + d * ly + f;
      x0 = Math.min(x0, X); x1 = Math.max(x1, X); y0 = Math.min(y0, Y); y1 = Math.max(y1, Y);
    }
    const X0 = Math.max(0, Math.floor(x0)), X1 = Math.min(W - 1, Math.ceil(x1));
    const Y0 = Math.max(0, Math.floor(y0)), Y1 = Math.ceil(y1);
    const cap = Math.max(0, (X1 - X0 + 1) * (Y1 - Y0 + 1));
    baseO = new Int32Array(cap); baseSi = new Int32Array(cap);
    baseLx = new Float32Array(detail ? cap : 0); baseLy = new Float32Array(detail ? cap : 0);
    const mw = m.w, md = m.d;
    for (let Y = Y0; Y <= Y1; Y++) {
      const py = Y + 0.5 - f, px0 = X0 + 0.5 - e;
      // 行の中では、層の座標は X に比例して進む。
      let lx = ia * px0 + ib * py + hw, ly = ic * px0 + id * py + hd;
      let o = X0 + Y * W;
      for (let X = X0; X <= X1; X++, o++, lx += ia, ly += ic) {
        if (lx < 0 || ly < 0 || lx >= mw || ly >= md) continue;
        baseO[baseN] = o;
        baseSi[baseN] = (lx | 0) + (ly | 0) * mw;
        if (detail) {
          baseLx[baseN] = lx;
          baseLy[baseN] = ly;
        }
        baseN++;
      }
    }
  }
  const WH = W * H;
  const mapLayer = (filled: Uint32Array, off: number): number => {
    const shift = off * W;
    let n = 0;
    for (let j = 0; j < baseN; j++) {
      const si = baseSi[j];
      if (!filled[si]) continue;
      const o = baseO[j] - shift;
      if (o < 0 || o >= WH) continue;
      mapDst[n] = o;
      if (detail) {
        mapLx[n] = baseLx[j];
        mapLy[n] = baseLy[j];
      }
      mapSrc[n++] = si;
    }
    return n;
  };

  // 隣のボクセル（モデルの外は空）。
  // 切れの切り口の向こうは、元のモデルの隣を見る（元のモデルの雑音は ox だけずらして同じなので、同じ傷み方の隣になる）。
  const src = m.src, srcPresent = src ? presence(src, ruin, topZ, keepH) : null;
  const near = (x: number, y: number, z: number): number => {
    if (y < 0 || y >= m.d) return 0;
    if (x >= 0 && x < m.w) return present(x, y, z);
    const sx = x + m.ox;
    return srcPresent && sx >= 0 && sx < src!.w ? srcPresent(sx, y, z) : 0;
  };
  /** ボクセルの色（傷みの焦げを含む、0xRRGGBB）。 */
  const colOf = (v: number, x: number, y: number, z: number): number => {
    let col = v & 0xffffff;
    if (ruin !== 0) {
      // 焦げも斑ではなく、煤けた広がりとして。
      const n = noise3((x + m.ox) / 7, y / 7, (z + drop) / 6, 29);
      // 崩れ落ちる途中は、傷みの段の焦げから瓦礫の焦げへ、だんだん煤ける。
      const rb = ruin < 0 ? SCORCH_BURN : ruin > 1 ? 0.75 + (ruin - 1) * 0.25 : ruin;
      const burn = Math.max(0, Math.min(1, (rb * 0.9 - n) * 3));
      if (burn > 0) col = shade(col, 1 - burn * (0.5 + 0.15 * hash3(x + m.ox, y, z + drop)));
    }
    return col;
  };
  /** 模様の一つ（石・板・瓦）の中心のボクセルの色。同じ素材でなければ -1。 */
  let colMemo: Int32Array | null = null, matMemo: Uint8Array | null = null;
  const cellCol = (x: number, y: number, z: number, mat: number): number => {
    if (y < 0 || z < 0 || y >= m.d || z >= m.h) return -1;
    if (x < 0 || x >= m.w) {
      // 切れの切り口をまたぐ石・板は、元のモデルの隣の切れのボクセルの色で塗る（切り口の両側で一つの石の色が割れない）。
      const sx = x + m.ox, v = srcPresent && sx >= 0 && sx < src!.w ? srcPresent(sx, y, z) : 0;
      return v && matOf(v) === mat ? colOf(v, x, y, z) : -1;
    }
    // 色と素材を別に記録する（違う素材で先に参照されても、その所の本当の素材で参照された時に色を返せるように）。
    if (!colMemo) { colMemo = new Int32Array(m.w * m.d * m.h).fill(-2); matMemo = new Uint8Array(m.w * m.d * m.h); }
    const key = m.idx(x, y, z);
    let c = colMemo[key];
    if (c === -2) {
      const v = present(x, y, z);
      c = v ? colOf(v, x, y, z) : -1;
      colMemo[key] = c;
      matMemo![key] = v ? matOf(v) : 0;
    }
    return c >= 0 && matMemo![key] === mat ? c : -1;
  };
  // 傷んでいないモデルは、向きによらない隣の空き方などをモデルごとに一度だけ作って使う（16 の向きで同じ）。
  const prep = !m.src && ruin === 0 && keepH === m.h ? layerPrep(m, topZ, present) : null;
  const normT = prep ? [0.25, 1, 1.2].map((up) => {
    const t = new Uint32Array(9);
    for (let code = 0; code < 9; code++) t[code] = sidePack(((code / 3) | 0) - 1, (code % 3) - 1, c, s, up);
    return t;
  }) : null;
  for (let z = 0; z < Math.min(topZ, keepH); z++) {
    const ground = 0.8 + 0.2 * Math.min(1, z / 6);
    if (prep && normT) {
      if (!prep.any[z]) continue;
      td.fill(0);
      sd.fill(0);
      cov.fill(0);
      const base = z * m.w * m.d;
      for (let i = 0; i < m.w * m.d; i++) {
        const fl = prep.f[base + i];
        if (!(fl & PREP_ON)) { mt[i] = 0; continue; }
        const v = m.vox[base + i], col = v & 0xffffff, covered = (fl & PREP_COV) !== 0;
        const mat = detail ? matOf(v) : 0;
        const roofy = roofMat(mat), code = fl & 15;
        mt[i] = mat;
        if (mat) along[i] = ((fl >> 5) & 1) | (((fl >> 6) & 1) << 2);
        td[i] = rgba(shade(col, (covered ? 0.82 : 1.06) * ground));
        sd[i] = rgba(shade(col, (roofy ? ROOF_SIDE : 0.66) * ground));
        sn[i] = normT[roofy ? 1 : 0][code];
        if (mat === MAT.stone) su[i] = normT[2][code];
        tn[i] = covered ? sn[i] : N_UP;
        cov[i] = covered ? 1 : 0;
      }
    }
    if (!prep) {
    td.fill(0);
    sd.fill(0);
    cov.fill(0);
    let any = false;
    for (let y = 0; y < m.d; y++)
      for (let x = 0; x < m.w; x++) {
        const v = present(x, y, z);
        if (!v) { mt[x + y * m.w] = 0; continue; }
        any = true;
        const col = colOf(v, x, y, z);
        const covered = z + 1 < m.h && present(x, y, z + 1) !== 0;
        const i = x + y * m.w;
        const mat = detail ? matOf(v) : 0;
        // 屋根の段の側面は、壁でなく屋根の面の続き（段の下の影は模様で描く）。
        const roofy = roofMat(mat);
        mt[i] = mat;
        if (mat) {
          const ex = (near(x + 1, y, z) ? 0 : 1) - (near(x - 1, y, z) ? 0 : 1);
          const ey = (near(x, y + 1, z) ? 0 : 1) - (near(x, y - 1, z) ? 0 : 1);
          along[i] = Math.abs(ex) > Math.abs(ey) ? 1 : 0;
          if (mat === MAT.beam) {
            // 柱（縦）か梁（横）か：上下に柱・梁が続けば縦、壁に沿って続けば横。
            const isB = (v2: number): boolean => v2 !== 0 && matOf(v2) === MAT.beam;
            const vert = isB(near(x, y, z + 1)) || (z > 0 && isB(near(x, y, z - 1)));
            const horiz = along[i] ? isB(near(x, y + 1, z)) || isB(near(x, y - 1, z)) : isB(near(x + 1, y, z)) || isB(near(x - 1, y, z));
            if (horiz && !vert) along[i] |= 4;
          }
        }
        // ピクセル列にそのまま書ける並び（下位から R・G・B・A）。A=255 なので 0（なし）と区別できる。
        td[i] = rgba(shade(col, (covered ? 0.82 : 1.06) * ground));
        sd[i] = rgba(shade(col, (roofy ? ROOF_SIDE : 0.66) * ground));
        sn[i] = sideNormal(x, y, z, c, s, near, roofy ? 1 : 0.25);
        if (mat === MAT.stone) su[i] = sideNormal(x, y, z, c, s, near, 1.2);
        // 上に積まれたボクセルの上面は、壁の途中の 1 行なので、上でなく側面の向きにする（上向きにすると層ごとの縞になる）。
        tn[i] = covered ? sn[i] : N_UP;
        cov[i] = covered ? 1 : 0;
      }
    if (!any) continue;
    }
    const n = mapLayer(td, lift(z));
    const thick = Math.max(1, lift(z + 1) - lift(z));
    for (let k = 0; k < thick; k++) {
      const top = k === thick - 1, src = top ? td : sd, shift = k * W;
      // 厚みが 1 ピクセルの層（1 ボクセルを 2 ピクセル未満で焼くモデルでは多い）は上面の行しかないので、
      // 上が塞がった所（壁の途中）は側面の色と向きで描き、側面の陰がなくならないようにする。
      const thin = thick === 1;
      if (!detail) {
        for (let j = 0; j < n; j++) {
          const o = mapDst[j] - shift;
          if (o < 0) continue;
          const si = mapSrc[j], side = !top || (thin && cov[si] === 1);
          o32[o] = side ? sd[si] : td[si];
          n32[o] = side ? sn[si] : tn[si];
        }
        continue;
      }
      const lz = lift(z) + k;
      for (let j = 0; j < n; j++) {
        const o = mapDst[j] - shift;
        if (o < 0) continue;
        const si = mapSrc[j], vx = si % m.w, vy = (si / m.w) | 0, lx = mapLx[j], ly = mapLy[j];
        const mat = mt[si];
        if (roof && (mat === MAT.shingle || mat === MAT.snowShingle)) {
          // 層の上端を斜面で切る。棟からの距離で板の段を決め、層の厚みの違いを隠す。
          // la：棟を横切る向きの位置、ll：棟に沿う向きの位置（棟が南北なら x と y）。
          const la = ridgeAlongX ? ly : lx, ll = ridgeAlongX ? lx : ly;
          const dA = la - roof.ridge;
          // 妻壁の間で棟が緩く沈む。軒に近づくほどたわみを小さくする。
          const t = 2 * (ll - roof.lo) / (roof.hi - roof.lo) - 1;
          const sag = 0.95 * (1 - t * t) * (1 - 0.75 * Math.abs(dA) / roof.halfWidth);
          const plane = (roof.peak - sag - drop - Math.abs(dA) * roof.slope) * res;
          // 各層で拾った位置を視線に沿って屋根の斜面に戻す。
          // ほぼ真横から見る面は板の段を分けられないので、切り口と同じく無地にする。
          const side = dA < 0 ? -1 : 1, sideIdx = side > 0 ? 1 : 0;
          const span = SQ + side * rayA * roof.slope;
          // 垂木が支えても平らな斜面より上には出ないので、そこより上のピクセルはここで捨てる。
          if (plane - lz + (hold ? sag * res : 0) < 0) continue;
          let depth = plane - lz;
          let travel = span < 0.25 ? 0 : depth / span;
          let across = Math.max(0, side * (dA * res + rayA * travel));
          let alongRoof = ll * res + rayL * travel;
          if (hold) {
            // 垂木の位置は斜面の上で決まるので、たわんだ斜面で当たった所で測り、支えた斜面で当たり直す。
            const p = Math.floor(alongRoof - roof.lo * res);
            depth += sag * res * (p >= 0 && p < hold.length ? hold[p] : 1);
            travel = span < 0.25 ? 0 : depth / span;
            across = Math.max(0, side * (dA * res + rayA * travel));
            alongRoof = ll * res + rayL * travel;
          }
          if (depth < 0) continue;
          const cs = courses![sideIdx], last = cs.of.length - 1;
          // 軒に近い数枚がずり下がった分だけ、板の重なりもずらす。
          const slip = side > 0 ? roof.slipHi : roof.slipLo;
          const worn = alongRoof >= slip[0] * res && alongRoof < slip[1] * res;
          const slipped = worn && across >= cs.top[3];
          const boardY = slipped ? Math.max(cs.top[3], across - 1) : across;
          let course = cs.of[Math.min(last, Math.floor(boardY))];
          const v = Math.floor(boardY) - cs.top[course];
          let plank = Math.floor((alongRoof + (course & 1) * SHINGLE_W / 2) / SHINGLE_W);
          // 上の段の板が一ピクセル長く垂れている所は、その板の下端になる（段の境が板ごとに揃わない）。
          // 雨を受けて反る軒寄りの段と、傷んだ所ほど多い。ずり下がった板の所は、もう段がずれているので足さない。
          let hang = false;
          if (course > 0 && v === 0 && !slipped) {
            const up = course - 1, upPlank = Math.floor((alongRoof + (up & 1) * SHINGLE_W / 2) / SHINGLE_W);
            if (hash3(upPlank, up * 2 + sideIdx, 76 + roof.seed * 101) < 0.12 + 0.03 * up + (worn ? 0.2 : 0)) { course = up; plank = upPlank; hang = true; }
          }
          dMat[o] = 0;
          // 斜面との交点が軒の外に出る時だけ側面の影を付ける。
          const edge = across >= roof.halfWidth * res || alongRoof < roof.lo * res || alongRoof >= roof.hi * res;
          n32[o] = edge ? sn[si] : dA < 0 ? slopeLo : slopeHi;
          // たわみで上の板が丸ごと切れる所も、表面に載った雪は残す。軒の断面は木のまま。
          if (!edge && mat === MAT.shingle && cov[si]) {
            const above = present(vx, vy, z + 1);
            if (matOf(above) === MAT.snowShingle) {
              o32[o] = rgba(colOf(above, vx, vy, z + 1));
              continue;
            }
          }
          if (mat === MAT.snowShingle || edge || span < 0.25) {
            o32[o] = mulRgba(td[si], edge ? 0.62 : 0.94);
            continue;
          }
          // 一枚の中で層ごとの色や影が混じらないよう、板の中央から色を取る。
          const pitch = cs.pitch[course], offset = (course & 1) * SHINGLE_W / 2;
          const ta = Math.floor(roof.ridge + side * (cs.top[course] + pitch / 2) / res);
          const tl = Math.max(roof.lo, Math.min(roof.hi - 1, Math.floor(((plank + 0.5) * SHINGLE_W - offset) / res)));
          const tz = Math.floor(roof.peak - Math.abs(ta + 0.5 - roof.ridge) * roof.slope) - 1 - drop;
          const color = ridgeAlongX ? cellCol(tl, ta, tz, mat) : cellCol(ta, tl, tz, mat);
          const base = color < 0 ? td[si] : rgba(color);
          const u = Math.floor(alongRoof + offset - plank * SHINGLE_W);
          // 段の高さが違っても、板の上端・明るい縁・下端の並びは同じにする。
          const row = hang || v >= pitch - 1 ? 3 : v === pitch - 2 ? 2 : v === 0 ? 0 : 1;
          o32[o] = mulRgba(base, shingleShade(u, row, course, plank, side, Math.floor(alongRoof), slipped, roof.seed));
          continue;
        }
        n32[o] = top ? tn[si] : sn[si];
        if (mat === MAT.pane || mat === MAT.sash) {
          // 隣り合うガラスの境と中央の段に、幅1ピクセルの桟を通す。
          // 境がピクセルの間に来ても、両側で同じ列を選ぶ。
          const u = Math.floor(lx * res), v = Math.floor(ly * res);
          const bar = (mat === MAT.sash && k === (thick >> 1)) ||
            (vx + 1 < m.w && mt[si + 1] === mat && u === Math.floor((vx + 1) * res)) ||
            (vx > 0 && mt[si - 1] === mat && u === Math.floor(vx * res)) ||
            (vy + 1 < m.d && mt[si + m.w] === mat && v === Math.floor((vy + 1) * res)) ||
            (vy > 0 && mt[si - m.w] === mat && v === Math.floor(vy * res));
          const lit = bar ? 0 : m.litPanes?.[m.idx(vx, vy, z + drop)] ?? 0;
          dMat[o] = lit ? MAT.pane : 0;
          dFlag[o] = lit;
          o32[o] = bar ? mulRgba(td[si], 0.39) : td[si];
          continue;
        }
        if (!mat) {
          // 細かい陰も、上の層に塗りつぶされずに残ったピクセルだけ、あとで掛ける（高いモデルでは同じピクセルを何層も塗り直す）。
          const fu = lx - vx, fv = ly - vy;
          const edge = fu * res < 1 || fv * res < 1 ? 1 : 0;
          o32[o] = src[si];
          dMat[o] = FINE;
          dFlag[o] = (top ? 1 : 0) | (edge ? 2 : 0);
          dU[o] = ((fu * res) | 0) | (((fv * res) | 0) << 8) | (k << 16);
          dV[o] = thick;
          dVox[o] = vx | (vy << 10) | (z << 20);
          continue;
        }
        // 素材の模様は、上の層に塗りつぶされずに残ったピクセルだけ、あとでまとめて描く（下のループ）。ここでは要る値を記録しておく。
        const face = top && !cov[si];
        const ay = (along[si] & 1) === 1;
        o32[o] = src[si];
        dMat[o] = mat;
        dFlag[o] = (face ? 1 : 0) | (ay ? 2 : 0) | (top ? 4 : 0) | (along[si] & 4 ? 8 : 0);
        if (mat === MAT.stone || mat === MAT.board || mat === MAT.beam) {
          // 上を向いた面は面の上の 2 軸、側面は壁に沿った横と高さ。
          dU[o] = Math.floor((face ? lx + m.ox : ay ? ly : lx + m.ox) * res);
          dV[o] = face ? Math.floor(-ly * res) : lz;
        } else {
          dU[o] = Math.floor((ay ? ly : lx + m.ox) * res);
          dV[o] = k;
        }
        dVox[o] = vx | (vy << 10) | (z << 20);
        dShade[o] = (top ? (cov[si] ? 0.82 : 1.06) : roofMat(mat) ? ROOF_SIDE : 0.66) * ground;
        dUp[o] = su[si];
      }
    }
  }
  // 最後まで見えているガラスだけを拾い、窓の桟や手前の壁には灯りを重ねない。
  // 灯るガラスのマスク。組ごとにピクセルと、それを囲む四角を集める。
  const paneData: (Uint32Array | undefined)[] | undefined = m.litPanes ? [] : undefined;
  const paneBox = [[W, H, -1, -1], [W, H, -1, -1]];
  // 素材の模様（座標はワールドの単位＝焼いた画像のピクセルで、モデルに結びつける）。
  for (let o = 0; detail && o < W * H; o++) {
    const mat = dMat[o];
    if (!mat) continue;
    if (mat === FINE) {
      const vp = dVox[o], u = dU[o], fl = dFlag[o];
      o32[o] = mulRgba(o32[o], fineShade((vp & 1023) + m.ox, (vp >> 10) & 1023, vp >> 20, u & 255, (u >> 8) & 255, u >> 16, (fl & 1) !== 0, fl & 2 ? 1 : 0, dV[o]));
      continue;
    }
    if (mat === MAT.pane && paneData) {
      const group = (dFlag[o] & 3) - 1;
      const px = paneData[group] ??= new Uint32Array(W * H);
      px[o] = dFlag[o] & LIT_PANE_HI ? PANE_HI : PANE_LO;
      const bx = paneBox[group], ox = o % W, oy = (o / W) | 0;
      if (ox < bx[0]) bx[0] = ox;
      if (oy < bx[1]) bx[1] = oy;
      if (ox > bx[2]) bx[2] = ox;
      if (oy > bx[3]) bx[3] = oy;
      continue;
    }
    const fl = dFlag[o], face = (fl & 1) !== 0, ay = (fl & 2) !== 0, top = (fl & 4) !== 0;
    const vp = dVox[o], vx = vp & 1023, vy = (vp >> 10) & 1023, z = vp >> 20;
    if (mat === MAT.stone) {
      if (m.smallStones) smallStonePat(dU[o], dV[o]);
      else stonePat(dU[o], dV[o]);
    } else if (mat === MAT.board) boardPat(dU[o], dV[o]);
    else if (mat === MAT.beam) beamPat(dU[o], dV[o], (fl & 8) === 0);
    else roofPat(dU[o], z, dV[o], face, mat);
    let base = o32[o];
    if (PCU === PCU) {
      // 一つの石・板・瓦の中は、その中心のボクセルの色で塗る（ボクセルのマスでなく、模様の形で色が変わる）。
      // 模様の横の座標は、x に沿う時は元のモデルの x（切れの ox を足してある）なので、切れの中の x に戻す。
      const cu = Math.floor(PCU / res);
      let tx = vx, ty = vy, tz = z;
      if (face) {
        tx = cu - m.ox;
        // 板は面の上で一方へ長いので、長さの向き（PCV なし）はそのピクセルのボクセルのまま、横だけ板の中心の列の色にそろえる。
        // 屋根の素材の面は段ごとに高さが違い、隣の列の色を取ると段の縁で色がにじむので、そろえない。
        if (PCV === PCV) ty = Math.floor(-PCV / res);
        else if (mat !== MAT.board) tx = vx;
      } else {
        if (ay) ty = cu;
        else tx = cu - m.ox;
        if (PCV === PCV) tz = Math.floor(PCV / res);
      }
      if (tx !== vx || ty !== vy || tz !== z) {
        const cc = cellCol(tx, ty, tz, mat);
        if (cc >= 0) base = rgba(shade(cc, dShade[o]));
      }
    }
    o32[o] = mulRgba(base, PF);
    if (PUP && !top) n32[o] = dUp[o];
  }
  // 灯るガラスのマスクは、色の画像の下に一行あけて並べる（アトラスへ色と一度に書き、一緒に空ける）。
  const panes: NonNullable<BakedPixels['panes']> = [];
  let rows = H;
  paneData?.forEach((px, group) => {
    if (!px) return;
    const [x0, y0, x1, y1] = paneBox[group];
    panes.push({ group, row: rows + GAP, w: x1 - x0 + 1, h: y1 - y0 + 1, ox: x0, oy: y0 });
    rows += GAP + y1 - y0 + 1;
  });
  let color = od;
  if (rows > H) {
    color = new Uint8ClampedArray(W * rows * 4);
    color.set(od);
    const c32 = new Uint32Array(color.buffer);
    for (const p of panes) {
      const src = paneData![p.group]!;
      for (let y = 0; y < p.h; y++) c32.set(src.subarray((p.oy + y) * W + p.ox, (p.oy + y) * W + p.ox + p.w), (p.row + y) * W);
    }
  }
  return { panes: m.litPanes ? panes : undefined, color: new ImageData(color, W, rows), normal: new ImageData(nd, W, H), W, H, ax, ay, h: topZ };
}

/**
 * 昼の影の画像。ボクセルの柱ごとに、日と反対の向きへ倒した形を、焼いた画像と同じ細かさ（1 ピクセル ＝ ワールドの 1 単位）で地面に描く。
 * 物の本当の足元と高さから作るので、斜めに長い壁や柵でも影が根元から離れず、見えている屋根や壁の上の面を高さに数えて伸びすぎることもない。
 * ピクセルのマスは焼いた画像のマスにそろえる（影の縁と物の縁が、画像のピクセルの途中でずれない）。
 * 縁の 1 ピクセルは、根元に近い所と遠い所に分けて記録し、遠い所や曇りの日に縁をやわらげる（canvas に渡す濃さ）。
 */
export interface Shadow {
  /** 縁の濃さ（根元に近い所 nearA・遠い所 farA。1 で中と同じ）で塗った影の画像。濃さが前と同じなら塗り直さない。 */
  tile(nearA: number, farA: number): Tile;
  /** 地面の中心が来るピクセル位置。 */
  ax: number;
  ay: number;
}

const shadows = new Map<string, Shadow>();
// 見えている物と、その隣の向きの分（アトラスに入る物の画像の数ほど）。少ないと、見えている物の影を追い出して作り直し続ける。
const MAX_SHADOWS = 1600;
/** 先に作る影が、待ち行列に入れてよい数。 */
const MAX_PENDING_SHADOWS = MAX_PENDING / 2;
/** 縁のうち、根元からこのピクセル数より遠い所を「遠い縁」とする。 */
const RIM_FAR = 10;
/** 影のピクセルの種類：なし・中・根元に近い縁・遠い縁。 */
const S_NONE = 0, S_CORE = 1, S_NEAR = 2, S_FAR = 3;

const shadeMasks = new Map<string, ShadeMask>();
/** 陰の縁をぼかす幅（単位）と、陰の形を作り分ける向きの刻み。 */
const SHADE_BLUR = 2, SHADE_ROT = (Math.PI * 2) / 64;

/** 作った陰の形を捨てる（世界が変わった時。建物の形と向きは世界ごとに違う）。 */
export function clearShadeMasks(): void {
  shadeMasks.clear();
}

function shadeMaskKey(name: ModelName, variant: number, rotIn: number, scale: number, dx: number, dy: number): string {
  return `${name}:${variant}:${Math.round(rotIn / SHADE_ROT)}:${scale}:${dx.toFixed(3)}:${dy.toFixed(3)}`;
}

/** その陰の形をもう作ってあるか（冬の前に一つずつ作っておく時に、作っていない物を探す）。 */
export function hasShadeMask(name: ModelName, variant: number, rotIn: number, scale: number, dx: number, dy: number): boolean {
  return shadeMasks.has(shadeMaskKey(name, variant, rotIn, scale, dx, dy));
}

/**
 * 建物が冬の地面に落とす陰の形（雪の残る所。§50）。モデルの柱ごとに、上の端の高さの分だけ日と反対へ (dx, dy)（高さ 1 あたりの伸び）掃く。
 * 雪の残り方は一日の日の当たり方で決まるので、時刻で動く影ではなく、昼の影と同じ向きと長さで決めておく。
 */
export function shadeMask(name: ModelName, variant: number, rotIn: number, scale: number, dx: number, dy: number): ShadeMask {
  // 向きは刻みに丸める（柵と壁は一本ずつ向きが違うので、丸めないと本数だけ形を作って持つことになる）。
  const rot = Math.round(rotIn / SHADE_ROT) * SHADE_ROT;
  const key = shadeMaskKey(name, variant, rotIn, scale, dx, dy);
  const had = shadeMasks.get(key);
  if (had) return had;
  const m = model(name, variant, false);
  const c = Math.cos(rot), s = Math.sin(rot), hw = m.w / 2, hd = m.d / 2;
  const tops = new Float32Array(m.w * m.d);
  let maxTop = 0;
  for (let y = 0; y < m.d; y++)
    for (let x = 0; x < m.w; x++) {
      let z = m.h - 1;
      while (z >= 0 && !m.get(x, y, z)) z--;
      tops[x + y * m.w] = (z + 1) * scale;
      maxTop = Math.max(maxTop, (z + 1) * scale);
    }
  const R = Math.hypot(hw, hd) * scale, pad = SHADE_BLUR * 2 + 2;
  const ex = dx * maxTop, ey = dy * maxTop;
  const x0 = Math.floor(Math.min(-R, -R + ex)) - pad, y0 = Math.floor(Math.min(-R, -R + ey)) - pad;
  const w = Math.ceil(Math.max(R, R + ex)) + pad - x0, h = Math.ceil(Math.max(R, R + ey)) + pad - y0;
  const k = new Float32Array(w * h);
  const len = Math.hypot(dx, dy), ux = dx / len, uy = dy / len, sub = Math.max(1, Math.ceil(scale));
  for (let y = 0; y < m.d; y++)
    for (let x = 0; x < m.w; x++) {
      const top = tops[x + y * m.w];
      if (top <= 0) continue;
      const reach = top * len;
      for (let v = 0; v < sub; v++)
        for (let u = 0; u < sub; u++) {
          const X = x + (u + 0.5) / sub - hw, Y = y + (v + 0.5) / sub - hd;
          const ox = (X * c - Y * s) * scale, oy = (X * s + Y * c) * scale;
          for (let t = 0; t <= reach; t += 1) {
            const ix = Math.floor(ox + ux * t) - x0, iy = Math.floor(oy + uy * t) - y0;
            k[ix + iy * w] = 1;
          }
        }
    }
  // 縁をぼかす（横と縦に箱で二度ずつ）。陰の縁で雪がくっきり切れず、まだらにほどける。
  const tmp = new Float32Array(w * h);
  for (let pass = 0; pass < 2; pass++) {
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        let sum = 0;
        for (let i = -SHADE_BLUR; i <= SHADE_BLUR; i++) { const xx = x + i; if (xx >= 0 && xx < w) sum += k[xx + y * w]; }
        tmp[x + y * w] = sum / (SHADE_BLUR * 2 + 1);
      }
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        let sum = 0;
        for (let i = -SHADE_BLUR; i <= SHADE_BLUR; i++) { const yy = y + i; if (yy >= 0 && yy < h) sum += tmp[x + yy * w]; }
        k[x + y * w] = sum / (SHADE_BLUR * 2 + 1);
      }
  }
  const k8 = new Uint8Array(w * h);
  for (let i = 0; i < k.length; i++) k8[i] = Math.round(k[i] * 255);
  const out = { key, x0, y0, w, h, k: k8 };
  shadeMasks.set(key, out);
  return out;
}

/**
 * 影の画像を返す。sunIdx は日の向き（画面の上での向き。カメラの向きの刻み）を表すキーで、(ux, uy) はその時の、高さ 1 あたりに影が地面へ伸びる量（寄せ具合 1 の画面のピクセル）。
 */
export function getShadow(name: ModelName, variant: number, angle: number, ruin: number, cut: number, scale: number, sunIdx: number, ux: number, uy: number): Shadow {
  const ai = angleIndex(angle);
  const key = shadowKey(name, variant, ai, ruin, cut, scale, sunIdx, ux, uy);
  const rq = ruinCode(ruin);
  const store = rq > 4 ? fallShadows : shadows, max = rq > 4 ? MAX_FALL : MAX_SHADOWS;
  let sh = store.get(key);
  if (sh) {
    store.delete(key);
    store.set(key, sh);
    return sh;
  }
  const cq = cut >= 1 ? 8 : Math.max(1, Math.floor(cut * 8));
  sh = buildShadow(model(name, variant, false), (ai / ANGLE_STEPS) * Math.PI * 2, ruinOfCode(rq), cq / 8, scale, ux, uy);
  store.set(key, sh);
  if (store.size > max) store.delete(store.keys().next().value!);
  return sh;
}

/** 影のキー：物の画像のキーに、日の向きの刻みと影の伸び（長さの倍率を変えれば作り直す）を足す。雪は色だけで形を変えないので、キーに入れない。 */
function shadowKey(name: ModelName, variant: number, ai: number, ruin: number, cut: number, scale: number, sunIdx: number, ux: number, uy: number): string {
  return bakedKey(name, variant, ai, ruin, cut, scale, 0) + sunSuffix(sunIdx, ux, uy);
}
/** 影のキーの、日の部分。描く物ごとに数を文字にすると重いので、日の向きの刻みごとにキャッシュしておく（日の伸びが変われば作り直す）。 */
const sunSuffixes = new Map<number, { ux: number; uy: number; s: string }>();
function sunSuffix(sunIdx: number, ux: number, uy: number): string {
  const i = (sunIdx % ANGLE_STEPS + ANGLE_STEPS) % ANGLE_STEPS;
  let e = sunSuffixes.get(i);
  if (!e || e.ux !== ux || e.uy !== uy) sunSuffixes.set(i, (e = { ux, uy, s: `:${i}:${ux.toFixed(3)}:${uy.toFixed(3)}` }));
  return e.s;
}

/** 影の画像を先に作っておく物として登録する（prefetchBaked と同じく、時間の余った時に bakeIdle で作る）。 */
export function prefetchShadow(name: ModelName, variant: number, angle: number, ruin: number, cut: number, scale: number, sunIdx: number, ux: number, uy: number): void {
  if (ruinCode(ruin) > 4) return;
  const key = shadowKey(name, variant, angleIndex(angle), ruin, cut, scale, sunIdx, ux, uy);
  if (shadows.has(key) || shadowPending.has(key) || shadowPending.size >= MAX_PENDING_SHADOWS) return;
  shadowPending.set(key, () => {
    if (!shadows.has(key)) getShadow(name, variant, angle, ruin, cut, scale, sunIdx, ux, uy);
  });
}

function buildShadow(m: VoxelModel, angle: number, ruin: number, cut: number, res: number, ux: number, uy: number): Shadow {
  const c = Math.cos(angle), s = Math.sin(angle);
  const a = c * res, b = s * res * SQ, cc = -s * res, d = c * res * SQ;
  const hw = m.w / 2, hd = m.d / 2;
  const topZ = Math.max(1, Math.ceil(m.h * cut)), keepH = keptHeight(m, ruin);
  const present = presence(m, ruin, topZ, keepH);
  const zTop = Math.min(topZ, keepH);
  // 柱の中の、ボクセルが続く区間ごとに、底の四角から上の四角まで日と反対へ掃いた形（凸の六角形）を集める。
  const polys: number[][] = [], bases: number[][] = [];
  let minx = Infinity, maxx = -Infinity, miny = Infinity, maxy = -Infinity;
  const pts: number[] = [];
  for (let y = 0; y < m.d; y++)
    for (let x = 0; x < m.w; x++) {
      let z = 0;
      while (z < zTop) {
        if (!present(x, y, z)) { z++; continue; }
        const z0 = z;
        while (z < zTop && present(x, y, z)) z++;
        pts.length = 0;
        for (const [X, Y] of [[x, y], [x + 1, y], [x + 1, y + 1], [x, y + 1]]) {
          const gx = a * (X - hw) + cc * (Y - hd), gy = b * (X - hw) + d * (Y - hd);
          for (const h of [z0, z]) {
            const px = gx + ux * h * res, py = gy + uy * h * res;
            pts.push(px, py);
            minx = Math.min(minx, px); maxx = Math.max(maxx, px); miny = Math.min(miny, py); maxy = Math.max(maxy, py);
          }
        }
        polys.push(hull(pts));
        if (z0 === 0) bases.push([pts[0], pts[1], pts[4], pts[5], pts[8], pts[9], pts[12], pts[13]]);
      }
    }
  if (!polys.length) { minx = maxx = miny = maxy = 0; }
  // 焼いた画像の中心のピクセル位置（bake と同じ求め方）の端数にそろえ、影のピクセルを画像のピクセルと同じマスに置く。
  let bminx = Infinity, bminy = Infinity;
  for (const [x, y] of [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]]) {
    bminx = Math.min(bminx, (x * c - y * s) * res);
    bminy = Math.min(bminy, (x * s + y * c) * res * SQ);
  }
  const fx = -bminx - Math.floor(-bminx), fy = -bminy - Math.floor(-bminy);
  const ax = Math.ceil(-minx + 2 - fx) + fx, ay = Math.ceil(-miny + 2 - fy) + fy;
  const W = Math.ceil(ax + maxx) + 2, H = Math.ceil(ay + maxy) + 2;
  // 凸の多角形を、ピクセルの中心が中に入る所だけ塗る（canvas に塗って読み戻すより速い）。
  const fill = (list: number[][]): Uint8Array => {
    const out = new Uint8Array(W * H);
    for (const p of list) {
      const n = p.length;
      let y0 = Infinity, y1 = -Infinity;
      for (let i = 1; i < n; i += 2) { y0 = Math.min(y0, p[i]); y1 = Math.max(y1, p[i]); }
      const r0 = Math.max(0, Math.ceil(y0 + ay - 0.5)), r1 = Math.min(H - 1, Math.floor(y1 + ay - 0.5));
      for (let r = r0; r <= r1; r++) {
        const yc = r + 0.5 - ay;
        let xl = Infinity, xr = -Infinity;
        for (let i = 0; i < n; i += 2) {
          const xa = p[i], ya = p[i + 1], xb = p[(i + 2) % n], yb = p[(i + 3) % n];
          if ((ya <= yc && yb >= yc) || (yb <= yc && ya >= yc)) {
            const x = ya === yb ? Math.min(xa, xb) : xa + ((yc - ya) / (yb - ya)) * (xb - xa);
            const x2 = ya === yb ? Math.max(xa, xb) : x;
            xl = Math.min(xl, x); xr = Math.max(xr, x2);
          }
        }
        const c0 = Math.max(0, Math.ceil(xl + ax - 0.5)), c1 = Math.min(W - 1, Math.floor(xr + ax - 0.5));
        if (c0 <= c1) out.fill(1, r * W + c0, r * W + c1 + 1);
      }
    }
    return out;
  };
  const mask = fill(polys), base = fill(bases);
  // 根元からの近さ（影の中を 8 方向にたどったピクセル数）。
  const dist = new Int32Array(W * H).fill(1 << 30);
  const queue = new Int32Array(W * H);
  let qh = 0, qt = 0;
  for (let i = 0; i < W * H; i++) if (base[i] && mask[i]) { dist[i] = 0; queue[qt++] = i; }
  while (qh < qt) {
    const i = queue[qh++], x = i % W, y = (i / W) | 0;
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
        const j = nx + ny * W;
        if (!mask[j] || dist[j] <= dist[i] + 1) continue;
        dist[j] = dist[i] + 1;
        queue[qt++] = j;
      }
  }
  // ピクセルごとの種類（中・根元に近い縁・遠い縁）。
  const at = (x: number, y: number): number => (x >= 0 && y >= 0 && x < W && y < H ? mask[x + y * W] : 0);
  const kind = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) {
    if (!mask[i]) continue;
    const px = i % W, py = (i / W) | 0;
    const rim = !at(px + 1, py) || !at(px - 1, py) || !at(px, py + 1) || !at(px, py - 1);
    kind[i] = !rim ? S_CORE : dist[i] <= RIM_FAR ? S_NEAR : S_FAR;
  }
  // 塗った画像は一枚だけ持ち、縁の濃さが変わった時（天気が変わった時など）だけ塗り直す。
  let cv: Tile | null = null, painted = '';
  return {
    tile(nearA, farA) {
      const qn = Math.round(Math.max(0, Math.min(1, nearA)) * 255), qf = Math.round(Math.max(0, Math.min(1, farA)) * 255);
      const pk = `${qn}:${qf}`;
      if (cv?.touch() && painted === pk) return cv;
      cv = shades.allocate(W, H);
      const img = cv.image(), o = new Uint32Array(img.data.buffer);
      const alpha = [0, 255, qn, qf];
      for (let i = 0; i < W * H; i++) if (kind[i] !== S_NONE) o[i] = (alpha[kind[i]] << 24) >>> 0;
      cv.put(img);
      painted = pk;
      return cv;
    },
    ax, ay,
  };
}

/** 点の並び（x, y, x, y, …）を囲む凸包（向きはそろえる。重ねて塗っても打ち消し合わない）。 */
function hull(p: number[]): number[] {
  const idx: number[] = [];
  for (let i = 0; i < p.length; i += 2) idx.push(i);
  idx.sort((i, j) => p[i] - p[j] || p[i + 1] - p[j + 1]);
  const cross = (o: number, a: number, b: number): number => (p[a] - p[o]) * (p[b + 1] - p[o + 1]) - (p[a + 1] - p[o + 1]) * (p[b] - p[o]);
  const lo: number[] = [], up: number[] = [];
  for (const i of idx) {
    while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], i) <= 0) lo.pop();
    lo.push(i);
  }
  for (let k = idx.length - 1; k >= 0; k--) {
    const i = idx[k];
    while (up.length >= 2 && cross(up[up.length - 2], up[up.length - 1], i) <= 0) up.pop();
    up.push(i);
  }
  lo.pop();
  up.pop();
  const out: number[] = [];
  for (const i of lo.concat(up)) out.push(p[i], p[i + 1]);
  return out;
}

/**
 * ボクセルの中の 1 ピクセルの明るさの倍率（建物など、1 ボクセルを 2 ピクセル以上で焼くモデルだけ）。
 * 模様はモデルの座標に結びつけるので、カメラを回しても同じ所に同じ模様が出る。
 * - 細かいマスごとのわずかなむら（石の肌・木目）。
 * - ボクセルの境目の一部を暗い目地にする（石積み・板の継ぎ目）。全部に入れると縞になるので、ボクセルごとにまばらに。
 */
function fineShade(x: number, y: number, z: number, su: number, sv: number, k: number, top: boolean, edge: number, thick: number): number {
  let f = 1 + (hash3(x * 4 + su, y * 4 + sv, z * 4 + k) - 0.5) * 0.2;
  if (top) {
    if (edge && hash3(x, y, z * 3 + 1) < 0.45) f *= 0.84;
  } else {
    // 側面：層の下の行を目地に。ずらした縦の目地は、層ごとに互い違い。
    if (k === 0 && thick > 1 && hash3(x, y, z * 3 + 2) < 0.55) f *= 0.82;
    else if (edge && ((x + y + z) & 1) === 0 && hash3(x, y, z * 3 + 5) < 0.5) f *= 0.86;
  }
  return f;
}

/** 灯るガラスの色（RGBA を小さい桁から並べた 32 ビット）。一番明るい一枚と、ほかの窓。 */
const PANE_HI = rgba(0xffbc67), PANE_LO = rgba(0xe69249);

/**
 * 板葺きの小屋。木目と欠けは板ごとに、雨だれは段をまたいで同じ位置に描く。
 * 割れと雨だれは、雨水と日を長く受ける所に寄せる（§15）：軒に近い段ほど、ずり下がった板（すき間から水が回る）ほど多い。
 */
function shingleShade(u: number, v: number, course: number, plank: number, side: number, along: number, slipped: boolean, seed: number): number {
  if (course === 0 && v < 2) return v === 0 ? 1.32 : 0.8;
  // 棟の両側の斜面で別の板にする（棟の段 course 0 でも分かれるように）。
  const row = course * 2 + (side > 0 ? 1 : 0);
  const grain = 1 + Math.floor(hash3(plank, row, 71 + seed * 101) * 4);
  const split = u === grain && hash3(plank, row, 72 + seed * 101) < 0.08 + 0.05 * course + (slipped ? 0.3 : 0);
  // 板の下端に欠けを入れ、割れ目は木目に沿って一つ上まで伸ばす。
  if (v === 3) return split ? 0.62 : 0.81;
  if (u === 0) return 0.86;
  let f = v === 2 ? 1.12 : 1;
  if (u === grain && v > 0) f *= split ? 0.72 : 1.24;
  else if (u === grain + 1 && v < 2) f *= 0.88;
  // 同じ筋を流れる水で、軒に近い板ほど黒ずむ。
  if (course >= 3 && hash3(along, side, 73 + seed * 101) < (slipped ? 0.6 : 0.16)) f *= 1 - 0.035 * (course - 2);
  return f;
}

/** 板屋根の板の幅（ピクセル）。 */
const SHINGLE_W = 6;

/**
 * 板屋根の段（棟の両側の斜面ごと）。手で割った板を目で揃えて葺くので、段ごとに重なりの幅が一ピクセルほど違う。
 * 雨を受けて傷み、葺き直した軒寄りの段ほど揃わない。棟の段だけは揃える。
 * of：棟から軒へ測ったピクセルごとの段、top：段の始まり、pitch：段の高さ。
 */
export function shingleCourses(roof: NonNullable<VoxelModel['shingleRoof']>, res: number): { of: Int16Array; top: Int16Array; pitch: Int8Array }[] {
  const len = Math.ceil((roof.halfWidth + 1) * res) + 8;
  return [0, 1].map((side) => {
    const of = new Int16Array(len), top: number[] = [], pitch: number[] = [];
    for (let y = 0, c = 0; y < len; c++) {
      const h = hash3(c, side, 74 + roof.seed * 101), odd = Math.min(0.3, 0.06 + 0.04 * c);
      const p = c === 0 ? 4 : h < odd ? 3 : h > 1 - odd ? 5 : 4;
      top.push(y);
      pitch.push(p);
      for (let i = 0; i < p && y < len; i++) of[y++] = c;
    }
    // 段が足りなくならないよう、ずり下がった板の基準（三段目）まではいつもある。
    while (top.length < 4) { top.push(len); pitch.push(4); }
    return { of, top: Int16Array.from(top), pitch: Int8Array.from(pitch) };
  });
}

/**
 * 棟の線の揺れ。棟のたわみ（sag）を、手で据えた垂木の所では支えて浅くする。垂木の間隔が揃わないので、棟の線が垂木ごとに波打つ。
 * 支えるだけで、今のたわみより深くは下げない（ピクセルを抜かないのと同じく、下げると屋根の殻の下の屋根裏や壁がのぞく）。
 * 棟に沿うピクセルごとに、たわみを支える割合（0〜1）を返す。
 */
export function rafterHold(roof: NonNullable<VoxelModel['shingleRoof']>, res: number): Float32Array {
  const len = Math.ceil((roof.hi - roof.lo) * res);
  const hold = new Float32Array(len);
  const raft = rafters(roof);
  for (let i = 0; i + 1 < raft.length; i++) {
    const a = raft[i], b = raft[i + 1];
    // 広い間ほど支えが効かない。板がずり下がった所は雨が漏って桟が傷み、さらに効かない。
    const leak = (lo: number, hi: number): boolean => lo < b && hi > a;
    const rot = leak(roof.slipLo[0], roof.slipLo[1]) || leak(roof.slipHi[0], roof.slipHi[1]) ? 0.6 : 1;
    const stiff = Math.max(0.3, 0.9 - 0.12 * (b - a)) * rot;
    for (let p = Math.ceil((a - roof.lo) * res); p < Math.min(len, (b - roof.lo) * res); p++) {
      const f = (p / res + roof.lo - a) / (b - a);
      hold[p] = Math.min(1, stiff * (1 - Math.sin(Math.PI * f)) + 0.15);
    }
  }
  return hold;
}

/**
 * 垂木の位置（棟に沿う、ボクセル）。屋根の両端から据え、間はたいてい 4、ときどき 3 か 5。
 * 端との間が 3 より狭くなる所には据えないので、最後の間だけは 3〜7 になる。
 */
export function rafters(roof: NonNullable<VoxelModel['shingleRoof']>): number[] {
  const raft = [roof.lo];
  for (let i = 0; ; i++) {
    const h = hash3(i, 0, 81 + roof.seed * 101);
    const next = raft[raft.length - 1] + (h < 0.2 ? 3 : h > 0.8 ? 5 : 4);
    if (next > roof.hi - 3) break;
    raft.push(next);
  }
  raft.push(roof.hi);
  return raft;
}

/** 屋根の素材か。 */
function roofMat(mat: number): boolean {
  return mat === MAT.slate || mat === MAT.shingle || mat === MAT.snowShingle || mat === MAT.thatch;
}

/** 屋根の段の側面の明るさ（壁の側面は 0.66）。 */
const ROOF_SIDE = 0.9;

// 素材の模様の答え（ピクセルごとに呼ぶので、物を作らずに返す）。
/** 明るさの倍率。 */
let PF = 1;
/** 模様の一つの中心（ワールドの単位）。NaN なら中心で色をそろえない。 */
let PCU = NaN, PCV = NaN;
/** 上を向いた縁か（面の向きを上へ傾ける）。 */
let PUP = false;

/**
 * 石積み：高さ 4〜8・幅 7〜14 のそろわない石を、段ごとにずらして積む。
 * 石の下の目地は暗く、石の上の縁は明るく、下の縁と右の縁は少し暗い（上からの光で石の丸みが見える）。
 * U は横、V は上へ（ワールドの単位の整数）。
 */
function stonePat(U: number, V: number): void {
  let r = Math.floor(V / RH);
  if (V < rowB(r)) r--;
  else if (V >= rowB(r + 1)) r++;
  const vb = rowB(r), vt = rowB(r + 1), h = vt - vb;
  const sh = (hash3(r, 3, 41) * SW) | 0;
  let j = Math.floor((U - sh) / SW);
  if (U < colB(r, j, sh)) j--;
  else if (U >= colB(r, j + 1, sh)) j++;
  const ul = colB(r, j, sh), ur = colB(r, j + 1, sh), w = ur - ul, du = U - ul, dv = V - vb;
  let f = 0.86 + 0.24 * hash3(r, j, 43);
  PUP = dv === h - 1 && du > 0;
  if (dv === 0) f = 0.5;
  else if (du === 0) f = 0.56;
  else {
    if (dv === h - 1) f *= 1.17;
    else if (dv === 1) f *= 0.86;
    if (du === 1) f *= 1.06;
    else if (du === w - 1) f *= 0.84;
    // 欠けた角
    if (dv === h - 1 && (du === w - 1 || du === 1) && hash3(r, j, 44) < 0.45) f = 0.56;
  }
  PF = f;
  PCU = (ul + ur) / 2;
  PCV = (vb + vt) / 2;
}
/** 小屋の切石。目地を浅くし、窓まわりの短い壁にも数枚の石を見せる。 */
function smallStonePat(u: number, v: number): void {
  // 欠けと継ぎ直した石は、泥はねや物の当たる足元に寄せる（§15）。上を向いた面（v が負）は足元に数えない。
  const low = v > 0 ? Math.max(0, 1 - v / 24) : 0;
  // 積む段ごとに目地をずらし、幅の広い石の一部だけ小石二つで継ぐ。
  // 12ピクセルを高さ 5・3・4 の三段に積み、横に長い目地を揃えすぎない。
  const group = Math.floor(v / 12), h = v - group * 12;
  const row = group * 3 + (h < 5 ? 0 : h < 8 ? 1 : 2);
  const shift = (row & 1) * 4;
  const joint = (i: number) => i * 8 - shift + Math.floor(hash3(i, row, 57) * 5) - 2;
  let col = Math.floor((u + shift) / 8);
  if (u < joint(col)) col--;
  else if (u >= joint(col + 1)) col++;
  let left = joint(col), right = joint(col + 1);
  const patched = right - left >= 9 && hash3(col, row, 55) < 0.2 + 0.5 * low;
  if (patched) {
    const split = left + 4;
    if (u < split) right = split;
    else left = split;
  }
  const x = u - left, top = h === 4 || h === 7 || h === 11;
  const chip = x === 1 && top && hash3(left, row, 56) < 0.15 + 0.55 * low;
  PUP = top && x > 0 && !chip;
  PF = h === 0 || h === 5 || h === 8 || chip ? 0.73 : x === 0 ? 0.76 : PUP ? 1.16 : patched ? 1.1 : 1;
  PCU = (left + right) / 2;
  PCV = group * 12 + (h < 5 ? 2 : h < 8 ? 6 : 10);
}

const RH = 6, SW = 11;
/** 石積みの段 q の下の縁。 */
function rowB(q: number): number {
  return q * RH + ((hash3(q, 7, 40) * 3) | 0) - 1;
}
/** 石積みの段 q の、i 番目の石の左の縁。 */
function colB(q: number, i: number, s0: number): number {
  return i * SW + s0 + ((hash3(q, i, 42) * 7) | 0) - 3;
}
const BW = 4;
/** i 番目の板の左の縁。 */
function boardB(i: number): number {
  return i * BW + (hash3(i, 5, 51) < 0.35 ? 1 : 0);
}

/** 板：幅 4〜5 の板を並べる。継ぎ目は暗く、板の左の縁は明るく、板ごとに縦の木目と、ときどき節。 */
function boardPat(U: number, V: number): void {
  let j = Math.floor(U / BW);
  if (U < boardB(j)) j--;
  else if (U >= boardB(j + 1)) j++;
  const ul = boardB(j), ur = boardB(j + 1), w = ur - ul, du = U - ul;
  let f = 0.9 + 0.18 * hash3(j, 1, 52);
  PUP = false;
  if (du === 0) f = 0.58;
  else {
    if (du === 1) f *= 1.1;
    else if (du === w - 1) f *= 0.9;
    f *= 0.94 + 0.1 * hash3(j, du, 54);
    const kv = Math.floor(V / 9);
    if (du === 2 && V - kv * 9 === ((hash3(j, kv, 55) * 9) | 0) && hash3(j, kv, 56) < 0.3) f *= 0.62;
  }
  PF = f;
  PCU = (ul + ur) / 2;
  PCV = NaN;
}

/**
 * 柱・梁：材の向き（vertical：縦の柱）に沿った木目の筋と、ところどころの干割れ。
 * 材は 1 ボクセルの太さなので、中心で色はそろえない。
 */
function beamPat(U: number, V: number, vertical: boolean): void {
  const c = vertical ? U : V, a = vertical ? V : U;
  let f = 0.88 + 0.18 * hash3(c, 0, 71);
  if (hash3(c, 0, 72) < 0.18 && hash3(c, Math.floor(a / 6), 73) < 0.6) f *= 0.72;
  PF = f;
  PUP = false;
  PCU = NaN;
  PCV = NaN;
}

/**
 * 屋根：段（ボクセルの一段）ごとに、下の縁に暗い影、上を向いた面に明るい縁。
 * スレートと板葺きは段ごとにずらした継ぎ目で一枚ずつ分け、茅は縦の藁の筋と、影の縁から垂れる房。
 * 規則的な縞に見えないよう、段ごとに明るさを揺らし、ところどころにずれた瓦（暗い一枚）と垂れた瓦（影が一行長い）を混ぜる。
 * k は段の側面の下からの行、face は上を向いた面か。
 */
function roofPat(U: number, z: number, k: number, face: boolean, mat: number): void {
  PUP = false;
  const course = 0.93 + 0.12 * hash3(z, 0, 64);
  if (mat === MAT.thatch) {
    // 藁は二、三本ずつの束で揃って並ぶので、一本ずつの明るさに束の幅の揺れを重ねる。
    let f = (0.88 + 0.2 * hash3(U, z, 61)) * (0.94 + 0.12 * hash3(U >> 1, z, 66)) * course;
    if (face) f *= 1.1;
    // 段の下の縁は、束の先が房になって不揃いに垂れるので、影の濃さが束ごとに途切れる（揃った濃い線は板の継ぎ目に見える）。
    else if (k === 0) f *= hash3(U >> 1, z, 67) < 0.45 ? 0.54 : 0.76;
    else if (k === 1 && hash3(U, z, 62) < 0.35) f *= 0.72;
    PF = f;
    PCU = NaN;
    PCV = NaN;
    return;
  }
  const TW = mat === MAT.slate ? 5 : 3, off = z & 1 ? TW >> 1 : 0;
  const t = Math.floor((U + off) / TW), du = U + off - t * TW;
  let f = (0.9 + 0.2 * hash3(t, z, 63)) * course;
  const odd = hash3(t, z, 65);
  if (!face && (k === 0 || (k === 1 && odd > 0.88))) f = 0.5;
  else {
    if (odd < 0.06) f *= 0.64;
    if (du === 0) f *= 0.7;
    else if (du === 1) f *= 1.06;
    if (face) f *= 1.12;
  }
  PF = f;
  PCU = t * TW - off + TW / 2;
  PCV = NaN;
}

/** 面の向き（画面の右・手前・上、-1..1）を、面の向きの画像の 1 ピクセル（RGBA）にする。 */
export function packNormal(x: number, y: number, z: number): number {
  const q = (v: number) => Math.max(0, Math.min(255, Math.round((v * 0.5 + 0.5) * 255)));
  return ((255 << 24) | (q(z) << 16) | (q(y) << 8) | q(x)) >>> 0;
}

/** 上を向いた面（わずかに手前へ傾けた値。仕上げが網点をかける地面は、面の向きの画像に別に書く高さのコードで見分ける：groundgl.ts の ZCODE_R）。 */
const N_UP = packNormal(0, 0.04, 1);

/**
 * 側面の向き：隣（東西南北）が空いている向きを足し、モデルの回り（c, s）で画面の向きへ回す。
 * 側面は画面に見えている所なので、奥を向いた答えは手前へ寄せる。少し上も向かせる（角が丸く見えるよう）。
 * up：上へ向かせる強さ（屋根の段は屋根の面の向きにするので強く）。
 */
function sideNormal(x: number, y: number, z: number, c: number, s: number, present: (x: number, y: number, z: number) => number, up = 0.25): number {
  let nx = 0, ny = 0;
  if (!present(x + 1, y, z)) nx++;
  if (!present(x - 1, y, z)) nx--;
  if (!present(x, y + 1, z)) ny++;
  if (!present(x, y - 1, z)) ny--;
  return sidePack(nx, ny, c, s, up);
}

/** 隣の空き方（nx, ny は -1..1）から、画面の向きに回した側面の向き。 */
function sidePack(nx: number, ny: number, c: number, s: number, up: number): number {
  let sx = nx * c - ny * s, sy = nx * s + ny * c;
  if (sx === 0 && sy === 0) sy = 1;
  sy = Math.max(sy, 0.35);
  const l = Math.hypot(sx, sy, up);
  return packNormal(sx / l, sy / l, up / l);
}

/** 素材のフラグのないピクセルのフラグ（dMat）。細かい陰をあとで掛ける。素材の値（MAT）と重ならない。 */
const FINE = 255;

/** 焼く前の、向きによらないボクセルごとのキャッシュ（1 バイト）。下の 4 ビットが隣の空き方（(nx + 1) * 3 + (ny + 1)）。 */
const PREP_COV = 16, PREP_ON = 128;
interface LayerPrep { f: Uint8Array; any: Uint8Array }
const preps = new WeakMap<VoxelModel, Map<number, LayerPrep>>();

/**
 * 傷んでいないモデルの、向きによらないキャッシュ：置かれているか、上が塞がっているか、隣の空き方、材の向き（along の 1 と 4 を 5・6 ビットに）。
 * 焼く時に向きごとに隣を何度も読み直していたのを、モデルごとに一度だけにする。topZ（建てかけの高さ）ごとに持つ。
 * モデルは一度焼いたら作り変えない前提（model() は雪まで積もらせてからキャッシュする）。焼いた後に vox を書き換えると、このキャッシュが古いまま使われる。
 */
function layerPrep(m: VoxelModel, topZ: number, present: (x: number, y: number, z: number) => number): LayerPrep {
  let byTop = preps.get(m);
  if (!byTop) preps.set(m, (byTop = new Map()));
  const hit = byTop.get(topZ);
  if (hit) return hit;
  const w = m.w, d = m.d, f = new Uint8Array(w * d * m.h), any = new Uint8Array(m.h);
  // モデルの外は空（焼く時の near と同じ）。
  const at = (x: number, y: number, z: number): number => (x < 0 || y < 0 || x >= w || y >= d ? 0 : present(x, y, z));
  for (let z = 0; z < topZ && z < m.h; z++)
    for (let y = 0; y < d; y++)
      for (let x = 0; x < w; x++) {
        const v = present(x, y, z);
        if (!v) continue;
        any[z] = 1;
        let nx = 0, ny = 0;
        if (!at(x + 1, y, z)) nx++;
        if (!at(x - 1, y, z)) nx--;
        if (!at(x, y + 1, z)) ny++;
        if (!at(x, y - 1, z)) ny--;
        let fl = PREP_ON | ((nx + 1) * 3 + (ny + 1));
        if (z + 1 < m.h && present(x, y, z + 1) !== 0) fl |= PREP_COV;
        if (matOf(v)) {
          const ex = (at(x + 1, y, z) ? 0 : 1) - (at(x - 1, y, z) ? 0 : 1);
          const ey = (at(x, y + 1, z) ? 0 : 1) - (at(x, y - 1, z) ? 0 : 1);
          let al = Math.abs(ex) > Math.abs(ey) ? 1 : 0;
          if (matOf(v) === MAT.beam) {
            const isB = (v2: number): boolean => v2 !== 0 && matOf(v2) === MAT.beam;
            const vert = isB(at(x, y, z + 1)) || (z > 0 && isB(at(x, y, z - 1)));
            const horiz = al ? isB(at(x, y + 1, z)) || isB(at(x, y - 1, z)) : isB(at(x + 1, y, z)) || isB(at(x - 1, y, z));
            if (horiz && !vert) al |= 4;
          }
          fl |= ((al & 1) << 5) | (((al >> 2) & 1) << 6);
        }
        f[x + y * w + z * w * d] = fl;
      }
  const p = { f, any };
  byTop.set(topZ, p);
  return p;
}

/** 傷みで残る高さ（瓦礫は低く崩れる）。 */
function keptHeight(m: VoxelModel, ruin: number): number {
  // 崩れ落ちる途中は、いまの高さから瓦礫の高さへ沈んでいく。
  if (ruin > 1) return Math.max(2, Math.floor(m.h * (1 - (ruin - 1) * (1 - RUBBLE_H))));
  return ruin >= 0.95 ? Math.max(2, Math.floor(m.h * RUBBLE_H)) : m.h;
}
/** 瓦礫の高さ（元の高さに対して）。 */
const RUBBLE_H = 0.28;

/**
 * 崩れ落ちる途中に、モデルを下へずらす層の数。屋根ごと沈み始め（上を切り落とすと屋根が一度に消えて見えた）、
 * 沈むほどずらしを減らして、最後は瓦礫と同じ、元の下の層だけが残る姿に近づける。
 */
function fallDrop(m: VoxelModel, ruin: number, keepH: number): number {
  if (ruin <= 1) return 0;
  return Math.round((m.h - keepH) * (1 - (ruin - 1)));
}

/** そのボクセルが、傷み・建設の進み具合を踏まえて残っているか（焼く時と、影を作る時で同じ物を使う）。 */
function presence(m: VoxelModel, ruin: number, topZ: number, keepH: number): (x: number, y: number, z: number) => number {
  const rubble = ruin >= 0.95 && ruin <= 1, falling = ruin > 1;
  const drop = fallDrop(m, ruin, keepH);
  const ox = m.ox;
  if (ruin <= 0) {
    // 傷んでいない（焦げただけの）モデルは欠けないので、層の上限を見て読むだけにする（焼く時にいちばん多く呼ばれる）。
    const vox = m.vox, w = m.w, wd = m.w * m.d, lim = Math.min(keepH, topZ - drop);
    return (x, y, z) => (z >= lim ? 0 : vox[x + y * w + (z + drop) * wd] ?? 0);
  }
  return (x, y, z) => {
    if (z >= keepH) return 0;
    const zs = z + drop; // 元のモデルの層
    if (zs >= topZ) return 0;
    const v = m.vox[m.idx(x, y, zs)];
    if (!v) return 0;
    if (ruin > 0) {
      const hz = zs / m.h;
      if (rubble) {
        if (hash3(x + ox, y, z * 7 + 3) < 0.3) return 0;
      } else if (falling) {
        // 傷みの段の崩れに加えて、沈むほど欠ける。欠ける所は瓦礫と同じ（画面の層で決める）ので、最後に瓦礫になっても穴が入れ替わらない。
        const n = noise3((x + ox) / 6, y / 6, zs / 5, 11);
        // 傷みの段の崩れは、沈むほど薄れて瓦礫の欠け方だけになる（最後の段と瓦礫で、積もった山の形が変わらない）。
        if (n < (0.75 * (0.15 + 0.75 * hz * hz) - 0.05) * (2 - ruin) || hash3(x + ox, y, z * 7 + 3) < 0.3 * (ruin - 1) / 0.75) return 0;
      } else {
        // 崩れは塊で起きる。上ほど崩れやすい。
        const n = noise3((x + ox) / 6, y / 6, z / 5, 11);
        if (n < ruin * (0.15 + 0.75 * hz * hz) - 0.05) return 0;
      }
    }
    return v;
  };
}

/** ピクセル列の 32 ビット RGBA の明るさを f 倍にする（A はそのまま）。 */
function mulRgba(c: number, f: number): number {
  const r = Math.min(255, (c & 255) * f) | 0, g = Math.min(255, ((c >>> 8) & 255) * f) | 0, b = Math.min(255, ((c >>> 16) & 255) * f) | 0;
  return ((c & 0xff000000) | (b << 16) | (g << 8) | r) >>> 0;
}

/** 0xRRGGBB を、ピクセル列（リトルエンディアン）に書く 32 ビットの RGBA へ。 */
function rgba(c: number): number {
  return ((255 << 24) | ((c & 255) << 16) | (c & 0xff00) | ((c >> 16) & 255)) >>> 0;
}

/** なめらかな 3 次元ノイズ（0..1）。 */
function noise3(x: number, y: number, z: number, seed: number): number {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const xf = x - xi, yf = y - yi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), w = zf * zf * (3 - 2 * zf);
  const h = (a: number, b: number, c: number) => hash3(a + seed * 131, b - seed * 71, c + seed * 17);
  const l = (a: number, b: number, t: number) => a + (b - a) * t;
  return l(
    l(l(h(xi, yi, zi), h(xi + 1, yi, zi), u), l(h(xi, yi + 1, zi), h(xi + 1, yi + 1, zi), u), v),
    l(l(h(xi, yi, zi + 1), h(xi + 1, yi, zi + 1), u), l(h(xi, yi + 1, zi + 1), h(xi + 1, yi + 1, zi + 1), u), v),
    w,
  );
}
