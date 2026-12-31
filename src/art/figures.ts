import { figures } from '../render/atlas';
// スプライトスタッキングのモデルで描く人物・アンデッド・動物（16 方向）。立体を角度ごとに焼き、松明の炎を重ねて、
// ドット絵と同じ形の Sprite（画像と足元の位置）にして返す。1 単位＝1 ピクセルなので、ドット絵と同じ拡大率で描ける。
//
// 角度：ワールドの向き（atan2(dy, dx)）とカメラの回りから、画面の上での向きを 16 方向に丸める。番号 0 がこちら（画面の下）を向く。
// 焼くのは重いので、1 フレームの目安（beginFrame）を越えたら、歩く雑兵と住人の仕草だけは近い絵で代用する。
import { warriors, bosses, heroKey, foeKey } from './actors';
import { warrior, POSE_N, type Gear, type Pose } from './stack/warrior';
import type { OriginId } from '../game/origins';
import { bake, clearBakes, tipOf, flameSprite, project, type Baked, type Model, type V3 } from './stack/kit';
import { skeleton, bannerSkel, bones, BANNER_POSES, SK_POSES, ARCHER_POSES, archer } from './stack/skeleton';
import { deadKnight, type KnPose, type Off } from './stack/knight';
import { resident } from './stack/resident';
import { SURVIVORS, gesture } from './stack/survivors';
import { hero, heroFlame, HERO_POSES, type HeroWeapon } from './stack/hero';
import type { Look } from './stack/resmats';
import { wraith, WR_POSES } from './stack/wraith';
import { bloated, BL_POSES } from './stack/bloat';
import { horse, HS_POSES } from './stack/horse';
import { BOSS_ART, bossModel, type BossPose } from './stack/boss';
import { dog, DG_POSES } from './stack/dog';
import { crow, CR_POSES } from './stack/crow';
import { cart, CT_POSES } from './stack/cart';
import { bell, BE_POSES } from './stack/bell';
import { eelHead, EEL_POSES } from './stack/eel';
import { wormHead, WM_POSES } from './stack/worm';
import { tree, TR_POSES } from './stack/tree';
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

const HURT: [number, number] = [0xc84a38, 0.16];

type Poses = [string, number][];
const frames = (list: Poses, pose: string) => list.find((p) => p[0] === pose)?.[1] ?? 1;
const wrap = (f: number, n: number) => ((Math.trunc(f) % n) + n) % n;

