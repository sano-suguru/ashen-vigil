import { Quads, Scene } from './scene';
// ポストプロセス。シーンの描画先から直接読み、
// 灯り・光のにじみ・箱庭のぼかし・霧・色調・周辺の暗さを一度にかける。
// 箱庭のぼかしは、カメラを引いた時だけ画面の奥（上）にかける。

export interface PostParams {
  /** 闇の濃さ 0..1。 */
  dk: number;
  time: number;
  /** 箱庭のぼかしの強さ 0..1（引くほど強い。0 ならぼかしたテクスチャを作らない）。 */
  mini: number;
  /** 灯りのない所の明るさ（灯りの地図と同じく半分にした値）。灯りの地図からこれを引いた分を、灯りの光とみなす。 */
  amb: [number, number, number];
  /** 法線で照らす灯り。1 つにつき 5 つの数（画面のピクセルで x・y、高さ、半径、強さ）。最大 MAX_LIGHTS。 */
  lights: number[];
  /** 霧の濃さの倍率。 */
  fog: number;
  /** 霧の色（昼）。夜は青へ寄せる。 */
  fogDay: [number, number, number];
  /** 霧の日に、画面の遠く（上と端）ほど閉ざす白い帳の色と、いちばん濃い所の濃さ（0 ならかけない）。灯りの前のシーンにかける。 */
  veil: [number, number, number];
  veilA: number;
  /** 霧の模様を地面に貼り付けるための変換（fogMap）。 */
  fogMap: FogMap;
  /** 穢れの場所（画面座標 px と半径 px と、場所の番号）。最大 6。番号は霧の縁の模様を場所ごとにずらすのに使う（画面に入る場所が変わっても形が跳ばないように）。 */
  taint: { x: number; y: number; r: number; id: number }[];
  /**
   * 穢れの元の目印の形（renderer の drawMark。法線マップと同じ細かさ）。手前の物に隠れた所は抜いてある。形の上は暗さを底上げし、穢れの霧を薄くする。
   * null なら画面に目印がない。
   */
  markShape: WebGLTexture | null;
  emisOn: boolean;
  /** 雷の閃き 0..1。 */
  flash: number;
  /** 月の光の強さ 0..1（晴れた夜ほど強い）。左上を向いた面だけを薄い青で照らす。 */
  moon: number;
  /** 太陽へ向かう向き（画面の右・手前・上）と、法線で明暗をつける強さ（昼ほど強い。0 ならかけない）。 */
  sun: [number, number, number];
  sunK: number;
  /** 昼の色調の強さ 0..1（昼ほど強く、夜は 0）。寒暖を分け、明暗を締める。 */
  grade: number;
  /** 明るい所を暖色へ寄せる強さ 0..1（冬は 0：雪が黄ばまないように）。 */
  gradeWarm: number;
  /** 色を抜く強さ 0..1（主人公が死んだ瞬間。src/game/deathmoment.ts）。周辺も暗くする。 */
  grey: number;
  /** 地面に落ちる雲の影（clouds.ts）。 */
  cloud: CloudParams;
  /** 水の流れのテクスチャ（renderer の buildFlowMap）。null なら水の模様を動かさない。 */
  flow: WebGLTexture | null;
  /** 人物の縁の光を見る隣のピクセルまでの距離（画面のピクセル）。人物の大きさに合わせてウィンドウの高さで決める（renderer の VIEW_REF_H）。 */
  rim: number;
  /** 闇の中の死者の縁（月の側の淡い光）の強さ 0..1。死者のピクセルだけに、スプライトの色によらず足す。 */
  foeRim: number;
  /** 死者の光る目（焼いたスプライトの光るピクセル）の強さ 0..1。 */
  foeEye: number;
  /** 画面の粒の濃さの倍率 0..1。粒は 1 ピクセルより細かくできないので、ピクセルの数の少ない画面では薄くして、基準の画面と同じざらつきに見せる。 */
  grainK: number;
}

import { Surfaces, Emission } from './layers';
import { program } from './gl';
import { CLOUD_TEX, CLOUD_MIX, CLOUD_SOFT, CLOUD_SHARP, texData, type CloudParams } from './clouds';
import { SQ } from './stack';
import { CHUNK } from './chunk';
import { ZCODE_R } from './groundgl';

const MAX_TAINT = 6;
/** 穢れの元の目印の形の上に残す、穢れの霧の割合。 */
const MARK_FOG_KEEP = 0.35;
/**
 * 穢れの元の目印の明るさの底（灯りの地図と同じく半分にした値。昼の灯りのない所の明るさがおよそ 0.5）。病んだ灰緑に少し寄せる。
 * MARK_PULSE は、そのうち穢れの元の鼓動で揺れる割合。
 */
const MARK_LIT = [0.4, 0.47, 0.34];
const MARK_PULSE = 0.25;
/** 周辺の暗さの網点のマス（画面のピクセル）。地面の点のふだんの大きさに近くする。 */
const VIG_PX = 4;
/** 法線で照らす灯りの数（renderer.ts の MAX_SHADE_LIGHTS と同じ）。 */
const MAX_LIGHTS = 16;

// uv は画面の上を 0 とする向き（canvas の画像を上下を返さずに渡すので、画像の 1 行目が上）。途中のテクスチャもこの向きで持ち、
// 画面へ描く最後の一回だけ上下を返して置く（yOut = -1）。
const VS = `layout(location=0) in vec2 p; out vec2 uv; uniform float yOut; void main(){ uv = p*0.5+0.5; gl_Position = vec4(p.x, p.y * yOut, 0., 1.); }`;

/**
 * 霧の日の帳：画面の真ん中から遠く（上と端）へ向かって濃くなる白い膜。灯りの前のシーンにかけるので、焚き火のまわりでは霧が照らされる。
 * 形は二つの円の間の丸いグラデーション（Canvas 2D の createRadialGradient と同じ計算）。長さは画面の高さを 1 とした尺度で測る（mediump で 2 乗があふれないように）。
 * 内の円：中心 (0.5W, 0.58H)・半径 0.12×短い辺、外の円：中心 (0.5W, 0.55H)・半径 0.62×長い辺。濃さは内で 0.05、外で veilA。
 */
const VEIL = `
    uniform vec3 veil; uniform float veilA; uniform vec2 res;
    vec3 veiled(vec3 c, vec2 u){
      if (veilA <= 0.) return c;
      float a = res.x / res.y;
      vec2 p = vec2(u.x * a, u.y);
      vec2 c0 = vec2(0.5 * a, 0.58), cd = vec2(0., -0.03);
      float r0 = 0.12 * min(a, 1.), dr = 0.62 * max(a, 1.) - r0;
      vec2 pd = p - c0;
      float A = dot(cd, cd) - dr * dr, B = dot(pd, cd) + r0 * dr, C = dot(pd, pd) - r0 * r0;
      float t = (B - sqrt(max(B * B - A * C, 0.))) / A;
      return mix(c, veil, mix(0.05, veilA, clamp(t, 0., 1.)));
    }`;

/**
 * 雲の影の中の、日と空の光の残り（暗く、少し青く）。cs は影の濃さ。
 * cloud は雲の模様の値から影の濃さへ：変わり目を狭める（ポストプロセスで縁だけを網点にするため。縮めたテクスチャも同じ形にして、ぼかしとにじみの影をそろえる）。
 */
const SHADE = `
    vec3 shade(float cs){ return vec3(1.) - cs * vec3(1., 0.9, 0.74); }
    float cloud(float r){ return clamp((r - 0.5) * ${CLOUD_SHARP.toFixed(3)} + 0.5, 0., 1.); }`;

