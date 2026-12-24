import { figures } from '../render/atlas';
// スプライトスタッキングのモデルで描く人物・アンデッド・動物（16 方向）。立体を角度ごとに焼き、振りの軌跡と松明の炎を重ねて、
// ドット絵と同じ形の Sprite（画像と足元の位置）にして返す。1 単位＝1 ピクセルなので、ドット絵と同じ拡大率で描ける。
//
// 角度：ワールドの向き（atan2(dy, dx)）とカメラの回りから、画面の上での向きを 16 方向に丸める。番号 0 がこちら（画面の下）を向く。
// 焼くのは重いので、1 フレームの目安（beginFrame）を越えたら同じ姿の別のコマや近い角度で代用する。
import { bake, shadeFigure, colorFigure, type FigureShading, clearBakes, bakeTrail, type TrailColor, flameSprite, project, type Baked, type Model, type V3 } from './stack/kit';
import { skeleton, skTrail, bannerSkel, bones, SK_POSES } from './stack/skeleton';
import { knight, knTrail, knFlame, deadKnight, KN_POSES, hurtPose, type KnPose, type Off, type KnGear } from './stack/knight';
import { resident, resTrail, RES_POSES, type Hold, type ResPose } from './stack/resident';
import { hero, heroTrail, heroFlame, HERO_POSES, type HeroWeapon } from './stack/hero';
import { garbOf, matsOf, type Look } from './stack/resmats';
import { wraith, WR_POSES } from './stack/wraith';
import { lord, ldTrail, LD_POSES } from './stack/lord';
import { bloated, BL_POSES } from './stack/bloat';
import { horse, HS_POSES } from './stack/horse';
import { rider, RD_POSES } from './stack/rider';
import { warden, WD_POSES } from './stack/warden';
import { toller, TL_POSES } from './stack/toller';
import { ossuary, OS_POSES } from './stack/ossuary';
import { headsman, hmTrail, HM_POSES, type HmTrailPart } from './stack/headsman';
import { dog, DG_POSES } from './stack/dog';
import { hyena, HY_POSES } from './stack/hyena';
import { blob, BLOB_POSES } from './stack/blob';
import { crow, CR_POSES } from './stack/crow';
import { cart, CT_POSES } from './stack/cart';
import { bell, BE_POSES } from './stack/bell';
import { wormHead, WM_POSES } from './stack/worm';
import { tree, root, TR_POSES, ROOT_POSES } from './stack/tree';
import { beetle, BT_POSES } from './stack/beetle';
import { armor, AR_POSES } from './stack/armor';
import { werewolf, WW_POSES } from './stack/werewolf';
import { angleIndex, ANGLE_STEPS } from '../render/stack';
import { type Sprite, type ResidentLook, type UndeadKind, type UndeadVariant } from './kinds';

/** 描く向きの数（スプライトスタッキングのモデル）。 */
export const FIG_STEPS = ANGLE_STEPS;
const STEP = (Math.PI * 2) / FIG_STEPS;

/** ワールドの角度を、ワールドの 16 方向の番号へ（描く向きを落ち着かせる時に使う）。 */
export function worldStep(worldAngle: number): number {
  return angleIndex(worldAngle);
}
/** ワールドの向きの番号とカメラの回りから、立体を焼く角度の番号（0 でこちらを向く）。 */
export function viewStep(worldStepIndex: number, camAngle: number): number {
  return angleIndex(worldStepIndex * STEP + camAngle - Math.PI / 2);
}

// 敵の軌跡はドット絵の ARC_FOE、騎士・主人公はドット絵の ARC と同じ色。
const FOE_ARC: TrailColor = [216, 176, 160, 158];
const KNIGHT_ARC: TrailColor = [239, 233, 216, 150];
/** 剣の三段目の薙ぎの軌跡：ほかの段より明るく濃く、見下ろしの距離でも重い一振りと分かるように。 */
const HEAVY_ARC: TrailColor = [250, 246, 234, 209];
const arcOf = (pose: string) => pose === 'attack3' ? HEAVY_ARC : KNIGHT_ARC;
const HURT: [number, number] = [0xc84a38, 0.16];

type Poses = [string, number][];
const frames = (list: Poses, pose: string) => list.find((p) => p[0] === pose)?.[1] ?? 1;
const wrap = (f: number, n: number) => ((Math.trunc(f) % n) + n) % n;

