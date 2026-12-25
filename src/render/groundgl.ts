// 地面のチャンクを、見た目の高さ（lift.ts）に持ち上げたメッシュに貼って描く（WebGL）。崖の高い側は持ち上がり、壁は等高線の上に立つ。
// 画面に投影する決まりはカメラと同じ（平らな地面の行列に、高さの分だけ画面の上へずらす）。奥を向いた崖の壁は、手前の台に
// 隠れて見えない（深度バッファで、カメラに近い面を残す）。焼いたチャンクのテクスチャ（地面・崖の日の影・照り返し・流れ）を同じメッシュに貼る。
// シーンの色と高さは同じ描画先に残し、法線マップとシーンから読む。
// 坂は段々（縞）にしない：自然の坂は段にならず、世界中が段々畑に見えた。点の格子に揃わない段の縁は、地面の点より細かい線にもなった。
import { program } from './gl';
import { CHUNK } from './chunk';
import { CLIFF_WALL, type CliffWall } from '../world/cliffs';
import { PAD_HARD, type LiftField } from './lift';

// メッシュを作るループで使うので、ローカル変数にコピーする（Vitest が import した値をプロパティ参照に変換して遅くならないように）。
const PAD_SOFT = PAD_HARD - 0.5;
import { SUN_DIR } from './sun';

/** メッシュの目の間隔（ワールドの単位）。崖の壁（幅 6）を二目以上で受ける。 */
const MESH = 2, MN = CHUNK / MESH + 1;
/** 壁の上と下の折れ目（等高線からの距離）。そこから SNAP より近いメッシュの点を折れ目へ寄せる（立ち具合が SNAP_A より大きい壁だけ）。 */
const WALL_TOP = -CLIFF_WALL / 2, WALL_BOT = CLIFF_WALL / 2, SNAP = MESH * 0.5, SNAP_A = 0.05;
/**
 * 平らな所をまとめる区画の目の数。区画のメッシュの点がどれも同じ高さで壁でもなければ、区画の縁の点を、真ん中の点から扇のように
 * 結んだ三角だけで描く（世界のおよそ九割が平らで、そこを目ごとの細かい三角で描くと、GPU が同じ平面を何万もの三角で描くことになる）。
 * 縁の点を一つも飛ばさないので、隣の細かいメッシュとのあいだに隙間はできない。チャンクがまるごと平らなら、チャンクを一つの扇にする。
 */
const BLOCK = 16;
/** 点（1 単位）ごとの、点の真ん中の地面の高さのテクスチャ（チャンクごと。まわり HM の分も入れる）。 */
const HM = 8, HN = CHUNK + HM * 2;

/** メッシュの頂点一つの数の個数：位置 x, y, 高さ、高さの傾き x, y、壁の等高線からの距離・立ち具合・岩の硬さ（CliffWall）。 */
const STRIDE = 8;

/**
 * 法線マップの地面のピクセルに書く、地面の点の高さのコード（ポストプロセスの post.ts が読む）。R が ZCODE_R + 高さの整数の部分、G が端数（1/256 刻み）、B が 255。
 * 物の面の向きは長さ 1 なので、B が 255（上向き）なら R はほぼ 128 で、ZCODE_R より大きくはならない。高さは ZCODE_MAX まで。
 */
export const ZCODE_R = 159, ZCODE_MAX = 255 - ZCODE_R;

const VS = `in vec3 a_p;
in vec2 a_g;
in vec3 a_wall;
uniform vec3 u_r0;
uniform vec3 u_r1;
uniform float u_zk;
uniform vec2 u_size;
uniform float u_y;
uniform vec2 u_org;
out vec2 v_uv;
out vec3 v_w;
out vec2 v_g;
out vec3 v_wall;
void main() {
  v_w = a_p;
  v_g = a_g;
  v_wall = a_wall;
  float sx = u_r0.x * a_p.x + u_r0.y * a_p.y + u_r0.z;
  float sf = u_r1.x * a_p.x + u_r1.y * a_p.y + u_r1.z;
  float sy = sf - u_zk * a_p.z;
  v_uv = (a_p.xy - u_org) / ${CHUNK.toFixed(1)};
  // 近さ：平らな地面の上で画面の下ほど（カメラに近いほど）手前。持ち上がった所の近さもこれで決まる。
  float depth = clamp(-(sf - u_size.y * 0.5) / (u_size.y * 16.0), -1.0, 1.0);
  gl_Position = vec4(sx / u_size.x * 2.0 - 1.0, (1.0 - sy / u_size.y * 2.0) * u_y, depth, 1.0);
}`;

