// 地面の塊を、見た目の高さ（lift.ts）に持ち上げた網に貼って描く（WebGL）。崖の高い側は持ち上がり、壁は等高線の上に立つ。
// 画面に写す決まりはカメラと同じ（平らな地面の行列に、高さの分だけ画面の上へずらす）。奥を向いた崖の壁は、手前の台に
// 隠れて見えない（近さの絵で、カメラに近い面を残す）。焼いた塊の絵（地面・崖の日の影・照り返し・流れ）を同じ網に貼る。
// 描いた絵は、呼んだ側が drawImage で写す。
import { CHUNK } from './chunk';
import { CLIFF_WALL, type CliffWall } from '../world/cliffs';
import { PAD_HARD, type LiftField } from './lift';

// 網を作る繰り返しで使うので、手元に写す（Vitest で読み込んだ値を使うたびに問い合わせる形にされないように）。
const PAD_SOFT = PAD_HARD - 0.5;
import { SUN_DIR } from './sun';

/** 網の目の間隔（ワールドの単位）。崖の壁（幅 6）を二目以上で受ける。 */
const MESH = 2, MN = CHUNK / MESH + 1;
/** 壁の上と下の折れ目（等高線からの距離）。そこから SNAP より近い網の点を折れ目へ寄せる（立ち具合が SNAP_A より大きい壁だけ）。 */
const WALL_TOP = -CLIFF_WALL / 2, WALL_BOT = CLIFF_WALL / 2, SNAP = MESH * 0.5, SNAP_A = 0.05;
/**
 * 平らな所をまとめる区画の目の数。区画の網の点がどれも同じ高さで壁でもなければ、区画の縁の点を、真ん中の点から扇のように
 * 結んだ三角だけで描く（世界のおよそ九割が平らで、そこを目ごとの細かい三角で描くと、GPU が同じ平面を何万もの三角で描くことになる）。
 * 縁の点を一つも飛ばさないので、隣の細かい網とのあいだに隙間はできない。塊がまるごと平らなら、塊を一つの扇にする。
 */
const BLOCK = 16;
/** 点（1 単位）ごとの、点の真ん中の地面の高さの絵（塊ごと。まわり HM の分も入れる）。 */
const HM = 8, HN = CHUNK + HM * 2;

/** 網の頂点一つの数の個数：位置 x, y, 高さ、高さの傾き x, y、壁の等高線からの距離・立ち具合・岩の硬さ（CliffWall）。 */
const STRIDE = 8;

/**
 * 面の向きの絵の地面の画素に書く、地面の点の高さの印（仕上げの post.ts が読む）。R が ZCODE_R + 高さの整数の部分、G が端数（1/256 刻み）、B が 255。
 * 物の面の向きは長さ 1 なので、B が 255（上向き）なら R はほぼ 128 で、ZCODE_R より大きくはならない。高さは ZCODE_MAX まで。
 */
export const ZCODE_R = 159, ZCODE_MAX = 255 - ZCODE_R;

const VS = `#version 300 es
in vec3 a_p;
in vec2 a_g;
in vec3 a_wall;
uniform vec3 u_r0;
uniform vec3 u_r1;
uniform float u_zk;
uniform vec2 u_size;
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
  gl_Position = vec4(sx / u_size.x * 2.0 - 1.0, 1.0 - sy / u_size.y * 2.0, depth, 1.0);
}`;