interface Layer { b: Baked; dx: number; dy: number }
const sprites = new Map<string, Sprite>();
const MAX_SPRITES = 3000;
export function clearFigures(): void {
  sprites.clear();
  residentShading.clear();
  clearBakes();
}

function usable(sp: Sprite | undefined): sp is Sprite {
  return !!sp && sp.tile.touch() && (!sp.body || sp.body.tile.touch());
}
/** このフレームにまだ新しく焼ける数。 */
let budget = Infinity;

/** 描く前に呼ぶ。新しく焼く数の目安を決める。代わりのない姿は、数を越えても描く。 */
export function beginFrame(maxNew = 6): void {
  budget = maxNew;
}

/**
 * スプライトを返す。base は姿まで決めた名前、step は角度の番号。なければ make でレイヤーを作って 1 枚にまとめる。
 * 焼く数の上限を越えたフレームでは、同じ姿の近い角度のスプライト（あれば）で代わりに描く。
 */
function figure(base: string, step: number, make: (a: number) => Layer[], fallback?: () => Sprite | undefined): Sprite {
  const key = `${base}|${step}`;
  const hit = sprites.get(key);
  if (usable(hit)) { sprites.delete(key); sprites.set(key, hit); return hit; }
  if (budget <= 0) {
    const other = fallback?.();
    if (other) return other;
    for (let d = 1; d <= FIG_STEPS / 2; d++) for (const s of [step - d, step + d]) {
      const near = sprites.get(`${base}|${(s + FIG_STEPS) % FIG_STEPS}`);
      if (usable(near)) return near;
    }
  }
  budget--;
  const sp = compose(make(step * STEP));
  sprites.set(key, sp);
  if (sprites.size > MAX_SPRITES) sprites.delete(sprites.keys().next().value!);
  return sp;
}

/** 何枚かのスプライトを、足元を揃えて 1 枚にまとめる（足元は最初のスプライトの原点）。 */
function compose(layers: Layer[]): Sprite {
  if (layers.length === 1) return { tile: layers[0].b.tile, ax: layers[0].b.ax, ay: layers[0].b.ay };
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const { b, dx, dy } of layers) {
    x0 = Math.min(x0, dx - b.ax); y0 = Math.min(y0, dy - b.ay);
    x1 = Math.max(x1, dx - b.ax + b.tile.width); y1 = Math.max(y1, dy - b.ay + b.tile.height);
  }
  const tile = figures.allocate(Math.ceil(x1 - x0), Math.ceil(y1 - y0));
  tile.compose(layers.map(({ b, dx, dy }) => ({ tile: b.tile, x: Math.round(dx - b.ax - x0), y: Math.round(dy - b.ay - y0) })));
  const b = layers[0].b;
  return { tile, ax: -x0, ay: -y0, body: { tile: b.tile, ax: b.ax, ay: b.ay } };
}

/** 立体ひとつ（と、軌跡・炎）のレイヤー。 */
function layers(name: string, m: Model, a: number, opt: { tint?: [number, number] | [number, number, boolean]; trail?: { p: V3; w: number }[] | null; arc?: TrailColor; flame?: V3 | null; phase?: number } = {}): Layer[] {
  const out: Layer[] = [{ b: bake(name, m, a, opt.tint), dx: 0, dy: 0 }];
  if (opt.flame) { const [px, py] = project(opt.flame, a); out.push({ b: flameSprite(opt.phase ?? 0), dx: Math.round(px), dy: Math.round(py) }); }
  if (opt.trail) out.push({ b: bakeTrail(name, opt.trail, a, 1, opt.arc ?? FOE_ARC), dx: 0, dy: 0 });
  return out;
}

// 住民の振りの軌跡は、騎士より淡く（手にしているのは武器でなく務めの道具。騎士が斧・つるはしを振る時も同じ）。
const RES_ARC: TrailColor = [232, 224, 204, 128];

const gearKey = (g: KnGear) => `${Math.max(0, Math.min(2, g.sword))}${Math.max(0, Math.min(2, g.armor))}`;

// ---------------------------------------------------------------------------------------------
// 騎士
// ---------------------------------------------------------------------------------------------