// 壁（高さが急に変わる所）は、焼いた地面のテクスチャを引き伸ばすと柵のような縦縞になったので、ここで岩として塗る：
// 縦の筋（列ごとに長さの違う筋）と横の岩の層、日の向きで明るさを数段に変える。
// 壁かどうかは、等高線からの距離（メッシュの上で直線に近い）で決める。傾きで決めると、縁がメッシュの三角に沿ってのこぎりの歯になった。
// ただ、その境をそのまま使うと定規で引いた線になったので、上と下の縁を岩の硬さに合わせて細かく崩す（柔らかいほど大きく）：
// 壁の色が平らな所へはみ出し（欠けた岩・落ちた欠片）、平らな所の色が壁へ垂れ込む（縁の土・足元に寄った土）。
// 垂れ込んだ所は、引き伸ばした壁のテクスチャでなく、すぐそばの平らな所のテクスチャをサンプリングする。
// 岩の層は、高さで一本の濃い線にすると壁を横切る黒い帯に見えたので、薄い層を何枚も重ね、層ごとに濃さを変え、所々で途切れさせ、
// 丘ごとに少し傾ける。硬い岩ほど層がはっきり出る。
const FS = `precision highp float;
in vec2 v_uv;
in vec3 v_w;
in vec2 v_g;
in vec3 v_wall;
uniform sampler2D u_tex;
uniform float u_wall;
uniform vec2 u_sun;
uniform vec2 u_org;
uniform vec3 u_r0;
uniform vec3 u_r1;
uniform float u_zk;
uniform highp sampler2D u_h;
// まわりの八つのチャンクのテクスチャ（坂の板がチャンクの外にかかる時に引く）。順は (-1,-1) (0,-1) (1,-1) (-1,0) (1,0) (-1,1) (0,1) (1,1)。
// u_has は、1 がテクスチャがある、0.5 が描くチャンクに入っているがこのレイヤーのテクスチャがない（重ねる物がない）、0 が描くチャンクに入っていない（分からない）。
uniform sampler2D u_n0;
uniform sampler2D u_n1;
uniform sampler2D u_n2;
uniform sampler2D u_n3;
uniform sampler2D u_n4;
uniform sampler2D u_n5;
uniform sampler2D u_n6;
uniform sampler2D u_n7;
uniform vec4 u_has0;
uniform vec4 u_has1;
// 重ねるレイヤー（崖の影・流れ・照り返し）か。まわりのチャンクにそのレイヤーのテクスチャがなければ、そこには何も重ねない。
uniform float u_overlay;
uniform float u_mat;
layout(location = 0) out vec4 o;
// このピクセルに描いた地面の点の高さのコード（ZCODE_R。render の withZ で描く時だけ受け取る）。
layout(location = 1) out vec4 oz;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
const float HALF = ${(CLIFF_WALL / 2).toFixed(1)};
/** 世界の点 q の、焼いた地面のテクスチャ（チャンクの外はまわりのチャンクのテクスチャ）。まわりのチャンクのテクスチャがなければ、ピクセルのその場のテクスチャ。 */
vec4 ground(vec2 q) {
  vec2 uv = (q - u_org) / ${CHUNK.toFixed(1)}, side = floor(uv), f = uv - side;
  if (side == vec2(0.0)) return texture(u_tex, uv);
  float has = 0.0;
  if (side == vec2(-1.0, -1.0)) { has = u_has0.x; if (has > 0.75) return texture(u_n0, f); }
  else if (side == vec2(0.0, -1.0)) { has = u_has0.y; if (has > 0.75) return texture(u_n1, f); }
  else if (side == vec2(1.0, -1.0)) { has = u_has0.z; if (has > 0.75) return texture(u_n2, f); }
  else if (side == vec2(-1.0, 0.0)) { has = u_has0.w; if (has > 0.75) return texture(u_n3, f); }
  else if (side == vec2(1.0, 0.0)) { has = u_has1.x; if (has > 0.75) return texture(u_n4, f); }
  else if (side == vec2(-1.0, 1.0)) { has = u_has1.y; if (has > 0.75) return texture(u_n5, f); }
  else if (side == vec2(0.0, 1.0)) { has = u_has1.z; if (has > 0.75) return texture(u_n6, f); }
  else if (side == vec2(1.0, 1.0)) { has = u_has1.w; if (has > 0.75) return texture(u_n7, f); }
  // 重ねるレイヤーで、隣にそのレイヤーのテクスチャがないと分かっていれば何も重ねない。分からなければ、ピクセルのその場のテクスチャ。
  return u_overlay > 0.0 && has > 0.25 ? vec4(0.0) : texture(u_tex, v_uv);
}
/** 点 c（点の左下の隅）の真ん中の高さ。 */
float plateZ(vec2 c) {
  return texture(u_h, (c + 0.5 - u_org + ${HM.toFixed(1)}) / ${HN.toFixed(1)}).r;
}
/**
 * 地下の壁の材（zone.ts の WALL_*）。同じ岩肌だけだと、名前を隠すとどの地下か分からなかった。f は面に沿う横と高さのマス、
 * h は hash に入れる小さなマス、sl は傾けた層の高さ。壁は低い（20〜48）ので、模様は足元から見える高さで繰り返す。
 */
vec3 cut(vec2 f, vec2 h, float sl) {
  float n = noise(h / 5.0), g = hash(h + 3.3);
  if (u_mat < 1.5) { // 土：石と細い根が覗き、間を置いて杭で支える。
    vec3 c = mix(vec3(92., 68., 46.), vec3(118., 90., 60.), step(0.5, n) * 0.6 + 0.4 * g);
    if (noise(h / vec2(4.0, 3.0) + 7.0) > 0.78) c = mix(vec3(120., 112., 98.), vec3(146., 138., 120.), g);
    float x = mod(f.x + floor(sin(f.y * 0.35) * 1.6), 13.0);
    if (x < 1.0 && noise(vec2(h.x / 13.0, 2.0)) > 0.4) c = vec3(140., 112., 74.); else if (x < 2.0 && noise(vec2(h.x / 13.0, 2.0)) > 0.4) c *= 0.55;
    float p = mod(f.x, 46.0);
    if (p < 5.0) c = vec3(112., 84., 54.) * (p < 1.0 ? 1.2 : p > 3.5 ? 0.6 : 0.9 + 0.2 * hash(vec2(h.x, floor(f.y / 6.0)))); else if (p < 6.5) c *= 0.5;
    return c / 255.0;
  }
  if (u_mat < 2.5) { // 濡れた板：横に張った堰板。下ほど黒く濡れ、藻が付く。
    float r = floor(f.y / 6.0), j = f.y - r * 6.0, o = floor(hash(vec2(mod(r, 97.0), 4.0)) * 40.0), b = floor((f.x + o) / 40.0), u = f.x + o - b * 40.0;
    vec3 c = vec3(98., 92., 70.) * (0.72 + 0.45 * hash(vec2(mod(b, 97.0), mod(r, 97.0)))) * (noise(vec2(h.x / 9.0, h.y)) > 0.62 ? 0.82 : 1.0);
    if (j < 1.0 || u < 1.0) c = vec3(26., 30., 26.); else if (j > 4.5) c *= 1.2;
    float wet = 1.0 - smoothstep(5.0, 17.0, f.y + n * 8.0);
    c = mix(c, vec3(52., 74., 44.) * (0.7 + 0.5 * g), max(wet * 0.75, step(0.72, n) * 0.5));
    float p = mod(f.x, 40.0); if (p < 4.0) c = vec3(66., 60., 46.) * (p < 1.0 ? 1.3 : p > 2.5 ? 0.6 : 1.0);
    return c / 255.0;
  }
  if (u_mat < 3.5) { // 切り岩：掘り下げた段ごとの棚と、斜めに並ぶのみ跡。鉱脈が錆色に走る。
    float r = floor(f.y / 11.0), j = f.y - r * 11.0, d = mod(f.x + (mod(r, 2.0) < 1.0 ? f.y : -f.y), 4.0);
    vec3 c = vec3(122., 122., 124.) * (0.78 + 0.34 * hash(vec2(floor(h.x / 19.0), mod(r, 97.0))));
    c *= d < 1.0 ? 0.74 : d < 2.0 ? 1.12 : 1.0;
    if (j < 1.0) c *= 0.45; else if (j > 9.5) c *= 1.28;
    if (abs(noise(vec2(h.x / 26.0, sl / 9.0)) - 0.5) < 0.05) c = mix(c, vec3(150., 88., 50.), 0.7);
    return c / 255.0;
  }
  if (u_mat < 4.5) { // 切石積み：淡い大きな石を半分ずつずらして積む。
    float r = floor(f.y / 8.0), j = f.y - r * 8.0, o = mod(r, 2.0) * 9.0, b = floor((f.x + o) / 18.0), u = f.x + o - b * 18.0;
    vec3 c = vec3(150., 144., 130.) * (0.78 + 0.3 * hash(vec2(mod(b, 97.0), mod(r, 97.0)))) * (0.94 + 0.1 * g);
    if (j < 1.0 || u < 1.0) c *= 0.45; else if (j > 6.5 || u < 2.0) c *= 1.16; else if (j < 2.0) c *= 0.84;
    if (n > 0.76) c = mix(c, vec3(84., 88., 74.), 0.45);
    return c / 255.0;
  }
  if (u_mat < 5.5) { // 煉瓦：低い段の赤い煉瓦。漆喰の残った所と、塩を吹いた目地。
    float r = floor(f.y / 4.0), j = f.y - r * 4.0, o = mod(r, 2.0) * 5.0, b = floor((f.x + o) / 10.0), u = f.x + o - b * 10.0;
    vec3 c = vec3(134., 82., 60.) * (0.68 + 0.5 * hash(vec2(mod(b, 97.0), mod(r, 97.0))));
    if (j < 1.0 || u < 1.0) c = vec3(74., 62., 52.); else if (j > 2.5) c *= 1.12;
    if (noise(h / 13.0 + 5.0) > 0.68) c = mix(vec3(150., 138., 116.), vec3(128., 116., 96.), g);
    return c / 255.0;
  }
  if (u_mat < 6.5) { // 焼けた岩：炙られて黒く締まり、縦に割れる。割れ目の奥に、冷めきらない赤が残る。
    float x = f.x + floor(noise(vec2(h.x / 6.0, h.y / 9.0)) * 5.0), u = mod(x, 9.0);
    vec3 c = vec3(78., 72., 70.) * (0.66 + 0.6 * hash(vec2(mod(floor(x / 9.0), 97.0), floor(mod(f.y, 960.0) / 14.0)))) * (0.9 + 0.2 * g);
    if (u < 1.0) c = f.y < 9.0 && noise(vec2(h.x / 20.0, 6.0)) > 0.6 ? vec3(150., 62., 28.) : vec3(24., 21., 21.); else if (u < 2.0) c *= 1.35;
    if (g > 0.95) c = vec3(136., 128., 122.);
    return c / 255.0;
  }
  // 積んだ骨：大腿の骨の端を並べた段と、頭蓋を並べた段を、交互に積む。
  float r = floor(f.y / 14.0), j = f.y - r * 14.0;
  vec3 b = mix(vec3(150., 138., 112.), vec3(182., 170., 142.), hash(vec2(floor(h.x / 4.0), mod(floor(f.y / 4.0), 97.0))));
  if (j < 7.0) {
    float u = mod(f.x + r * 3.0, 8.0) - 3.5, v = j - 3.0, q = length(vec2(u, v));
    if (q > 3.4) return vec3(40., 34., 28.) / 255.0;
    if (v < 1.0 && v > -1.5 && abs(abs(u) - 1.5) < 1.0) return vec3(34., 28., 24.) / 255.0;
    return b * (v > 1.0 ? 1.08 : v < -1.5 ? 0.66 : 0.92) / 255.0;
  }
  float i = floor(j / 3.5), u = mod(f.x + i * 2.0, 4.0), v = mod(j, 3.5);
  return (u < 1.0 || v < 1.0 ? vec3(52., 44., 34.) : b * (0.72 + 0.3 * hash(vec2(floor(h.x / 4.0), i + mod(r, 97.0))))) / 255.0;
}
void main() {
  vec4 c = texture(u_tex, v_uv);
  float s = length(v_g);
  // このピクセルでテクスチャをサンプリングした地面の点の高さ（平らな所はメッシュの高さ、坂は選んだ板の高さ）。
  float lz = v_w.z;
  // 傾いた面に焼いた地面のテクスチャをそのまま貼ると、ドットが斜めの筋に引き伸ばされた。地面の点（1 単位）ごとに、点の真ん中の高さの
  // 小さな平らな板として描く：画面のこの点に投影される板を、投影される点から求め直して探す。平らな所では、そのままのテクスチャと同じになる。
  // 板の高さは点の真ん中で測る（u_h）ので、隣り合うピクセルで同じ点を選ぶ。崖の壁と土台の石積みは、下でこの上から塗る。
  if (s > 1e-4) {
    vec2 d = u_r1.xy / dot(u_r1.xy, u_r1.xy);
    float z0 = plateZ(floor(v_w.xy));
    vec2 q0 = v_w.xy - d * u_zk * (v_w.z - z0);
    if (u_overlay > 0.0) c = ground(q0);
    else {
      // 板はどれも画面の縦の向き（d）にだけずれて投影されるので、このピクセルに投影されうる板は、投影される点を通る縦の向きの線にかかる点だけ。
      // その線の上の点を候補にし、板がこのピクセルに投影されるもののうち、カメラにいちばん近い（d の向きに進んだ）ものを選ぶ。
      // 坂が急な所では、板が重なるピクセルも、どの板も投影されない隙間もある。重ねるレイヤーは、ずれが一点に満たないので最初の見積もりで描く。
      vec2 ev = normalize(u_r1.xy), q = q0, gapq = q0;
      float best = -1e9, gap = 1e9, gapz = lz;
      // 板のずれは、傾きが急なほど大きい（点の数で s * zk / |r1| ほど）。急な所（崖の裾など）は候補を二点先まで広げる。
      // 線の上を半点ずつたどる（一点ずつだと、線が斜めにかすめる点を飛ばした）。
      int r = s * u_zk / length(u_r1.xy) > 0.6 ? 4 : 2;
      for (int i = -4; i <= 4; i++) {
        if (abs(i) > r) continue;
        vec2 cc = floor(q0 + ev * float(i) * 0.5);
        float h = plateZ(cc);
        vec2 qq = v_w.xy - d * u_zk * (v_w.z - h);
        float near = dot(cc, u_r1.xy);
        if (floor(qq) == cc) { if (near > best) { best = near; q = qq; lz = h; } }
        else {
          // 隙間（板と板のあいだの小さな段）は、いちばん近い板の点で埋める（点が縦に少し長くなる。斜めの筋にはしない）。
          vec2 o = max(max(cc - qq, qq - cc - 1.0), 0.0);
          float g = max(o.x, o.y);
          // 高さのコードには、このピクセルを投影する線が点 cc を通る所の高さ（候補の点 q0 + ev·i/2 の高さ）を書く（板の高さを書くと、隙間のピクセルが隣の点のマスになる）。
          if (g < gap) { gap = g; gapq = cc + 0.5; gapz = z0 + float(i) * 0.5 * length(u_r1.xy) / u_zk; }
        }
      }
      if (best < -1e8) { q = gapq; lz = gapz; }
      c = ground(q);
    }
  }
  // 高さのコード：1/256 刻みで、整数の部分を R（ZCODE_R から）、端数を G に書く。B は 1（ポストプロセスが地面のコードとして見る）。
  // 崖の壁と土台の石積みの上は、地面の点の網ではないので、網点をかけないコード（ふつうの上向き）を書く。
  float zq = floor(clamp(lz, 0.0, ${ZCODE_MAX.toFixed(1)}) * 256.0 + 0.5);
  oz = u_wall > 0.0 && v_wall.y > 0.15 && abs(v_wall.x) < HALF && s > 1e-4 ? vec4(128.0 / 255.0, 128.0 / 255.0, 1.0, 1.0)
    : vec4((${ZCODE_R.toFixed(1)} + floor(zq / 256.0)) / 255.0, mod(zq, 256.0) / 255.0, 1.0, 1.0);
  if (u_wall > 0.0 && v_wall.y > 0.15 && abs(v_wall.x) < HALF + 3.0 && s > 1e-4) {
    float v = v_wall.x, hard = v_wall.z;
    // 土台の石積み（硬さ PAD_HARD）は、手で積んだ石の崩れた縁にする（崖の柔らかい岩ほど崩す）。
    float soft = hard > ${(PAD_HARD - 0.5).toFixed(1)} ? 0.8 : clamp((0.5 - hard) / 0.14, 0.0, 1.0);
    // ドット絵に合わせて 1 単位ごとに区切った場所。
    vec2 cell = floor(v_w.xy);
    // 縁の細かい崩れ（壁の内側からの近さを揺らす。大きな欠けと小山は形で作る：CliffMap.lift）。壁の上では 1 が高さの数倍に
    // 引き伸ばされるので、壁へ垂れる側は小さく（大きくすると、つららのような縦の歯になった）、平らな所へはみ出す側は大きく揺らす。
    // 岩らしく、なめらかな揺れに 1 単位ごとのばらつきを混ぜる。
    float amp = 0.15 + 0.25 * soft;
    vec2 off = v < 0.0 ? vec2(11.0) : vec2(37.0);
    float e = (0.7 * noise(cell / 2.2 + off) + 0.3 * hash(cell + off) - 0.5) * 2.0 * amp;
    if (e > 0.0) e *= 4.0;
    float d = HALF - abs(v) + e;
    float aa = max(fwidth(v), 1e-3);
    bool pad = hard > ${(PAD_HARD - 0.5).toFixed(1)};
    // 土台の縁はドット絵に合わせてぼかさない（ぼかすと、作った絵のような柔らかい縁になった）。
    float wall = pad ? step(0.0, d) * step(0.15, v_wall.y) : smoothstep(-aa, aa, d) * smoothstep(0.15, 0.45, v_wall.y);
    vec2 up = v_g / s;
    // 土台の v は土手の幅で縮めた値で距離ではないので、サンプリングに使わない（土台の縁はぼかさないので、垂れ込む所もない）。
    if (abs(v) < HALF && wall < 1.0 && !pad) {
      // 壁へ垂れ込んだ所：すぐそばの平らな所（上の縁なら台の上、下の縁なら足元）のテクスチャをサンプリングする。
      vec2 p = v < 0.0 ? v_w.xy + up * (v + HALF + 1.0) : v_w.xy - up * (HALF - v + 1.0);
      c = ground(p);
    }
    if (wall > 0.0 && pad) {
      // 土台の下ろす所（render/lift.ts）。硬さの PAD_HARD を超えた分が石積みらしさ（0 は草の土手、1 は石積み）。
      // 模様は面の上の二つの向き（面に沿う横の向きと高さ）で区切る。面に沿う横の向きは、面が向く軸に直角な軸の座標で取る
      // （三次元のマスで区切ると、斜めの土手の面がマスを細かく切って、砂嵐のようになった。面の傾きから向きを出すと、メッシュの上で揺れて縞になった）。
      // 土手：すぐ上の平らな所の土と草の色を、1 単位ごとの点に崩して塗る（焼いた地面のテクスチャを引き伸ばすと、縦の縞になった）。
      // 石積み：畑から掘り出した形の違う石を、漆喰なしで組んだ空積み。石の間の隙間を暗くする。
      // 石を同じ高さの段に揃えると、整いすぎた横縞に見えた（段に揃えるのは聖堂や城の切り石）。石の形は、マスごとの石の芯からの近さで決める。
      // 石積みらしさが低い所では、土から石が所々のぞく。
      vec2 n = -up;
      float sAmt = clamp(hard - ${PAD_HARD.toFixed(1)}, 0.0, 1.0);
      float t = clamp((v + HALF) / (2.0 * HALF), 0.0, 1.0);
      vec2 f = vec2(abs(up.x) > abs(up.y) ? v_w.y : v_w.x, v_w.z);
      vec2 cw = floor(f);
      vec2 q = (cw + 0.5) / 2.6;
      vec2 ip = floor(q), fp = fract(q), id = ip;
      float f1 = 9.0, f2 = 9.0;
      for (int k = 0; k < 9; k++) {
        vec2 o = vec2(float(k % 3) - 1.0, float(k / 3) - 1.0);
        vec2 h = vec2(hash(ip + o), hash(ip + o + 17.3));
        vec2 r = o + 0.1 + h * 0.8 - fp;
        float dd = dot(r, r);
        if (dd < f1) { f2 = f1; f1 = dd; id = ip + o; } else if (dd < f2) f2 = dd;
      }
      float gap = sqrt(f2) - sqrt(f1);
      float stone = hash(id + 5.9);
      // 日の当たり方も 1 単位ごとに、数段の明るさに分け、段の境はマスごとにばらして混ぜる（なめらかに変えると、作った絵のように見えた）。
      float lit = floor(clamp(dot(n, u_sun) * 0.8 + 0.5, 0.0, 1.0) * 4.0 + hash(cw + 9.7)) / 4.0;
      float ks = mix(0.6, 0.92, lit) * (0.76 + stone * 0.36) * (gap < 0.16 ? 0.5 : gap < 0.32 ? 0.88 : 1.0);
      vec3 rockc = mix(vec3(112.0, 108.0, 100.0), vec3(122.0, 106.0, 86.0), hash(id + 3.1)) / 255.0;
      vec3 sw = rockc * ks;
      float moss = smoothstep(0.5, 0.85, noise(cw / 3.0 + 4.1) + (1.0 - t) * 0.4);
      sw = mix(sw, vec3(70.0, 82.0, 48.0) / 255.0 * ks * 1.1, moss * 0.55);
      // 土の色は、すぐ上の平らな所の数か所をならした色（一か所だけ引くと、面を下りる間その色が続いて縦の縞になった）。
      vec2 top = up * (HALF + 1.0) + v_w.xy, tg = vec2(-up.y, up.x);
      vec3 earth = vec3(0.0);
      for (int k = 0; k < 6; k++) earth += ground(top + tg * (float(k) * 2.0 - 5.0) + up * float(k % 2) * 2.0).rgb;
      earth /= 6.0;
      float dots = hash(cw + 41.0);
      vec3 ew = earth * mix(0.6, 0.92, lit) * (0.86 + dots * 0.22);
      // 土手から覗く石は、崩れて土の流れた下の方ほど多い。
      float show = step(hash(id + 1.7) * 0.7 + (1.0 - t) * 0.3, sAmt * 1.15);
      c.rgb = mix(c.rgb, mix(ew, sw, show), wall);
    } else if (wall > 0.0) {
      vec2 n = -up;
      // 模様は面の上のマス（面に沿う横の向きと高さ）で区切る。地面のマスで区切ると、斜めのメッシュの三角がマスを斜めに切って、三角の面に見えた。
      vec2 fc = floor(vec2(abs(up.x) > abs(up.y) ? v_w.y : v_w.x, v_w.z));
      // hash に入れるマスの番号は小さく丸める（世界の座標の大きさのまま sin に入れると、GPU によっては精度が落ちて規則的な模様になる）。
      // 丸める幅は、下の noise の 3 で割り切れ、同じ模様の繰り返しが目に付かない広さにする。
      vec2 hc = mod(fc, 1536.0);
      // 縦の筋：列ごとに長さとずれの違う筋。大きなむらは縦に長く。
      float run = floor((fc.y + hash(vec2(hc.x, 1.3)) * 6.0) / 5.0);
      float streak = hash(vec2(hc.x, run));
      float col = noise(vec2(hc.x / 3.0, fc.y / 8.0));
      // 岩の層：丘ごとの傾き（大きなむらで高さをずらす）、薄い層ごとの濃さ、層の途切れ、層の境の細い割れ目。
      // 傾きは壁の上の端で測る（壁の点で測ると、壁の厚みの中で一段ずれる所が出る）。層の番号は割り算の誤差で段を取り違えないよう、半分ずらして切る。
      float sl = fc.y + floor(noise((v_w.xy + up * (v + HALF)) / 300.0) * 40.0);
      float li = floor((sl + 0.5) / 3.0);
      float lh = hash(vec2(li, 3.7));
      float brk = step(0.35, noise(vec2(fc.x / 14.0, li * 3.1)));
      float band = lh > 0.55 ? (lh - 0.55) / 0.45 : 0.0;
      float seam = sl - li * 3.0 < 0.5 && hash(vec2(li, 9.1)) > 0.6 ? 1.0 : 0.0;
      float strong = 0.3 + 0.7 * smoothstep(0.42, 0.6, hard);
      float strata = 1.0 - strong * brk * (0.14 * band + 0.16 * seam);
      // 日の当たり方は数段に分け、段の境はマスごとにばらす（土台の石積みと同じ）。
      float lit = floor(clamp(dot(n, u_sun) * 0.8 + 0.5, 0.0, 1.0) * 4.0 + hash(hc + 9.7)) / 4.0;
      vec3 rock = vec3(132.0, 132.0, 128.0) / 255.0;
      float k = mix(0.58, 0.96, lit) * (col > 0.6 ? 1.1 : col > 0.38 ? 1.0 : 0.86) * (streak > 0.85 ? 1.1 : streak < 0.2 ? 0.86 : 1.0) * strata;
      // 岩に混ぜる土の色は、台の上の数か所をならした色（焼いた地面のテクスチャを引き伸ばすと、縦の縞になった）。
      // 拾うのは壁の上の端から、縁の白っぽい帯（cliffpaint.ts の rimAt）を越えたすぐ先：遠くで拾うと、段々に重なる崖では上の段の壁を拾う。
      // 縁が台の上へはみ出した所（v が -HALF より小さい）は、その点から測る（端から測ると縁の帯にかかる）。チャンクの外は、まわりのチャンクのテクスチャから拾う。
      vec2 top = up * (max(v + HALF, 0.0) + 3.0) + v_w.xy, tg = vec2(-up.y, up.x);
      vec3 earth = vec3(0.0);
      for (int k = 0; k < 6; k++) earth += ground(top + tg * (float(k) * 2.0 - 5.0) + up * float(k % 2)).rgb;
      earth /= 6.0;
      vec3 w = u_mat > 0.5 ? cut(fc, hc, sl) * mix(0.72, 1.0, lit) * (0.94 + 0.12 * streak) : mix(earth, rock, 0.75) * k;
      c.rgb = mix(c.rgb, w, wall);
    }
  }
  o = vec4(c.rgb * c.a, c.a);
  if (u_overlay == 2.) o += (1. - c.a) * vec4(128./255., 128./255., 0., 1.);
}`;