/**
 * なめらかなノイズ（霧の模様と穢れの霧の縁）と、粒の乱数。
 * スマホの GPU には mediump を 16 ビットの浮動小数で計算するものがあり、そこでは大きな値に精度がなく（512 を超えると 0.5 刻み）、
 * 65504 を超えるとあふれる。大きな値を入れると模様がブロック状に崩れたり消えたりする。そのため：
 * - グリッドの値 h は NOISE_P マスごとに繰り返す（グリッドの位置を巻き戻してから引く）。中の計算はどこも 32 を超えない。
 * - fbm は、小さな位置 s（霧の模様では画面の真ん中から地面の上のずれ。引くほど大きくなるが数マスに収まる）と、オクターブごとのずれを受け取る。カメラや流れで大きくなるずれは、
 *   JS の倍精度でオクターブの倍率を掛けてから周期に巻き戻して渡す（octaves）。オクターブの倍率は 2.03 のまま（2 にするとグリッドが揃って筋が出る）。
 * - 巻き戻したずれ（0..NOISE_P）も 16 ビットでは 1/64 マス刻みになり、カメラを動かすと霧が数ピクセルずつ跳ねる。
 *   ずれと、それを足した位置だけは highp で持つ（HP。使えない GPU では mediump のまま：霧は崩れはしない）。
 *   水の模様（WATER）は地面のドットの位置（FLOW_WRAP まで）を HP で持つので、highp のない GPU では筋がドットからずれる。
 */
const HIGH = `#ifdef GL_FRAGMENT_PRECISION_HIGH
#define HP highp
#else
#define HP mediump
#endif
`;
export const NOISE_P = 32;
/** fbm のオクターブの倍率（2.03 の累乗。シェーダーの fbm と同じ値）。 */
export const OCT = [1, 2.03, 4.1209, 8.365427];
const NOISE = `
    float h(vec2 i){
      vec2 p = 1. + 1.5 * fract(mod(i, ${NOISE_P}.) * vec2(0.3183099, 0.3678794) + vec2(0.09, 0.813));
      float b = 1. + 1.5 * fract(p.x * p.y * (p.x + p.y));
      float c = 1. + 1.5 * fract(dot(p, vec2(0.7, 1.3)));
      return fract(b * c * (b + c));
    }
    // マスの番号は周期で巻き戻してから h に渡す（h の引数は mediump。16 ビットでは 2048 を超える整数を表せず、隣のマスが同じ乱数になる）。
    float n(HP vec2 p){ HP vec2 i = mod(floor(p), ${NOISE_P}.); vec2 f = fract(p); f = f*f*(3.-2.*f);
      return mix(mix(h(i), h(i+vec2(1.,0.)), f.x), mix(h(i+vec2(0.,1.)), h(i+vec2(1.,1.)), f.x), f.y); }
    float fbm(vec2 s, HP vec4 o01, HP vec4 o23){
      return n(s + o01.xy) * 0.5 + n(s * ${OCT[1]} + o01.zw) * 0.25 + n(s * ${OCT[2]} + o23.xy) * 0.125 + n(s * ${OCT[3]} + o23.zw) * 0.0625;
    }`;

/** fbm のずれ (x, y) を、オクターブごとに倍率を掛けて周期に巻き戻す（倍精度で。シェーダーの o01・o23）。 */
export function octaves(x: number, y: number): [number[], number[]] {
  const w = (v: number) => v - Math.floor(v / NOISE_P) * NOISE_P;
  return [[w(x * OCT[0]), w(y * OCT[0]), w(x * OCT[1]), w(y * OCT[1])], [w(x * OCT[2]), w(y * OCT[2]), w(x * OCT[3]), w(y * OCT[3])]];
}

/** 水の模様の一マスの広さ（ワールド単位）。 */
export const FLOW_SPAN = 13;
/** 水の模様が、流れの速さ 1 で一秒に動く広さ（ワールド単位）。 */
export const FLOW_PX = 26;
/** 水の模様を一つ動かし続ける長さ（秒）。半分ずらした二つの模様を、引き戻す方が見えないよう入れ替えて見せる。 */
const FLOW_T = 3.6;
/** 二つの模様のどちらを見せるかを決めるブロックの大きさ（ドット）。ドットごとに決めると筋が欠けてちらつき、大きいほど入れ替わるブロックが目立つ。NOISE_P 倍が FLOW_WRAP を割り切る長さにする。 */
export const FLOW_SWAP = 26;
/** 波の筋のドットがシーンの色を明るくする割合（筋の縁と芯の二段）。焼いたテクスチャの波立ち（shore.ts の waterColor）と同じくらいに留める。 */
const CREST = 0.16, CREST_HI = 0.26;
/**
 * 湖のさざ波の一つの長さと幅（ドット）。流れのない水では川の筋のように伸びる向きがなく、模様の峰が等高線のような長い曲線になるので、
 * 夜の照り返し（shore.ts の moonSheen）と同じく、短く横に伸びたさざ波の点にする。どちらも NOISE_P 倍が FLOW_WRAP を割り切る長さにする。
 */
export const LAKE_RIPPLE: readonly [number, number] = [6.5, 1.625];
/** 湖のさざ波が風で横へ流れる速さ（ドット毎秒）。 */
const LAKE_DRIFT = 2;
/**
 * 水の模様のカメラの位置を巻き戻す周期（ワールド単位）。地面のチャンクの大きさ（ドットのマスの区切り）と、
 * 模様のノイズの周期（NOISE_P マス）の両方の倍数にして、巻き戻してもドットのマスも模様も変わらないようにする。
 */
export const FLOW_WRAP = lcm(CHUNK, NOISE_P * FLOW_SPAN);
function lcm(a: number, b: number): number {
  const gcd = (x: number, y: number): number => (y ? gcd(y, x % y) : x);
  return (a / gcd(a, b)) * b;
}

/** 霧の模様の一マスの広さ（ワールド単位）。 */
export const FOG_SPAN = 85;

/**
 * 霧の模様を地面に貼り付けるための変換。画面の真ん中からのずれ（0..1 の画面の割合）を、地面の上のずれ（模様のマス）へ移す行列 m と、
 * カメラの位置（模様のマス。大きくてよい：fogOffsets が周期に巻き戻す）。模様は地面の上で縦横同じ細かさなので、画面では縦に潰れ、カメラを回すと一緒に回る。
 */
export interface FogMap {
  m: [number, number, number, number]; x: number; y: number; /** カメラの回転の cos・sin（穢れの霧の縁を地面に貼り付ける）。 */ rot: [number, number]; /** 地面の 1 点が画面で何ピクセルか。 */ zoom: number;
  /** 画面の真ん中の地面の高さ（camera.ts の gz）と、高さ 1 が画面の縦の何割か（高さ L の地面は、平らに投影した所より (L − gz) だけ上に投影される）。 */
  gz: number; lz: number;
}

/**
 * いまのカメラで、霧の模様の変換を作る（camera.ts の toWorld と同じ変換）。zoom と W・H は同じピクセルで測る
 * （描画中の cam.zoom は dpr 倍で、cam.w・cam.h は CSS ピクセルなので、ここでは読まずに画面のピクセルの W・H を受け取る）。
 */
export function fogMap(cam: { x: number; y: number; angle: number; zoom: number; gz?: number }, W: number, H: number): FogMap {
  const c = Math.cos(cam.angle), s = Math.sin(cam.angle);
  const ax = W / cam.zoom / FOG_SPAN, ay = H / (cam.zoom * SQ) / FOG_SPAN;
  return { m: [ax * c, ay * s, -ax * s, ay * c], x: cam.x / FOG_SPAN, y: cam.y / FOG_SPAN, rot: [c, s], zoom: cam.zoom, gz: cam.gz ?? 0, lz: cam.zoom / H };
}

/**
 * 網点を地面の点に張り付けるための変換（flowParams の wM・wCam と同じ）と、地面の 1 点が描くテクスチャで何ピクセルか（dotPx）、
 * 周辺の暗さの網点のマスのピクセル（vigPx）。scale は描くテクスチャのシーンに対する大きさ。
 */
export function dotParams(fm: FogMap, scale: number): { dM: number[]; dCam: number[]; dLift: number[]; dotPx: number; vigPx: number } {
  const [a, b, c, d] = fm.m.map((v) => v * FOG_SPAN);
  // チャンクの大きさで巻き戻す（点のマスはチャンクごとに決まるので、チャンクの倍数ならずれない。値を小さく保ち、highp のない GPU でも整数を表せるように）。
  const w = (v: number) => v - Math.floor(v / CHUNK) * CHUNK;
  return { dM: [a, b, c, d], dCam: [w(fm.x * FOG_SPAN), w(fm.y * FOG_SPAN)], dLift: [fm.gz, fm.lz], dotPx: fm.zoom * scale, vigPx: Math.max(1, Math.round(VIG_PX * scale)) };
}