/** 騎士（主人公の騎士・NPC の騎士）。松明の炎は止まった姿勢でも生の frame でゆらぐ（ドット絵と同じ）。flick を渡せば炎はそれでゆらぐ（体のフレームと別に）。 */
export function knightFigure(off: Off, step: number, pose: KnPose, frame: number, gear: KnGear, hurt = false, flick?: number): Sprite {
  const f = wrap(frame, frames(KN_POSES, pose)), phase = off === 'torch' ? wrap(flick ?? frame, 4) : 0, g = gearKey(gear);
  const sag = hurt && (pose === 'idle' || pose === 'walk'); // 深手は立つ・歩く時に体を沈め、剣と盾を下げる
  const name = `kn:${off}:${pose}:${f}:${g}${sag ? ':w' : ''}`;
  return figure(`${name}:${phase}`, step, (a) => layers(name, knight(off, pose, f, 1, gear, sag), a, {
    tint: hurtPose(pose) ? HURT : undefined, trail: knTrail(pose, f, gear, off), arc: arcOf(pose), flame: knFlame(off, pose, f), phase,
  }));
}

// ---------------------------------------------------------------------------------------------
// 住民
// ---------------------------------------------------------------------------------------------

const lookKey = (l: Look, appearance = `${l.hair}.${l.skin}.${l.cloth}`) => `${l.sex}${l.age}${l.job}${appearance}${l.garb ?? ''}${l.grey ? 'g' : ''}${l.sick ? 's' : ''}${l.armor ?? ''}${l.aim ?? ''}${l.hurt ? 'w' : ''}${l.bandage ? 'b' : ''}`;
const toLook = (l: ResidentLook, extra: Partial<Look> = {}): Look => ({ sex: l.sex, age: l.age, job: l.job, hair: l.hair, skin: l.skin, cloth: l.cloth, ...(l.grey ? { grey: true } : {}), ...(l.garb ? { garb: l.garb } : {}), ...extra });

/** 傷の姿：深手（前かがみ）と包帯。 */
export interface Wound { hurt?: boolean; bandage?: boolean }
/** 深手の前かがみは立つ・歩く時だけ（ほかの姿で見た目の組み合わせを増やさない）。倒れには包帯も描かない。 */
const woundOf = (w: Wound, pose: string): Partial<Look> => ({
  ...(w.hurt && (pose === 'idle' || pose === 'walk') ? { hurt: true } : {}),
  ...(w.bandage && pose !== 'down' ? { bandage: true } : {}),
});

// 色だけが違う住民は、立体の組み立てと陰の計算を共有する。髪型・白髪・包帯など形が変わる条件は残す。
// 47×59 の姿で約 700 KiB まで。描き終えた色つきの画像はほかの姿と同じく sprites に置く。
const residentShading = new Map<string, FigureShading>();
function standingFigure(l: Look, pose: 'idle' | 'walk', f: number, step: number, angle: number): Baked {
  const key = `${l.hold ?? ''}${lookKey(l, garbOf(l).hair)}:${pose}:${f}|${step}`;
  const hit = residentShading.get(key);
  if (hit) return colorFigure(hit, matsOf(l));
  const model = resident(l, pose, f);
  const shading = shadeFigure(model, angle);
  residentShading.set(key, shading);
  if (residentShading.size > 128) residentShading.delete(residentShading.keys().next().value!);
  return colorFigure(shading, model.mats);
}

/** 住民（立つ・歩き・働く・攻撃・倒れ・梯子を登る）。感染していれば病の色。hold は務めの道具の代わりに手にする物（斧・つるはし・槌・弓・石）。 */
export function residentFigure(look: ResidentLook, step: number, pose: ResPose, frame: number, sick = false, hold?: Hold, aim?: -1 | 1, mark: Wound = {}, armorTier = 0): Sprite {
  // armorTier は騎士でない主人公が高い所で住民の姿（弓・石・梯子）になる時の、鍛冶場の鎧。
  const extra: Partial<Look> = { ...(sick ? { sick: true } : {}), ...(hold && look.age !== 'child' ? { hold } : {}), ...(aim && pose === 'attack' ? { aim } : {}), ...woundOf(mark, pose), ...(armorTier > 0 ? { armor: Math.min(2, armorTier) } : {}) };
  const l = toLook(look, extra), n = frames(RES_POSES, pose), f = wrap(frame, n);
  const base = `res:${l.hold ?? ''}${lookKey(l)}:${pose}:`, name = base + f;
  // 足並みがそろっても一度に全員を焼かない。同じ姿・向きのひとつ前のコマから探す。
  // 頭上の印の高さを測る立ち姿の先頭と、攻撃・作業などの動作はコマを替えない。
  const fallback = budget <= 0 && (pose === 'walk' || (pose === 'idle' && f !== 0)) ? () => {
    for (let d = 1; d < n; d++) {
      const sp = sprites.get(`${base}${wrap(f - d, n)}|${step}`);
      if (usable(sp)) return sp;
    }
  } : undefined;
  return figure(name, step, (a) => {
    if (pose === 'idle' || pose === 'walk') return [{ b: standingFigure(l, pose, f, step, a), dx: 0, dy: 0 }];
    return layers(name, resident(l, pose, f), a, { trail: resTrail(l, pose, f), arc: RES_ARC });
  }, fallback);
}