export type Pixels = { width: number; height: number; data: Uint8ClampedArray };

/** テクスチャはチャンクと一緒に捨てる。雪を溶かす間も、同じテクスチャならどのレイヤーで読んでも送り直さない。 */
export class ChunkImage {
  private tex?: WebGLTexture;
  private pixels: Pixels | null;
  constructor(pixels: Pixels) { this.pixels = pixels; }

  get ready(): boolean { return !!this.tex; }

  texture(gl: WebGL2RenderingContext): WebGLTexture {
    if (this.tex) return this.tex;
    if (!this.pixels) throw new Error('解放した地面の絵は使えません');
    const { width, height, data } = this.pixels;
    const tex = this.tex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);
    this.pixels = null;
    return tex;
  }

  dispose(gl: WebGL2RenderingContext): void {
    if (this.tex) gl.deleteTexture(this.tex);
    this.tex = undefined;
    this.pixels = null;
  }
}

export interface GlChunk {
  cx: number;
  cy: number;
  /** チャンクを焼き直すたびに変わる番号（テクスチャとメッシュを作り直す）。 */
  gen: number;
  img: ChunkImage | null;
}

/**
 * n：三角の頂点の番号の数（平らな所を大きな三角でまとめるので、チャンクごとに違う）。
 * h：点ごとの高さのテクスチャ（傾きのある点のないチャンクは null）。hStale：高さが変わって、h を作り直す。
 */