// 壁（高さが急に変わる所）は、焼いた地面の絵を引き伸ばすと柵のような縦縞になったので、ここで岩として塗る：
// 縦の筋（列ごとに長さの違う筋）と横の岩の層、日の向きで明るさを数段に変える。
// 壁かどうかは、等高線からの距離（網の上で直線に近い）で決める。傾きで決めると、縁が網の三角に沿ってのこぎりの歯になった。
// ただ、その境をそのまま使うと定規で引いた線になったので、上と下の縁を岩の硬さに合わせて細かく崩す（柔らかいほど大きく）：
// 壁の色が平らな所へはみ出し（欠けた岩・落ちた欠片）、平らな所の色が壁へ垂れ込む（縁の土・足元に寄った土）。
// 垂れ込んだ所は、引き伸ばした壁の絵でなく、すぐそばの平らな所の絵を写す。
// 岩の層は、高さで一本の濃い線にすると壁を横切る黒い帯に見えたので、薄い層を何枚も重ね、層ごとに濃さを変え、所々で途切れさせ、
// 丘ごとに少し傾ける。硬い岩ほど層がはっきり出る。
const FS = `#version 300 es
precision highp float;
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
// まわりの八つの塊の絵（坂の板が塊の外にかかる時に引く）。順は (-1,-1) (0,-1) (1,-1) (-1,0) (1,0) (-1,1) (0,1) (1,1)。
// u_has は、1 が絵がある、0.5 が描く塊に入っているがこの層の絵がない（重ねる物がない）、0 が描く塊に入っていない（分からない）。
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
// 重ねる層（崖の影・流れ・照り返し）か。まわりの塊にその層の絵がなければ、そこには何も重ねない。
uniform float u_overlay;
layout(location = 0) out vec4 o;
// この画素に描いた地面の点の高さの印（ZCODE_R。render の withZ で描く時だけ受け取る）。
layout(location = 1) out vec4 oz;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
const float HALF = ${(CLIFF_WALL / 2).toFixed(1)};
/** 世界の点 q の、焼いた地面の絵（塊の外はまわりの塊の絵）。まわりの塊の絵がなければ、画素のその場の絵。 */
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
  // 重ねる層で、隣にその層の絵がないと分かっていれば何も重ねない。分からなければ、画素のその場の絵。
  return u_overlay > 0.0 && has > 0.25 ? vec4(0.0) : texture(u_tex, v_uv);
}
/** 点 c（点の左下の隅）の真ん中の高さ。 */
float plateZ(vec2 c) {
  return texture(u_h, (c + 0.5 - u_org + ${HM.toFixed(1)}) / ${HN.toFixed(1)}).r;
}
void main() {
  vec4 c = texture(u_tex, v_uv);
  float s = length(v_g);
  // この画素に絵を引いた地面の点の高さ（平らな所は網の高さ、坂は選んだ板の高さ）。
  float lz = v_w.z;
  // 傾いた面に焼いた地面の絵をそのまま貼ると、ドットが斜めの筋に引き伸ばされた。地面の点（1 単位）ごとに、点の真ん中の高さの
  // 小さな平らな板として描く：画面のこの点に写る板を、写る点から求め直して探す。平らな所では、そのままの絵と同じになる。
  // 板の高さは点の真ん中で測る（u_h）ので、隣り合う画素で同じ点を選ぶ。崖の壁と土台の石積みは、下でこの上から塗る。
  if (s > 1e-4) {
    vec2 d = u_r1.xy / dot(u_r1.xy, u_r1.xy);
    float z0 = plateZ(floor(v_w.xy));
    vec2 q0 = v_w.xy - d * u_zk * (v_w.z - z0);
    if (u_overlay > 0.0) c = ground(q0);
    else {
      // 板はどれも画面の縦の向き（d）にだけずれて写るので、この画素に写りうる板は、写る点を通る縦の向きの線にかかる点だけ。
      // その線の上の点を候補にし、板がこの画素に写るもののうち、カメラにいちばん近い（d の向きに進んだ）ものを選ぶ。
      // 坂が急な所では、板が重なる画素も、どの板も写らない隙間もある。重ねる層は、ずれが一点に満たないので最初の見積もりで描く。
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
          // 高さの印には、この画素を写す線が点 cc を通る所の高さ（候補の点 q0 + ev·i/2 の高さ）を書く（板の高さを書くと、隙間の画素が隣の点の升になる）。
          if (g < gap) { gap = g; gapq = cc + 0.5; gapz = z0 + float(i) * 0.5 * length(u_r1.xy) / u_zk; }
        }
      }
      if (best < -1e8) { q = gapq; lz = gapz; }
      c = ground(q);
    }
  }
  // 高さの印：1/256 刻みで、整数の部分を R（ZCODE_R から）、端数を G に書く。B は 1（仕上げが地面の印として見る）。
  // 崖の壁と土台の石積みの上は、地面の点の網ではないので、網点をかけない印（ふつうの上向き）を書く。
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
    // 土台の v は土手の幅で縮めた値で距離ではないので、写さない（土台の縁はぼかさないので、垂れ込む所もない）。
    if (abs(v) < HALF && wall < 1.0 && !pad) {
      // 壁へ垂れ込んだ所：すぐそばの平らな所（上の縁なら台の上、下の縁なら足元）の絵を写す。
      vec2 p = v < 0.0 ? v_w.xy + up * (v + HALF + 1.0) : v_w.xy - up * (HALF - v + 1.0);
      c = ground(p);
    }
    if (wall > 0.0 && pad) {
      // 土台の下ろす所（render/lift.ts）。硬さの PAD_HARD を超えた分が石積みらしさ（0 は草の土手、1 は石積み）。
      // 模様は面の上の二つの向き（面に沿う横の向きと高さ）で区切る。面に沿う横の向きは、面が向く軸に直角な軸の座標で取る
      // （三次元の升で区切ると、斜めの土手の面が升を細かく切って、砂嵐のようになった。面の傾きから向きを出すと、網の上で揺れて縞になった）。
      // 土手：すぐ上の平らな所の土と草の色を、1 単位ごとの点に崩して塗る（焼いた地面の絵を引き伸ばすと、縦の縞になった）。
      // 石積み：畑から掘り出した形の違う石を、漆喰なしで組んだ空積み。石の間の隙間を暗くする。
      // 石を同じ高さの段に揃えると、整いすぎた横縞に見えた（段に揃えるのは聖堂や城の切り石）。石の形は、升ごとの石の芯からの近さで決める。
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
      // 日の当たり方も 1 単位ごとに、数段の明るさに分け、段の境は升ごとにばらして混ぜる（なめらかに変えると、作った絵のように見えた）。
      float lit = floor(clamp(dot(n, u_sun) * 0.8 + 0.5, 0.0, 1.0) * 4.0 + hash(cw + 9.7)) / 4.0;
      float ks = mix(0.6, 0.92, lit) * (0.76 + stone * 0.36) * (gap < 0.16 ? 0.5 : gap < 0.32 ? 0.88 : 1.0);
      vec3 rockc = mix(vec3(112.0, 108.0, 100.0), vec3(122.0, 106.0, 86.0), hash(id + 3.1)) / 255.0;
      vec3 sw = rockc * ks;
      float moss = smoothstep(0.5, 0.85, noise(cw / 3.0 + 4.1) + (1.0 - t) * 0.4);
      sw = mix(sw, vec3(70.0, 82.0, 48.0) / 255.0 * ks * 1.1, moss * 0.55);
      // 土の色は、すぐ上の平らな所の数か所をならした色（一か所を写すと、面を下りる間その色が続いて縦の縞になった）。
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
      // 模様は面の上の升（面に沿う横の向きと高さ）で区切る。地面の升で区切ると、斜めの網の三角が升を斜めに切って、三角の面に見えた。
      vec2 fc = floor(vec2(abs(up.x) > abs(up.y) ? v_w.y : v_w.x, v_w.z));
      // hash に入れる升の番号は小さく丸める（世界の座標の大きさのまま sin に入れると、GPU によっては精度が落ちて規則的な模様になる）。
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
      // 日の当たり方は数段に分け、段の境は升ごとにばらす（土台の石積みと同じ）。
      float lit = floor(clamp(dot(n, u_sun) * 0.8 + 0.5, 0.0, 1.0) * 4.0 + hash(hc + 9.7)) / 4.0;
      vec3 rock = vec3(132.0, 132.0, 128.0) / 255.0;
      float k = mix(0.58, 0.96, lit) * (col > 0.6 ? 1.1 : col > 0.38 ? 1.0 : 0.86) * (streak > 0.85 ? 1.1 : streak < 0.2 ? 0.86 : 1.0) * strata;
      // 岩に混ぜる土の色は、台の上の数か所をならした色（焼いた地面の絵を引き伸ばすと、縦の縞になった）。
      // 拾うのは壁の上の端から、縁の白っぽい帯（cliffpaint.ts の rimAt）を越えたすぐ先：遠くで拾うと、段々に重なる崖では上の段の壁を拾う。
      // 縁が台の上へはみ出した所（v が -HALF より小さい）は、その点から測る（端から測ると縁の帯にかかる）。塊の外は、まわりの塊の絵から拾う。
      vec2 top = up * (max(v + HALF, 0.0) + 3.0) + v_w.xy, tg = vec2(-up.y, up.x);
      vec3 earth = vec3(0.0);
      for (int k = 0; k < 6; k++) earth += ground(top + tg * (float(k) * 2.0 - 5.0) + up * float(k % 2)).rgb;
      earth /= 6.0;
      vec3 w = mix(earth, rock, 0.75) * k;
      c.rgb = mix(c.rgb, w, wall);
    }
  }
  o = vec4(c.rgb * c.a, c.a);
}`;

