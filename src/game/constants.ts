// 区画の広さと、モデル・描画・規則が共に使う寸法。

/** 一つの区画（本拠地・土地・探索場所・地下）の広さ。どの区画も同じ広さにして、グリッドと地面の表を使い回す。 */
export const WORLD_W = 4096;
export const WORLD_H = 4096;
/** 経路探索のグリッドの大きさ。 */
export const CELL = 8;
export const GRID_W = WORLD_W / CELL;
export const GRID_H = WORLD_H / CELL;
/** 水の量を決める、面積の倍率（6144×3072 を 1 とする）。 */
export const AREA_K = (WORLD_W * WORLD_H) / (6144 * 3072);

/**
 * 建物（壁を含む）を描く倍率。人物のドット絵 1 ピクセル = 1 単位に対し、
 * ボクセル 1 個をこの大きさで描く。足場（当たり判定）も同じ倍率。
 */
export const BUILDING_SCALE = 2.5;
/** 木・岩などの物を描く倍率。 */
export const PROP_SCALE: Record<string, number> = { tree: 1.35, stump: 1.35, rock: 1.3, bush: 1.2, gravestone: 1.3, ruin: 2.5, altar: 2.5, herb: 1.2, landmark: 2.5, townmark: 2.5, landing: 2.5, wreck: 1.3, execution: 2.5 /* world/execution.ts の EX_SCALE */ };

/** 崖の岩肌の帯の、等高線を横切る幅の半分（src/world/cliffs.ts）。 */
export const CLIFF_HALF_W = 9;

/**
 * 聖堂のモデル（56×40 ボクセル）に掛ける灯の位置（モデルの x・y）。塔の扉の両脇、それから身廊の控え壁。
 * モデル（art/models.ts の聖堂）と夜の灯り（game/light.ts）が同じ並びを使う。
 */
export const CHAPEL_LAMPS: readonly (readonly [number, number])[] = [[42, 28], [50, 28], [31, 32], [17, 32]];
/**
 * 聖堂のモデルで、夜に内から灯る色ガラスの尖頭窓（モデルの左下の x・壁の y・外向き。窓は幅 3）と、その光の色（0 が赤・1 が青）。
 * モデル（art/models.ts の聖堂）と夜の灯り（game/light.ts）が同じ並びを使う。
 */
/**
 * 聖都の町家の形（型ごとの階数・一階の間口・奥行き。モデルのマス）と、上の階ごとの通りへのせり出し。
 * モデル（art/holycity.ts）と、夜に戸口の脇に灯る吊り灯の所（townhouseLamp。light.ts）が同じ形を使う。
 */
export const TOWNHOUSE_FLOORS = [2, 2, 3, 2, 1, 2, 2, 3], TOWNHOUSE_FRONT = [15, 17, 13, 15, 17, 13, 15, 13], TOWNHOUSE_DEPTH = [20, 22, 20, 18, 22, 20, 22, 18];
export const TOWNHOUSE_JET = 2;
/** 町家のモデルの大きさ（一階の間口・奥行き。モデルのマス）。並べる時に使う。傾いた上の階は隣の敷地へはみ出してよい（軒が重なり合う）。 */
export function townhouseSize(v: number): { w: number; d: number } {
  const i = v % TOWNHOUSE_FRONT.length;
  return { w: TOWNHOUSE_FRONT[i] + 2, d: TOWNHOUSE_DEPTH[i] + TOWNHOUSE_JET * (TOWNHOUSE_FLOORS[i] - 1) + 4 };
}
/** 町家の吊り灯（一階の表の壁の、戸口の左の柱の前。せり出した上の階の下）の、モデルの真ん中からのずれと高さ（モデルのマス）。 */
export function townhouseLamp(shape: number): { x: number; y: number; z: number } {
  const fw = TOWNHOUSE_FRONT[shape], dep = TOWNHOUSE_DEPTH[shape], jet = TOWNHOUSE_JET * (TOWNHOUSE_FLOORS[shape] - 1);
  return { x: 1.5 - fw / 2, y: (dep - jet) / 2 + 0.5, z: 5.5 };
}

/**
 * 篝火の炎の根元の高さ（ワールドの単位。型ごと）。0 は村の低い石の台の鉄の鉢、1 は聖都の白い台座の青銅の大鉢
 * （art/models.ts の brazier と art/holycity.ts の holyFireBowl。炎の描画と夜の灯りが同じ高さを使う）。
 */