type Mesh = { buf: WebGLBuffer; idx: WebGLBuffer; h: WebGLTexture | null; hStale: boolean; gen: number; seen: number; n: number };

/** メッシュを使わないまま、このフレーム数を過ぎたら捨てる。 */
const KEEP_FRAMES = 120;

export class GroundGL {
  readonly canvas: HTMLCanvasElement | OffscreenCanvas;
  private readonly gl: WebGL2RenderingContext;
  private readonly prog: WebGLProgram;
  /** メッシュを作る時の作業用の配列（チャンクごとに作り直すので使い回す）。 */
  private readonly vtx = new Float32Array(MN * MN * STRIDE);
  private readonly ix = new Uint32Array((MN - 1) * (MN - 1) * 6);
  private readonly hv = new Float32Array(HN * HN);
  /** 描くチャンクを番号で引く（まわりのチャンクのテクスチャを渡すため。描くたびに作り直す）。 */
  private readonly byKey = new Map<number, GlChunk>();
  private readonly has = [0, 0, 0, 0, 0, 0, 0, 0];
  private blankTex: WebGLTexture | null = null;

  /** 高さテクスチャがない平地にバインドする。未設定だとブラウザが描画ごとに警告を出す。 */
  private blank(): WebGLTexture {
    if (this.blankTex) return this.blankTex;
    const gl = this.gl, t = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    return (this.blankTex = t);
  }
  private readonly loc: Record<string, WebGLUniformLocation | null> = {};
  private readonly aP: number;
  private readonly aG: number;
  private readonly aW: number;
  private readonly meshes = new Map<number, Mesh>();
  /** sweep を呼んだ回数（フレームの番号）。 */
  private frame = 0;