/** 塊の絵（焼いた canvas）と、その網。 */
export interface GlChunk {
  cx: number;
  cy: number;
  /** 塊を焼き直すたびに変わる番号（絵と網を作り直す）。 */
  gen: number;
  img: HTMLCanvasElement | null;
}

type Tex = { tex: WebGLTexture; gen: number; src: HTMLCanvasElement; seen: number };
/**
 * n：三角の頂点の番号の数（平らな所を大きな三角でまとめるので、塊ごとに違う）。
 * h：点ごとの高さの絵（傾きのある点のない塊は null）。hStale：高さが変わって、h を作り直す。
 */
type Mesh = { buf: WebGLBuffer; idx: WebGLBuffer; h: WebGLTexture | null; hStale: boolean; gen: number; seen: number; n: number };

/**
 * 何フレーム使わなければ、塊の絵と網を捨てるか。流れ・照り返しの絵は、カメラが動いた時などにしか描かないので、
 * 一フレーム使わないだけで捨てると、描くたびに GPU へ送り直すことになる。
 */
const KEEP_FRAMES = 120;

export class GroundGL {
  readonly canvas: HTMLCanvasElement;
  private readonly gl: WebGL2RenderingContext;
  private readonly prog: WebGLProgram;
  /** 網を作る時の下書き（塊ごとに作り直すので使い回す）。 */
  private readonly vtx = new Float32Array(MN * MN * STRIDE);
  private readonly ix = new Uint32Array((MN - 1) * (MN - 1) * 6);
  private readonly hv = new Float32Array(HN * HN);
  /** 描く塊を番号で引く（まわりの塊の絵を渡すため。描くたびに作り直す）。 */
  private readonly byKey = new Map<number, GlChunk>();
  private readonly has = [0, 0, 0, 0, 0, 0, 0, 0];
  private blankTex: WebGLTexture | null = null;

