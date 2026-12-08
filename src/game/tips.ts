// 住民の助言（設計書 §21）。
// 最初の画面に詰め込まず、その場面が初めて来た時に、近くの住民が一度だけ短く教える。
// 言葉は頭の上の吹き出しで一文ずつ出し、同じ内容を「できごと」にも残す（読み逃してもよいように）。
import type { Game } from './game';
import type { Resident } from './types';
import type { Job } from '../art/kinds';
import { dist } from '../core/math';
import { dayLen, seasonEnd } from './time';
import { sworn, youCall } from './hero';
import { inPeril } from './watch';

export type TipId = 'dusk' | 'corpse' | 'bite' | 'wound' | 'ruin' | 'altar' | 'town' | 'work' | 'carry' | 'horde';

interface TipDef {
  /** 話してほしい人の職業（近くにいなければ、近くの大人なら誰でも）。 */
  prefer?: Job;
  /** 吹き出しに一文ずつ出す言葉（主人公が騎士かどうかで変える物は、関数で）。 */
  lines: string[] | ((g: Game) => string[]);
  /** できごとに添える操作の注記。 */
  note?: string | ((g: Game) => string);
  /** 待っている間に、この場面がもう過ぎたら false（言わずに取り下げ、次に場面が来た時にまた待つ）。 */
  still?: (g: Game) => boolean;
}

const TIPS: Record<TipId, TipDef> = {
  dusk: {
    prefer: 'watchman',
    // 騎士でない主人公には、家に籠もることを教える（§26）。騎士は夜に籠もらず守りに立つ（§29）。
    lines: (g) => commoner(g)
      ? ['日が傾いてきた。', '夜になれば、墓所や廃村から死者が来る。', '外にいたら、食われるぞ。', '家に戻って、戸を閉ざすんだ。']
      : ['日が傾いてきた。', '騎士様は、夜も門に立つ誓いだ。', '夕方の見張りの言葉を聞いておけ。', '今夜が静かか、騒がしいか分かる。'],
    note: (g) => (commoner(g) ? '（夜、自分の家を F で調べる：戸を閉ざして朝を待つ）' : ''),
    still: (g) => !g.night,
  },
  corpse: {
    prefer: 'priest',
    lines: (g) => ['亡骸は、弔わなければ', '次の日の夕暮れに起き上がります。', '司祭の手が足りない時は、', `${youCall(g)}が墓地まで運んでください。`],
    note: '（F：亡骸を担ぐ。墓地・灰の碑・聖堂のそばで F：下ろす）',
  },
  bite: {
    prefer: 'priest',
    lines: ['噛まれた者は、三日目の夕暮れに', '死んで起き上がります。', 'それまでに司祭が薬草で手当てすれば、', '助かります。薬草は野で摘めます。'],
  },
  wound: {
    prefer: 'priest',
    lines: (g) => commoner(g)
      ? ['ひどい傷だ。', '食べて休めば、少しずつは塞がる。', 'だが急ぐなら、昼のうちに', '聖堂で司祭に診せなさい。']
      : ['騎士様、ひどい傷です。', '倒れれば、もう起き上がれません。', '食べて休めば少しずつ塞がりますが、', '急ぐなら、聖堂で司祭に診せてください。'],
    note: '（聖堂を F で調べる：司祭に傷を診てもらう）',
    still: (g) => !g.night && g.body.hp < g.body.maxHp,
  },
  ruin: {
    prefer: 'blacksmith',
    lines: ['廃村へ行かれたのですか。', '瓦礫には、まだ鉄が埋もれています。', '鉄は村では採れません。', '持ち帰れば、鍛冶場で武具を打てます。'],
    note: '（瓦礫を F で調べる：鉄を拾う。運べるのは鉄・食料・薬草を合わせて 10 まで）',
  },
  altar: {
    lines: ['穢れた祭壇を見たのですか。', 'あれがある限り、その地から死者が湧きます。', '祭壇の主を討ち、その日のうちに', '祭壇を砕けば、死者は湧かなくなります。'],
  },
  town: {
    lines: (g) => ['ほかの集落の聖堂や倉庫には、', '運んだ鉄や食料を納められます。', '騎士の空きのある聖堂で誓いを立てれば、', commoner(g) ? 'その集落を守る騎士にもなれます。' : '仕える集落を移すこともできます。'],
  },
  // 行き先の印（§31）：印は届け先を示すが、納まり方の決まりは絵では伝わらないので、初めて資源を拾った時に一度だけ言う。
  carry: {
    prefer: 'carpenter',
    lines: ['拾った物は、村まで持ち帰っておくれ。', '柵の内に入れば、鉄も薬草も木も石も', 'ひとりでに蓄えに納まる。', '食料だけは、倉庫か聖堂で手渡しだ。', 'ほかの集落なら、倉庫か聖堂で渡すといい。'],
    note: '（届け先の上に、運んでいる物の絵が浮かぶ）',
    still: (g) => carrying(g) && !g.home.fallen,
  },
  // 季節の終わりの大群（§33 の 29）：初めての大群の前の日か当日に、暦の印の意味と一緒に一度だけ。
  horde: {
    prefer: 'watchman',
    lines: ['季節の変わり目を、覚えておきな。', '季節の最後の晩には、', '死者が群れで来る。毎季節、必ずだ。', 'それまでに柵を直し、薪と薬草を蓄えておけ。'],
    note: '（画面上部の印は季節の日。最後の赤い菱形が、季節の終わりの晩）',
    still: (g) => !g.night,
  },
  // 第6段階（§26）。
  work: {
    lines: ['手が空いているなら、手伝っておくれ。', '畑の世話でも、薪割りでもいい。', '手を動かせば、腕は上がる。', '上がるほど、上がりにくくなるがね。'],
    note: '（畑・木・岩・建てかけの建物を F で調べる。技は手帳の最初の頁で見られる）',
  },
};