/**
 * 水の模様を地面のドットに貼り付けて流すための値：画面の真ん中からのずれをワールドのずれへ移す行列（wM）とその逆（wI）、
 * カメラの位置（wCam。ワールド単位を FLOW_WRAP で巻き戻す）、二つの模様のずれの長さ（fT の x・y。速さ 1 の流れで、模様のマスの数）と、
 * 二つ目の模様を見せる割合（z）、湖のさざ波の横のずれ（lakeOff）。
 */
export function flowParams(time: number, fm: FogMap): { wM: number[]; wI: number[]; wCam: number[]; fT: number[]; lakeOff: number } {
  const w = (v: number) => v - Math.floor(v / FLOW_WRAP) * FLOW_WRAP;
  const ph = (time / FLOW_T) % 1, ph2 = (ph + 0.5) % 1, len = (FLOW_T * FLOW_PX) / FLOW_SPAN;
  const [a, b, c, d] = fm.m.map((v) => v * FOG_SPAN), det = a * d - b * c;
  // 湖のさざ波のずれ（さざ波の長さを単位とした数）は、ノイズの周期で巻き戻す（周期の分ずれても模様は同じなので跳ばない）。
  const lake = (time * LAKE_DRIFT) / LAKE_RIPPLE[0], lakeOff = lake - Math.floor(lake / NOISE_P) * NOISE_P;
  return { wM: [a, b, c, d], wI: [d / det, -b / det, -c / det, a / det], wCam: [w(fm.x * FOG_SPAN), w(fm.y * FOG_SPAN)], fT: [ph * len, ph2 * len, Math.abs(2 * ph - 1)], lakeOff };
}

/**
 * 水の模様（final の中）：波の筋を、地面のドット一つを単位とした点で出す。
 * 縮めたテクスチャで求めて引き伸ばすと筋がぼけ、ピクセルごとに求めると一ドットより細い線になり、どちらも水の上だけドット絵から外れる。
 * - 画面のピクセルから、そこに描かれた地面のドットを求め、ドットの真ん中で模様と流れのテクスチャをサンプリングする
 *   （流れのテクスチャをピクセルごとにサンプリングすると、一つのドットの中で流れの向きと水のフラグが変わり、筋の縁が細い曲線になる）。
 * - 筋は、ある・ないの二段（縁と芯）で、なだらかに明るさを変えない。速い流れほど筋のドットが多く、模様はドット一つずつ進む。
 * - 二つの模様の入れ替えは、地面に貼り付いたブロック（FLOW_SWAP）ごとに見せる方を選ぶ（半透明に重ねると筋がぼけ、ドットごとに選ぶと筋が欠けてちらつく）。
 * - 湖（流れの速さがほぼ 0）は、短く横に伸びたさざ波の点を、まばらに出してゆっくり横へ流す（LAKE_RIPPLE）。
 */
const WATER = `
    uniform sampler2D flow; uniform float flowOn; uniform vec4 wM, wI; uniform HP vec2 wCam; uniform vec3 fT; uniform HP float lakeOff;
    // lift は、このピクセルに描いた地面の点の高さの分の画面のずれ（網点と同じ。持ち上げた水面でもドットに揃える）。
    float waterRipple(vec2 d, HP float lift){
      HP vec2 dl = d + vec2(0., lift);
      HP vec2 wp = vec2(dot(wM.xy, dl), dot(wM.zw, dl)) + wCam;
      HP vec2 dt = floor(wp);
      // ドットの真ん中が映る画面の位置で、流れのテクスチャをサンプリングする。
      HP vec2 e = .5 - fract(wp);
      vec2 dc = d + vec2(dot(wI.xy, e), dot(wI.zw, e));
      vec4 fl = texture(flow, dc + 0.5);
      // 水のフラグ（B）はテクスチャを引き伸ばして水際でぼけているので、水の内だけを残す（岸の陸に筋の点を出さない）。
      if (fl.b < 0.85) return 1.;
      vec2 v = (fl.rg - 0.50196) * 2.00787;
      float sp = length(v);
      if (sp < 0.04) {
        // 湖：さざ波のノイズの山の頂だけを点にする。
        float l = n((dt + 0.5) / vec2(${LAKE_RIPPLE[0]}, ${LAKE_RIPPLE[1]}) + vec2(lakeOff, 0.));
        return l < 0.8 ? 1. : 1. + (l > 0.87 ? ${CREST_HI.toFixed(2)} : ${CREST.toFixed(2)});
      }
      bool second = n(dt / ${FLOW_SWAP.toFixed(1)} + vec2(7.1, 3.9)) < fT.z;
      HP vec2 p = (dt + 0.5) / ${FLOW_SPAN.toFixed(1)} - v * (second ? fT.y : fT.x) + (second ? vec2(13.7, 5.3) : vec2(0.));
      // 流れの向きにずらした所と平均して、模様を流れに沿って伸ばす（丸いむらではなく、流れの筋に見えるように）。
      vec2 st = sp > 0.02 ? v / sp * 0.8 : vec2(0.);
      float m = (n(p) + n(p - st)) * 0.5;
      // 筋は模様の峰（m が 0.5 の所）。速い流れほど筋のドットが多い。
      float rip = 1. - abs(2. * m - 1.);
      float th = 0.96 - 0.11 * (0.3 + 0.7 * min(1., sp));
      if (rip < th) return 1.;
      return 1. + (rip > th + (1. - th) * 0.55 ? ${CREST_HI.toFixed(2)} : ${CREST.toFixed(2)});
    }`;

/** 霧の模様（G）と穢れの霧のむら（B）のずれ。カメラの位置（模様のマス）と流れ（time は巻き戻さない）から。 */
export function fogOffsets(time: number, camX: number, camY: number): { oG01: number[]; oG23: number[]; oB01: number[]; oB23: number[] } {
  const fx = camX + time * 0.03, fy = camY + time * 0.008;
  const [oG01, oG23] = octaves(fx, fy), [oB01, oB23] = octaves(fx * 1.7 + time * 0.05, fy * 1.7 + time * 0.05);
  return { oG01, oG23, oB01, oB23 };
}

