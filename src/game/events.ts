// 人生の節目と小さな出来事（設計書 §26 K）。
//   - 年齢の問い（問う年齢は milestones.ts の MILESTONE_AGES）：時が流れていない時も、年を取ったら立ち止まって問う。
//   - 15 歳の分かれ道：家の仕事を継ぐ・別の務め・旅に出る・修道院に入る。
//   - 感染した家族を匿うか：蓄えに薬草がない時、住民は感染者を「外の小屋へ移せ」と求める（どの集落でも）。
//   - 「初めて」の出来事：主人公にも住民にも、記録に残る。
//   - 小さな日常の出来事：本当にいる家族・場所から作る。何を大事にしてきたか（問いの答え）で出方が変わる。
import type { Game } from './game';
import type { Resident, Settlement, ValueId } from './types';
import type { Job } from '../art/kinds';
import { dist } from '../core/math';
import { ringR } from './ring';
import { dayLen } from './time';
import { JOB_NAMES } from './lines';
import { MILESTONE_AGES, mainValue } from './milestones';
import { practice, JOB_SKILL } from './skills';
import { inRing, chapelOf, nearestSettlement } from './settlement';
import { inPeril } from './watch';
import { sourceUp } from './miasma';
import * as Hero from './hero';
import * as Funeral from './funeral';
import * as Residents from './residents';
import * as Jobs from './jobs';
import * as Flow from './flow';
import * as Watch from './watch';
import { Rng } from '../core/rng';

// ---- 年齢の問い ----

/** まだ答えていない、迎えた年齢の問い（時が流れていない時）。 */
export function pendingMilestone(g: Game): number | null {
  const r = Hero.heroOf(g);
  if (!r || !r.alive || g.flowing || g.lifeOver) return null;
  const a = MILESTONE_AGES.find((x) => r.age >= x && r.age < x + 1 && !(r.answers ?? []).some((y) => y.age === x));
  return a ?? null;
}

// ---- 15 歳の分かれ道 ----

export type Path = 'inherit' | 'other' | 'travel' | 'abbey';

export interface PathChoice {
  path: Path;
  label: string;
  note: string;
  job?: Job;
}

/** 家の仕事：生きている親の務め（徒弟は鍛冶屋、捨て子は司祭）。 */
export function familyJob(g: Game, r: Resident): Job | undefined {
  if (r.birth === 'apprentice') return 'blacksmith';
  if (r.birth === 'foundling') return 'priest';
  const ps = r.parents.map((id) => (id == null ? undefined : g.resident(id))).filter((p): p is Resident => !!p);
  // 「農夫の子」のような生まれなら、その仕事の親の家の仕事を継ぐ（父か母かによらない）。
  const p = ps.find((o) => o.alive && o.job === (r.birth as string)) ?? ps.find((o) => o.alive && o.job !== 'none') ?? ps.find((o) => o.job !== 'none');
  return p?.job;
}

export function pathChoices(g: Game, r: Resident): PathChoice[] {
  const out: PathChoice[] = [];
  const fj = familyJob(g, r);
  if (fj) out.push({ path: 'inherit', label: `家の仕事を継ぐ（${JOB_NAMES[fj]}）`, note: '慣れた手と、家族のそば', job: fj });
  out.push({ path: 'other', label: '別の務めを選ぶ', note: '集落で足りない務め、得意な技を生かす務め' });
  out.push({ path: 'travel', label: '旅に出る（行商人として）', note: '世界を知るが、家族と集落を留守にする' });
  const abbey = g.settlements.find((s) => !s.fallen && !s.holy && s.kind === 'abbey');
  out.push({ path: 'abbey', label: abbey ? `修道院に入る（${abbey.name}）` : '修道の誓いを立てる', note: '祈りと弔いの道。結ばれることはない' });
  return out;
}

