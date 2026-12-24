// 普請の足場のボクセルモデル。建てている建物ごとに、その大きさと建ち上がった高さに合わせて組む。
// 中世の組み方に寄せる（現代の足場に見えないように）：外に一列だけ立てた丸太の柱（短い丸太を縄で継ぎ足す）から、壁の穴へ腕木を差し渡す。
// 板（短い板と編み垣）を置くのは、いま積んでいる上の二段だけで、下の段は壁から突き出た腕木の列だけが残る（板は上へ移した）。
// 面の全体ではなく区切りごとに組み、区切りごとに高さが違う（輪郭を箱にしない）。地面から斜めに支える丸太を添え、はしごで登る。
// 大きな建物には、石を吊り上げる滑車を立てる。組むのはカメラから見える二面だけ（どの二面かは描画側が選ぶ）。
// 家は足場を組まず、はしごだけを立てかける（背の高い石の建物との違いを形で見せる）。
// 1 ボクセル = ワールドの 1 単位（人物のドット 1 つ）。足元の基準点はモデルの中心で、建物の体（壁）の中心に置く。

import { VoxelModel, hash3, pick, shade } from '../render/voxel';

/** 柱の列が壁から離れる長さ。 */
const OUT = 4;
/** モデルの外周の余白（腕木の先・はしごと支えの根元・滑車の腕が出る分）。 */
const PAD = OUT + 18;
/** 足場が壁から外へ張り出す長さ（支えの丸太とはしごの根元・滑車の籠まで）。描画側は、脇に積む物をこの外に置く。 */
export const SCAFFOLD_REACH = PAD;
/** 板を渡す段の間。描画側は、組む高さをこの刻みで決める。 */
export const SCAFFOLD_LEVEL = 16;
/** 一段目の高さ。 */
const FIRST = 10;
/** 滑車の柱が足場より高く立つ分。 */
const HOIST_RISE = 16;

const POLE = [0x94754e, 0x8a6c48, 0x9c7c53, 0x846642];
const POLE_GREY = [0x8c7a62, 0x83725b, 0x958268];
const PLANK = [0x7a6447, 0x725c40, 0x826b4c, 0x6a5539];
const WATTLE = [0x6d6038, 0x645631, 0x76683e];
const ROPE = 0x9c8a62;
const LADDER = [0xa88a5e, 0x9e8258, 0xb09264];
const STONE = [0x8a867e, 0x7d7a73, 0x96918a];
const IRON = 0x3a3632;

export interface ScaffoldSpec {
  /** 体（壁）の幅と奥行きの半分（ワールド単位、切り上げ）。 */
  hw: number;
  hd: number;
  /** 組む高さ（ワールド単位）。いま積んでいる高さより、ひと段上。 */
  top: number;
  /** 手前の二面：corner と corner+1（面 0：-y・1：+x・2：+y・3：-x）。 */
  corner: number;
  /** はしごだけ（家）。 */
  ladderOnly: boolean;
  /** 石を吊り上げる滑車を立てる（大きな建物）。 */
  hoist: boolean;
  /** 建物ごとの揃わなさのシード（0..15）。 */
  seed: number;
}

/** モデルの種類の番号に詰める（stack.ts は名前と番号でモデルを持つ）。 */
export function scaffoldVariant(s: ScaffoldSpec): number {
  const c = (n: number, max: number) => Math.max(1, Math.min(max, Math.ceil(n)));
  let v = c(s.hw, 127);
  v = v * 128 + c(s.hd, 127);
  v = v * 256 + c(s.top, 255);
  v = v * 4 + (s.corner & 3);
  v = v * 2 + (s.ladderOnly ? 1 : 0);
  v = v * 2 + (s.hoist ? 1 : 0);
  return v * 16 + (s.seed & 15);
}

function decode(v: number): ScaffoldSpec {
  const seed = v % 16; v = Math.floor(v / 16);
  const hoist = v % 2 === 1; v = Math.floor(v / 2);
  const ladderOnly = v % 2 === 1; v = Math.floor(v / 2);
  const corner = v % 4; v = Math.floor(v / 4);
  const top = v % 256; v = Math.floor(v / 256);
  const hd = v % 128; v = Math.floor(v / 128);
  return { hw: v % 128, hd, top, corner, ladderOnly, hoist, seed };
}

/** 種類の数（番号をそのまま使うので、詰められる数の上限）。 */
export const SCAFFOLD_VARIANTS = 128 * 128 * 256 * 4 * 2 * 2 * 16;