const FS: Record<string, string> = {
  fade: `precision highp float;
    in vec2 uv; out vec4 color;
    uniform vec2 res;
    uniform vec4 radii;
    void main() {
      float t = clamp((length((uv - .5) * res) - radii.x) / (radii.y - radii.x), 0., 1.);
      vec4 a = vec4(8., 2., 2., 0.), b = vec4(18., 3., 3., radii.z), c = vec4(6., 1., 1., radii.w);
      vec4 v = t < .6 ? mix(a, b, t / .6) : mix(b, c, (t - .6) / .4);
      color = vec4(v.rgb * v.a / 255., v.a);
    }`,
  lamps: `precision highp float;
    in vec2 uv; out vec4 color;
    uniform highp sampler2D lights, sheen;
    uniform float count, gain;
    uniform vec3 amb;
    vec3 byteColor(vec3 c) { return floor(clamp(c, 0., 1.) * 255. + .5) / 255.; }
    void main() {
      vec3 lit = vec3(0.);
      for (int i = 0; i < int(count); i++) {
        vec3 p = texelFetch(lights, ivec2(0, i), 0).xyz;
        float t = length((gl_FragCoord.xy - p.xy) / vec2(1., .62)) / p.z;
        if (t >= 1.) continue;
        vec4 lamp = texelFetch(lights, ivec2(1, i), 0);
        vec3 c = lamp.rgb * lamp.a;
        vec3 a = byteColor(c * 1.15), b = byteColor(c * .7), d = byteColor(c * .2);
        // 外縁は透明な黒へ補間。lighten はアルファの分だけ明るい方へ寄せる。
        float k = min(1., (1. - t) / .35);
        vec3 v = t < .3 ? mix(a, b, t / .3) : t < .65 ? mix(b, d, (t - .3) / .35) : d * k;
        lit = byteColor(mix(lit, max(lit, v), k));
      }
      if (gain > 0.) {
        vec4 s = texture(sheen, uv);
        lit += gain * max(vec3(0.), s.rgb - lit * s.a);
      }
      color = vec4(lit + amb, 1.);
    }`,
  // 空と霧の模様：雲の影（R）、霧の模様（G）、穢れの霧のむら（B）。どれもなめらかに変わるので縮めたテクスチャで求め、ポストプロセスでは一度読むだけにする
  // （画面のピクセルごとにノイズを重ねると、ポストプロセスでいちばん重い所になる）。水の模様はドットに揃えるので、ここではなくポストプロセスで求める（WATER）。
  sky: `${HIGH}precision mediump float; in vec2 uv; out vec4 color; uniform sampler2D cloud; uniform vec3 cU, cV, cU2, cV2; uniform float cCut, cK, tainted; uniform vec4 fogM; uniform HP vec4 oG01, oG23, oB01, oB23;${NOISE}
    void main(){
      vec2 sv = uv;
      // 雲の影 0..1：地面に貼り付けた二枚の模様を重ね、影に入る割合で切る（縁はやわらかく）。
      float cs = 0.;
      if (cK > 0.) {
        vec3 p = vec3(sv, 1.);
        float m = mix(texture(cloud, vec2(dot(p, cU2), dot(p, cV2))).g, texture(cloud, vec2(dot(p, cU), dot(p, cV))).r, ${CLOUD_MIX.toFixed(3)});
        cs = smoothstep(cCut - ${CLOUD_SOFT.toFixed(3)}, cCut + ${CLOUD_SOFT.toFixed(3)}, m);
      }
      // 霧：地面に貼り付いて流れる雲の模様。画面の真ん中からのずれを地面の上のずれに移し、カメラと流れのずれ（JS で巻き戻してある oG・oB）を足す。
      vec2 d = sv - 0.5;
      vec2 s = vec2(dot(fogM.xy, d), dot(fogM.zw, d));
      color = vec4(cs, fbm(s, oG01, oG23), tainted > 0. ? fbm(s * 1.7, oB01, oB23) : 0., 0.);
    }`,
  // 灯りの地図（0..2 を半分にして入れてある）を掛け、光る物を足す。縮めたテクスチャを作る時に使う（4 点の平均）。
  // 雲の影は、ポストプロセスと同じく灯りのない所の明るさ（日と空の光）の分だけにかける。灯りの光・光る物・雷にはかけない。
  lit: `precision mediump float; in vec2 uv; out vec4 color; uniform sampler2D scene, light, emis, sky; uniform float flash, cK, emisOn; uniform vec3 amb; uniform vec2 px;${VEIL}${SHADE}
    vec3 lt(vec2 u){
      vec3 L = texture(light, u).rgb, a = min(L, amb);
      vec3 c = veiled(texture(scene, u).rgb, u) * ((a * shade(cloud(texture(sky, u).r) * cK) + L - a) * 2.0 + flash);
      if (emisOn > 0.) c += texture(emis, u).rgb;
      return c;
    }
    void main(){
      vec3 c = lt(uv + vec2(-px.x, -px.y)) + lt(uv + vec2(px.x, -px.y)) + lt(uv + vec2(-px.x, px.y)) + lt(uv + px);
      color = vec4(c * 0.25, 1.);
    }`,
  // 灯りの向き：近くの灯り（画面のピクセルで位置・高さ・半径・強さ）へ向かう向きを、近さと強さで重ねる。
  // 場所だけで決まりなめらかに変わるので、縮めたテクスチャで求める。RGB に向き（-1..1 を 0..1）、A に強さがあるか。
  ldir: `precision mediump float; in vec2 uv; out vec4 color; uniform vec2 res;
    uniform vec3 la[${MAX_LIGHTS}];
    uniform vec3 lb[${MAX_LIGHTS}];
    void main(){
      // 距離は画面の高さを 1 とした尺度で測る（ピクセルのままだと 2 乗が mediump の範囲を超える GPU がある）。
      float u = 1. / res.y;
      vec2 px = uv * res * u;
      vec3 D = vec3(0.);
      for (int i = 0; i < ${MAX_LIGHTS}; i++) {
        vec3 a = la[i] * u, b = lb[i];
        if (b.y <= 0.) continue;
        vec2 d = a.xy - px;
        vec2 g = vec2(d.x, d.y * 2.);
        float fall = clamp(1. - length(g) / (b.x * u), 0., 1.);
        if (fall <= 0.) continue;
        D += normalize(vec3(g, a.z)) * fall * fall * b.y;
      }
      float m = length(D);
      color = m > 0.0001 ? vec4(D / m * 0.5 + 0.5, clamp(m * 8., 0., 1.)) : vec4(0.5, 0.5, 0.5, 0.);
    }`,
  // 明るい所だけを取り出して縮める（にじみの元）。
  bright: `precision mediump float; in vec2 uv; out vec4 color; uniform sampler2D src; uniform vec2 px;
    void main(){
      vec3 c = texture(src, uv + vec2(-px.x, -px.y)).rgb + texture(src, uv + vec2(px.x, -px.y)).rgb
             + texture(src, uv + vec2(-px.x, px.y)).rgb + texture(src, uv + vec2(px.x, px.y)).rgb;
      c *= 0.25;
      float l = max(c.r, max(c.g, c.b));
      color = vec4(c * smoothstep(0.78, 1.25, l), 1.);
    }`,
  // 9 点のガウスぼかし（片方向）。
  blur: `precision mediump float; in vec2 uv; out vec4 color; uniform sampler2D src; uniform vec2 dir;
    void main(){
      vec3 c = texture(src, uv).rgb * 0.2270;
      c += (texture(src, uv + dir*1.3846).rgb + texture(src, uv - dir*1.3846).rgb) * 0.3162;
      c += (texture(src, uv + dir*3.2308).rgb + texture(src, uv - dir*3.2308).rgb) * 0.0703;
      color = vec4(c, 1.);
    }`,
  final: `${HIGH}precision mediump float; in vec2 uv; out vec4 color;
    uniform sampler2D scene, light, emis, soft, bloom, nrm, ldir, sky;
    // 光る物のテクスチャと灯りの向きのテクスチャを読むか（空のテクスチャ・照らす灯りがない時は読まない。読んでも 0 と「向きなし」なので同じ。三項の式では両方を読む GPU があるので if で分ける）。
    uniform float emisOn, ldOn;
    uniform float mini, dk, fogK, flash, moon, sunK, grade, gradeWarm, grey, cK, taintN, rim, grainK, foeRim, foeEye;
    uniform HP vec4 tF01, tF23;
    uniform vec4 grain;
    uniform vec3 sun;
    uniform vec3 amb;
    uniform vec3 fogDay;
    uniform vec4 taint[${MAX_TAINT}]; uniform vec2 tRot;${VEIL}${SHADE}
    uniform sampler2D markShape; uniform float markOn;
${NOISE}
    // なめらかなむら（雲の影・光のにじみ・周辺の暗さ）は、数段の濃さに分け、段の間を地面の点ごとの網点（4×4 の Bayer）で混ぜる
    // （なめらかなグラデーションが、ドットで描いた地面や物の上で作った絵のように見えた）。網点は地面の点に張り付ける（dM・dCam。
    // 水の模様と同じ変換）。画面に張り付けると、カメラが動くたびに網点が地面の上を滑る。周辺の暗さは画面に決まった物なので、
    // 画面の上の決まった大きさのマス（vigPx ピクセル）で区切る（寄り引きでマスの大きさが跳ねないように）。霧と穢れの霧は形のない空気なので網点にしない（網点にすると、建物や人の上にまで
    // 地面の点の格子が網目のように乗った）。
    // 持ち上げた地面は、ピクセルごとに描いた地面の点の高さ（法線マップの地面のピクセルに書いてある：groundgl.ts の ZCODE_R）だけ変換を直す
    // （真ん中の高さの平らな地面とみなすと、台や坂の上でマスが地面の点からずれ、坂を上り下りする間は網点が地面の上を滑った）。
    uniform HP vec4 dM; uniform HP vec2 dCam, dLift; uniform float dotPx, vigPx; uniform HP vec2 outRes, nrmRes;
    float bayer2(vec2 a){ return fract(a.x * 0.5 + a.y * a.y * 0.75); }
    float bayer4(vec2 a){ return bayer2(floor(a * 0.5)) * 0.25 + bayer2(a); }
    // d は画面の真ん中からのずれ。ピクセルの位置から HP で作る（mediump の uv から作ると、画面の端で点の 3 割ほどずれた）。
    float worldDither(HP vec2 d){
      HP vec2 wp = vec2(dot(dM.xy, d), dot(dM.zw, d)) + dCam;
      return bayer4(mod(floor(wp), 4.));
    }
    /** v を step 刻みの段に分け、段の間を網点の閾値 t で混ぜる。 */
    float banded(float v, float step, float t){ return floor(v / step + t) * step; }
${WATER}
    // 人物のピクセルか：法線マップで、人物だけに塗る向き（scene.ts の figureShader。スプライトスタッキングの画像では出ない値）。
    // 網点をかける地面のピクセルか：法線マップの、地面の高さのコード（B が 255、R が ZCODE_R 以上。物の法線は長さ 1 なので、B が 255 なら R はほぼ 128）。
    // コードはピクセルごとに違う値なので、補間せずにピクセルの真ん中でサンプリングした値（z）で見る。
    bool isGround(vec4 z){ return z.b > ${(254.5 / 255).toFixed(5)} && z.r > ${((ZCODE_R - 0.5) / 255).toFixed(5)}; }
    vec3 upright(vec4 z){ return isGround(z) ? vec3(0.5, 0.5, 1.) : z.rgb; }
    HP float liftOf(vec4 z){ return floor(z.r * 255. + 0.5) - ${ZCODE_R.toFixed(1)} + floor(z.g * 255. + 0.5) / 256.; }
    // 死者のピクセル（体と光るピクセル）も人物のピクセルに入る（scene.ts の figureShader。上向きだけを人物のフラグから下げた値）。
    // 上向きは、光るピクセルのフラグから人物のフラグまでを切れ目なく受ける（四つのピクセルを混ぜた N では、目と体・死者と住民の境で間の値になる）。
    bool isFigure(vec3 n){ return abs(n.x) < 0.03 && abs(n.y - 0.6) < 0.03 && n.z > ${(200 / 255 * 2 - 1 - 0.03).toFixed(4)} && n.z < 0.83; }
    // 死者のフラグ：0 はほか、1 は死者の体、2 は死者の光るピクセル（scene.ts の figureShader）。混ぜずにピクセルの真ん中でサンプリングした値で見る。
    float foeCode(vec4 z){ return abs(z.r * 255. - 128.) < 3. && abs(z.g * 255. - 204.) < 3. ? (abs(z.b * 255. - 215.) < 3. ? 1. : abs(z.b * 255. - 200.) < 3. ? 2. : 0.) : 0.; }
    void main(){
      vec2 sv = uv;
      vec2 px = sv * res;
      // 空と霧の模様（縮めたテクスチャで先に求めてある：sky）。
      vec4 sk = texture(sky, uv);
      // 法線は、まわりの四つのピクセルの真ん中でサンプリングして自分で混ぜる。地面のピクセルは高さのコードなので、混ぜる前に上向きに置き換える
      // （補間してサンプリングすると、物の縁でコードが物の法線と混ざり、横に大きく傾いた向きになって、縁が日や月に照らされた）。
      // 画面の上を 0 とするピクセルの位置（uv と同じ向き。描画先の大きさ outRes で割る。低画質ではシーンの半分）。
      HP vec2 fq = vec2(gl_FragCoord.x / outRes.x, 1. - gl_FragCoord.y / outRes.y);
      HP vec2 nt = fq * nrmRes - 0.5, n0 = floor(nt);
      vec2 nf = nt - n0;
      vec4 z00 = texture(nrm, (n0 + 0.5) / nrmRes), z10 = texture(nrm, (n0 + vec2(1.5, 0.5)) / nrmRes);
      vec4 z01 = texture(nrm, (n0 + vec2(0.5, 1.5)) / nrmRes), z11 = texture(nrm, (n0 + 1.5) / nrmRes);
      vec3 N = mix(mix(upright(z00), upright(z10), nf.x), mix(upright(z01), upright(z11), nf.x), nf.y) * 2. - 1.;
      // このピクセルがある法線マップのピクセル（四つのうちいちばん近いもの）。
      vec4 zc = nf.y < 0.5 ? (nf.x < 0.5 ? z00 : z10) : (nf.x < 0.5 ? z01 : z11);
      // 網点は地面のピクセルにだけかける（建物や人・屋根の上では地面の点の格子が網目のように乗る）。地面の点が 2 ピクセルより小さい時もかけない
      // （ピクセルごとに点を飛ばしてモアレになる）。かけない所は、雲の影は網点なしの縁、光のにじみはなめらかなまま。
      bool dg = isGround(zc) && dotPx >= 2.;
      // 描画先の大きさ（outRes。低画質ではシーンの半分）で割る。高さ L の地面の点は、平らに投影した所より (L − gz) だけ上に投影されている。
      float dth = dg ? worldDither(fq - 0.5 + vec2(0., (liftOf(zc) - dLift.x) * dLift.y)) : 0.5;
      // 雲の影は一つの濃さにし、縁だけを網点にする（濃さの変わり目が広く、数段に分けても遠目にはグラデーションに見えた）。
      // 網点をかけない所は、狭いなめらかな縁のまま（一つの濃さで切ると、縮めた空のテクスチャのピクセルが階段になって這う）。
      float cs = (dg ? banded(cloud(sk.r), 1., dth) : cloud(sk.r)) * cK;
      // 法線で照らす：灯りの地図のうち、灯りのない所の明るさを超えた分（灯りの光）を、
      // 近くの灯りへ向いた面ほど強く、背を向けた面ほど弱くする。地面と屋根の上は中くらい。
      vec3 lm = texture(light, uv).rgb;
      // 灯りの向き（縮めたテクスチャで先に求めてある：ldir）。
      vec4 ld = vec4(0.);
      if (ldOn > 0.) ld = texture(ldir, uv);
      vec3 D = ld.a > 0.01 ? normalize(ld.rgb * 2. - 1.) : vec3(0.);
      float face = 1.;
      if (ld.a > 0.01) face = mix(0.28, 1.55, clamp(dot(N, D) * 0.6 + 0.45, 0., 1.));
      // 雲の影は日と空の光（灯りのない所の明るさ）だけを遮る。灯りの光・光る物・雷は遮らない。
      vec3 lit = amb * shade(cs) + max(lm - amb, 0.) * face;
      // 月の光：左の空から。地面より月へ向いた面（建物・柵の左を向いた面、左へ傾いた屋根）だけを薄い青で照らす。
      // 地面と上を向いた面には足さない（闇の深さは変えず、火の橙と月の青が一つの建物の上でぶつかるように）。
      if (moon > 0. && !isFigure(N)) {
        vec3 M = vec3(-0.85, 0., 0.52);
        lit += vec3(0.16, 0.21, 0.42) * max(dot(N, M) - M.z * N.z, 0.) * moon;
      }
      // 昼の光：日に向いた面は明るく、背を向けた面は暗く空の青みに（地面と同じ向きの所は変えない）。人物はスプライトに光が描いてあるのでかけない。
      // 雲の影の中は日が遮られるので、法線による明暗も弱まる。
      if (sunK > 0. && !isFigure(N)) {
        float ds = dot(N, sun) - sun.z * N.z;
        float sk2 = sunK * max(0., 1. - cs * 2.);
        lit *= 1. + sk2 * ds * (ds > 0. ? 1. : 0.6);
        if (ds < 0.) lit *= mix(vec3(1.), vec3(0.86, 0.93, 1.08), clamp(-ds * sk2 * 1.6, 0., 1.));
      }
      // 穢れの元の目印：夜や穢れの暗さに沈めず、モデルの色のまま明るく見せる（光らせるのでなく、暗さを取り除く）。
      // 法線による明暗は昼の光で付いた分を残し、暗い所だけを底上げする。底は病んだ灰緑に少し寄せ、穢れの元の鼓動（色の所に書いてある）でゆっくり揺らす。
      float mka = 0., mkp = 1.;
      if (markOn > 0.) { vec4 mt = texture(markShape, uv); mka = mt.a; mkp = mt.a > 0.004 ? mt.r / mt.a : 1.; }
      if (mka > 0.) lit = mix(lit, max(lit, vec3(${MARK_LIT.map((v) => v.toFixed(3)).join(', ')}) * (${(1 - MARK_PULSE).toFixed(3)} + ${MARK_PULSE.toFixed(3)} * mkp)), mka);
      // 人物の縁の光：人物のピクセルで、灯りの側（夜は月の側＝左上も）の隣が人物でなければ、縁として明るくする。
      if (isFigure(N)) {
        vec2 step = 1. / res;
        if (ld.a > 0.01 && length(D.xy) > 0.0001) {
          vec2 sd = normalize(vec2(D.x, D.y * 0.5));
          if (!isFigure(texture(nrm, uv + sd * step * rim).rgb * 2. - 1.)) lit += max(lm - amb, 0.) * 1.4;
        }
        if (!isFigure(texture(nrm, uv - step * rim).rgb * 2. - 1.)) lit += vec3(0.16, 0.2, 0.32) * dk;
      }
      // 水の模様は地面のピクセルにだけかける（水の上の人物・岩・橋の側面は揺らさない）。
      vec3 sc0 = texture(scene, uv).rgb;
      if (flowOn > 0. && N.z > 0.98) sc0 *= waterRipple(sv - 0.5, isGround(zc) ? (liftOf(zc) - dLift.x) * dLift.y : 0.);
      vec3 c = veiled(sc0, uv) * (lit * 2.0 + flash);
      if (emisOn > 0.) c += texture(emis, uv).rgb;
      // 闇の中の死者：光るピクセル（目）はスプライトの色のまま足し、体は月の側（左上）の縁にだけ淡い光を足す。どちらも灯りの強さに掛けない
      // （掛けると、灯りの外の暗い画面の上ではほとんど見えない）。法線マップのフラグは描く順に重なるので、手前の建物や木に隠れた所には出ない。
      if (foeRim + foeEye > 0.) {
        float fc = foeCode(zc);
        // 上限で切ると色が抜けて白くなる（鎧の霊気が、体の欠けた所に見えた）。いちばん明るい成分で割り、色を保つ。
        if (fc > 1.5) { c += sc0 * foeEye * 2.2; c /= max(1., max(c.r, max(c.g, c.b))); }
        if (fc > 0.5 && foeRim > 0. && !isFigure(texture(nrm, uv - (1. / res) * rim).rgb * 2. - 1.)) c += vec3(0.16, 0.21, 0.34) * foeRim;
      }
      // 箱庭のぼかし：画面の奥（上）ほど、ぼかしたテクスチャへ寄せる。画面の高さの 4 割より下（主人公のいる真ん中から手前）はぼかさない。
      if (mini > 0.) c = mix(c, texture(soft, uv).rgb, smoothstep(0.42, 0.04, sv.y) * mini);
      // 光のにじみ。
      // 光のにじみも、数段に分けて網点で混ぜる（ぼかした光がそのまま乗ると、柔らかい輝きが作った絵のように見えた）。
      vec3 bl = texture(bloom, uv).rgb * (0.5 + 0.6 * dk);
      // 明るさだけを段にして色は保つ。ぼかしたテクスチャの 8 ビットの裾（光の輪のずっと外）は網点にしない（まばらな点の格子が建物や人の上に出た）。
      float bv = max(bl.r, max(bl.g, bl.b));
      float bt = max(bv - 0.015, 0.);
      if (bv > 0.001) c += bl * ((dg ? banded(bt, 0.03, dth) : bt) / bv);
      // 霧：地面に貼り付いて流れる雲の模様。奥（画面の上）ほど濃い。
      // 霧は形のない空気なので網点にしない（網点にすると、建物や人の上にまで地面の点の格子が網目のように乗った）。
      float fog = (smoothstep(0.35, 0.85, sk.g) * mix(0.34, 0.1, sv.y) + 0.035) * fogK;
      vec3 fogc = mix(fogDay, vec3(0.13, 0.17, 0.27), dk);
      // 穢れの場所：濃く、病んだ色の霧。
      float tn = 0.;
      for (int i = 0; i < ${MAX_TAINT}; i++) {
        // 画面に入る場所の数で打ち切る（空の分まで回すと、場所がない時でも重い GPU がある）。
        if (float(i) >= taintN) break;
        vec4 t = taint[i];
        if (t.z <= 0.) continue;
        vec2 d = (px - t.xy) / vec2(t.z, t.z * 0.62);
        // 下の揺れでは、縁は楕円の 1.72 倍（1 ÷ 0.58）より外へは出ないので、それより外ではノイズを振らない。
        if (length(d) > 1.75) continue;
        // 縁を、場所に貼り付いたノイズでちぎれた形にする（きれいな楕円にしない）。模様の大きさは霧の大きさに合わせる。
        // ノイズはゆっくり流れ、霧の縁が少しずつ形を変える（流れは JS で求めた tF。1000 秒で一周する円の上を動く）。
        // 場所ごとに模様をずらす分（t.w。JS で周期に巻き戻した値）は、オクターブごとに先に周期へ巻き戻す（16 ビットの精度でも細かい形が震えないように）。
        // ノイズは、カメラの回転を戻した地面の向きで引く（中のむらと一緒に、カメラを回すと地面と回るように）。
        float ci = t.w;
        // 縦は画面で 0.62 に潰した楕円で測っているので、地面の潰れ（SQ）に直して縦横を揃えてから回す（回す間に形が歪まないように）。
        vec2 de = vec2(d.x, d.y * ${(0.62 / SQ).toFixed(4)});
        vec2 dr = vec2(tRot.x * de.x + tRot.y * de.y, tRot.x * de.y - tRot.y * de.x);
        float w = fbm(dr * 1.8, mod(mod(vec4(ci, 0., ci * ${OCT[1]}, 0.), ${NOISE_P}.) + tF01, ${NOISE_P}.), mod(mod(vec4(ci * ${OCT[2]}, 0., ci * ${OCT[3]}, 0.), ${NOISE_P}.) + tF23, ${NOISE_P}.));
        tn = max(tn, 1. - smoothstep(0.35, 1.0, length(d) * max(0.58, 0.3 + w * 1.4)));
      }
      // 穢れの元の目印は、形の上の穢れの霧を薄くする。
      tn *= mix(1., ${MARK_FOG_KEEP.toFixed(3)}, mka);
      float tf = tn * (0.25 + 0.3 * sk.b);
      fog = max(fog, tf);
      fogc = mix(fogc, mix(vec3(0.30, 0.33, 0.24), vec3(0.10, 0.14, 0.09), dk), tn);
      c = mix(c, fogc, clamp(fog, 0., 0.85));
      // 色調：彩度を少し落とし、暗部を青く、明部を温かく。軽く締める。
      float l = dot(c, vec3(0.299, 0.587, 0.114));
      c = mix(vec3(l), c, 0.86);
      c += mix(vec3(-0.01, 0.01, 0.05), vec3(0.03, 0.012, -0.03), smoothstep(0.1, 0.7, l)) * (0.5 + 0.6 * dk);
      // 昼の色調（灰茶色に濁った昼を絞る）：暗い所と日陰は青緑へ、明るい所と日向は暖色へ分け、明暗を締める。
      if (grade > 0.) {
        float gl = dot(c, vec3(0.299, 0.587, 0.114));
        c *= mix(vec3(1.), mix(vec3(0.86, 0.97, 1.1), mix(vec3(1.), vec3(1.08, 1.0, 0.84), gradeWarm), smoothstep(0.15, 0.6, gl)), grade);
        c = max(mix(c, (c - 0.5) * 1.18 + 0.48, grade), 0.);
      }
      c = c / (1. + max(c - 1., 0.));
      c = mix(c, c * c * (3. - 2. * c), 0.22);
      // 主人公が死んだ瞬間：色を抜き、灰はわずかに温かく（冷たい青にしない。弔いの灰の色）。
      if (grey > 0.) c = mix(c, vec3(dot(c, vec3(0.299, 0.587, 0.114))) * vec3(1.02, 0.99, 0.94), grey);
      // 周辺を暗く。ごく薄い粒。
      vec2 q = sv - 0.5;
      // ピクセルの位置は 2048 を超えると 16 ビットでは整数を表せないので HP で持つ（下の粒と同じ）。
      HP vec2 vq = floor(gl_FragCoord.xy / vigPx);
      // 網点は地面のピクセルだけ（雲の影と同じ）。ほかはなめらかなまま。
      float vg = dot(q * vec2(1.1, 1.3), q * vec2(1.1, 1.3)) * (0.9 + grey * 0.4);
      c *= 1. - (dg ? banded(vg, 0.06, bayer4(mod(vq, 4.))) : vg);
      // 粒はピクセルごとの格子の値（NOISE_P ピクセルごとに繰り返す）。区画ごとに引く所をずらして、区画の繰り返しが見えないようにする（grain はフレームごとのずれ）。
      // ピクセルの位置は 2048 を超えると 16 ビットでは整数を表せないので、区画に分けるまでは HP で持つ。
      HP vec2 fc = floor(gl_FragCoord.xy);
      vec2 cell = mod(fc, ${NOISE_P}.), blk = mod(floor(fc / ${NOISE_P}.), ${NOISE_P}.);
      c += (h(cell + mod(blk * grain.zw, ${NOISE_P}.) + grain.xy) - 0.5) * 0.018 * grainK;
      color = vec4(c, 1.);
    }`,
};