/** 分かれ道を選ぶ（'other' は務めを選ぶ画面で決めるので、ここでは何もしない）。 */
export function choosePath(g: Game, r: Resident, c: PathChoice): void {
  Hero.mark(g, `path:${c.path}`);
  switch (c.path) {
    case 'inherit':
      setJob(g, r, c.job!);
      g.note(r, `家の仕事を継ぎ、${JOB_NAMES[c.job!]}となった。`);
      break;
    case 'travel':
      setJob(g, r, 'peddler');
      g.note(r, '家を出て、行商の旅に出ることにした。');
      practice(g, r, 'carry', 200);
      break;
    case 'abbey': {
      const abbey = g.settlements.find((s) => !s.fallen && !s.holy && s.kind === 'abbey');
      if (abbey && abbey.id !== r.sid) moveTo(g, r, abbey);
      setJob(g, r, 'priest');
      r.vow = true;
      g.note(r, `${abbey ? abbey.name + 'の修道院に入り' : '聖堂で修道の誓いを立て'}、祈りと弔いに生きると誓った。`);
      practice(g, r, 'rite', 200);
      break;
    }
    case 'other':
      break;
  }
}

function setJob(g: Game, r: Resident, j: Job): void {
  r.job = j;
  r.look = { ...r.look, job: j };
  if (r.id === g.heroRid) Hero.refreshBody(g);
}

/** 主人公を、別の集落の住民にする（修道院に入る・移り住む）。体もそこへ。 */
function moveTo(g: Game, r: Resident, s: Settlement): void {
  r.sid = s.id;
  r.homeId = null;
  g.residentsChanged();
  Residents.assignHomes(g, s);
  if (r.id === g.heroRid) {
    const ch = chapelOf(g, s);
    g.body.x = ch?.doorX ?? s.x;
    g.body.y = (ch?.doorY ?? s.y) + 8;
    g.homeSid = s.id;
  }
}

// ---- 感染した家族を匿うか ----

/** 主人公の家族か。 */
export function isFamilyOf(_g: Game, r: Resident, o: Resident): boolean {
  return o.id === r.spouseId || r.children.includes(o.id) || r.parents.includes(o.id) || o.parents.some((p) => p != null && r.parents.includes(p));
}

/**
 * 夜明け：薬草のない集落の感染者を、住民は「外の小屋へ移せ」と求める。
 * NPC の家は 6 割が外へ出し、4 割が匿う。主人公の家族なら、主人公に決めさせる（返す）。時が流れている間は NPC と同じ。
 */
export function demands(g: Game): Resident[] {
  const ask: Resident[] = [];
  const hero = Hero.heroOf(g);
  for (const s of g.settlements) {
    if (s.fallen || s.stock.herb >= Jobs.herbCost(g, s)) continue;
    for (const r of g.rOf(s)) {
      if (r.infectedDay == null || r.exiled != null || r.hidden || r.id === g.heroRid) continue;
      if (hero && hero.alive && !g.flowing && isFamilyOf(g, hero, r) && hero.sid === s.id) { ask.push(r); continue; }
      const rng = new Rng((g.world.seed ^ r.id * 7741) + g.clock.day);
      if (rng.chance(0.6)) exile(g, r);
      else hide(g, r, false);
    }
  }
  return ask;
}

/** 外の小屋へ出す（夜も家に入れない）。 */
export function exile(g: Game, r: Resident): void {
  r.exiled = g.clock.day;
  r.hidden = undefined;
  Residents.leave(g, r);
  g.note(r, '感染を恐れた皆に、柵の外の小屋へ移された。');
  const s = g.settlement(r.sid);
  g.report(s, `${r.name}は、柵の外の小屋へ移された。`, 'bad');
}

/** 匿う（家族が家に置く）。主人公が匿えば、しばらく周りから怖がられる。 */
export function hide(g: Game, r: Resident, byHero: boolean): void {
  r.hidden = true;
  r.exiled = undefined;
  g.note(r, '家族が、感染を隠して家に匿った。');
  if (byHero) {
    const h = Hero.heroOf(g);
    if (h) { h.stigmaUntil = g.clock.day + 8; g.note(h, `感染した${r.name}を、家に匿った。皆の目が冷たい。`); }
  }
}