  /** 何もない 1×1 の絵（渡す絵のない単位に結ぶ。何も結ばない単位があると、ブラウザが描くたびに警告を出す）。 */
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
  private readonly texes = new Map<string, Tex>();
  /** sweep を呼んだ回数（フレームの番号）。 */
  private frame = 0;

  /** WebGL の文脈を失った（GPU の立て直しなど）。失った文脈では何も描けないので、呼ぶ側は平らな地面に戻す。 */
  lost = false;

  /** 文脈を手放す（世界を替えて地面を作り直す時。ブラウザが一度に持てる文脈の数には限りがある）。 */
  dispose(): void {
    this.lost = true;
    this.gl.getExtension('WEBGL_lose_context')?.loseContext();
  }

  static create(lift: LiftField): GroundGL | null {
    try {
      const cv = document.createElement('canvas');
      const gl = cv.getContext('webgl2', { antialias: false, alpha: true, depth: true, stencil: false, premultipliedAlpha: true, preserveDrawingBuffer: false });
      if (!gl) return null;
      return new GroundGL(cv, gl, lift);
    } catch {
      return null;
    }
  }

  private constructor(cv: HTMLCanvasElement, gl: WebGL2RenderingContext, private readonly lift: LiftField) {
    this.canvas = cv;
    this.gl = gl;
    cv.addEventListener('webglcontextlost', () => { this.lost = true; });
    const sh = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? 'shader');
      return s;
    };
    const p = gl.createProgram()!;
    gl.attachShader(p, sh(gl.VERTEX_SHADER, VS));
    gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FS));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) ?? 'program');
    this.prog = p;
    for (const k of ['u_r0', 'u_r1', 'u_zk', 'u_size', 'u_org', 'u_tex', 'u_wall', 'u_sun', 'u_h', 'u_n0', 'u_n1', 'u_n2', 'u_n3', 'u_n4', 'u_n5', 'u_n6', 'u_n7', 'u_has0', 'u_has1', 'u_overlay']) this.loc[k] = gl.getUniformLocation(p, k);
    this.aP = gl.getAttribLocation(p, 'a_p');
    this.aG = gl.getAttribLocation(p, 'a_g');
    this.aW = gl.getAttribLocation(p, 'a_wall');
  }

  /**
   * 塊の絵（layer ごとに chunks[i].img）を、網に貼って w×h の大きさで描く。m はワールド→描く先の画素の行列、zk は高さ 1 を何画素に写すか。
   * 描いた絵は canvas の左上 w×h にある。withZ なら、同じ一回で地面の点の高さの印（ZCODE_R）も描いておき、次に描くまで copyZ で canvas に写せる
   * （高さだけをもう一回描くと、坂の板を探す重い所を二度走らせることになる）。
   */
  render(layer: string, chunks: readonly GlChunk[], m: readonly number[], zk: number, w: number, h: number, box?: readonly number[], withZ = false): void {
    const gl = this.gl, cv = this.canvas;
    w = Math.max(1, Math.round(w)); h = Math.max(1, Math.round(h));
    if (cv.width < w || cv.height < h) { cv.width = Math.max(cv.width, w); cv.height = Math.max(cv.height, h); }
    if (withZ) {
      const fb = this.zTarget();
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
      gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
    } else gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.zArea = withZ ? [w, h] : null;
    gl.viewport(0, cv.height - h, w, h);
    // box（画面の画素の x0, y0, x1, y1）を渡されたら、その中だけを消して描く（写す側もその中しか読まない）。
    if (box) {
      gl.enable(gl.SCISSOR_TEST);
      gl.scissor(box[0], cv.height - box[3], box[2] - box[0], box[3] - box[1]);
    } else gl.disable(gl.SCISSOR_TEST);
    gl.clearColor(0, 0, 0, 0);
    gl.clearDepth(1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.disable(gl.BLEND);
    gl.useProgram(this.prog);
    gl.uniform3f(this.loc.u_r0, m[0], m[2], m[4]);
    gl.uniform3f(this.loc.u_r1, m[1], m[3], m[5]);
    gl.uniform1f(this.loc.u_zk, zk);
    gl.uniform2f(this.loc.u_size, w, h);
    gl.uniform1i(this.loc.u_tex, 0);
    gl.uniform1i(this.loc.u_h, 1);
    for (let i = 0; i < 8; i++) gl.uniform1i(this.loc[`u_n${i}`], 2 + i);
    gl.uniform1f(this.loc.u_overlay, layer === 'c' || layer === 'n' ? 0 : 1);
    const byKey = this.byKey;
    byKey.clear();
    for (const c of chunks) byKey.set(c.cx + c.cy * 4096, c);
    gl.activeTexture(gl.TEXTURE0);
    gl.enableVertexAttribArray(this.aP);
    gl.enableVertexAttribArray(this.aG);
    gl.enableVertexAttribArray(this.aW);
    // 地面の絵（c）と、雪の段の替わり目に重ねる新しい地面の絵（n）には崖の壁を描く。
    gl.uniform1f(this.loc.u_wall, layer === 'c' || layer === 'n' ? 1 : 0);
    gl.uniform2f(this.loc.u_sun, SUN_DIR[0], SUN_DIR[1]);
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
        gl.bindTexture(gl.TEXTURE_2D, nc?.img ? this.texture(`${layer}:${nk}`, nc.gen, nc.img) : this.blank());
        has[i] = nc?.img ? 1 : nc ? 0.5 : 0;
      }
      gl.uniform4f(this.loc.u_has0, has[0], has[1], has[2], has[3]);
      gl.uniform4f(this.loc.u_has1, has[4], has[5], has[6], has[7]);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.texture(`${layer}:${key}`, c.gen, c.img));
      gl.uniform2f(this.loc.u_org, c.cx * CHUNK, c.cy * CHUNK);
      gl.drawElements(gl.TRIANGLES, mm.n, gl.UNSIGNED_INT, 0);
    }
    if (withZ) this.blit(0);
  }

  /** render の withZ で描いた地面の色（0）か高さの印（1）を、canvas の同じ所へ写す。 */
  private blit(att: number): void {
    const gl = this.gl, cv = this.canvas;
    gl.disable(gl.SCISSOR_TEST);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.zFb);
    gl.readBuffer(gl.COLOR_ATTACHMENT0 + att);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null);
    gl.blitFramebuffer(0, 0, cv.width, cv.height, 0, 0, cv.width, cv.height, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  /**
   * いちばん最後に withZ で描いた地面の点の高さの印を canvas の左上に写し、その大きさ（w, h）を返す。
   * そのあとにほかの層を描いていれば（canvas を描き替えたので）、写さずに null。
   */
  copyZ(): readonly number[] | null {
    if (!this.zArea) return null;
    this.blit(1);
    return this.zArea;
  }

  /** 高さの印も描く時の描き先（色・高さの印・近さ。canvas と同じ大きさ）。 */
  private zFb: WebGLFramebuffer | null = null;
  private zTex: [WebGLTexture, WebGLTexture] | null = null;
  private zDepth: WebGLRenderbuffer | null = null;
  private zSize = [0, 0];
  /** いちばん最後に描いた層を withZ で描いていれば、その大きさ。 */
  private zArea: number[] | null = null;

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
   * 範囲にかかる塊の網を、次に描く時に作り直させる（崖を片付けて高さが変わった時）。網は塊の絵を焼き直すまで待たない：
   * 待つと、人物は新しい高さに立つのに、地面は数フレーム古い高さのまま描かれる。
   */
  forget(x0: number, y0: number, x1: number, y1: number): void {
    // 網の点の傾きは隣の点（MESH 先）の高さからも測り、点ごとの高さの絵は塊のまわり HM まで入れる（高さは覚えた点の間を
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

  /** 塊の layer の絵を、描く前に渡しておく。まだ渡していなかった（いま渡した）なら true。 */
  prime(layer: string, c: GlChunk): boolean {
    const t = this.texes.get(`${layer}:${c.cx + c.cy * 4096}`);
    if (!c.img) return false;
    // 渡してある絵は、溶かし始めるまで捨てられないよう、使った印を付ける（待つ間は n の層を描かないので）。
    if (t && t.gen === c.gen && t.src === c.img) { t.seen = this.frame; return false; }
    this.texture(`${layer}:${c.cx + c.cy * 4096}`, c.gen, c.img);
    return true;
  }

  /** 塊 (cx, cy) の layer from の絵を、layer to の絵として使う（同じ絵を渡し直さない）。to にあった絵は捨てる。 */
  retag(from: string, to: string, cx: number, cy: number): void {
    const key = cx + cy * 4096, t = this.texes.get(`${from}:${key}`);
    if (!t) return;
    const old = this.texes.get(`${to}:${key}`);
    if (old) this.gl.deleteTexture(old.tex);
    this.texes.set(`${to}:${key}`, t);
    this.texes.delete(`${from}:${key}`);
  }

  /** しばらく（KEEP_FRAMES）使わなかった塊の絵と網を捨てる（呼ぶ側が一フレームに一度）。 */
  sweep(): void {
    const gl = this.gl, old = this.frame - KEEP_FRAMES;
    for (const [k, t] of this.texes) if (t.seen < old) { gl.deleteTexture(t.tex); this.texes.delete(k); }
    for (const [k, mm] of this.meshes) if (mm.seen < old) { gl.deleteBuffer(mm.buf); gl.deleteBuffer(mm.idx); if (mm.h) gl.deleteTexture(mm.h); this.meshes.delete(k); }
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
        // 壁の上と下の折れ目の近くの点は、折れ目の上へ寄せる。網の三角が折れ目をまたぐと、壁の縁がのこぎりの歯になる。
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
    // 傾きのある点が一つもない塊は、坂の板を描かない（高さの傾きが 0）ので、点ごとの高さの絵を作らない。平らな塊でも、縁の点は
    // 隣の塊の坂で傾くことがあり、そこでは隣の点の高さも要るので作る。高さの絵は、高さが変わった時（forget）だけ作り直す
    // （塊の絵を焼き直すたびに作ると、雪や足跡の焼き直しのたびに重くなった）。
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

  /** 塊 (x0, y0) の、点ごとの点の真ん中の高さの絵（まわり HM まで）を作って mm.h に入れる。 */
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

  private texture(key: string, gen: number, img: HTMLCanvasElement): WebGLTexture {
    const gl = this.gl;
    let t = this.texes.get(key);
    if (t) t.seen = this.frame;
    if (t && t.gen === gen && t.src === img) return t.tex;
    if (!t) {
      const tex = gl.createTexture()!;
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      this.texes.set(key, (t = { tex, gen, src: img, seen: this.frame }));
    }
    t.gen = gen; t.src = img;
    gl.bindTexture(gl.TEXTURE_2D, t.tex);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    return t.tex;
  }
}

/**
 * 網の (i0, j0) から n 目四方の区画が平らか：どの点も同じ高さで、壁の立ち具合が折れ目へ寄せる値（SNAP_A）以下。
 * そこでは、壁の塗り（立ち具合 0.15 より上）も寄せた点もないので、大きな三角で描いても絵は同じになる。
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