export const BRAZIER_FIRE_Z = [11, 41] as const;
export const CHAPEL_WINDOWS: readonly (readonly [number, number, 's' | 'n', 0 | 1])[] = [[20, 29, 's', 0], [34, 29, 's', 1], [27, 11, 'n', 1]];
/** 聖都の大聖堂の薔薇窓の真ん中（モデルのマス。正面の壁の外の面。art/holycity.ts の cathedral が描き、夜に light.ts が灯す）。 */
export const CATHEDRAL_ROSE = { x: 37, y: 104, z: 43 } as const;
/**
 * 聖都の聖域を持ち上げる高さ（ワールドの単位。ボクセル BUILDING_SCALE の倍数）。outer は地面から外の台まで、inner は外の台から大聖堂の台まで。
 * 台は world/holycity.ts が置き、縁の擁壁と大階段のモデル（art/holycity.ts）は、この高さまで積む。
 */
export const HOLY_DECK = { outer: 30, inner: 25 } as const;
/** 台へ上る大階段の型ごとの大きさ（モデルのマス。袖壁を含む）。v=0 は地面から外の台へ、v=1 は外の台から大聖堂の台へ。 */
export function grandStairSize(v: number): { w: number; d: number } {
  const T = Math.round((v ? HOLY_DECK.inner : HOLY_DECK.outer) / BUILDING_SCALE);
  return { w: (v ? 36 : 44) + 6, d: T * 2 + 4 };
}
/** 聖都の大聖堂のモデルで、建物の体（基壇と大階段を除いた所）の置き場所（モデルのマス。基壇の張り出しと高さ）。 */
export const CATHEDRAL_BODY = { x: 4, y: 4, z: 7 } as const;
/**
 * 聖都の大聖堂で、夜に内から灯る色ガラスの尖頭窓（建物の体のマス。窓の左下の x・y・下の z、高さ、外向き。幅 2 の窓が壁に沿う）。
 * 側廊・身廊の高窓・袖廊の窓。モデル（art/holycity.ts の cathedral）と夜の灯り（game/light.ts）が同じ並びを使う。
 */
export const CATHEDRAL_LANCETS: readonly (readonly [number, number, number, number, 'w' | 'e' | 's' | 'n'])[] = [
  ...[58, 66, 74, 82].flatMap((y) => [[13, y, 5, 9, 'w'], [53, y, 5, 9, 'e'], [23, y, 26, 12, 'w'], [43, y, 26, 12, 'e']] as const),
  ...[10, 17, 47, 54].flatMap((x) => [[x, 48, 6, 14, 's'], [x, 36, 6, 14, 'n']] as const),
];
/**
 * 灯りの消えない礼拝堂のモデル（目印。モデルのマスで、x は東へ・y は南へ）の灯と窓の位置。モデル（art/landmarks.ts の lampChapel）と
 * 夜の灯り（game/light.ts）が同じ所を使う。lamp は死者の灯塔の灯（x・y・高さ）、lampCap は灯から灯室の天井までの高さ、
 * rose は正面の丸窓の真ん中のマス（x・壁の y・高さ）、walls は身廊の東西の壁の x、sideWindows はそこの尖頭窓（左下の y。幅 3）、
 * windowZ は尖頭窓の下の高さ（高さ 6 で、その上に尖頭）、front は正面の壁の y。
 */
export const LAMP_CHAPEL = {
  size: [40, 36] as const,
  lamp: [32, 15, 33] as const,
  lampCap: 4,
  rose: [13, 26, 13] as const,
  walls: [6, 20] as const,
  buttresses: [9, 15, 21] as const,
  sideWindows: [11, 17, 23] as const,
  windowZ: 4,
  graves: [[27, 24], [31, 25], [35, 23]] as const,
  front: 26,
};
/** 呪われた傷の鼓動の間（秒）。音の鼓動と、描画の脈打ちを合わせる。 */
export const HEART_BEAT = 0.55;
/** 聖堂の鐘の傾き（ラジアン）。聖堂のモデルの Math.floor(v / 20) 番目。0 が真っすぐ、1・2 が片側、3・4 が反対側。 */
export const CHAPEL_BELL_TILT = [0, 0.16, 0.32, -0.16, -0.32] as const;

/** 地面に立てた松明（作業の間。body.ts の plantedTorch）の炎の高さ。灯り（light.ts）と描く松明（art/stack/knight.ts）で同じにする。 */
export const PLANTED_Z = 11;

