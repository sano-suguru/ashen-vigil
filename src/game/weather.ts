// 天気の移り変わり。天気は種類ごとに続く長さを持ち、次の天気は今の天気から決まる。
// 現実の気象を再現するのではなく、それらしく見えて面白い流れにする。
import type { Game } from './game';
import type { Weather } from './types';
import { dayLen, nightLen, seasonOf, seasonDay, seasonDays } from './time';
import { Rng } from '../core/rng';

/** 先の天気の一つ。told は兆しを出したか。mark は節目のまれな天気（春一番・長い晴れの後の大雨）。 */
export interface Spell {
  w: Weather;
  dur: number;
  told: boolean;
  mark?: 'gale' | 'heavy';
}

/** 天気の移り変わりの状態（Game.wx。保存する）。 */
export interface WxState {
  /**
   * 天気の乱数の状態。天気は世界のシードから決まる自分の乱数で振り、Game.rng を使わない
   * （天気で引く乱数の数が、ほかの仕組みの偶然をずらさないように）。
   */
  rs: number;
  /** 今の天気（Game.weather はこれを読み書きする）。 */
  now: Weather;
  /** 移る前の天気と、移り終えた割合（0..1）。見た目と遊びへの効きは、この間を少しずつ移す。 */
  from: Weather;
  mix: number;
  /** 今の天気の残りの秒。 */
  left: number;
  /** 次から先の天気（夕方に夜の分まで決める）。 */
  plan: Spell[];
  /** 川へたまった雨（1 で増水、引くのは SOAK_LOW まで下がってから）。 */
  soak: number;
  swollen: boolean;
  /** 雨と嵐が続いた秒と、雨の降らない秒（偏りすぎを防ぐ・長い晴れの後の大雨）。 */
  rough: number;
  dry: number;
  /** 流れを見て振る傾き：負で穏やか、正で荒れやすい（-1..1）。 */
  mood: number;
  /** 今の季節に出た天気（ビット）と、霧の数。季節が変わると空にする。 */
  season: number;
  seen: number;
  fogs: number;
  /**
   * 初雪の降った年と、住民が初雪を話す日。snowNews は降ったがまだ話す日の決まっていない時
   * （夜や時を進める間に降ったら、次に見られる冬の昼に話す）。今年の春一番を吹かせるか（節目のまれな天気）。
   */
  firstSnowYear: number;
  firstSnowDay: number;
  snowNews: boolean;
  galeDue: boolean;
  /** 今の雨が大雨（長い晴れの後）か。 */
  heavy: boolean;
  /** 夜の天気を決めた日。 */
  nightDay: number;
}

/** 移る秒（見た目と効きが前の天気から今の天気へ移りきるまで）。 */
const TRANS = 40;
/** 天気が変わる何秒前から兆しを出すか。 */
const OMEN = 70;
/** 日暮れの何秒前に、夜の天気を決めて兆しを出すか（夜の天気は夕方までに見える）。 */
const EVENING = 80;
/** 雨と嵐がこれより続いたら、荒れた天気を選びにくくする（偏りすぎを防ぐ）。 */
const ROUGH_MAX = 800;
/** 雨の降らない日がこれより続いたら、次の雨は大雨になる。 */
const DRY_LONG = 1300;
/** 川にたまる雨：雨と嵐で 1 秒にたまる量・雨のない間に引く量・引いたと見る高さ。 */
const SOAK_RAIN = 1 / 380, SOAK_STORM = 1 / 200, SOAK_DRAIN = 1 / 520, SOAK_LOW = 0.35;

const ORDER: Weather[] = ['clear', 'cloudy', 'rain', 'storm', 'snow', 'fog'];
const bit = (w: Weather) => 1 << ORDER.indexOf(w);
const rough = (w: Weather) => w === 'rain' || w === 'storm' || w === 'snow';