/** 騎士でない主人公（住民の姿のまま、右手の物と左手の丸盾か松明。鍛冶場の鎧は服の上に）。flick は騎士と同じ。 */
export function heroFigure(look: ResidentLook, off: Off, weapon: HeroWeapon, step: number, pose: KnPose, frame: number, armorTier = 0, sick = false, aim?: -1 | 1, mark: Wound = {}, flick?: number): Sprite {
  const l = toLook(look, { ...(sick ? { sick: true } : {}), ...(armorTier > 0 ? { armor: Math.min(2, armorTier) } : {}), ...(aim && pose.startsWith('attack') ? { aim } : {}), ...woundOf(mark, pose) });
  const f = wrap(frame, frames(HERO_POSES, pose)), phase = off === 'torch' ? wrap(flick ?? frame, 4) : 0;
  const name = `hero:${lookKey(l)}:${off}:${weapon}:${pose}:${f}`;
  return figure(`${name}:${phase}`, step, (a) => layers(name, hero(l, off, pose, f, 1, weapon), a, {
    tint: pose === 'hurt' ? HURT : undefined, trail: heroTrail(l, off, weapon, pose, f), arc: arcOf(pose), flame: heroFlame(l, off, pose, f, weapon), phase,
  }));
}

// ---------------------------------------------------------------------------------------------
// アンデッド
// ---------------------------------------------------------------------------------------------

const UNDEAD_POSES: Poses = [['walk', 4], ['attack', 3], ['guard', 1], ['stagger', 2], ['down', 1], ['emerge', 6]];
/** 屍者：大人の男の体に、屍者の色・起き上がった者の傷み（ドット絵の ZOMBIE_G）。 */
const ZOMBIE: Look = { sex: 'm', age: 'adult', job: 'none', hair: 0, skin: 0, cloth: 0, zombie: true, risen: true };

interface UndeadDef { poses: Poses; model: (p: string, f: number, v?: UndeadVariant) => Model; trail?: (p: string, f: number) => { p: V3; w: number }[] | null; arc?: TrailColor }
const UNDEAD: Record<UndeadKind, UndeadDef> = {
  zombie: { poses: UNDEAD_POSES, model: (p, f, v) => resident({ ...ZOMBIE, variant: v }, p as never, f) },
  skeleton: { poses: SK_POSES, model: (p, f) => skeleton(p as never, f), trail: (p, f) => skTrail(p as never, f) },
  wraith: { poses: WR_POSES, model: (p, f) => wraith(p as never, f) },
  sourcelord: { poses: LD_POSES, model: (p, f) => lord(p as never, f), trail: (p, f) => ldTrail(p as never, f) },
  deadknight: { poses: [['walk', 4], ['attack', 3], ['guard', 1], ['stagger', 1], ['down', 1]], model: (p, f) => deadKnight(p as never, f), trail: (p, f) => knTrail(p as never, f), arc: KNIGHT_ARC },
  bloated: { poses: BL_POSES, model: (p, f) => bloated(p as never, f) },
  banner: { poses: SK_POSES, model: (p, f) => bannerSkel(p as never, f) },
  hanged: { poses: UNDEAD_POSES, model: (p, f) => resident({ ...ZOMBIE, hanged: true }, p as never, f) },
  horse: { poses: HS_POSES, model: (p, f) => horse(p as never, f) },
  dog: { poses: DG_POSES, model: (p, f) => dog(p as never, f) },
  crow: { poses: CR_POSES, model: (p, f) => crow(p as never, f) },
  cart: { poses: CT_POSES, model: (p, f) => cart(p as never, f) },
  bell: { poses: BE_POSES, model: (p, f) => bell(p as never, f) },
  worm: { poses: WM_POSES, model: (p, f) => wormHead(p as never, f) },
  tree: { poses: TR_POSES, model: (p, f) => tree(p as never, f) },
  beetle: { poses: BT_POSES, model: (p, f) => beetle(p as never, f) },
  armor: { poses: AR_POSES, model: (p, f) => armor(p as never, f) },
  werewolf: { poses: WW_POSES, model: (p, f) => werewolf(p as never, f) },
};