/**
 * 家 homeId の屋根の下で夜を明かしたか。住民は、旅の途中でも、夜に守りに立つ務め（騎士・見張り）でもなければ家で眠る。
 * 司祭は夜を聖堂で明かし（§40）、昨夜の夜番は持ち場か聖堂にいた（夜番は住民を一人ずつ動かしている集落にだけ立つ）。
 * 一人ずつ動かしている集落では、夜明けにいる建物で決める（家へ退いていれば家で、聖堂へ移されていれば聖堂で夜を明かした）。
 * 主人公は、その家に自分で籠もった時だけ（自分の家でなくても。騎士の主人公は夜は籠もらず守りに立つ）。
 * 移る所は目に見えないので、自分で選んで同じ屋根の下にいた時だけおそれがあるようにする。時が流れる間、主人公は家に籠もって死なない（flow.ts）。
 */
function sharedRoof(g: Game, o: Resident, homeId: number): boolean {
  if (o.id === g.heroRid) return !g.flowing && g.body.inside === homeId;
  if (o.homeId !== homeId || o.trip || o.job === 'knight' || o.job === 'watchman') return false;
  // 一人ずつ動かしている集落では、夜明けに本当にいる所で決める：建物の中なら、その建物が家か（聖堂へ移された子・聖堂の司祭は移らず、
  // 傷を負って家へ退いた夜番・聖堂が壊れて家に籠もった司祭には移る）。外にいる夜番と司祭は、持ち場か手当てに出ていた。
  if (g.detailed.has(o.sid)) {
    if (o.inside != null) return o.inside === homeId;
    return o.job !== 'priest' && !Watch.watchedLastNight(g, o);
  }
  // 数字で進める集落では、聖堂の立っている集落の司祭は聖堂で夜を明かす。夜番は立たない。
  return !Residents.priestChapel(g, o);
}

/** 夜明け：匿われた感染者は、同じ家の誰かに移すことがある。外の小屋の者は、夜に襲われることがある（数字の夜）。 */
export function onDawn(g: Game): void {
  for (const r of g.residents) {
    if (!r.alive) continue;
    if (r.infectedDay == null) { r.exiled = undefined; r.hidden = undefined; continue; }
    if (r.hidden && r.homeId != null) {
      // 移るのは、同じ屋根の下で夜を明かした人だけ（sharedRoof）。
      const homeId = r.homeId;
      const mates = g.residents.filter((o) => o.alive && o !== r && o.infectedDay == null && sharedRoof(g, o, homeId));
      const rng = new Rng((g.world.seed ^ r.id * 131) + g.clock.day);
      if (mates.length && rng.chance(0.15)) {
        const o = mates[rng.int(0, mates.length - 1)];
        Funeral.infect(g, o);
        g.note(o, `匿っていた${r.name}から、感染が移った。`);
        g.report(g.settlement(o.sid), `匿われていた${r.name}から、${o.name}に感染が移った。`, 'bad', true);
      }
    }
    if (r.exiled != null && r.exiled < g.clock.day && !g.detailed.has(r.sid)) {
      const rng = new Rng((g.world.seed ^ r.id * 977) + g.clock.day);
      if (rng.chance(0.3)) Residents.die(g, r, '柵の外の小屋で、屍者に襲われた');
    }
  }
}

/** 外の小屋の場所（柵の外、聖堂の反対側）。 */
export function shedOf(g: Game, s: Settlement): { x: number; y: number } {
  const ch = chapelOf(g, s);
  const a = ch ? Math.atan2(s.y - ch.y, s.x - ch.x) : Math.PI / 2;
  return { x: s.x + Math.cos(a) * (ringR(s) + 30), y: s.y + Math.sin(a) * (ringR(s) + 30) };
}

// ---- 初めての出来事 ----

/** 初めての出来事を記録する（主人公なら画面にも）。 */
export function first(g: Game, r: Resident, key: string, text: string, age?: number): void {
  if (!r.firsts) r.firsts = [];
  if (r.firsts.includes(key)) return;
  r.firsts.push(key);
  if (age != null) r.record.push({ day: g.clock.day, age, text });
  else g.note(r, text);
  if (r.id === g.heroRid && !g.flowing) g.toasts.push(text);
}

