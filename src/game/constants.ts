// 世界と時間の定数。設計書 §3・§4 に対応。

/** 世界の広さ（設計書 §3）。 */
export const WORLD_W = 12288;
export const WORLD_H = 6144;
/** 経路探索のグリッドの大きさ。 */
export const CELL = 8;
export const GRID_W = WORLD_W / CELL;
export const GRID_H = WORLD_H / CELL;
/** 世界の面積の、基準の広さ（6144×3072。数の目安はこの広さで合わせてきた）に対する倍率。集落・場所・物の数を、広さに合わせて増やす（設計書 §3）。 */
export const AREA_K = (WORLD_W * WORLD_H) / (6144 * 3072);

/** 柵の輪。 */
/**
 * 建物（壁を含む）を描く倍率。人物のドット絵 1 ピクセル = 1 単位に対し、
 * ボクセル 1 個をこの大きさで描く。足場（当たり判定）も同じ倍率。
 */
export const BUILDING_SCALE = 2.5;
/** 木・岩などの物を描く倍率。 */
export const PROP_SCALE: Record<string, number> = { tree: 1.35, stump: 1.35, rock: 1.3, bush: 1.2, gravestone: 1.3, ruin: 2.5, altar: 2.5, herb: 1.2, landmark: 2.5, townmark: 2.5, landing: 2.5, wreck: 1.3, execution: 2.5 /* world/execution.ts の EX_SCALE */ };

/** 崖の岩肌の帯の、等高線を横切る幅の半分（src/world/cliffs.ts）。 */
export const CLIFF_HALF_W = 9;

/** 集落の土地の広さ（柵の輪が最も広がった時の半径）。世界の置き方はこれで決める。 */
export const RING_R = 330;
/** 柵の輪の段ごとの半径。小さく始まり、手狭になると外へ広げる（設計書 §6）。 */
export const RING_RADII = [200, 265, 330];
/** 柵を建てる大工が、柵から輪の内へ入って立つ遠さ。 */
export const FENCE_WORK = 16;
/** 囲い足した区画が、集落の土地（RING_R）の縁を越えてよい幅（設計書 §55）。 */
export const ANNEX_OVER = 30;
/** 最も広い輪の区画の数。 */
export const RING_SEGMENTS = 32;
/** 畑と墓地は、柵の外のこの広さまで（集落の田畑。ここまでは夜に荒らされない）。 */
export const FIELD_R = RING_R + 80;

/** 季節ごとの昼と夜の長さ（秒）。春・夏・秋・冬。 */
export const DAY_LEN = [360, 420, 360, 240];
export const NIGHT_LEN = [240, 180, 240, 360];
export const SEASON_NAMES = ['春', '夏', '秋', '冬'];
/** 一つの季節は 5 日。一年は春夏秋冬の四季で 20 日（設計書 §33 の 3・12）。 */
export const DAYS_PER_SEASON = 5;
/** 世界の性格「長い冬」の冬の日数（§33 の 35）。 */
export const LONG_WINTER_DAYS = 8;
/** 老いが来る年齢の幅（その人ごとに乱数で決める）。老いが来た季節が最期の季節になる（§33 の 15・18）。 */
export const OLD_AGE_MIN = 38;
export const OLD_AGE_MAX = 42;

/** ミニマップの踏破のマス（32 単位ごと）。 */
export const EXPLORE_CELL = 32;
export const EXPLORE_W = WORLD_W / EXPLORE_CELL;
export const EXPLORE_H = WORLD_H / EXPLORE_CELL;

/** LOD（設計書 §14）：この距離より近い集落を住民一人ずつ動かし、遠ざかったら数字に畳む。 */
export const DETAIL_NEAR = 900;
export const DETAIL_FAR = 1100;
/** 集落の数の上限。 */
export const MAX_SETTLEMENTS = Math.round(8 * AREA_K);
/** 夜の襲撃で、集落を襲いに来る墓所・廃村の遠さ。 */
export const RAID_RANGE = 1000;

/** セーブデータの localStorage キー（中身のバージョンは game.ts の SAVE_VERSION で見る）。 */
export const SAVE_KEY = 'lychgate-save';
/** 最後の即時保存より新しい定期保存があれば、その IndexedDB の番号。 */
export const AUTOSAVE_KEY = 'lychgate-autosave';
export const RECORDS_KEY = 'lychgate-records';

/** 住民の inside に入れる特別な値：獣の姿で外にいる人狼（人の体はどこにもいない。設計書 §28）。建物 ID は正の数なので重ならない。 */
export const PROWLING = -9;

/**
 * 聖堂のモデル（56×40 ボクセル）に掛ける灯の位置（モデルの x・y。§32）。塔の扉の両脇、それから身廊の控え壁。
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
/** 聖都の大きさ（市壁の線の半径のおおよそ。線は揺れて、いちばん外でこの 1.085 倍。world/holycity.ts）。集落の柵の輪に当たる広さ。 */
export const HOLY_R = 500;
/** 聖都の市壁のいちばん外。 */
export const HOLY_WALL = Math.ceil(HOLY_R * 1.085);
/** 聖都のまわりの人の土地（畑と村）の、市壁からの幅。穢れた場所・古戦場を置かず、死者も出ない（聖都の清めがいちばん広く効く。§53）。 */
export const HOLY_LAND = 700;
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
/** 呪われた傷の鼓動の間（秒。設計書 §28）。音の鼓動と、描画の脈打ちを合わせる。 */
export const HEART_BEAT = 0.55;
/** 聖堂の鐘の傾き（ラジアン）。聖堂のモデルの Math.floor(v / 20) 番目。0 が真っすぐ、1・2 が片側、3・4 が反対側（設計書 §41）。 */
export const CHAPEL_BELL_TILT = [0, 0.16, 0.32, -0.16, -0.32] as const;

/** 夜番（と警鐘で起きた大人）が持ち場を離れて聖堂へ退く体力（見張りは 30 まで踏みとどまる。§36）。 */
export const WATCH_RETREAT = 60;
/**
 * 見張りを置き、柵の輪を立て始める大人の数（主人公も入れる。設計書 §55）。これより少ない村は、夜に見張りと夜番を立てると
 * 働き手が残らず、柵を建てても守れないので、村を囲わずに夜は聖堂に籠もる。
 */
export const GUARD_FROM = 5;
/** 祈りの場の村が木の礼拝堂を建てる大人の数（柵で囲う GUARD_FROM より少ない。§55）。 */
export const CHAPEL_FROM = 4;
/**
 * 主人公がそばで戦っていると、夜の守り手が踏みとどまる（§44）。r はその近さ、hold は主人公が最後に斬ってから効き続ける秒、
 * retreat は夜番・起きた大人の退く体力、watch は見張りの退く体力（ふだんは WATCH_RETREAT と 30）。
 */
export const STAND = { r: 110, hold: 8, retreat: 35, watch: 15 } as const;

/** 地面に立てた松明（作業の間。body.ts の plantedTorch）の炎の高さ。灯り（light.ts）と描く松明（art/stack/knight.ts）で同じにする。 */
export const PLANTED_Z = 11;

/** 人狼が獣の姿のまま討たれた死に方（werewolf.ts。守って倒れた騎士の剣を立てない。residents.ts の die）。 */
export const BEAST_SLAIN = '獣の姿のまま討たれた';

/** 倒れ伏した住民・主人公が、起こされずに血を流し尽くすまでの秒（§45。downed.ts と、もがく姿の motion.ts が使う）。 */
export const DOWN_BLEED = 70, DOWN_HERO_BLEED = 60;