/** アンデッド一体（変わり種は屍者だけ）。 */
export function undeadFigure(kind: UndeadKind, step: number, pose: string, frame: number, variant?: UndeadVariant, gear?: KnGear): Sprite {
  const d = UNDEAD[kind], v = kind === 'zombie' ? variant : undefined, f = wrap(frame, frames(d.poses, pose));
  // 集落の騎士が起き上がった屍騎士は、亡骸と共にあった剣と鎧の段で描く（夜ごとに起き上がる行方知れずの騎士と見分けられ、自分たちの騎士だったと分かるように）。
  const kg = kind === 'deadknight' ? gear : undefined;
  const name = `ud:${kind}:${v ?? ''}:${kg ? gearKey(kg) : ''}:${pose}:${f}`;
  return figure(name, step, (a) => layers(name, kg ? deadKnight(pose as never, f, 1, kg) : d.model(pose, f, v), a, { trail: kg ? knTrail(pose as never, f, kg) : d.trail?.(pose, f), arc: d.arc }));
}

// ---- 土の下から這い出す ----

/** 並の敵の体を、引き伸ばさずにモデルごと大きく作った姿（主・名のある者）。res は細かさの倍率。 */
export type GiantKind = 'skeleton' | 'wraith' | 'sourcelord' | 'deadknight' | 'tree' | 'armor' | 'worm' | 'bell' | 'beetle' | 'dog';
const GIANT: Record<GiantKind, (p: string, f: number, r: number) => Model> = {
  skeleton: (p, f, r) => skeleton(p as never, f, r), wraith: (p, f, r) => wraith(p as never, f, r), sourcelord: (p, f, r) => lord(p as never, f, r), deadknight: (p, f, r) => deadKnight(p as never, f, r),
  tree: (p, f, r) => tree(p as never, f, r), armor: (p, f, r) => armor(p as never, f, r), worm: (p, f, r) => wormHead(p as never, f, r), bell: (p, f, r) => bell(p as never, f, r),
  beetle: (p, f, r) => beetle(p as never, f, r), dog: (p, f, r) => dog(p as never, f, r),
};
export function giantFigure(kind: GiantKind, step: number, pose: string, frame: number, res: number): Sprite {
  const f = wrap(frame, frames(UNDEAD[kind].poses, pose)), name = `giant:${kind}:${res}:${pose}:${f}`;
  return figure(name, step, (a) => {
    const out = layers(name, GIANT[kind](pose, f, res), a), tr = UNDEAD[kind].trail?.(pose, f);
    if (tr) out.push({ b: bakeTrail(name, tr, a, res, UNDEAD[kind].arc ?? FOE_ARC), dx: 0, dy: 0 });
    return out;
  });
}

/**
 * 飢えの獣のモデルの細かさ（ほかの敵の 2.25 倍）。主はほかの敵よりひときわ大きく見せるが、スプライトを引き伸ばすとピクセルがほかの人物より粗くなるので、
 * モデルを細かく作って、ピクセルの大きさはほかと揃えたまま大きくする。
 */
export const FAMISHED_RES = 2.25;
/** 飢えの獣（主の系統）。fed は食べた骸の数（腹が重く垂れる。数段で止める）。 */
export function famishedFigure(step: number, pose: string, frame: number, fed: number): Sprite {
  const f = wrap(frame, frames(HY_POSES, pose)), fd = Math.min(4, fed);
  const name = `famished:${pose}:${f}:${fd}`;
  return figure(name, step, (a) => layers(name, hyena(pose as never, f, fd, FAMISHED_RES), a));
}