export interface Target {
  depth?: WebGLRenderbuffer;
  fb: WebGLFramebuffer;
  tex: WebGLTexture;
  w: number;
  h: number;
}

export class Post {
  readonly canvas: HTMLCanvasElement;
  readonly gl: WebGL2RenderingContext;
  private readonly vao: WebGLVertexArrayObject;
  private progs: Record<string, WebGLProgram> = {};
  private locs = new Map<WebGLProgram, Map<string, WebGLUniformLocation | null>>();
  readonly scene: Scene;
  readonly bake: Scene;
  readonly work: Scene;
  readonly shade: Scene;
  private lamps: WebGLTexture;
  readonly surfaces: Surfaces;
  readonly emission: Emission;
  private targets: Record<string, Target> = {};
  /** 軽くする（にじみを、より粗いテクスチャから作り、ポストプロセスの最後の一回を縦横半分で描いて引き伸ばす）。 */
  lowQuality = false;
  /** WebGL を GPU でなく CPU で描いている（SwiftShader など）。画面エフェクトの初めの段階を決めるのに使う。 */
  readonly software: boolean;
  /** GPU の名前（負荷の記録に添える。src/perf）。 */
  readonly gpu: string;

  static create(cv = document.createElement('canvas')): Post {
    const gl = cv.getContext('webgl2', { antialias: false, alpha: true, depth: true, premultipliedAlpha: true });
    if (!gl) throw new Error('Lychgate の描画には WebGL2 が必要です。');
    return new Post(cv, gl);
  }

