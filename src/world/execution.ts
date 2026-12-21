// 処刑場の丘の配置（設計書 §60）：場所の真ん中の丘を、見物人を入れない杭の柵と堀が囲み、
// 入れるのは、罪人を引き入れた正面の門と、裏手の崩れた柵の切れ目だけ。
// 形は場所ごとにここで決め（Site.enclosure）、世界の生成（world.ts）・番人の持ち場（expedition.ts）・群れの湧く所（undead.ts）が読む。
import type { Rng } from '../core/rng';

export interface Enclosure {
  /** 柵の輪の半径（場所の真ん中から）。 */
  r: number;
  /** 正面の門の向き（ラジアン。場所の真ん中から見て）。 */
  gate: number;
  /** 裏手の崩れた切れ目の向き。 */
  breach: number;
}

/**
 * モデル（art/execution.ts）の大きさと種類。置く側（world.ts）も読むので、描画の側を import せずに済むよう、ここに置く。
 * 柵の一切れは、x が輪に沿う向き、y が輪の外へ向かう向き。杭は y = STAKE_Y の列に立ち、その外に堀が通る。
 */
export const SEG_W = 16, SEG_D = 14, STAKE_Y = 4;
/** モデルの一マスのワールドの大きさ（game/constants.ts の PROP_SCALE の execution）。 */
export const EX_SCALE = 2.5;
/** 柵の一切れの種類：杭の柵・首を晒した杭のある柵・門・崩れた切れ目。 */
export const EX_FENCE = 0, EX_HEADS = 1, EX_GATE = 2, EX_BREACH = 3;
/**
 * 中に置く物：首切り台・晒し台・吊り籠・首を晒した杭（一本）・刑場の杭（首は弔える骨として別に載せる。下ろすと杭だけ残る）。
 */
export const EX_BLOCK = 4, EX_PILLORY = 5, EX_GIBBET = 6, EX_STAKE = 7, EX_POLE = 8;
/** 首が載ったままの刑場の杭（置く物ではなく、描く側が首の残る杭をこの姿で描く）。 */
export const EX_POLE_HEAD = 9;
export const EXECUTION_VARIANTS = 10;
/** 刑場の杭の、首を載せる高さ（ワールドの高さ。モデルの杭の先 × EX_SCALE）。 */
export const POLE_HEAD_Z = 12 * 2.5;

/** 柵の輪の半径。丘の頂の平らな所の縁に近い。 */
export const ENCLOSURE_R = 130;
/** 柵の外の堀の外の縁まで（柵から）。門と切れ目の外の点はこれより外に置く。 */
export const DITCH_OUT = 22;
/**
 * 丘：頂の平らな所の半径・裾の半径・高さ（見た目だけ。歩く・当たるは平らなまま。world/cliffs.ts の lift）。
 * 柵と堀は頂の平らな所に収める：一切れのモデルは一枚の画像なので、坂にかかると外の縁が地面から浮いて黒い隙間が見えた。
 */
export const MOUND_TOP = 165, MOUND_FOOT = 285, MOUND_H = 48;
/** 絞首台のまわりの刑場（真ん中から）。主の縄張りの手前の番人と、打ち捨てられた骨はここに。 */
export const PLAZA_R = 80;
/**
 * 刑場の杭の向き（門の向きから。首切り台のまわりを囲み、吊り籠と刑場の番人の持ち場を避ける）。三本は必ず、四本目はときどき立つ。
 */
export const POLE_ANGLES = [1.05, -1.1, 2.9, -1.75];

/**
 * 形を決める。門は、言い伝えの町（罪人を引いてきた町）の方へ開く。
 * 切れ目は門の裏手に寄る：見張りの目が門に向き、裏の杭は手入れされずに朽ちて倒れた（§15 の原因から結果）。
 */
export function makeEnclosure(rng: Rng, x: number, y: number, town: { x: number; y: number }): Enclosure {
  const gate = Math.atan2(town.y - y, town.x - x);
  const breach = gate + Math.PI + rng.range(-0.7, 0.7);
  return { r: ENCLOSURE_R, gate, breach };
}

/** 向き a の、真ん中から d の所。 */
export function onRing(s: { x: number; y: number }, a: number, d: number): { x: number; y: number } {
  return { x: s.x + Math.cos(a) * d, y: s.y + Math.sin(a) * d };
}

/** 門の外（堀の外）・門の内の点。道はここを通す。 */
export function gateOut(s: { x: number; y: number; enclosure?: Enclosure }): { x: number; y: number } {
  const e = s.enclosure!;
  return onRing(s, e.gate, e.r + DITCH_OUT + 14);
}
export function gateIn(s: { x: number; y: number; enclosure?: Enclosure }): { x: number; y: number } {
  const e = s.enclosure!;
  return onRing(s, e.gate, e.r - 24);
}

/** 柵の輪の内か（真ん中からの遠さで見る）。 */
export function inEnclosure(s: { x: number; y: number; enclosure?: Enclosure }, x: number, y: number): boolean {
  const e = s.enclosure;
  return !!e && Math.hypot(x - s.x, y - s.y) < e.r;
}

/** 二つの向きの差（-π..π）。 */
export function angleGap(a: number, b: number): number {
  let d = (a - b) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/**
 * 番人が持ち場から追う遠さ（持ち場から）。持ち場の番人は、この内に入った者だけを追い、追い終えたら持ち場へ戻る。
 * 場所の真ん中から追う遠さで決めると、門の番人が丘を回って裏手の切れ目まで追ってきて、切れ目が番人を避ける道にならなかった。
 */
export const POST_R = 140;
/** 首切り役人の丘の門の外の番人が追う広さ：持ち場（門の外、柵から DITCH_OUT + 34）から、柵の手前まで。 */
export const HEADSMAN_POST_R = DITCH_OUT + 26;

/**
 * 番人の持ち場（設計書 §60 の段階）：門の外に並ぶ者、門を入った所、真ん中の手前（主の縄張りの手前）。
 * 正面は番人が並び、裏手の切れ目には置かない（避けて入れる道にする）。
 * 番人の数は日に日に増えるので、少ない日にも門の外・門の内・刑場に一人ずつ立つ順に並べる。
 */
export function guardPosts(s: { x: number; y: number; enclosure?: Enclosure }, outsideOnly = false): { x: number; y: number }[] {
  const e = s.enclosure!;
  const g = e.gate;
  const out = [onRing(s, g - 0.12, e.r + DITCH_OUT + 34), onRing(s, g + 0.12, e.r + DITCH_OUT + 34), onRing(s, g, e.r + DITCH_OUT + 90)];
  // 首切り役人の丘では柵の内に番人を置かない（役人が刑場の番を兼ね、門を抜けた先は一騎打ち。設計書 §51）。
  if (outsideOnly) return out;
  return [out[0], onRing(s, g, e.r - 40), onRing(s, g - 0.7, PLAZA_R), out[1], onRing(s, g + 0.7, PLAZA_R), out[2]];
}

/** NPC の騎士が番人を減らしに行く所：門の外の番人の持ち場の外（番人は門に並ぶので、ほかの向きで待っても出会わない）。 */
export function patrolSpot(s: { x: number; y: number; enclosure?: Enclosure }): { x: number; y: number } {
  const e = s.enclosure!;
  return onRing(s, e.gate, e.r + DITCH_OUT + 70);
}