/** 今の天気から次の天気への移りやすさ。隣へ移るのが基本で、並びを飛ばす例外（夏の夕立）は季節で足す。 */
const NEXT: Record<Weather, Partial<Record<Weather, number>>> = {
  clear: { cloudy: 1 },
  cloudy: { clear: 1, rain: 1.4, snow: 1.4 },
  rain: { cloudy: 1, storm: 1, clear: 0.1 },
  storm: { rain: 1, cloudy: 0.5 },
  snow: { cloudy: 1, clear: 0.15 },
  fog: { clear: 1, cloudy: 0.8 },
};
/** 季節（春・夏・秋・冬）ごとの行き先の傾き。夏は晴れが続き、冬は曇りと雪が続き、春と秋は変わりやすい。 */
const SEASON_W: Partial<Record<Weather, number>>[] = [
  { clear: 1, cloudy: 1, rain: 1.2, storm: 0.9 },
  { clear: 1.6, cloudy: 0.7, rain: 0.7, storm: 1.5 },
  { clear: 1, cloudy: 1.1, rain: 1.1, storm: 0.8 },
  { clear: 0.7, cloudy: 1.2, snow: 1.8 },
];
/** 夏の夕立（晴れからいきなり嵐）の移りやすさ。 */
const SQUALL = 0.12;
/** 季節らしい天気（季節のうちに一度は出す）。 */
const TYPICAL: Weather[] = ['rain', 'clear', 'rain', 'snow'];
/** 続く秒の幅。短い方へ寄せて引く（pow）。晴れと曇りは長く続きやすく、嵐は短い。 */
const DUR: Record<Weather, [number, number, number]> = {
  clear: [150, 800, 1.2],
  cloudy: [100, 480, 1.3],
  rain: [100, 380, 1.3],
  storm: [70, 220, 1.2],
  snow: [180, 700, 1.2],
  fog: [0, 0, 1],
};
/** 夕方に、明け方の霧を決める確率（春・夏・秋・冬）。霧の世界では多い。 */
const FOG_P = [0.3, 0.12, 0.3, 0.1];
/** 霧の数の上限（季節ごと）。季節が霧ばかりにならないように。 */
const FOG_MAX = 2;

/** 天気の乱数。状態は WxState.rs に持ち、ここには残さない。 */
const scratch = new Rng(1);
function rnd(g: Game): number {
  scratch.state = g.wx.rs;
  const v = scratch.next();
  g.wx.rs = scratch.state;
  return v;
}
const chance = (g: Game, p: number) => rnd(g) < p;
const range = (g: Game, a: number, b: number) => a + (b - a) * rnd(g);

export function fresh(seed = 1): WxState {
  return {
    rs: (seed ^ 0x2c1b3c6d) >>> 0 || 1,
    now: 'cloudy', from: 'cloudy', mix: 1, left: 300, plan: [], soak: 0, swollen: false, rough: 0, dry: 0, mood: 0,
    season: -1, seen: 0, fogs: 0, firstSnowYear: -1, firstSnowDay: -1e9, snowNews: false, galeDue: false, heavy: false, nightDay: 0,
  };
}

/** 世界の始まりの天気。 */
export function init(g: Game): void {
  const s = seasonOf(g.cal, g.clock.day);
  const wx = (g.wx = fresh(g.world.seed));
  const w: Weather = s === 3 ? (chance(g, 0.5) ? 'snow' : 'cloudy') : chance(g, 0.5) ? 'clear' : 'cloudy';
  wx.now = wx.from = w;
  wx.left = duration(g, w);
  if (w === 'snow') wx.firstSnowYear = Math.floor((g.clock.day - 1) / g.cal.yearLen);
  enterSeason(g);
  wx.seen |= bit(w);
}

/** その季節に出せない天気か（冬の雨と嵐、冬でない雪）。 */
function offSeason(w: Weather, s: number): boolean {
  return s === 3 ? w === 'rain' || w === 'storm' : w === 'snow';
}

function enterSeason(g: Game): void {
  const wx = g.wx, s = seasonOf(g.cal, g.clock.day);
  wx.season = s;
  wx.seen = 0;
  wx.fogs = 0;
  // 春一番は、毎年ではなく、吹く年だけ。吹かずに春が過ぎたら、次の春まで持ち越さない。
  wx.galeDue = s === 0 ? chance(g, 0.5) : false;
}

function duration(g: Game, w: Weather): number {
  const [lo, hi, k] = DUR[w];
  return lo + (hi - lo) * Math.pow(rnd(g), k);
}