  private constructor(cv: HTMLCanvasElement, gl: WebGL2RenderingContext) {
    this.canvas = cv;
    this.gl = gl;
    this.software = softwareGl(gl);
    this.gpu = gpuName(gl);
    this.vao = gl.createVertexArray()!;
    gl.bindVertexArray(this.vao);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    // WebGL2 では同時に 16 枚以上読めるので、水の流れと目印を含む 10 枚を常に渡せる。
    for (const [k, src] of Object.entries(FS)) this.progs[k] = program(gl, VS, src);
    const batch = new Quads(gl);
    this.surfaces = new Surfaces(gl, batch);
    this.emission = new Emission(gl);
    this.scene = new Scene(batch);
    this.bake = new Scene(batch);
    this.work = new Scene(batch);
    this.shade = new Scene(batch);
    this.lamps = this.newTex();
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    // 雲の模様は一度だけ作り、地面に繰り返して貼る。
    this.cloudTex = this.newTex();
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, CLOUD_TEX, CLOUD_TEX, 0, gl.RGBA, gl.UNSIGNED_BYTE, texData());
    this.noLight = this.newTex();
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([128, 128, 128, 0]));
  }
  private cloudTex: WebGLTexture;
  /** 灯りの向きのテクスチャの代わり（どこも向きなし：ldir の灯りがない時の出力と同じ）。 */
  private noLight: WebGLTexture;

  private loc(p: WebGLProgram, name: string): WebGLUniformLocation | null {
    let m = this.locs.get(p);
    if (!m) this.locs.set(p, (m = new Map()));
    if (!m.has(name)) m.set(name, this.gl.getUniformLocation(p, name));
    return m.get(name)!;
  }

  private newTex(): WebGLTexture {
    const gl = this.gl, t = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  }

  /** オフスクリーンは使うたびに作り直さず、足りない時だけ広げる。 */
  scratch(name: string, w: number, h: number): Target {
    const old = this.targets[name];
    return this.target(name, Math.max(old?.w ?? 0, Math.ceil(w / 32) * 32), Math.max(old?.h ?? 0, Math.ceil(h / 32) * 32));
  }

  target(name: string, w: number, h: number): Target {
    const old = this.targets[name];
    if (old && old.w === w && old.h === h) return old;
    const gl = this.gl;
    if (old) this.release(name);
    const tex = this.newTex();
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    const fb = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    const t: Target = { fb, tex, w, h };
    if (name === 'sheen' || name === 'flow' || name === 'groundWork') {
      t.depth = gl.createRenderbuffer()!;
      gl.bindRenderbuffer(gl.RENDERBUFFER, t.depth);
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, t.depth);
    }
    return this.targets[name] = t;
  }

  private release(name: string): void {
    const gl = this.gl, t = this.targets[name];
    gl.deleteTexture(t.tex);
    gl.deleteFramebuffer(t.fb);
    if (t.depth) gl.deleteRenderbuffer(t.depth);
    delete this.targets[name];
  }

  resize(): void {
    for (const key of Object.keys(this.targets)) this.release(key);
  }

  /** 灯りは位置と半径・色と強さだけを送り、ピクセルごとに描いた順で明るい方を取る（足すと、灯りの多い村が一面に照らされ、輪と輪の間の闇が消える）。 */
  lightMap(out: Target, lamps: number[], amb: number[], sheen: WebGLTexture | null, gain: number): void {
    const gl = this.gl;
    gl.disable(gl.SCISSOR_TEST);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.bindVertexArray(this.vao);
    if (!lamps.length && !sheen) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, out.fb);
      gl.clearColor(amb[0], amb[1], amb[2], 1);
      gl.clear(gl.COLOR_BUFFER_BIT);
      return;
    }
    const count = lamps.length / 8;
    if (count) {
      gl.bindTexture(gl.TEXTURE_2D, this.lamps);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, 2, count, 0, gl.RGBA, gl.FLOAT, new Float32Array(lamps));
    }
    this.pass('lamps', out, { lights: count ? this.lamps : this.noLight, sheen: sheen ?? this.noLight },
      { count, amb, gain: sheen ? gain : 0 });
  }

  /** uni の値：数は float、2〜4 個の配列は vec2〜vec4、それより長い配列は vec3 の並び、{ vec4 } は vec4 の並び。 */
  private pass(prog: string, out: Target | null, inputs: Record<string, WebGLTexture>, uni: Record<string, number | number[] | { vec4: number[] }> = {}): void {
    const gl = this.gl, p = this.progs[prog];
    gl.bindFramebuffer(gl.FRAMEBUFFER, out ? out.fb : null);
    gl.viewport(0, 0, out ? out.w : this.canvas.width, out ? out.h : this.canvas.height);
    gl.useProgram(p);
    gl.uniform1f(this.loc(p, 'yOut'), prog === 'final' ? -1 : 1);
    let i = 0;
    for (const [n, t] of Object.entries(inputs)) {
      gl.activeTexture(gl.TEXTURE0 + i);
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.uniform1i(this.loc(p, n), i++);
    }
    for (const [n, v] of Object.entries(uni)) {
      const l = this.loc(p, n);
      if (typeof v === 'number') gl.uniform1f(l, v);
      else if (!Array.isArray(v)) gl.uniform4fv(l, v.vec4);
      else if (v.length === 2) gl.uniform2f(l, v[0], v[1]);
      else if (v.length === 3) gl.uniform3f(l, v[0], v[1], v[2]);
      else if (v.length === 4) gl.uniform4f(l, v[0], v[1], v[2], v[3]);
      else gl.uniform3fv(l, v);
    }
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  /** 倒れた時の闇。ポストプロセスの後に画面全体へ重ね、文字はこの後に描く。 */
  fade(inner: number, outer: number, middleAlpha: number, edgeAlpha: number): void {
    const gl = this.gl;
    gl.disable(gl.SCISSOR_TEST);
    gl.disable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.bindVertexArray(this.vao);
    this.pass('fade', null, {}, { res: [this.canvas.width, this.canvas.height], radii: [inner, outer, middleAlpha, edgeAlpha] });
    gl.disable(gl.BLEND);
  }

  render(p: PostParams, mark?: (name: string) => void): void {
    const { light, emis, nrm } = this.targets;
    const gl = this.gl, W = this.canvas.width, H = this.canvas.height;
    // 「低」では、ピクセルごとに走る最後の一回を縦横半分で描き、画面に置く時に引き伸ばす（GPU のない環境では、ここがいちばん重い）。
    const cw = this.lowQuality ? Math.ceil(W / 2) : W, ch = this.lowQuality ? Math.ceil(H / 2) : H;
    gl.disable(gl.BLEND);
    // 地面の最後の描画範囲や深度、頂点の並びをポストプロセスに持ち越さない。
    gl.disable(gl.SCISSOR_TEST);
    gl.disable(gl.DEPTH_TEST);
    gl.bindVertexArray(this.vao);
    // 地面と共用する canvas はシーンと同じ大きさに保つ。「低」のたびに縮めると次の地面でまた広げることになる。
    const low = this.lowQuality ? this.target('low', cw, ch) : null;
    // にじみ：灯りをかけながら縮めたテクスチャから明るい所を取り出し、さらに縮めて広くぼかす。
    const q = this.lowQuality ? 8 : 4;
    const w4 = Math.ceil(W / q), h4 = Math.ceil(H / q);
    const s1 = this.target('s1', w4, h4), s2 = this.target('s2', w4, h4);
    // 空と霧の模様は、にじみの粗さ（lowQuality）によらず 4 分の 1 のテクスチャで求める（霧の細かい模様を潰さないように）。
    // 霧の模様のずれ（カメラと流れ）は、time を巻き戻さずに倍精度で求めてから周期に巻き戻す（時が巻き戻っても模様が跳ばない）。
    const cl = p.cloud;
    const sky = this.target('sky', Math.ceil(W / 4), Math.ceil(H / 4));
    const flow = p.flow;
    this.pass('sky', sky, { cloud: this.cloudTex }, {
      cU: cl.u, cV: cl.v, cU2: cl.u2, cV2: cl.v2, cCut: cl.cut, cK: cl.k, tainted: p.taint.length ? 1 : 0, fogM: p.fogMap.m, ...fogOffsets(p.time, p.fogMap.x, p.fogMap.y),
    });
    const inputs = { scene: this.targets.scene.tex, light: light.tex, emis: emis.tex, sky: sky.tex };
    const emisOn = p.emisOn ? 1 : 0;
    // 箱庭のぼかし用：灯りをかけながら縮め、2 回ぼかす（引いていない時は作らない）。
    if (p.mini > 0) {
      this.pass('lit', s1, inputs, { flash: p.flash, cK: cl.k, amb: p.amb, px: [0.25 / w4, 0.25 / h4], res: [W, H], veil: p.veil, veilA: p.veilA, emisOn });
      for (let i = 0; i < 2; i++) {
        this.pass('blur', s2, { src: s1.tex }, { dir: [1 / w4, 0] });
        this.pass('blur', s1, { src: s2.tex }, { dir: [0, 1 / h4] });
      }
    }
    const w8 = Math.ceil(W / (q * 2)), h8 = Math.ceil(H / (q * 2));
    const b1 = this.target('b1', w8, h8), b2 = this.target('b2', w8, h8);
    this.pass('lit', s2, inputs, { flash: p.flash, cK: cl.k, amb: p.amb, px: [0.25 / w4, 0.25 / h4], res: [W, H], veil: p.veil, veilA: p.veilA, emisOn });
    this.pass('bright', b1, { src: s2.tex }, { px: [0.5 / w8, 0.5 / h8] });
    for (let i = 0; i < 3; i++) {
      this.pass('blur', b2, { src: b1.tex }, { dir: [1.5 / w8, 0] });
      this.pass('blur', b1, { src: b2.tex }, { dir: [0, 1.5 / h8] });
    }
    const taint: number[] = [];
    for (let i = 0; i < MAX_TAINT; i++) {
      const t = p.taint[i];
      taint.push(t ? t.x : 0, t ? t.y : 0, t ? t.r : 0, t ? (t.id * 5.1) % NOISE_P : 0);
    }
    const la: number[] = [], lb: number[] = [];
    for (let i = 0; i < MAX_LIGHTS; i++) {
      const o = i * 5, have = o + 4 < p.lights.length;
      la.push(have ? p.lights[o] : 0, have ? p.lights[o + 1] : 0, have ? p.lights[o + 2] : 0);
      lb.push(have ? p.lights[o + 3] : 1, have ? p.lights[o + 4] : 0, 0);
    }
    // 穢れの霧の縁の流れ：1000 秒で一周する円の上を動く。粒のずれはフレームごとに変える。
    const ta = (p.time % 1000) * 0.0062832, [tF01, tF23] = octaves(Math.cos(ta) * 5.4, Math.sin(ta) * 5.4);
    // zw は区画ごとのずらし（奇数：区画ごとに違う所を引く）。
    const gs = Math.floor((p.time % 1) * 997), grain = [gs % NOISE_P, Math.floor(gs / NOISE_P), 1 + 2 * ((gs * 7) % 16), 1 + 2 * ((gs * 13) % 16)];
    // 灯りの向き：照らす灯りが一つもなければ（昼など）、どこも「向きなし」の 1 ピクセルのテクスチャで足りる。
    let ldTex = this.noLight;
    if (lb.some((_, i) => i % 3 === 1 && lb[i] > 0)) {
      const ld = this.target('ld', w4, h4);
      this.pass('ldir', ld, {}, { res: [W, H], la, lb });
      ldTex = ld.tex;
    }
    this.pass('final', low, {
      ...inputs, soft: s1.tex, bloom: b1.tex, nrm: nrm.tex, ldir: ldTex,
      flow: flow ?? this.noLight, markShape: p.markShape ?? this.noLight,
    }, {
      cK: cl.k, emisOn, ldOn: ldTex === this.noLight ? 0 : 1,
      amb: p.amb,
      flash: p.flash, moon: p.moon, sun: p.sun, sunK: p.sunK, grade: p.grade, gradeWarm: p.gradeWarm, grey: p.grey, mini: p.mini, dk: p.dk, fogK: p.fog,
      fogDay: p.fogDay, res: [W, H], taint: { vec4: taint }, taintN: Math.min(MAX_TAINT, p.taint.length), tRot: p.fogMap.rot, veil: p.veil, veilA: p.veilA, tF01, tF23, grain, rim: p.rim, grainK: p.grainK, foeRim: p.foeRim, foeEye: p.foeEye,
      flowOn: flow ? 1 : 0, ...flowParams(p.time, p.fogMap), markOn: p.markShape ? 1 : 0,
      ...dotParams(p.fogMap, cw / W), outRes: [cw, ch], nrmRes: [nrm.w, nrm.h],
    });
    if (low) {
      // canvas.view の pixelated と同じく、隣の色を混ぜずに引き伸ばす。
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null);
      gl.blitFramebuffer(0, 0, cw, ch, 0, 0, W, H, gl.COLOR_BUFFER_BIT, gl.NEAREST);
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
    }
    mark?.('仕上げ：光と霧');
  }

  /** ここまでの命令を GPU が終えるまで待つ（開発時の ?prof=sync だけ。1 ピクセルを読み返す）。 */
  sync(): void {
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, this.px);
  }
  private px = new Uint8Array(4);
}

/** WebGL が CPU で描かれているか（描く物の名前で見分ける。名前が分からなければ GPU とみなす）。 */
function softwareGl(gl: WebGL2RenderingContext): boolean {
  return /swiftshader|llvmpipe|softpipe|software|basic render driver/i.test(gpuName(gl));
}

/** GPU の名前（WEBGL_debug_renderer_info があればその名前。なければブラウザが見せる名前）。 */
function gpuName(gl: WebGL2RenderingContext): string {
  let name = '';
  try {
    name = String(gl.getParameter(gl.RENDERER) ?? '');
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    if (dbg) name += ' ' + String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) ?? '');
  } catch { /* 分からない */ }
  return name.trim();
}
