// 人の姿（主人公・騎士・住民）を、体によらない一つの名前で頼む（設計書 §54）。
// 描く側は姿を一度だけ決め、どの体でもこの名前で頼む。体ごとの表は、すべての姿を持たないと型で通らない。
// その体にまだない姿は、表の中で今の代わりの姿を明示して埋め、「抜け」と書いておく。
import { knightFigure, knightWorkFigure, heroFigure, heroWorkFigure, residentFigure, knightHeavyTrail, heroHeavyTrail, type Wound } from './figures';
import type { KnPose, Off, KnGear, KnWork } from './stack/knight';
import type { ResPose, Hold } from './stack/resident';
import type { HeroWeapon } from './stack/hero';
import type { Sprite, ResidentLook } from './kinds';

/**
 * 人の姿。地面：立つ・歩く・連撃の三段・受ける・跳び退く・のけぞる・仰向けに倒れる（亡骸・眠り）・倒れ伏してもがく・働く（手の物は hold）。
 * 高い所（§36）：梯子を登る・石段や通路を歩く（手の物なし）・弓（構える・射る・のけぞる・持って歩く）・石（抱える・落とす・のけぞる・抱えて歩く）。
 */
export const PERSON_POSES = [
  'idle', 'walk', 'attack', 'attack2', 'attack3', 'block', 'dodge', 'hurt', 'down', 'fallen', 'work',
  'climb', 'stairs', 'bowIdle', 'aim', 'bowHurt', 'bowWalk', 'stoneIdle', 'heave', 'stoneHurt', 'stoneWalk',
] as const;
export type PersonPose = (typeof PERSON_POSES)[number];

/**
 * 体：騎士（聖堂の剣と鎧）・武器を手に戦う人（騎士でない主人公・武器を持つ住民。左手に丸盾か松明）・務めの道具を持つ住民。
 * mark は深手（前かがみ）と包帯（§40）、armor は鍛冶場の鎧の段。
 */
export type Body =
  | { kind: 'knight'; off: Off; gear: KnGear }
  | { kind: 'armed'; look: ResidentLook; off: Off; weapon: HeroWeapon; armor: number; sick: boolean; mark: Wound }
  | { kind: 'plain'; look: ResidentLook; sick: boolean; mark: Wound; armor: number };
type Of<K extends Body['kind']> = Extract<Body, { kind: K }>;

/**
 * 姿ごとに変わる物。hold は働く・素手の住民の手の物、aim は槍・弓の高さ（§38）、flick は松明の炎の揺らぎ、
 * sag は騎士の深手の沈み（§40。立つ・歩く時だけ効く）。
 */
export interface PoseArgs { frame: number; step: number; hold?: Hold; aim?: -1 | 1; flick?: number; sag?: boolean }

type Table<K extends Body['kind']> = Record<PersonPose, (b: Of<K>, a: PoseArgs) => Sprite>;

const kn = (p: KnPose) => (b: Of<'knight'>, a: PoseArgs): Sprite => knightFigure(b.off, a.step, p, a.frame, b.gear, a.sag ?? false, a.flick);
// 抜け：騎士の体には弓・石・刃物で働く姿がなく、祈る姿で代える。
const knWork = (h: Hold | undefined): KnWork => h == null || h === 'bow' || h === 'stone' || h === 'knife' ? 'pray' : h;
const KNIGHT: Table<'knight'> = {
  idle: kn('idle'), walk: kn('walk'), attack: kn('attack'), attack2: kn('attack2'), attack3: kn('attack3'),
  block: kn('block'), dodge: kn('dodge'), hurt: kn('hurt'), down: kn('down'),
  fallen: kn('down'), // 抜け：騎士にはもがく姿がなく、仰向けに倒れた姿で代える
  work: (b, a) => knightWorkFigure(knWork(a.hold), a.step, a.frame, b.gear), // 住民の働く姿を騎士の体に写す
  climb: kn('climb'),
  stairs: kn('walk'), // 抜け：段を上る素手の姿がなく、剣と盾で歩く姿で代える
  bowIdle: kn('bowIdle'), aim: kn('aim'), bowHurt: kn('bowHurt'),
  bowWalk: kn('walk'), // 抜け：弓を持って歩く姿がなく、剣と盾で歩く姿で代える
  stoneIdle: kn('stoneIdle'), heave: kn('heave'), stoneHurt: kn('stoneHurt'),
  stoneWalk: kn('walk'), // 抜け：石を抱えて歩く姿がなく、剣と盾で歩く姿で代える
};