/** 今の天気の次の天気を選ぶ。 */
function choose(g: Game, cur: Weather, at: number): Weather {
  const wx = g.wx, day = g.clock.day + Math.floor((g.clock.t + at) / (dayLen(g.cal, g.clock.day) + nightLen(g.cal, g.clock.day)));
  const s = seasonOf(g.cal, day);
  const ws: [Weather, number][] = [];
  for (const w of ORDER) {
    let p = NEXT[cur][w] ?? 0;
    if (w === 'storm' && cur === 'clear' && s === 1) p = SQUALL;
    // 春一番：春の初めに、曇りからいきなり嵐が来る。
    if (w === 'storm' && s === 0 && wx.galeDue && seasonDay(g.cal, day) < 2 && (cur === 'cloudy' || cur === 'clear')) p = 1.5;
    if (!p || offSeason(w, s)) continue;
    p *= SEASON_W[s][w] ?? 1;
    // 流れを見て振る：大きな被害の後は穏やかに、平和が続くと荒れやすく。
    if (rough(w)) p *= 1 + 0.7 * wx.mood;
    else if (w === 'clear') p *= 1 - 0.3 * wx.mood;
    // 偏りすぎを防ぐ：荒れた天気が続きすぎない。季節らしい天気が出ないまま季節が終わらない。
    if (rough(w) && wx.rough > ROUGH_MAX) p *= 0.05;
    if (w === TYPICAL[s] && !(wx.seen & bit(w)) && seasonDay(g.cal, day) >= seasonDays(g.cal, day) - 2) p *= 4;
    // 長い晴れの後は雨が来やすい。
    if (w === 'rain' && wx.dry > DRY_LONG) p *= 2;
    ws.push([w, p]);
  }
  let sum = 0;
  for (const [, p] of ws) sum += p;
  if (sum <= 0) return 'cloudy';
  let r = rnd(g) * sum;
  for (const [w, p] of ws) if ((r -= p) <= 0) return w;
  return ws[ws.length - 1][0];
}

/** 移りきらないほど短い天気は前の天気に含め、続けて並んだ同じ天気は一つにする（見た目が跳ばず、何も変わらない移りもない）。 */
const SHORTEST = 15;
function tidy(wx: WxState): void {
  const out: Spell[] = [];
  for (const e of wx.plan) {
    const prev = out.length ? out[out.length - 1] : null;
    const same = prev ? prev.w === e.w : wx.now === e.w;
    if (same || e.dur < SHORTEST) {
      if (prev) { prev.dur += e.dur; prev.told ||= e.told; } else wx.left += e.dur;
    } else out.push(e);
  }
  wx.plan = out;
}

/** 予定の終わり（今から何秒先まで決まっているか）。 */
function planEnd(wx: WxState): number {
  let t = wx.left;
  for (const e of wx.plan) t += e.dur;
  return t;
}

/** 予定の最後に次の天気を一つ足す。 */
export function extend(g: Game): void {
  const wx = g.wx, last = wx.plan.length ? wx.plan[wx.plan.length - 1].w : wx.now;
  const w = choose(g, last, planEnd(wx));
  const e: Spell = { w, dur: duration(g, w), told: false };
  // 節目のまれな天気は、決める時に長さも決める（決めてある夜の天気をずらさないように）。
  let dry = rough(wx.now) ? 0 : wx.dry + wx.left;
  for (const p of wx.plan) dry = rough(p.w) ? 0 : dry + p.dur;
  if (w === 'storm' && last !== 'rain' && wx.galeDue && seasonOf(g.cal, g.clock.day) === 0) {
    wx.galeDue = false;
    e.mark = 'gale';
    e.dur *= 1.6;
  } else if (w === 'rain' && dry > DRY_LONG) {
    e.mark = 'heavy';
    e.dur *= 1.8;
  }
  wx.plan.push(e);
}

/**
 * 夜の天気を決める（日暮れの少し前）：明けるまでの天気をすべて決め、明け方の霧もここで決める。
 * 夜に変わる天気の兆しは、ここで出す（夜の天気は夕方までに見える）。
 */