  private readonly vao: WebGLVertexArrayObject;

  /** 世界を替える時は地面の分だけ手放す。ポストプロセスと共有している描き場は次の世界でも使う。 */
  dispose(): void {
    const gl = this.gl;
    gl.deleteVertexArray(this.vao);
    gl.deleteProgram(this.prog);
    this.releaseView();
    gl.deleteTexture(this.blankTex);
    for (const m of this.meshes.values()) this.deleteMesh(m);
  }

  private deleteMesh(m: Mesh): void {
    this.gl.deleteBuffer(m.buf);
    this.gl.deleteBuffer(m.idx);
    this.gl.deleteTexture(m.h);
  }

  /** 崖の壁の材（zone.ts の WALL_*）。 */
  wall = 0;

  constructor(gl: WebGL2RenderingContext, private readonly lift: LiftField) {
    this.canvas = gl.canvas;
    this.gl = gl;
    this.vao = gl.createVertexArray()!;
    const p = program(gl, VS, FS);
    this.prog = p;
    for (const k of ['u_r0', 'u_r1', 'u_zk', 'u_size', 'u_y', 'u_org', 'u_tex', 'u_wall', 'u_sun', 'u_h', 'u_n0', 'u_n1', 'u_n2', 'u_n3', 'u_n4', 'u_n5', 'u_n6', 'u_n7', 'u_has0', 'u_has1', 'u_overlay', 'u_mat']) this.loc[k] = gl.getUniformLocation(p, k);
    this.aP = gl.getAttribLocation(p, 'a_p');
    this.aG = gl.getAttribLocation(p, 'a_g');
    this.aW = gl.getAttribLocation(p, 'a_wall');
  }