/** 主人公が騎士でないか（呼び方は hero.ts にまとめる。§31）。 */
function commoner(g: Game): boolean {
  return !sworn(g);
}

/** 野で拾った資源を運んでいるか（鉄・薬草・木材・石。蓄えから受け取れる食料は数えない。import の循環を避けて直接見る）。 */
function carrying(g: Game): boolean {
  const c = g.body.carrying;
  return (c.iron ?? 0) + (c.herb ?? 0) + (c.wood ?? 0) + (c.stone ?? 0) > 0;
}

function linesOf(g: Game, def: TipDef): string[] {
  return typeof def.lines === 'function' ? def.lines(g) : def.lines;
}

function noteOf(g: Game, def: TipDef): string {
  return typeof def.note === 'function' ? def.note(g) : def.note ?? '';
}

/** 設定で切り替える（main が localStorage から読む）。 */
export const tipSettings = { on: true };


function adultNear(g: Game, r: Resident): boolean {
  const k = g.body;
  return r.alive && r.age >= 15 && r.inside == null && r.sid >= 0 && r.id !== g.heroRid && r.job !== 'knight' && dist(r.x, r.y, k.x, k.y) < 170;
}

/** 話し手：近くにいる、望む職業の人。いなければ近くの大人で一番近い人。 */
function speakerFor(g: Game, def: TipDef): Resident | undefined {
  const k = g.body;
  const near = g.residents.filter((r) => adultNear(g, r) && r.infectedDay == null);
  near.sort((a, b) => dist(a.x, a.y, k.x, k.y) - dist(b.x, b.y, k.x, k.y));
  return near.find((r) => r.job === def.prefer) ?? near[0];
}

function lineTime(text: string): number {
  return Math.min(6, 2 + text.length * 0.12);
}

function want(g: Game, id: TipId): void {
  if (g.tipsSeen.includes(id) || g.tipsPending.includes(id)) return;
  g.tipsPending.push(id);
}