const hf = (p: KnPose) => (b: Of<'armed'>, a: PoseArgs): Sprite => heroFigure(b.look, b.off, b.weapon, a.step, p, a.frame, b.armor, b.sick, a.aim, b.mark, a.flick);
// 高い所では、武器と盾を置き、住民の体のまま弓・石を持つ（鍛冶場の鎧はそのまま）。
const up = (p: ResPose, hold?: Hold) => (b: Of<'armed'>, a: PoseArgs): Sprite => residentFigure(b.look, a.step, p, a.frame, b.sick, hold, undefined, b.mark, b.armor);
const ARMED: Table<'armed'> = {
  idle: hf('idle'), walk: hf('walk'), attack: hf('attack'), attack2: hf('attack2'), attack3: hf('attack3'),
  block: hf('block'), dodge: hf('dodge'), hurt: hf('hurt'), down: hf('down'),
  fallen: up('fallen'), // 住民と同じもがく姿（§45）。鍛冶場の鎧と包帯はそのまま
  work: (b, a) => heroWorkFigure(b.look, a.hold, a.step, a.frame, b.armor, b.sick, b.mark),
  climb: up('climb'), stairs: up('walk'),
  bowIdle: up('idle', 'bow'), aim: up('attack', 'bow'), bowHurt: up('hurt', 'bow'), bowWalk: up('walk', 'bow'),
  stoneIdle: up('idle', 'stone'), heave: up('attack', 'stone'), stoneHurt: up('hurt', 'stone'), stoneWalk: up('walk', 'stone'),
};

// 手の物は、名前で決まる姿（弓・石）はその物、ほかは頼んだ物（a.hold）。
const rf = (p: ResPose, hold?: Hold | null) => (b: Of<'plain'>, a: PoseArgs): Sprite => residentFigure(b.look, a.step, p, a.frame, b.sick, hold === null ? undefined : hold ?? a.hold, a.aim, b.mark, b.armor);
const PLAIN: Table<'plain'> = {
  idle: rf('idle'), walk: rf('walk'), attack: rf('attack'),
  attack2: rf('attack'), attack3: rf('attack'), // 抜け：務めの道具の振りは一段だけ
  block: rf('idle'), dodge: rf('idle'), // 抜け：素手の住民は構えず、跳び退かない（跳び退くのは武器を持つ時だけ）
  hurt: rf('hurt'), down: rf('down'), fallen: rf('fallen'), work: rf('work'),
  climb: rf('climb', null), stairs: rf('walk', null),
  bowIdle: rf('idle', 'bow'), aim: rf('attack', 'bow'), bowHurt: rf('hurt', 'bow'), bowWalk: rf('walk', 'bow'),
  stoneIdle: rf('idle', 'stone'), heave: rf('attack', 'stone'), stoneHurt: rf('hurt', 'stone'), stoneWalk: rf('walk', 'stone'),
};

/** 人を、体と姿で描く。 */
export function personFigure(b: Body, pose: PersonPose, a: PoseArgs): Sprite {
  switch (b.kind) {
    case 'knight': return KNIGHT[pose](b, a);
    case 'armed': return ARMED[pose](b, a);
    case 'plain': return PLAIN[pose](b, a);
  }
}

/** 攻撃の姿のフレームの数（武器を持つ人の住民の体は、突き切った姿から立ち姿へ引き戻す 4 つ目を持つ。§38）。 */
export function attackFrames(b: Body): number {
  return b.kind === 'knight' ? 3 : 4;
}

/**
 * 見張り台・石壁の上の主人公の姿（§36）：梯子を登る・石段を歩く・弓や石を射る・のけぞる・上を歩く・構えて立つ。
 * のけぞりは歩くより先（地面と同じ）、射る最中より後（射る手は止めない）。
 */
export function heroAloftPose(s: { ladder: boolean; climbing: boolean; shooting: boolean; hurt: boolean; walking: boolean; stone: boolean }): PersonPose {
  if (s.ladder) return 'climb';
  if (s.climbing) return 'stairs';
  if (s.shooting) return s.stone ? 'heave' : 'aim';
  if (s.hurt) return s.stone ? 'stoneHurt' : 'bowHurt';
  if (s.walking) return s.stone ? 'stoneWalk' : 'bowWalk';
  return s.stone ? 'stoneIdle' : 'bowIdle';
}

/** 剣の三段目の薙ぎの残像（§44。軌跡だけの絵）。三段目を振る体でなければ null。 */
export function heavyTrail(b: Body, step: number): Sprite | null {
  if (b.kind === 'knight') return knightHeavyTrail(step, 'attack3', b.gear);
  if (b.kind === 'armed') return heroHeavyTrail(b.look, b.off, b.weapon, step, 'attack3', b.armor);
  return null;
}