export function planNight(g: Game, tell = true): void {
  const wx = g.wx;
  wx.nightDay = g.clock.day;
  const dl = dayLen(g.cal, g.clock.day), toDawn = dl + nightLen(g.cal, g.clock.day) - g.clock.t;
  while (planEnd(wx) < toDawn) extend(g);
  // 明け方の霧：明ける少し前から、日が高くなるまで。嵐の夜には出さない。
  const s = seasonOf(g.cal, g.clock.day);
  const pFog = FOG_P[s] * (g.world.traits.includes('fog') ? 2.2 : 1);
  if (wx.fogs < FOG_MAX * (g.world.traits.includes('fog') ? 2 : 1) && chance(g, pFog)) {
    // 明け方の近くに決める時（夜を飛ばす途中）は、霧の始まりが今より前になるので置かない。
    const start = toDawn - range(g, 60, Math.min(160, nightLen(g.cal, g.clock.day) - 20));
    const end = toDawn + dayLen(g.cal, g.clock.day + 1) * range(g, 0.18, 0.38);
    // start の時の天気（予定のどこか）が晴れか曇りなら、そこで霧に替える。
    let t = wx.left, i = -1;
    while (t <= start && i + 1 < wx.plan.length) t += wx.plan[++i].dur;
    const at = i < 0 ? wx.now : wx.plan[i].w;
    if (start > 0 && (at === 'clear' || at === 'cloudy') && t > start) {
      // 霧の後ろの予定は決め直す。そこに春一番があれば、まだ吹いていないので、吹かせる年のまま残す。
      if (wx.plan.slice(i + 1).some((e) => e.mark === 'gale')) wx.galeDue = true;
      if (i < 0) { wx.left = start; wx.plan.length = 0; }
      else { wx.plan[i].dur -= t - start; wx.plan.length = i + 1; }
      wx.plan.push({ w: 'fog', dur: end - start, told: false });
      tidy(wx);
    }
  }
  // 夜のうちに変わる天気の兆しを、今出す。知らせは、いちばん荒れる一つだけ。
  // 昼の兆しの出た物（夕方のすぐ後に変わる物）も、日暮れに続いていれば夜の知らせに数える。
  const dusk = dl - g.clock.t;
  let t = wx.left, worst: Weather | null = null, prev: Weather = wx.now;
  for (const e of wx.plan) {
    if (t >= toDawn) break;
    if (t + e.dur > dusk && isNews(g, e.w, prev, t) && omenRank(e.w) > (worst ? omenRank(worst) : 0)) worst = e.w;
    e.told = true;
    t += e.dur;
    prev = e.w;
  }
  if (tell && worst) tellNight(g, worst);
}

/**
 * start 秒後に来る天気 w が兆しになるか（prev はその直前の天気）。変わる物だけを兆しにする：続く天気・
 * 今見えている天気・それより穏やかな降り物（嵐の後の雨）は兆しにしない。ただし降り物は、今の天気の後に
 * 兆しの間合いより長い切れ間があれば、また降る物として兆しにする（嵐がやんで晴れ、夜中に雨）。
 * 降っている最中に「降りそうだ」と言うと、兆しが信じられなくなる。
 */
function isNews(g: Game, w: Weather, prev: Weather, start: number): boolean {
  const wx = g.wx;
  for (const ref of rough(w) && start - wx.left >= OMEN ? [prev] : [prev, wx.now]) {
    if (w === ref || (rough(ref) && rough(w) && omenRank(w) <= omenRank(ref))) return false;
  }
  return true;
}

const omenRank = (w: Weather) => (w === 'storm' ? 4 : w === 'fog' ? 3 : w === 'rain' || w === 'snow' ? 2 : w === 'clear' ? 1 : 0);

/**
 * 夜の天気の兆しの知らせ。夜の備え（松明・見張り）を変えるので、できごとの欄に出す。
 * 昼の兆しは欄に出さず、雲と風と住民の言葉で見せる（できごとの欄は判断を変える物だけ）。晴れ間と曇りは空の様子だけで見せる。
 */
