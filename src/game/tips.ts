// 住民の助言（設計書 §21）。
// 最初の画面に詰め込まず、その場面が初めて来た時に、近くの住民が一度だけ短く教える。
// 言葉は頭の上の吹き出しで一文ずつ出し、同じ内容を「できごと」にも残す（読み逃してもよいように）。
import type { Game } from './game';
import type { Resident } from './types';
import type { Job } from '../art/pixels';
import { dist } from '../core/math';
import { dayLen } from './time';

export type TipId = 'dusk' | 'corpse' | 'bite' | 'wound' | 'ruin' | 'altar' | 'town';

interface TipDef {
  /** 話してほしい人の職業（近くにいなければ、近くの大人なら誰でも）。 */
  prefer?: Job;
  /** 吹き出しに一文ずつ出す言葉。 */
  lines: string[];
  /** できごとに添える操作の注記。 */
  note?: string;
  /** 待っている間に、この場面がもう過ぎたら false（言わずに取り下げ、次に場面が来た時にまた待つ）。 */
  still?: (g: Game) => boolean;
}

const TIPS: Record<TipId, TipDef> = {
  dusk: {
    prefer: 'watchman',
    lines: ['日が傾いてきた。', '夜になれば、墓所や廃村から死者が来る。', '夕方の見張りの言葉を聞いておけ。', '今夜が静かか、群れが来るか分かる。'],
    still: (g) => !g.night,
  },
  corpse: {
    prefer: 'priest',
    lines: ['亡骸は、弔わなければ', '次の日の夕暮れに起き上がります。', '司祭の手が足りない時は、', '騎士様が墓地まで運んでください。'],
    note: '（F：亡骸を担ぐ。墓地・灰の碑・聖堂のそばで F：下ろす）',
  },
  bite: {
    prefer: 'priest',
    lines: ['噛まれた者は、三日目の夕暮れに', '死んで起き上がります。', 'それまでに司祭が薬草で手当てすれば、', '助かります。薬草は野で摘めます。'],
  },
  wound: {
    prefer: 'priest',
    lines: ['騎士様、ひどい傷です。', 'その傷は、放っておいても塞がりません。', '昼のうちに聖堂で司祭に診せるか、', '何か食べてください。'],
    note: '（聖堂を F で調べる：司祭に傷を診てもらう）',
    still: (g) => !g.night && g.knight.hp < g.knight.maxHp,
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
    lines: ['ほかの集落の聖堂や倉庫には、', '運んだ鉄や食料を納められます。', '騎士のいない聖堂で儀式をすれば、', 'そこに縛られ直すこともできます。'],
  },
};

/** 設定で切り替える（main が localStorage から読む）。 */
export const tipSettings = { on: true };

/** 話している最中の助言（保存しない）。 */
let speaking: { rid: number; lines: string[]; i: number; t: number } | null = null;
let checkT = 0;
let restT = 0;

function adultNear(g: Game, r: Resident): boolean {
  const k = g.knight;
  return r.alive && r.age >= 15 && r.inside == null && r.sid >= 0 && r.id !== g.heroRid && !r.sworn && dist(r.x, r.y, k.x, k.y) < 170;
}

/** 話し手：近くにいる、望む職業の人。いなければ近くの大人で一番近い人。 */
function speakerFor(g: Game, def: TipDef): Resident | undefined {
  const k = g.knight;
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
  const k = g.knight;
  const home = g.settlement(g.boundSid);
  // 最初の夕方（縛られた集落の夕方の 35 秒）。
  if (!g.night && g.clock.t > dayLen(g.clock.day) - 35) want(g, 'dusk');
  // 最初の亡骸（騎士の集落か、騎士の近く）。
  if (g.corpses.some((c) => !c.knight && (c.sid === g.boundSid || dist(c.x, c.y, k.x, k.y) < 400))) want(g, 'corpse');
  // 初めての感染（騎士の集落の住民）。
  if (home && g.rOf(home).some((r) => r.alive && r.infectedDay != null)) want(g, 'bite');
  // 傷を負ったまま朝を迎えた（夜明けから、昼の 3 割までに体力が 6 割を切っていたら）。
  if (!g.night && !k.dead && g.clock.t < dayLen(g.clock.day) * 0.3 && k.hp < k.maxHp * 0.6) want(g, 'wound');
  for (const s of g.world.sites) {
    const d = dist(k.x, k.y, s.x, s.y);
    if (d > s.r + 80) continue;
    if (s.kind === 'ruin') want(g, 'ruin');
    // 祭壇があるか（miasma.altarUp と同じ。import の循環を避けて直接見る）。
    if (!s.purified && !g.siteState[s.id]?.calming && dist(k.x, k.y, s.altarX, s.altarY) < 260) want(g, 'altar');
  }
  // ほかの集落を初めて知った。
  if (g.settlements.some((s) => s.id !== g.boundSid && s.seen && !s.fallen)) want(g, 'town');
}

/** 毎 tick 呼ぶ。 */
export function update(g: Game, dt: number): void {
  if (speaking) {
    const r = g.resident(speaking.rid);
    if (!r || !r.alive || r.inside != null || g.knight.dead) { speaking = null; restT = 20; return; }
    speaking.t -= dt;
    r.thinkT = Math.max(r.thinkT, 10);
    if (speaking.t <= 0) {
      speaking.i++;
      if (speaking.i >= speaking.lines.length) { speaking = null; restT = 20; return; }
      const text = speaking.lines[speaking.i];
      speaking.t = lineTime(text);
      r.sayText = text;
      r.sayT = speaking.t;
    }
    return;
  }
  if (!tipSettings.on || g.fallen || g.resting || g.flowing) return;
  restT = Math.max(0, restT - dt);
  checkT -= dt;
  if (checkT > 0) return;
  checkT = 0.5;
  detect(g);
  g.tipsPending = g.tipsPending.filter((id) => TIPS[id].still?.(g) ?? true);
  if (restT > 0 || g.knight.dead || !g.tipsPending.length) return;
  for (const id of g.tipsPending) {
    const def = TIPS[id];
    const r = speakerFor(g, def);
    if (!r) continue;
    // ほかの住民のつぶやきと重ならないよう、近くで誰かが話していれば待つ。
    if (g.residents.some((o) => o !== r && o.alive && o.sayT > 0.5 && dist(o.x, o.y, r.x, r.y) < 260)) return;
    g.tipsPending = g.tipsPending.filter((x) => x !== id);
    g.tipsSeen.push(id);
    g.addLog(`${r.name}「${def.lines.join('')}」`, 'info');
    if (def.note) g.addLog(def.note, 'info');
    speaking = { rid: r.id, lines: def.lines, i: 0, t: lineTime(def.lines[0]) };
    r.sayText = def.lines[0];
    r.sayT = speaking.t;
    r.thinkT = Math.max(r.thinkT, 10);
    return;
  }
}

/** 新しい世界・読み込みの時に、話している最中の助言を忘れる。 */
export function reset(): void {
  speaking = null;
  checkT = 0;
  restT = 0;
}