/** 年を取った時の「初めて」（歩いた・言葉を話した）。residents.ageUp から。 */
export function agedFirsts(g: Game, r: Resident): void {
  if (r.age === 1) first(g, r, 'walk', '初めて歩いた。', 1);
  if (r.age === 2) {
    const m = r.parents.map((id) => (id == null ? undefined : g.resident(id))).find((p) => p?.alive && p.sex === 'f');
    first(g, r, 'word', `初めての言葉は「${m ? '母さん' : '鐘'}」だった。`, 2);
  }
  if (r.age === 15) first(g, r, 'adult', '大人になった。', 15);
}

/** 夜明け：主人公が柵の外で夜を越えた（初めての時だけ）。 */
export function heroDawn(g: Game): void {
  const r = Hero.heroOf(g);
  if (!r || !r.alive || g.flowing) return;
  // 結婚の申し出（§26 B）。時を流さなくなったので、遊ぶ中で朝に来る（§33 の 1・25）。家で朝を待っていても来る。
  if (g.life.proposal == null) {
    const p = Flow.proposal(g, r);
    if (p) { g.life.proposalDay = g.clock.day; g.life.proposal = p.id; }
  }
  if (g.body.inside != null) return;
  const s = g.settlement(r.sid);
  // 見張り台・石壁の上で夜を越した時は、登り口（輪の内）にいたものとして数える（石壁の上の立つ所は輪の線の上にある）。
  const at = Watch.heroAloft(g)?.at ?? g.body;
  if (s && !inRing(s, at.x, at.y, 0)) first(g, r, 'nightout', '初めて、柵の外で夜を越えた。もう、夜の音を怖がらなかった。');
}

/** まだ答えていない結婚の申し出（申し出た人がまだ申し出られる時だけ）。 */
export function pendingProposal(g: Game): Resident | undefined {
  const id = g.life.proposal;
  if (id == null) return undefined;
  const r = Hero.heroOf(g), o = g.resident(id);
  if (!r || !o || !o.alive || o.sex === r.sex || o.spouseId != null || r.spouseId != null || o.sid !== r.sid) { g.life.proposal = undefined; return undefined; }
  return o;
}

/** 申し出に答える。 */
export function answerProposal(g: Game, accept: boolean): void {
  const r = Hero.heroOf(g), o = pendingProposal(g);
  g.life.proposal = undefined;
  if (!r || !o) return;
  if (accept) Flow.marry(g, r, o);
  else g.note(r, `${o.name}の申し出を断った。`);
}

// ---- 小さな日常の出来事 ----

/** 小さな出来事の台詞を、その人が頭の上で言う遠さ。 */
const MOMENT_NEAR = 200;

interface Moment {
  value: ValueId;
  text: string;
  /** 起きた時に、少しだけ育つ技。 */
  grow?: [Parameters<typeof practice>[2], number];
  /** その場にいる人の台詞（主人公のそばにいれば、頭の上で言う。設計書 §41）。 */
  who?: Resident;
  say?: string;
}