function tellNight(g: Game, w: Weather): void {
  // 休んで夕方まで時を進める間に出た兆しも、起きた時に読めるよう欄に残す（音は休む間は鳴らない）。時が流れる間は出さない。
  if (g.flowing) return;
  if (w === 'storm') {
    g.addLog('遠くで雷が鳴っている。今夜は荒れる。', 'info');
    g.play('thunder', null, null, 0.25);
  } else if (w === 'rain') g.addLog('西の空が暗い。夜は雨になりそうだ。', 'info');
  else if (w === 'snow') g.addLog('空気が重く冷たい。夜は雪になりそうだ。', 'info');
  else if (w === 'fog') g.addLog('川の上に靄が這い始めた。明け方は霧になりそうだ。', 'info');
}

/** 次の天気へ移る。tell は節目の天気を欄に出すか（夜を飛ばす間は出さない）。 */
function shift(g: Game, tell = true): void {
  const wx = g.wx;
  if (!wx.plan.length) extend(g);
  const e = wx.plan.shift()!;
  const was = wx.now;
  wx.from = wx.mix < 0.5 ? wx.from : was;
  wx.mix = 0;
  wx.now = e.w;
  wx.left += e.dur;
  wx.heavy = false;
  if (e.w === 'fog') wx.fogs++;
  wx.seen |= bit(e.w);
  // 荒れた天気が来たら、平和が続いて溜まった荒れやすさは使い切る。
  if (rough(e.w)) wx.mood = Math.min(wx.mood, 0);
  milestone(g, e, tell);
}

/**
 * 節目の天気（初雪・春一番・長い晴れの後の大雨）。まれで遊びに効く春一番と大雨は、できごとの欄で一言添える。
 * 初雪は毎冬来るので欄には出さず、雪の景色と住民の言葉で見せる。時が流れる間と夜を飛ばす間（飛ばした夜の兆しと同じ）は欄に出さない。
 */
function milestone(g: Game, e: Spell, tell: boolean): void {
  const wx = g.wx, year = Math.floor((g.clock.day - 1) / g.cal.yearLen);
  const say = (t: string) => { if (tell && !g.flowing) g.addLog(t, 'info'); };
  if (e.w === 'snow' && wx.firstSnowYear !== year) {
    wx.firstSnowYear = year;
    wx.snowNews = true;
  }
  else if (e.mark === 'gale') say('春一番だ。生ぬるい風が吹き荒れる。');
  else if (e.mark === 'heavy') {
    wx.heavy = true;
    say('長い日照りの後の大雨だ。');
  }
}

/** 今の天気が dt 秒続いた分の積み上げ（荒れ・日照り・川へたまる雨）。 */
function accrue(g: Game, dt: number): void {
  const wx = g.wx;
  if (rough(wx.now)) { wx.rough += dt; wx.dry = 0; } else { wx.rough = Math.max(0, wx.rough - dt * 0.5); wx.dry += dt; }
  // 川へたまる雨。にわか雨一つでは増さず、続くと増し、やんでもしばらく引かない。
  const rain = wx.now === 'rain' ? SOAK_RAIN * (wx.heavy ? 1.7 : 1) : wx.now === 'storm' ? SOAK_STORM : 0;
  wx.soak = rain ? Math.min(1.6, wx.soak + rain * dt) : Math.max(0, wx.soak - SOAK_DRAIN * dt);
  if (!wx.swollen && wx.soak >= 1) { wx.swollen = true; g.riverDue = true; }
  else if (wx.swollen && wx.soak <= SOAK_LOW) { wx.swollen = false; g.riverDue = true; }
}

/**
 * 季節が替わっていたら、天気を新しい季節に合わせる。夜明けの仕事が新しい季節の予定を読むよう、
 * 夜明け（Game.onDawn の初め。夜を飛ばした時も）に呼ぶ。update でも見る（日を直接替えた時のため）。
 */
export function turnSeason(g: Game): void {
  const wx = g.wx, s = seasonOf(g.cal, g.clock.day);
  if (wx.season === s) return;
  enterSeason(g);
  // 季節に合わない天気は早めに終わらせ、決めてある先の天気も季節に合わせて選び直す。
  if (offSeason(wx.now, s)) wx.left = Math.min(wx.left, 20);
  wx.plan = wx.plan.filter((e) => !offSeason(e.w, s));
  tidy(wx);
}