/** 疫病の塊（主の系統）。飢えの獣と同じく、引き伸ばさずにモデルごと大きく作る。 */
export function plagueFigure(step: number, pose: string, frame: number): Sprite {
  const f = wrap(frame, frames(BLOB_POSES, pose));
  const name = `plague:${pose}:${f}`;
  return figure(name, step, (a) => layers(name, blob(pose as never, f, FAMISHED_RES), a));
}

/** 守りを率いた者（主の系統）。騎士の倍近い大きさを、引き伸ばさずにモデルごと大きく作る。 */
const WARDEN_RES = 2.1;
export function wardenFigure(step: number, pose: string, frame: number): Sprite {
  const f = wrap(frame, frames(WD_POSES, pose));
  const name = `warden:${pose}:${f}`;
  return figure(name, step, (a) => layers(name, warden(pose as never, f, WARDEN_RES), a));
}

/** 鳴り続ける鐘（主の系統）。背の鐘ごと騎士の倍ほどの大きさを、引き伸ばさずにモデルごと大きく作る。 */
const TOLLER_RES = 2.0;
export function tollerFigure(step: number, pose: string, frame: number): Sprite {
  const f = wrap(frame, frames(TL_POSES, pose));
  const name = `toller:${pose}:${f}`;
  return figure(name, step, (a) => layers(name, toller(pose as never, f, TOLLER_RES), a));
}

/** あふれた骨（墓所の主）。騎士の倍ほどの大きさを、引き伸ばさずにモデルごと大きく作る。 */
const OSSUARY_RES = 3.0;
export function ossuaryFigure(step: number, pose: string, frame: number): Sprite {
  const f = wrap(frame, frames(OS_POSES, pose));
  const name = `ossuary:${pose}:${f}`;
  return figure(name, step, (a) => layers(name, ossuary(pose as never, f, OSSUARY_RES), a));
}

/** 首切り役人（処刑場の丘の主）。人の倍近い背丈の体を、引き伸ばさずにモデルごと大きく作る。薙ぐ時は首の高さの軌跡を描く。 */
const HEADSMAN_RES = 1.35;
const HM_TRAILS: [HmTrailPart, TrailColor][] = [['smear', [54, 20, 18, 150]], ['streak', [150, 52, 36, 190]], ['edge', [246, 236, 214, 230]]];
export function headsmanFigure(step: number, pose: string, frame: number): Sprite {
  const f = wrap(frame, frames(HM_POSES, pose));
  const name = `headsman:${pose}:${f}`;
  return figure(name, step, (a) => {
    const out = layers(name, headsman(pose as never, f, HEADSMAN_RES), a);
    // 振った大斧の軌跡は、暗い血煙・赤い筋・刃の白い縁を重ねる（一色の弧だと軽く見える）。座標はモデルと同じ単位なので、モデルと同じ倍率で焼く。
    for (const [part, col] of HM_TRAILS) {
      const tr = hmTrail(pose as never, f, part);
      if (tr) out.push({ b: bakeTrail(`${name}:${part}`, tr, a, HEADSMAN_RES, col), dx: 0, dy: 0 });
    }
    return out;
  });
}

/** 火を放った騎手（主の系統）。馬に跨るので、獣と塊より少し小さな解像度で作る（それでも人の倍ほどの高さ）。 */
const RIDER_RES = 1.8;
export function riderFigure(step: number, pose: string, frame: number): Sprite {
  const f = wrap(frame, frames(RD_POSES, pose));
  const name = `rider:${pose}:${f}`;
  return figure(name, step, (a) => layers(name, rider(pose as never, f, RIDER_RES), a));
}

/** 地面に散らばる骨（起き上がって討たれた者・弔われなかった者）。 */
export function bonesFigure(step: number): Sprite {
  return figure('bones', step, (a) => layers('bones', bones(), a));
}

/** 穢れの樹の根：予兆（割れる土。2 フレーム）と、突き出た根。 */
export function rootFigure(spike: boolean, step: number, frame = 0): Sprite {
  const kind = spike ? 'root' : 'mound', f = wrap(frame, frames(ROOT_POSES, kind));
  const name = `root:${kind}:${f}`;
  return figure(name, step, (a) => layers(name, root(kind, f), a));
}

// ---------------------------------------------------------------------------------------------
// 動物
// ---------------------------------------------------------------------------------------------