interface Layer { b: Baked; dx: number; dy: number; tip?: [number, number]; armed?: boolean }
const sprites = new Map<string, Sprite>();
const MAX_SPRITES = 3000;
export function clearFigures(): void {
  sprites.clear();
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
 * 盾の向きや振りかぶった刃はそのまま当たりの予告。混雑しても、向きを省けると明示した時だけ代用する。
 */
function figure(base: string, step: number, make: (a: number) => Layer[], fallback?: 'adjacent' | (() => Sprite | undefined)): Sprite {
  const key = `${base}|${step}`;
  const hit = sprites.get(key);
  if (usable(hit)) { sprites.delete(key); sprites.set(key, hit); return hit; }
  if (budget <= 0 && fallback) {
    if (fallback === 'adjacent') {
      for (const s of [step - 1, step + 1]) {
        const near = sprites.get(`${base}|${(s + FIG_STEPS) % FIG_STEPS}`);
        if (usable(near)) return near;
      }
    } else {
      const still = fallback();
      if (still) return still;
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
  const tip = layers[0].tip ? { tip: layers[0].tip, armed: layers[0].armed } : {};
  if (layers.length === 1) return { tile: layers[0].b.tile, ax: layers[0].b.ax, ay: layers[0].b.ay, ...tip };
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const { b, dx, dy } of layers) {
    x0 = Math.min(x0, dx - b.ax); y0 = Math.min(y0, dy - b.ay);
    x1 = Math.max(x1, dx - b.ax + b.tile.width); y1 = Math.max(y1, dy - b.ay + b.tile.height);
  }
  const tile = figures.allocate(Math.ceil(x1 - x0), Math.ceil(y1 - y0));
  tile.compose(layers.map(({ b, dx, dy }) => ({ tile: b.tile, x: Math.round(dx - b.ax - x0), y: Math.round(dy - b.ay - y0) })));
  const b = layers[0].b;
  return { tile, ax: -x0, ay: -y0, body: { tile: b.tile, ax: b.ax, ay: b.ay }, ...tip };
}

/** 主人公。軌跡は付けない（技と振りの絵が受け持つ）。 */
export function warriorFigure(o: OriginId, step: number, pose: Pose, f: number, gear: Gear, reflection = false): Sprite {
  const n = POSE_N[pose], fr = ((f % n) + n) % n, name = heroKey(o,pose,fr,gear);
  // 水面に映る時も同じ骨格を引き、色を付ける最後の段階だけを変える。
  return figure(reflection ? name + ':water' : name, step, a => warriors.draw(name, () => warrior(o, pose, fr, gear),
    m => [{ b: bake(name, m, a, reflection ? [0x75d1df,0.73,true] : undefined), dx: 0, dy: 0 }]));
}

/** 立体ひとつ（と、松明の炎）のレイヤー。 */
function layers(name: string, m: Model, a: number, opt: { tint?: [number, number] | [number, number, boolean]; flame?: V3 | null; phase?: number } = {}): Layer[] {
  const t = tipOf(m), out: Layer[] = [{ b: bake(name, m, a, opt.tint), dx: 0, dy: 0, ...(t ? { tip: project(t.p, a), armed: t.armed } : {}) }];
  if (opt.flame) { const [px, py] = project(opt.flame, a); out.push({ b: flameSprite(opt.phase ?? 0), dx: Math.round(px), dy: Math.round(py) }); }
  return out;
}



// ---------------------------------------------------------------------------------------------
// 住民
// ---------------------------------------------------------------------------------------------

const lookKey = (l: Look) => `${l.sex}${l.age}${l.job}${l.hair}.${l.skin}.${l.cloth}${l.grey ? 'g' : ''}${l.armor ?? ''}`;
const toLook = (l: ResidentLook, extra: Partial<Look> = {}): Look => ({ sex: l.sex, age: l.age, job: l.job, hair: l.hair, skin: l.skin, cloth: l.cloth, ...(l.grey ? { grey: true } : {}), ...extra });

// 声の主が石壁にいる時は戸ごと描く。立っている人だけが近づいてきた主人公を向く。
export function survivorFigure(id: string, heading: number, cam: number, time: number): Sprite {
  const person = SURVIVORS[id], frame = gesture(person, time);
  const step = viewStep(worldStep(heading), cam);
  const name = `person:${id}:${frame}`;
  return figure(name, step, a => layers(name, person.draw(Math.max(0, frame), +(frame < 0)), a),
    budget <= 0 ? () => {
      const still = sprites.get(`person:${id}:0|${step}`);
      return usable(still) ? still : undefined;
    } : undefined);
}

/** 騎士でない主人公（住民の姿のまま、右手の物と左手の丸盾か松明。鍛冶場の鎧は服の上に）。flick は騎士と同じ。 */
export function heroFigure(look: ResidentLook, off: Off, weapon: HeroWeapon, step: number, pose: KnPose, frame: number, armorTier = 0, flick?: number): Sprite {
  const l = toLook(look, armorTier > 0 ? { armor: Math.min(2, armorTier) } : {});
  const f = wrap(frame, frames(HERO_POSES, pose)), phase = off === 'torch' ? wrap(flick ?? frame, 4) : 0;
  const name = `hero:${lookKey(l)}:${off}:${weapon}:${pose}:${f}`;
  return figure(`${name}:${phase}`, step, (a) => layers(name, hero(l, off, pose, f, 1, weapon), a, {
    tint: pose === 'hurt' ? HURT : undefined, flame: heroFlame(l, off, pose, f, weapon), phase,
  }));
}

/** 主人公が呼んだ守り人の影。槍と盾の番人の姿を月の色へ寄せ、敵とも生きた味方とも見分けられるようにする。 */
export function shadeFigureOf(look: ResidentLook, step: number, pose: KnPose, frame: number): Sprite {
  const l = toLook(look, { armor: 2 }), f = wrap(frame, frames(HERO_POSES, pose)), name = `hero:shade:${lookKey(l)}:shield:spear:${pose}:${f}`;
  return figure(name, step, (a) => layers(name, hero(l, 'shield', pose, f, 1, 'spear'), a, { tint: [0x9cc4fa, 0.6, true] }));
}

// ---------------------------------------------------------------------------------------------
// アンデッド
// ---------------------------------------------------------------------------------------------

const UNDEAD_POSES: Poses = [['walk', 4], ['attack', 3], ['guard', 1], ['stagger', 2], ['down', 1], ['emerge', 6]];
/** 屍者：大人の男の体に、屍者の色・起き上がった者の傷み（ドット絵の ZOMBIE_G）。 */
const ZOMBIE: Look = { sex: 'm', age: 'adult', job: 'none', hair: 0, skin: 0, cloth: 0, zombie: true, risen: true };

/** 屍者は掴みかかる構えを、吊られ屍は縄を振る・縄の輪を掛ける構えを別に持つ。 */
const ZOMBIE_POSES: Poses = [...UNDEAD_POSES, ['grab', 4]], HANGED_POSES: Poses = [...UNDEAD_POSES, ['whip', 4], ['choke', 4]];
interface UndeadDef { poses: Poses; model: (p: string, f: number, v?: UndeadVariant) => Model }
export const UNDEAD: Readonly<Record<UndeadKind, UndeadDef>> = {
  zombie: { poses: ZOMBIE_POSES, model: (p, f, v) => resident({ ...ZOMBIE, variant: v }, p as never, f) },
  skeleton: { poses: SK_POSES, model: (p, f) => skeleton(p as never, f) },
  archer: { poses: ARCHER_POSES, model: (p, f) => archer(p as never, f) },
  wraith: { poses: WR_POSES, model: (p, f) => wraith(p as never, f) },
  hammerer: { poses: [['walk',4],['attack',3],['thrust',3],['sweep',3],['forge',6],['guard',1],['stagger',1],['down',1]],
    model:(p,f)=>deadKnight((p==='sweep'?'attack3':p) as never,f,1,true) },
  deadknight: { poses: [['knock', 6], ['walk', 4], ['attack', 6], ['thrust', 6], ['sweep', 7], ['guard', 5], ['stagger', 1], ['down', 1]], model: (p, f) => deadKnight((p === 'sweep' ? 'attack3' : p) as never, f) },
  bloated: { poses: BL_POSES, model: (p, f) => bloated(p as never, f) },
  banner: { poses: BANNER_POSES, model: (p, f) => bannerSkel(p as never, f) },
  hanged: { poses: HANGED_POSES, model: (p, f) => resident({ ...ZOMBIE, hanged: true }, p as never, f) },
  horse: { poses: HS_POSES, model: (p, f) => horse(p as never, f) },
  dog: { poses: DG_POSES, model: (p, f) => dog(p as never, f) },
  crow: { poses: CR_POSES, model: (p, f) => crow(p as never, f) },
  cart: { poses: CT_POSES, model: (p, f) => cart(p as never, f) },
  bell: { poses: BE_POSES, model: (p, f) => bell(p as never, f) },
  eel: { poses: EEL_POSES, model: (p, f) => eelHead(p as never, f) },
  worm: { poses: WM_POSES, model: (p, f) => wormHead(p as never, f) },
  tree: { poses: TR_POSES, model: (p, f) => tree(p as never, f) },
  beetle: { poses: BT_POSES, model: (p, f) => beetle(p as never, f) },
  baker: {poses:[...AR_POSES,['rake',6]],model:(p,f)=>armor(p as never,f,1,'baker')},
  miner: {poses:[...AR_POSES,['run',6]],model:(p,f)=>armor(p as never,f,1,'miner')},
  armor: { poses: AR_POSES, model: (p, f) => armor(p as never, f) },
  werewolf: { poses: WW_POSES, model: (p, f) => werewolf(p as never, f) },
};

/** その姿を持つ種類なら、コマ数（なければ 0）。 */
export const undeadFrames = (kind: UndeadKind, pose: string): number => UNDEAD[kind].poses.find((p) => p[0] === pose)?.[1] ?? 0;
/** アンデッド一体（変わり種は屍者だけ）。 */
export function undeadFigure(kind: UndeadKind, step: number, pose: string, frame: number, variant?: UndeadVariant, walking = false): Sprite {
  const d = UNDEAD[kind], v = kind === 'zombie' ? variant : undefined, f = wrap(frame, frames(d.poses, pose));
  const name = `ud:${kind}:${v ?? ''}:${pose}:${f}`;
  return figure(name, step, (a) => layers(name, d.model(pose, f, v), a), walking && pose === 'walk' ? 'adjacent' : undefined);
}

// ---- 土の下から這い出す ----

/** 主の専用の姿（stack/boss）。軌跡は付けない（打つ絵は render/strikes.ts が受け持つ）。 */
export function bossFigure(id: string, step: number, pose: string, frame: number): Sprite {
  const a = BOSS_ART[id], p = (pose in a.n ? pose : 'attack' in a.n ? 'attack' : 'sweep') as BossPose, f = wrap(frame, a.n[p] ?? 1), name = foeKey(id,p,f);
  return figure(name, step, ang => bosses.draw(name, () => bossModel(a, p, f), m => layers(name, m, ang)));
}
export const bossFrames = (id: string, pose: string): number => { const n = BOSS_ART[id].n as Record<string, number>; return n[pose] ?? n.attack ?? n.sweep ?? 1; };


/** 地面に散らばる骨（起き上がって討たれた者・弔われなかった者）。 */
export function bonesFigure(step: number): Sprite {
  return figure('bones', step, (a) => layers('bones', bones(), a));
}

// ---------------------------------------------------------------------------------------------
// 動物
// ---------------------------------------------------------------------------------------------