/** 1 フレーム進める（Game.update から）。 */
export function update(g: Game, dt: number): void {
  const wx = g.wx;
  turnSeason(g);
  wx.mix = Math.min(1, wx.mix + dt / TRANS);
  wx.left -= dt;
  accrue(g, dt);
  const dl = dayLen(g.cal, g.clock.day);
  // 昼の兆しは、変わる少し前に（空と住民の言葉で。嵐の前だけ遠雷が聞こえる）。
  if (wx.left <= OMEN) {
    if (!wx.plan.length) extend(g);
    const e = wx.plan[0];
    // 夕方より後に来て日暮れまで続く嵐の遠雷は、夕方の知らせで鳴らす（二度鳴らさない）。
    const start = g.clock.t + wx.left, byNight = !g.night && start >= dl - EVENING && start + e.dur > dl;
    if (!e.told) { e.told = true; if (e.w === 'storm' && wx.now !== 'storm' && !byNight && !g.flowing) g.play('thunder', null, null, 0.25); }
  }
  while (wx.left <= 0) shift(g);
  // 夜の天気は夕方までに決める（この時に来た天気は、もう来ている物として見る）。
  if (!g.night && g.clock.t >= dl - EVENING && wx.nightDay !== g.clock.day) planNight(g);
  // 初雪は、外で見られる冬の昼に住民が話す（夜や時を進める間に降ったら、明けた日に。冬が終わっていたら話さない）。
  if (wx.snowNews && !g.flowing && !g.night) {
    wx.snowNews = false;
    const year = Math.floor((g.clock.day - 1) / g.cal.yearLen);
    if (seasonOf(g.cal, g.clock.day) === 3 && year === wx.firstSnowYear) wx.firstSnowDay = g.clock.day;
  }
  g.world.snowMul = 1 - 0.15 * amount(g, 'snow');
}

/**
 * 時を飛ばした時（夜を飛ばす）。兆しは出さず、天気と時計を一緒に進める（その日のうちだけ）。
 * 天気の積み上げも一つずつ進め、夕方を越える時は夜の天気を決める（飛ばした夜も、明け方の霧や夜の見張りが天気を見る）。
 */
export function skip(g: Game, sec: number): void {
  const wx = g.wx, eve = dayLen(g.cal, g.clock.day) - EVENING;
  while (wx.left <= 0) shift(g, false);
  while (sec > 0) {
    if (wx.nightDay !== g.clock.day && (g.night || g.clock.t >= eve)) { planNight(g, false); continue; }
    let step = Math.max(0, Math.min(sec, wx.left));
    if (!g.night && wx.nightDay !== g.clock.day) step = Math.min(step, eve - g.clock.t);
    accrue(g, step);
    wx.left -= step;
    g.clock.t += step;
    sec -= step;
    while (wx.left <= 0) shift(g, false);
  }
  wx.mix = 1;
  g.world.snowMul = wx.now === 'snow' ? 0.85 : 1;
}

/** 夜明け：夜の被害を見て、天気の傾きを変える（流れを見て振る）。deaths は自分の集落で昨夜死んだ人の数（分からなければ null）。 */
export function onDawn(g: Game, deaths: number | null): void {
  const wx = g.wx;
  // 昨夜の死者の数が分からない（日暮れの後に読み込んだ・始まりの夜）時は、穏やかな傾きを戻すだけにする。
  if (deaths != null && deaths >= 2) {
    wx.mood = -1;
    // 荒れた天気のまま朝を迎えたら、早めに上がる。決めてある先の荒れた天気も、兆しを出していても曇りに替える
    // （替えないと、早めた分だけ次の嵐が早く来る）。
    if (rough(wx.now) && wx.now !== 'snow') wx.left = Math.min(wx.left, 30);
    for (const e of wx.plan) if (e.w === 'storm' || e.w === 'rain') { e.w = 'cloudy'; e.mark = undefined; }
    tidy(wx);
  } else if (wx.mood < 0) wx.mood = Math.min(0, wx.mood + 0.5); // 穏やかな傾きは二日ほどで戻る
  else if (deaths === 0) wx.mood = Math.min(1, wx.mood + 0.15);
}

/** その天気の今の強さ（0..1）：前の天気から今の天気へ移る途中は、二つの間。 */
export function amount(g: Game, w: Weather): number {
  const wx = g.wx;
  const a = wx.now === w ? 1 : 0;
  if (wx.mix >= 1 || wx.from === wx.now) return a;
  const b = wx.from === w ? 1 : 0;
  return b + (a - b) * wx.mix;
}