/** いまの暮らしから、起こりうる小さな出来事を並べる（本当にいる人と場所から）。 */
export function moments(g: Game, r: Resident): Moment[] {
  const out: Moment[] = [];
  const get = (id: number | null) => (id == null ? undefined : g.resident(id));
  const s = g.settlement(r.sid);
  const sp = get(r.spouseId);
  const kids = r.children.map(get).filter((o): o is Resident => !!o && o.alive);
  const young = kids.filter((k) => k.age < 12);
  const parents = r.parents.map(get).filter((o): o is Resident => !!o);
  const lost = [...parents, ...r.children.map(get)].filter((o): o is Resident => !!o && !o.alive && o.rest === 'buried');
  for (const k of young) {
    const tool = r.job !== 'none' ? JOB_NAMES[r.job] : '大人';
    out.push({ value: 'family', text: `${k.name}が、${tool}の真似をして歩き回っていた。`, who: k, say: `見て、${tool}みたいでしょ。` });
    if (k.age >= 3) out.push({ value: 'family', text: `${k.name}が、柵の向こうの森の名前を全部言えると胸を張った。`, who: k, say: '柵の向こうの森の名前、全部言えるよ。' });
  }
  if (sp?.alive) out.push({ value: 'family', text: `${sp.name}が、冬の歌を小さく口ずさんでいた。`, who: sp, say: '♪ 雪の下で、灯は眠る……' });
  if (r.age < 15) for (const p of parents.filter((o) => o.alive && o.job !== 'none')) {
    out.push({ value: 'family', text: `${p.sex === 'f' ? '母' : '父'}の${p.name}が、${JOB_NAMES[p.job]}の手ほどきをしてくれた。`, grow: [JOB_SKILL[p.job] ?? 'gather', 30], who: p, say: 'いいか、手はこう動かすんだ。' });
  }
  for (const p of parents.filter((o) => o.alive && o.greyDay != null)) out.push({ value: 'family', text: `${p.sex === 'f' ? '母' : '父'}の${p.name}の髪は、もう真っ白だった。` });
  for (const d of lost) out.push({ value: 'faith', text: `${d.name}の墓に、誰かが野の花を供えていた。`, grow: ['rite', 10] });
  out.push({ value: 'faith', text: '夕べの鐘の音が、今日はやけに澄んで聞こえた。' });
  const watch = s ? g.rOf(s).find((o) => o.job === 'watchman' && o !== r && o.age >= 15) : undefined;
  if (watch) out.push({ value: 'duty', text: `見張りの${watch.name}が、夜の槍の構え方を教えてくれた。`, grow: ['fight', 25], who: watch, say: '腰を落とせ。槍は胸の高さで構えろ。' });
  out.push({ value: 'duty', text: '柵の杭が一本、傾いていた。土を寄せて立て直しておいた。', grow: ['build', 15] });
  const far = g.world.sites.find((o) => g.sighted.includes(o.id) && sourceUp(g, o) && s && dist(o.x, o.y, s.x, s.y) > 900);
  if (far) out.push({ value: 'wander', text: `遠くに、${far.name}の影が見えた。いつか、あそこまで行けるだろうか。` });
  const other = s ? nearestSettlement(g, s.x, s.y, (o) => !o.fallen && o !== s) : undefined;
  if (other) out.push({ value: 'wander', text: `${other.name}から来た者が、向こうの暮らしの話をしていた。`, grow: ['talk', 15] });
  return out;
}

/** 一日に一度ほど、昼の集落の中で、小さな出来事が起きる。大事にしてきたものほど出やすい。 */
export function daily(g: Game): void {
  const r = Hero.heroOf(g);
  if (!r || !r.alive || g.flowing || g.night || g.body.dead) return;
  const s = g.settlement(r.sid);
  if (!s || !inRing(s, g.body.x, g.body.y, 40)) return;
  // 非常時は起きない（その日のうちに収まれば、まだ起きうる）。
  if (inPeril(g, s, g.body.x, g.body.y)) return;
  const dl = dayLen(g.cal, g.clock.day);
  if (g.clock.t < dl * 0.3 || g.clock.t > dl * 0.8) return;
  const key = `m${g.clock.day}`;
  if (r.deedsOf?.[key]) return;
  if (!r.deedsOf) r.deedsOf = {};
  r.deedsOf[key] = 1;
  const rng = new Rng((g.world.seed ^ r.id * 2203) + g.clock.day);
  if (!rng.chance(0.6)) return;
  const all = moments(g, r);
  const seen = new Set(r.record.slice(-30).map((n) => n.text));
  const pool = all.filter((m) => !seen.has(m.text));
  if (!pool.length) return;
  const main = mainValue(r);
  const w = pool.map((m) => 1 + (r.values?.[m.value] ?? 0) + (m.value === main ? 1 : 0));
  let x = rng.next() * w.reduce((a, b) => a + b, 0);
  let pick = pool[0];
  for (let i = 0; i < pool.length; i++) { x -= w[i]; if (x <= 0) { pick = pool[i]; break; } }
  g.note(r, pick.text);
  // その場にいる人なら、主人公のそばで台詞にする（文ではなく、見て聞く出来事にする）。
  const by = pick.who;
  if (by && pick.say && by.alive && by.inside == null && dist(by.x, by.y, g.body.x, g.body.y) < MOMENT_NEAR) Residents.say(g, by, pick.say);
  if (pick.grow) practice(g, r, pick.grow[0], pick.grow[1]);
}