  /**
   * チャンクのテクスチャ（layer ごとに chunks[i].img）を、メッシュに貼って w×h の大きさで描く。m はワールド→描く先のピクセルの行列、zk は高さ 1 を何ピクセルに投影するか。
   * シーンに描画する地面だけ上下を返して保持する。水面・雪・崖の影は上端が y=0 になる向きで out に描く。
   * withZ なら、同じ一回で地面の点の高さのコード（ZCODE_R）も描き、次に地面を描くまで高さのテクスチャを保持する
   * （高さだけをもう一回描くと、坂の板を探す重い所を二度走らせることになる）。
   */
  render(layer: string, chunks: readonly GlChunk[], m: readonly number[], zk: number, w: number, h: number, box?: readonly number[], withZ = false, out?: WebGLFramebuffer): void {
    const gl = this.gl, cv = this.canvas;
    w = Math.max(1, Math.round(w)); h = Math.max(1, Math.round(h));
    gl.bindVertexArray(this.vao);
    if (!out) {
      const fb = this.zTarget();
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
      gl.drawBuffers([gl.COLOR_ATTACHMENT0, withZ ? gl.COLOR_ATTACHMENT1 : gl.NONE]);
    } else gl.bindFramebuffer(gl.FRAMEBUFFER, out);
    gl.viewport(0, out ? 0 : cv.height - h, w, h);
    // box（画面のピクセルの x0, y0, x1, y1）を渡されたら、その中だけを消して描く（コピーする側もその中しか読まない）。
    if (box) {
      gl.enable(gl.SCISSOR_TEST);
      gl.scissor(box[0], out ? box[1] : cv.height - box[3], box[2] - box[0], box[3] - box[1]);
    } else gl.disable(gl.SCISSOR_TEST);
    if (layer === 'f') gl.clearColor(128 / 255, 128 / 255, 0, 1);
    else gl.clearColor(0, 0, 0, 0);
    gl.clearDepth(1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.disable(gl.BLEND);
    gl.useProgram(this.prog);
    gl.uniform3f(this.loc.u_r0, m[0], m[2], m[4]);
    gl.uniform3f(this.loc.u_r1, m[1], m[3], m[5]);
    gl.uniform1f(this.loc.u_zk, zk);
    gl.uniform1f(this.loc.u_y, out ? -1 : 1);
    gl.uniform2f(this.loc.u_size, w, h);
    gl.uniform1i(this.loc.u_tex, 0);
    gl.uniform1i(this.loc.u_h, 1);
    for (let i = 0; i < 8; i++) gl.uniform1i(this.loc[`u_n${i}`], 2 + i);
    gl.uniform1f(this.loc.u_overlay, layer === 'f' ? 2 : layer === 'c' || layer === 'n' ? 0 : 1);
    const byKey = this.byKey;
    byKey.clear();
    for (const c of chunks) byKey.set(c.cx + c.cy * 4096, c);
    gl.activeTexture(gl.TEXTURE0);
    gl.enableVertexAttribArray(this.aP);
    gl.enableVertexAttribArray(this.aG);
    gl.enableVertexAttribArray(this.aW);
    // 地面のテクスチャ（c）と、雪の段の替わり目に重ねる新しい地面のテクスチャ（n）には崖の壁を描く。
    gl.uniform1f(this.loc.u_wall, layer === 'c' || layer === 'n' ? 1 : 0);
    gl.uniform2f(this.loc.u_sun, SUN_DIR[0], SUN_DIR[1]);
    gl.uniform1f(this.loc.u_mat, this.wall);
    for (const c of chunks) {
      if (!c.img) continue;
      const key = c.cx + c.cy * 4096;
      const mm = this.mesh(key, c);
      gl.bindBuffer(gl.ARRAY_BUFFER, mm.buf);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, mm.idx);
      gl.vertexAttribPointer(this.aP, 3, gl.FLOAT, false, STRIDE * 4, 0);
      gl.vertexAttribPointer(this.aG, 2, gl.FLOAT, false, STRIDE * 4, 12);
      gl.vertexAttribPointer(this.aW, 3, gl.FLOAT, false, STRIDE * 4, 20);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, mm.h ?? this.blank());
      const has = this.has;
      for (let i = 0; i < 8; i++) {
        const k = i < 4 ? i : i + 1, dx = (k % 3) - 1, dy = Math.floor(k / 3) - 1, nk = key + dx + dy * 4096, nc = byKey.get(nk);
        gl.activeTexture(gl.TEXTURE2 + i);
        // 隣接チャンクのテクスチャがない場合は u_has で参照を抑止する。自チャンクのテクスチャをバインドして形式を統一すると、
        // llvmpipe が隣の有無の組み合わせごとにシェーダーを作り直さずに済む。
        gl.bindTexture(gl.TEXTURE_2D, (nc?.img ?? c.img).texture(gl));
        has[i] = nc?.img ? 1 : nc ? 0.5 : 0;
      }
      gl.uniform4f(this.loc.u_has0, has[0], has[1], has[2], has[3]);
      gl.uniform4f(this.loc.u_has1, has[4], has[5], has[6], has[7]);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, c.img.texture(gl));
      gl.uniform2f(this.loc.u_org, c.cx * CHUNK, c.cy * CHUNK);
      gl.drawElements(gl.TRIANGLES, mm.n, gl.UNSIGNED_INT, 0);
    }
  }

  /** 高さは残し、色だけをコピーする。シーンの描画先は左上が原点なので、ここで上下を返す。 */
  blitColor(out: WebGLFramebuffer): void {
    const gl = this.gl, cv = this.canvas;
    gl.disable(gl.SCISSOR_TEST);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.zFb);
    gl.readBuffer(gl.COLOR_ATTACHMENT0);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, out);
    gl.blitFramebuffer(0, 0, cv.width, cv.height, 0, cv.height, cv.width, 0, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  get colorTexture(): WebGLTexture { return this.zTex![0]; }

  get heightTexture(): WebGLTexture | null {
    return this.zTex?.[1] ?? null;
  }

  /** 高さのコードも描く時の描画先（色・高さのコード・深度。canvas と同じ大きさ）。 */
  private zFb: WebGLFramebuffer | null = null;
  private zTex: [WebGLTexture, WebGLTexture] | null = null;
  private zDepth: WebGLRenderbuffer | null = null;
  private zSize = [0, 0];
  releaseView(): void {
    const gl = this.gl;
    gl.deleteFramebuffer(this.zFb);
    gl.deleteRenderbuffer(this.zDepth);
    this.zTex?.forEach(t => gl.deleteTexture(t));
    this.zFb = this.zDepth = this.zTex = null;
  }

  private zTarget(): WebGLFramebuffer {
    const gl = this.gl, cv = this.canvas;
    if (this.zFb && this.zSize[0] === cv.width && this.zSize[1] === cv.height) return this.zFb;
    if (!this.zFb) {
      this.zFb = gl.createFramebuffer()!;
      this.zTex = [gl.createTexture()!, gl.createTexture()!];
      this.zDepth = gl.createRenderbuffer()!;
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.zFb);
    this.zTex!.forEach((t, i) => {
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, cv.width, cv.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0);
    });
    gl.bindRenderbuffer(gl.RENDERBUFFER, this.zDepth);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, cv.width, cv.height);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, this.zDepth);
    this.zSize = [cv.width, cv.height];
    return this.zFb;
  }

  /**
   * 範囲にかかるチャンクのメッシュを、次に描く時に作り直させる（崖を片付けて高さが変わった時）。メッシュはチャンクのテクスチャを焼き直すまで待たない：
   * 待つと、人物は新しい高さに立つのに、地面は数フレーム古い高さのまま描かれる。
   */
  forget(x0: number, y0: number, x1: number, y1: number): void {
    // メッシュの点の傾きは隣の点（MESH 先）の高さからも測り、点ごとの高さのテクスチャはチャンクのまわり HM まで入れる（高さはキャッシュした点の間を
    // 補うので、その間隔 2 の分も）。その分広く見る。
    const R = Math.max(MESH, HM) + 2;
    const cx0 = Math.floor((x0 - R) / CHUNK), cx1 = Math.floor((x1 + R) / CHUNK);
    const cy0 = Math.floor((y0 - R) / CHUNK), cy1 = Math.floor((y1 + R) / CHUNK);
    for (let cy = cy0; cy <= cy1; cy++)
      for (let cx = cx0; cx <= cx1; cx++) {
        const mm = this.meshes.get(cx + cy * 4096);
        if (mm) { mm.gen = NaN; mm.hStale = true; }
      }
  }

  /** テクスチャと一緒に同じチャンクのメッシュを解放する。 */
  discard(cx: number, cy: number): void {
    const key = cx + cy * 4096, m = this.meshes.get(key);
    if (m) { this.deleteMesh(m); this.meshes.delete(key); }
  }

  /** しばらく使わなかったメッシュだけを捨てる。 */
  sweep(): void {
    const old = this.frame - KEEP_FRAMES;
    for (const [k, mm] of this.meshes) if (mm.seen < old) { this.deleteMesh(mm); this.meshes.delete(k); }
    this.frame++;
  }

  private mesh(key: number, c: GlChunk): Mesh {
    let mm = this.meshes.get(key);
    if (mm) mm.seen = this.frame;
    if (mm && mm.gen === c.gen) return mm;
    const gl = this.gl;
    const v = this.vtx, w: CliffWall = { d: 0, a: 0, v: 0, nx: 0, ny: 0, hard: 0.5 };
    const x0 = c.cx * CHUNK, y0 = c.cy * CHUNK, lift = this.lift;
    let n = 0, sloped = false;
    for (let j = 0; j < MN; j++)
      for (let i = 0; i < MN; i++) {
        let x = x0 + i * MESH, y = y0 + j * MESH, z = lift.atGrid(x, y);
        // 高さの傾き（壁の向き）。
        const gx = (lift.atGrid(x + MESH, y) - lift.atGrid(x - MESH, y)) / (MESH * 2);
        const gy = (lift.atGrid(x, y + MESH) - lift.atGrid(x, y - MESH)) / (MESH * 2);
        lift.wallGrid(x, y, w);
        // 壁の上と下の折れ目の近くの点は、折れ目の上へ寄せる。メッシュの三角が折れ目をまたぐと、壁の縁がのこぎりの歯になる。
        // 寄せるのは等高線に直角に、目の間隔の半分より短く：並びは入れ替わらず、三角は裏返らない。
        // 土台の石積み（硬さ PAD_HARD から）は v を土手の幅で縮めて入れているので、距離として寄せられない。寄せない。
        if (i > 0 && j > 0 && i < MN - 1 && j < MN - 1 && w.a > SNAP_A && w.hard < PAD_SOFT) {
          const crease = Math.abs(w.v - WALL_TOP) < SNAP ? WALL_TOP : Math.abs(w.v - WALL_BOT) < SNAP ? WALL_BOT : NaN;
          if (crease === crease) {
            x += w.nx * (w.v - crease); y += w.ny * (w.v - crease);
            z = lift.exact(x, y, w);
          }
        }
        if (gx !== 0 || gy !== 0) sloped = true;
        v[n++] = x; v[n++] = y; v[n++] = z; v[n++] = gx; v[n++] = gy; v[n++] = w.v; v[n++] = w.a; v[n++] = w.hard;
      }
    const ix = this.ix;
    let m = 0;
    const flat = flatBlock(v, 0, 0, MN - 1);
    if (flat) m = fan(ix, m, 0, 0, MN - 1);
    else
      for (let bj = 0; bj < MN - 1; bj += BLOCK)
        for (let bi = 0; bi < MN - 1; bi += BLOCK) {
          if (flatBlock(v, bi, bj, BLOCK)) { m = fan(ix, m, bi, bj, BLOCK); continue; }
          // 目ごとの二つの三角は、高さの差の小さい方の対角線で分ける（壁では等高線に沿う向き）。
          // 等高線を横切る対角線で分けると、三角が壁の折れ目をまたいで、縁が歯のようにぎざぎざになる。
          for (let j = bj; j < bj + BLOCK; j++)
            for (let i = bi; i < bi + BLOCK; i++) {
              const a = i + j * MN, b = a + 1, c2 = a + MN, d = c2 + 1;
              if (Math.abs(v[a * STRIDE + 2] - v[d * STRIDE + 2]) < Math.abs(v[b * STRIDE + 2] - v[c2 * STRIDE + 2])) {
                ix[m++] = a; ix[m++] = b; ix[m++] = d;
                ix[m++] = a; ix[m++] = d; ix[m++] = c2;
              } else {
                ix[m++] = a; ix[m++] = b; ix[m++] = c2;
                ix[m++] = b; ix[m++] = d; ix[m++] = c2;
              }
            }
        }
    if (!mm) this.meshes.set(key, (mm = { buf: gl.createBuffer()!, idx: gl.createBuffer()!, h: null, hStale: false, gen: c.gen, seen: this.frame, n: 0 }));
    mm.gen = c.gen;
    mm.n = m;
    // 傾きのある点が一つもないチャンクは、坂の板を描かない（高さの傾きが 0）ので、点ごとの高さのテクスチャを作らない。平らなチャンクでも、縁の点は
    // 隣のチャンクの坂で傾くことがあり、そこでは隣の点の高さも要るので作る。高さのテクスチャは、高さが変わった時（forget）だけ作り直す
    // （チャンクのテクスチャを焼き直すたびに作ると、雪や足跡の焼き直しのたびに重くなった）。
    if (!sloped) {
      if (mm.h) { gl.deleteTexture(mm.h); mm.h = null; }
    } else if (!mm.h || mm.hStale) this.heights(mm, x0, y0);
    mm.hStale = false;

    gl.bindBuffer(gl.ARRAY_BUFFER, mm.buf);
    gl.bufferData(gl.ARRAY_BUFFER, v, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, mm.idx);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, ix.subarray(0, m), gl.STATIC_DRAW);
    return mm;
  }

  /** チャンク (x0, y0) の、点ごとの点の真ん中の高さのテクスチャ（まわり HM まで）を作って mm.h に入れる。 */
  private heights(mm: Mesh, x0: number, y0: number): void {
    const gl = this.gl, hv = this.hv, lift = this.lift;
    for (let j = 0; j < HN; j++) for (let i = 0; i < HN; i++) hv[i + j * HN] = lift.at(x0 - HM + i + 0.5, y0 - HM + j + 0.5);
    gl.activeTexture(gl.TEXTURE1);
    if (!mm.h) {
      mm.h = gl.createTexture()!;
      gl.bindTexture(gl.TEXTURE_2D, mm.h);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    } else gl.bindTexture(gl.TEXTURE_2D, mm.h);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R32F, HN, HN, 0, gl.RED, gl.FLOAT, hv);
    gl.activeTexture(gl.TEXTURE0);
  }

}