/** 今の見た目で勝っている天気（移る途中の前半は前の天気）。混ぜられない見た目と音の切り替えに使う。 */
export function main(g: Game): Weather {
  return g.wx.mix < 0.5 ? g.wx.from : g.wx.now;
}

/** 雨と嵐の強さ（0..1）。 */
export function wet(g: Game): number {
  return amount(g, 'rain') + amount(g, 'storm');
}

/** 今の天気の強さの重み（足して 1）。描画が、天気ごとの見た目を混ぜるのに使う。 */
export function weights(g: Game): Record<Weather, number> {
  return { clear: amount(g, 'clear'), cloudy: amount(g, 'cloudy'), rain: amount(g, 'rain'), storm: amount(g, 'storm'), snow: amount(g, 'snow'), fog: amount(g, 'fog') };
}

/** 空（雲）の天気：荒れる前の兆しの間は、先の天気の空へ寄せる（雲が厚くなり、風が出る）。晴れる前は雲が切れる。 */
export function sky(g: Game): Weather {
  const wx = g.wx, e = wx.plan[0];
  return e && e.told && wx.left <= OMEN && e.w !== 'fog' ? e.w : wx.now;
}

/** これから（明けるまでに）来ると兆しの出ている天気。知らせにならない物（isNews）は返さない。 */
export function coming(g: Game): Weather | null {
  const wx = g.wx, dl = dayLen(g.cal, g.clock.day);
  // 夕方と夜は、明けるまでの天気が分かっている。昼は、変わる少し前だけ。
  const horizon = g.night || g.clock.t >= dl - EVENING ? dl + nightLen(g.cal, g.clock.day) - g.clock.t : OMEN;
  // 今の荒れの続き（嵐の後の雨）が来るなら、その先の晴れ間は話さない（まだ荒れが続く）。
  let t = wx.left, best: Weather | null = null, prev = wx.now;
  for (const e of wx.plan) {
    if (!e.told || t > horizon) break;
    const news = isNews(g, e.w, prev, t);
    if (!news && rough(e.w)) break;
    if (news && omenRank(e.w) > (best ? omenRank(best) : 0)) best = e.w;
    t += e.dur;
    prev = e.w;
  }
  return best;
}

/** 今夜（または今）霧か：夕方の見張りが兆しを掴みにくい。 */
export function foggyNight(g: Game): boolean {
  if (g.wx.now === 'fog') return true;
  const toDawn = dayLen(g.cal, g.clock.day) + nightLen(g.cal, g.clock.day) - g.clock.t;
  let t = g.wx.left;
  for (const e of g.wx.plan) {
    if (t >= toDawn) break;
    if (e.w === 'fog') return true;
    t += e.dur;
  }
  return false;
}

/** 住民の、天気の兆しの言葉。 */
const OMEN_LINES: Partial<Record<Weather, string[]>> = {
  rain: ['降りそうだな。洗い物を取り込まないと。', '膝が痛む。雨が来るよ。', '燕が低く飛んでいる。一雨来るな。'],
  storm: ['雷の音がしたろう。今夜は荒れるぞ。', '風が変わった。嵐になる。', '篝火の薪を多めにしておけ。荒れそうだ。'],
  snow: ['鼻の奥が冷たい。雪になるね。', '空が白く重い。降るぞ。'],
  fog: ['川の上が白い。朝は霧だな。', '靄が出てきた。明日の朝は何も見えないぞ。'],
  clear: ['雲が切れてきた。じきに晴れる。'],
};

/** 初雪の日の、住民の言葉。 */
const FIRST_SNOW_LINES = ['初雪だ。今年も冬が来た。', '初雪が来たね。薪は足りるかね。', '初雪か。川が凍れば、死者も渡ってくる。'];

/** 住民の天気の言葉。これから来る天気の兆しを先に話し（備えが変わる）、なければ初雪の日の話。 */
export function lines(g: Game): string[] {
  const w = coming(g);
  if (w && OMEN_LINES[w]) return OMEN_LINES[w]!;
  return g.wx.firstSnowDay === g.clock.day ? FIRST_SNOW_LINES : [];
}