/** 場面が来たかを調べる。 */
function detect(g: Game): void {
  const k = g.body;
  const home = g.settlement(g.homeSid);
  // 最初の夕方（主人公の集落の夕方の 35 秒）。
  if (!g.night && g.clock.t > dayLen(g.cal, g.clock.day) - 35) want(g, 'dusk');
  // 初めての大群の前の日か当日（昼のうち）。
  if (!g.night && (seasonEnd(g.cal, g.clock.day) || seasonEnd(g.cal, g.clock.day + 1))) want(g, 'horde');
  // 最初の亡骸（主人公の集落か、主人公の近く）。
  if (g.corpses.some((c) => !c.knight && (c.sid === g.homeSid || dist(c.x, c.y, k.x, k.y) < 400))) want(g, 'corpse');
  // 初めての感染（主人公の集落の住民）。
  if (home && g.rOf(home).some((r) => r.alive && r.infectedDay != null)) want(g, 'bite');
  // 傷を負ったまま朝を迎えた（夜明けから、昼の 3 割までに体力が 6 割を切っていたら）。
  if (!g.night && !k.dead && g.clock.t < dayLen(g.cal, g.clock.day) * 0.3 && k.hp < k.maxHp * 0.6) want(g, 'wound');
  for (const s of g.world.sites) {
    const d = dist(k.x, k.y, s.x, s.y);
    if (d > s.r + 80) continue;
    if (s.kind === 'ruin') want(g, 'ruin');
    // 祭壇があるか（miasma.altarUp と同じ。import の循環を避けて直接見る）。
    if (!s.purified && !g.siteState[s.id]?.calming && dist(k.x, k.y, s.altarX, s.altarY) < 260) want(g, 'altar');
  }
  // ほかの集落を初めて知った。
  if (g.settlements.some((s) => s.id !== g.homeSid && s.seen && !s.fallen)) want(g, 'town');
  // 第6段階：住民の仕事を手伝える（騎士でない大人）。
  if (commoner(g) && !g.night && g.clock.t > 40) want(g, 'work');
  // 初めて資源を拾った（§31）。
  // 家のない主人公（§30）には、柵に入れば納まる話は当てはまらないので言わない。
  if (carrying(g) && !g.home.fallen) want(g, 'carry');
}

/** 毎 tick 呼ぶ。 */
export function update(g: Game, dt: number): void {
  const speaking = g.tipSpeaking;
  if (speaking) {
    const r = g.resident(speaking.rid);
    if (!r || !r.alive || r.inside != null || g.body.dead) { g.tipSpeaking = null; g.tipRestT = 20; return; }
    // 非常時になったら、話の途中でもやめ、収まってから初めから話し直す。話し手に乗り移った時も、ほかの人が初めから話し直す。
    if (r.id === g.heroRid || inPeril(g, g.settlement(r.sid), r.x, r.y)) {
      if (r.sayText === speaking.lines[speaking.i]) { r.sayText = null; r.sayT = 0; }
      g.tipsSeen = g.tipsSeen.filter((x) => x !== speaking.id);
      if (!g.tipsPending.includes(speaking.id)) g.tipsPending.unshift(speaking.id);
      if (!g.tipsCut.includes(speaking.id)) g.tipsCut.push(speaking.id);
      g.tipSpeaking = null; g.tipRestT = 20; return;
    }
    speaking.t -= dt;
    r.thinkT = Math.max(r.thinkT, 10);
    if (speaking.t <= 0) {
      speaking.i++;
      if (speaking.i >= speaking.lines.length) { g.tipSpeaking = null; g.tipRestT = 20; return; }
      const text = speaking.lines[speaking.i];
      speaking.t = lineTime(text);
      r.sayText = text;
      r.sayT = speaking.t;
    }
    return;
  }
  if (!tipSettings.on || g.resting || g.flowing) return;
  g.tipRestT = Math.max(0, g.tipRestT - dt);
  g.tipCheckT -= dt;
  if (g.tipCheckT > 0) return;
  g.tipCheckT = 0.5;
  detect(g);
  g.tipsPending = g.tipsPending.filter((id) => TIPS[id].still?.(g) ?? true);
  if (g.tipRestT > 0 || g.body.dead || !g.tipsPending.length) return;
  for (const id of g.tipsPending) {
    const def = TIPS[id];
    const r = speakerFor(g, def);
    if (!r) continue;
    // 非常時は話さず、収まるまで待つ。
    if (inPeril(g, g.settlement(r.sid), r.x, r.y)) return;
    // ほかの住民のつぶやきと重ならないよう、近くで誰かが話していれば待つ。
    if (g.residents.some((o) => o !== r && o.alive && o.sayT > 0.5 && dist(o.x, o.y, r.x, r.y) < 260)) return;
    g.tipsPending = g.tipsPending.filter((x) => x !== id);
    g.tipsSeen.push(id);
    const lines = linesOf(g, def);
    // 途中でやめた手引きの話し直しは、できごとに二度残さない。
    if (g.tipsCut.includes(id)) g.tipsCut = g.tipsCut.filter((x) => x !== id);
    else {
      g.addLog(`${r.name}「${lines.join('')}」`, 'info');
      const note = noteOf(g, def);
      if (note) g.addLog(note, 'info');
    }
    g.tipSpeaking = { id, rid: r.id, lines, i: 0, t: lineTime(lines[0]) };
    r.sayText = lines[0];
    r.sayT = g.tipSpeaking.t;
    r.thinkT = Math.max(r.thinkT, 10);
    return;
  }
}