/**
 * メッシュの (i0, j0) から n 目四方の区画が平らか：どの点も同じ高さで、壁の立ち具合が折れ目へ寄せる値（SNAP_A）以下。
 * そこでは、壁の塗り（立ち具合 0.15 より上）も寄せた点もないので、大きな三角で描いても描画結果は同じになる。
 */
export function flatBlock(v: Float32Array, i0: number, j0: number, n: number): boolean {
  const z = v[(i0 + j0 * MN) * STRIDE + 2];
  for (let j = j0; j <= j0 + n; j++)
    for (let i = i0; i <= i0 + n; i++) {
      const o = (i + j * MN) * STRIDE;
      if (v[o + 2] !== z || v[o + 6] > SNAP_A) return false;
    }
  return true;
}

/** (i0, j0) から n 目四方の区画を、真ん中の点と縁の点を順に結ぶ扇の三角で ix の m から書き、書き終えた所を返す。 */
export function fan(ix: Uint32Array, m: number, i0: number, j0: number, n: number): number {
  const ctr = i0 + n / 2 + (j0 + n / 2) * MN;
  let prev = i0 + j0 * MN;
  const step = (i: number, j: number): void => {
    const cur = i + j * MN;
    ix[m++] = ctr; ix[m++] = prev; ix[m++] = cur;
    prev = cur;
  };
  for (let i = i0 + 1; i <= i0 + n; i++) step(i, j0);
  for (let j = j0 + 1; j <= j0 + n; j++) step(i0 + n, j);
  for (let i = i0 + n - 1; i >= i0; i--) step(i, j0 + n);
  for (let j = j0 + n - 1; j >= j0; j--) step(i0, j);
  return m;
}