export function scaffold(variant: number): VoxelModel {
  const s = decode(variant);
  const w = 2 * (s.hw + PAD), d = 2 * (s.hd + PAD), H = s.top + HOIST_RISE + 8;
  const m = new VoxelModel(w, d, H);
  const cx = w / 2, cy = d / 2;
  const rnd = (i: number, j = 0, k = 0) => hash3(i + s.seed * 7919, j + s.seed * 104729, k + 31);
  // 面の向き（外向き n・沿う向き t）と、壁までの長さ・面の半分の長さ。
  const faces = [
    { nx: 0, ny: -1, tx: 1, ty: 0, off: s.hd, half: s.hw },
    { nx: 1, ny: 0, tx: 0, ty: 1, off: s.hw, half: s.hd },
    { nx: 0, ny: 1, tx: -1, ty: 0, off: s.hd, half: s.hw },
    { nx: -1, ny: 0, tx: 0, ty: -1, off: s.hw, half: s.hd },
  ];
  type Face = (typeof faces)[number];
  /** 面 f の、沿って a・外へ o の所のモデルの座標。 */
  const P = (f: Face, a: number, o: number): [number, number] => [cx + f.nx * (f.off + o) + f.tx * a, cy + f.ny * (f.off + o) + f.ty * a];
  const put = (f: Face, a: number, o: number, z: number, col: number) => { const [x, y] = P(f, a, o); m.put(x, y, z, col); };
  /** 面 f の二点を結ぶ細い棒（1 ボクセル）。 */
  const rod = (f: Face, a0: number, o0: number, z0: number, a1: number, o1: number, z1: number, pal: number[]) => {
    const n = Math.ceil(Math.hypot(a1 - a0, o1 - o0, z1 - z0) * 1.5);
    for (let i = 0; i <= n; i++) {
      const t = i / n, z = z0 + (z1 - z0) * t;
      put(f, a0 + (a1 - a0) * t, o0 + (o1 - o0) * t, z, pick(pal, i >> 2, Math.round(z), 7));
    }
  };
  const front = [faces[s.corner], faces[(s.corner + 1) % 4]];

  // はしごだけの時は、corner+1 の面（描画側がいちばん手前の面にする）に立てかける。
  if (s.ladderOnly) {
    const f = front[1];
    ladder(m, P, f, (rnd(1) - 0.5) * f.half * 0.6, 9, 1, Math.min(s.top, 32));
    return m;
  }

  /** 丸太の柱を一本立てる（短い丸太を重ねて縄で継ぐ。先は細い）。 */
  const pole = (f: Face, a: number, o: number, tip: number, lean: number, id: number) => {
    const grey = rnd(id, 4) < 0.35;
    let z = 0, seg = 0;
    while (z < tip) {
      const len = 22 + Math.floor(rnd(id, 10 + seg) * 14);
      const side = seg % 2; // 継いだ丸太は隣にずれて立つ
      const z1 = Math.min(tip, z + len);
      for (let zz = z; zz <= z1; zz++) {
        const da = Math.round((lean * zz) / Math.max(1, tip)) + side;
        const cl = shade(pick(grey ? POLE_GREY : POLE, id, zz >> 2, seg), zz === z1 ? 1.12 : 1);
        put(f, a + da, o, zz, cl);
        if (zz < z1 - 5) { put(f, a + da + 1, o, zz, shade(cl, 0.9)); put(f, a + da, o + 1, zz, shade(cl, 0.85)); put(f, a + da + 1, o + 1, zz, shade(cl, 0.8)); }
      }
      if (z1 >= tip) break;
      const zj = z1 - 4;
      for (let zz = zj; zz <= zj + 3; zz++) {
        const da = Math.round((lean * zz) / Math.max(1, tip));
        put(f, a + da - 1, o, zz, (zz - zj) % 2 ? ROPE : shade(ROPE, 0.8));
      }
      z = zj;
      seg++;
    }
  };

  front.forEach((f, fi) => {
    const half = f.half + OUT;
    // 長い面ほど柱の間を広くとる（大きな建物で柱が林のように並ばないように）。
    let bays = Math.max(1, Math.round((2 * half) / (26 + Math.max(0, half - 30) * 0.4)));
    // 柱の並び（間は少し揃えない）。
    let at: number[] = [];
    for (let j = 0; j <= bays; j++) {
      const inner = j > 0 && j < bays;
      at.push(Math.round(-half + (j * 2 * half) / bays + (inner ? (rnd(fi, j, 1) - 0.5) * 4 : 0)));
    }
    // いま積んでいる所にだけ組む：長い面は、続いた一部の区切りだけ。短い面も、端の区切りは組んでいないことがある。
    if (bays >= 4) {
      const run = Math.max(2, Math.round(bays * (0.5 + rnd(fi, 42) * 0.25)));
      const from = Math.floor(rnd(fi, 43) * (bays - run + 1));
      at = at.slice(from, from + run + 1);
      bays = run;
    } else if (bays >= 3) {
      if (rnd(fi, 40) < 0.4) { at = at.slice(1); bays--; }
      else if (rnd(fi, 41) < 0.4) { at = at.slice(0, -1); bays--; }
    }
    // 区切りごとの高さ：いちばん高い区切りがいま積んでいる所で、離れるほど低いことが多い（積み終えたか、まだ追いついていない）。
    const peak = Math.floor(rnd(fi, 44) * bays);
    const bayTop: number[] = [];
    for (let j = 0; j < bays; j++) {
      const drop = j === peak ? 0 : Math.min(2, Math.floor(Math.abs(j - peak) * 0.6 + rnd(fi, j, 20) * 1.2));
      bayTop.push(Math.max(FIRST + 6, s.top - drop * SCAFFOLD_LEVEL));
    }
    const levelsOf = (t: number) => { const l: number[] = []; for (let h = FIRST; h < t - 2; h += SCAFFOLD_LEVEL) l.push(h); return l; };
    // 柱：両隣の区切りの高い方より上へ。てっぺんの高さは柱ごとに大きく違う。
    const leans: number[] = [];
    at.forEach((a, j) => {
      const t = Math.max(bayTop[j - 1] ?? 0, bayTop[j] ?? 0);
      const lean = (rnd(fi, j, 2) - 0.5) * 4;
      leans.push(lean);
      pole(f, a, OUT, Math.min(H - 1, t - 4 + Math.floor(rnd(fi, j, 3) * 14)), lean, fi * 31 + j);
    });
    const shift = (j: number, h: number) => Math.round((leans[j] * h) / Math.max(1, s.top + 4));
    for (let j = 0; j < bays; j++) {
      const lv = levelsOf(bayTop[j]), boarded = lv.slice(-2);
      for (const h of lv) {
        const top2 = boarded.includes(h);
        // 腕木：壁の穴から柱の外へ突き出す。板のない段は、柱の所の腕木だけが残る（壁から突き出た列）。
        const logs = top2 ? [at[j] + shift(j, h), Math.round((at[j] + at[j + 1]) / 2), at[j + 1] + shift(j + 1, h)] : [at[j] + shift(j, h), at[j + 1] + shift(j + 1, h)];
        logs.forEach((a, k) => {
          // 板のある段の腕木は柱の外へ突き出し、下の段の腕木は柱までで、少し暗い（使い古し）。
          const stick = top2 ? OUT + 2 + Math.floor(rnd(fi, h, j * 7 + k) * 4) : OUT + 1;
          for (let o = -1; o <= stick; o++) put(f, a, o, h - 1, shade(pick(POLE, a, o, h), top2 ? 1 : 0.82));
          if (top2 && k !== 1) { put(f, a, OUT, h, ROPE); put(f, a + 1, OUT, h - 1, ROPE); }
        });
        // 横木：柱の列に沿って、短い材を柱に縛る（端は少し出る）。下の段は、残っている所と外した所がある（グリッドに揃えない）。
        // 平面でも 2 ボクセルの幅にする（1 ボクセルだと、斜めから見て焼くと途切れて点線になる）。
        const zl = h - 2 - (j % 2);
        if (top2 || rnd(fi, h, 200 + j) < 0.35)
          for (let a = at[j] - 2; a <= at[j + 1] + 2; a++) {
            const cl = shade(pick(POLE, a >> 2, j, h), top2 ? 1 : 0.88);
            put(f, a, OUT + 1, zl, cl);
            put(f, a, OUT + 2, zl, shade(cl, 0.85));
          }
        if (!top2) continue;
        // 板：短い板を並べる。継ぎ目にすき間、板ごとに長さ・色・高さが少し違う。
        // 編み垣は区切りごと（その区切りを組んだ者が板の代わりに編み垣を使った）。下の段の板は、上へ移すのに一部はがしてある。
        const hurdleBay = rnd(fi, j, 300) < 0.3, lower = h === boarded[0] && boarded.length > 1;
        let a = at[j] - 1, k = 0;
        while (a < at[j + 1] + 1) {
          const len = 5 + Math.floor(rnd(fi, h, 50 + j * 9 + k) * 8);
          const hurdle = hurdleBay;
          const lift = rnd(fi, h, 90 + j * 9 + k) < 0.25 ? 1 : 0;
          const tone = 0.9 + rnd(fi, h, 70 + j * 9 + k) * 0.2;
          const gap = rnd(fi, h, 60 + j * 9 + k) < 0.5 ? 1 : 0;
          const skip = lower && rnd(fi, h, 100 + j * 9 + k) < 0.3;
          if (!skip) for (let aa = a; aa < Math.min(at[j + 1] + 1, a + len); aa++)
            for (let o = 0; o <= OUT + 1; o++) {
              const col = hurdle ? pick(WATTLE, (aa + o) & 1 ? aa : o, h, k) : pick(PLANK, k, o >> 1, h);
              put(f, aa, o, h + lift, shade(hurdle && (aa + o) % 2 ? shade(col, 0.8) : col, o === 0 ? tone * 0.85 : tone));
            }
          a += len + gap;
          k++;
        }
      }
    }
    // 地面から斜めに支える丸太：長い面には一、二本、柱の一段目のあたりへ。
    const props = Math.min(2, Math.max(1, Math.floor(bays / 2)));
    for (let p = 0; p < props; p++) {
      const j = Math.floor(rnd(fi, 120 + p) * at.length);
      const zt = FIRST + Math.floor(rnd(fi, 130 + p) * Math.min(SCAFFOLD_LEVEL, Math.max(1, s.top - FIRST - 6)));
      rod(f, at[j] + (rnd(fi, 140 + p) - 0.5) * 8, PAD - 2, 0, at[j] + shift(j, zt), OUT + 1, zt, POLE);
      rod(f, at[j] + (rnd(fi, 140 + p) - 0.5) * 8 + 1, PAD - 2, 0, at[j] + shift(j, zt) + 1, OUT + 1, zt, POLE);
    }
    // はしご：二つ目の面に一本、そこの区切りのいちばん上の板の段まで。板より上に少し突き出す。
    if (fi === 1) {
      const j = Math.floor(rnd(fi, 7) * bays), lv = levelsOf(bayTop[j]);
      if (lv.length) ladder(m, P, f, Math.round((at[j] + at[j + 1]) / 2), PAD - 2, OUT + 2, lv[lv.length - 1] + 6);
    }
    // 滑車：一つ目の面の端に、足場より高い柱を立て、先に外へ腕を出して滑車を吊る。縄の先に石を積んだ籠。
    if (fi === 0 && s.hoist) {
      const a = at[0] - 3, tip = Math.min(H - 2, s.top + HOIST_RISE);
      pole(f, a, OUT + 2, tip, 0, 900);
      const arm = PAD - 4;
      for (let o = OUT; o <= arm + 1; o++) for (const da of [0, 1]) { put(f, a + da, o, tip - 2, pick(POLE, o, 1, 2)); put(f, a + da, o, tip - 3, shade(pick(POLE, o, 2, 2), 0.85)); }
      rod(f, a, OUT + 3, tip - 12, a, arm - 3, tip - 3, POLE); // 腕を支える斜めの材
      for (let z = tip - 7; z <= tip - 4; z++) for (const da of [-1, 0, 1]) put(f, a + da, arm, z, IRON); // 滑車
      const hang = Math.max(6, Math.floor(s.top * (0.35 + rnd(fi, 150) * 0.35)));
      for (let z = hang + 4; z < tip - 7; z++) for (const da of [0, 1]) put(f, a + da, arm, z, ROPE);
      for (let z = 1; z < tip - 6; z++) put(f, a, OUT + 3, z, ROPE); // 引く側の縄は柱に沿って下へ
      // 籠（編み垣）と、上に積んだ石。
      for (let z = hang; z <= hang + 3; z++)
        for (let da = -2; da <= 2; da++)
          for (let o = arm - 2; o <= arm + 2; o++)
            if (z === hang || Math.abs(da) === 2 || Math.abs(o - arm) === 2) put(f, a + da, o, z, pick(WATTLE, da, o, z));
      for (let da = -1; da <= 1; da++) for (let o = arm - 1; o <= arm + 1; o++) put(f, a + da, o, hang + 3 + (da + o) % 2, pick(STONE, da, o, 3));
    }
  });
  return m;
}

/** 面に立てかけたはしご：根元は外へ o0、上は o1、高さ h（上の端）。人の肩幅より広い、太い二本の脚（2 × 2）と、横木。 */
function ladder<F>(m: VoxelModel, P: (f: F, a: number, o: number) => [number, number], f: F, a: number, o0: number, o1: number, h: number): void {
  const at = (z: number) => o0 + ((o1 - o0) * z) / h;
  for (let z = 0; z <= h; z++)
    for (const s of [-4, 3])
      for (let t = 0; t < 2; t++)
        for (let u = 0; u < 2; u++) {
          const [x, y] = P(f, a + s + t, at(z) + u);
          m.put(x, y, z, shade(pick(LADDER, s, z >> 2, 1), t || u ? 0.85 : 1));
        }
  for (let z = 3; z < h - 1; z += 4)
    for (let s = -3; s <= 3; s++) {
      const [x, y] = P(f, a + s, at(z));
      m.put(x, y, z, shade(pick(LADDER, s, z, 2), 0.95));
    }
}
