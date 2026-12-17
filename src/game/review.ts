// 一生の振り返りと、別の誰かとして続けること（設計書 §26 C）。
//   - 点数はつけない。歩んだ道・家族・問いと答え・技・珍しい経歴・同じ季節の子を並べる。
//   - 珍しい経歴は、その世界で何人目かを数えて「この世界で初めて」を拾う。
//   - 続ける人：子・孫、縁者、縁のある一人（生まれの問いで決まる。§26 K）、同じ集落の誰か、生まれを選ぶ誰か。家族なら形見（身に着けた物）を受け継ぐ。
import type { Game } from './game';
import type { Resident, BirthKind } from './types';
import { personLabel } from './lines';
import { MEMORY_AGE } from './milestones';
import { SKILLS, SKILL_NAMES, skill } from './skills';
import { relicName } from './expedition';
import { BIRTHS, birthName, memories } from './birth';
import * as Hero from './hero';
import { returnGear } from './oath';
import { yearLabel, bornEra } from './calendar';
import { eraOf, eraText, seasonName, dayLen } from './time';
import { kanjiNum } from '../world/history';
import * as Travel from './travel';
import { stageOn } from './village';
import { stageName } from '../world/names';

export interface Title {
  id: string;
  text: string;
  /** この世界で、この経歴を持った何人目か。 */
  nth: number;
}

export interface Review {
  name: string;
  head: string;
  /** 生まれた年（「大崩れから二年――灰原村が落ちた年に生まれた。」）。§27。 */
  born: string;
  death: string;
  path: { age: number | null; day: number; text: string }[];
  answers: { age: number; q: string; a: string }[];
  family: string[];
  skills: string[];
  titles: Title[];
  peers: string[];
}

function rel(g: Game, id: number | null): Resident | undefined {
  return id == null ? undefined : g.resident(id);
}

/** 子と孫。 */
export function descendants(g: Game, r: Resident): { kids: Resident[]; grand: Resident[] } {
  const kids = r.children.map((id) => rel(g, id)).filter((o): o is Resident => !!o);
  const grand = kids.flatMap((k) => k.children.map((id) => rel(g, id))).filter((o): o is Resident => !!o);
  return { kids, grand };
}

/** 兄弟（同じ親を持つ）と、その子（甥・姪）。 */
export function kin(g: Game, r: Resident): { sibs: Resident[]; nieces: Resident[] } {
  const ps = r.parents.map((id) => rel(g, id)).filter((o): o is Resident => !!o);
  const sibs = [...new Set(ps.flatMap((p) => p.children))].filter((id) => id !== r.id).map((id) => rel(g, id)).filter((o): o is Resident => !!o);
  const nieces = sibs.flatMap((s) => s.children.map((id) => rel(g, id))).filter((o): o is Resident => !!o);
  return { sibs, nieces };
}

/** 珍しい経歴（その人が持っている物）。 */
function titlesOf(g: Game, r: Resident): { id: string; text: string }[] {
  const out: { id: string; text: string }[] = [];
  const m = (k: string) => Hero.marked(r, k);
  const birth = r.birth && r.birth !== 'legacy' ? BIRTHS[r.birth as Exclude<BirthKind, 'legacy'>] : undefined;
  if (birth && birth.rarity !== 'common') out.push({ id: `birth:${r.birth}`, text: `${birth.name}として生まれた` });
  if (r.job === 'knight' || m('sworn')) out.push({ id: 'sworn', text: '聖堂で誓いを立て、騎士として生きた' });
  if (m('unbound')) out.push({ id: 'unbound', text: '誓いを解き、ふたたび人の暮らしに戻った' });
  if (m('oathBroken')) out.push({ id: 'oathBroken', text: '守るべき夜に、誓った集落を空けた' });
  if (m('altar')) out.push({ id: 'altar', text: `穢れた地を${m('altar')}つ鎮めた` });
  if (m('kills') >= 30) out.push({ id: 'kills30', text: `屍者を${m('kills')}体討った` });
  else if (m('kills') >= 10) out.push({ id: 'kills10', text: `屍者を${m('kills')}体討った` });
  if (m('carried') >= 5) out.push({ id: 'carried', text: `${m('carried')}人の亡骸を担いで弔いへ運んだ` });
  if (m('founded')) out.push({ id: 'founded', text: '新しい集落を開いた' });
  if (m('fled')) out.push({ id: 'fled', text: '集落の陥落を生き延びた' });
  if (m('cured')) out.push({ id: 'cured', text: '感染から生還した' });
  if (m('deliver') >= 5) out.push({ id: 'deliver', text: `${m('deliver')}度、ほかの集落へ物を届けた` });
  if (m('escort') >= 3) out.push({ id: 'escort', text: `${m('escort')}人を別の集落へ導いた` });
  if (m('forged')) out.push({ id: 'forged', text: '自分の手で武具を打った' });
  if (m('peers')) out.push({ id: 'peers', text: '同じ季節に生まれた者と、旅の途中で出会った' });
  if (r.greyDay != null && r.deathCause?.includes('老衰')) out.push({ id: 'old', text: `${Math.floor(r.age)}歳で天寿を全うした` });
  if (r.age < 15) out.push({ id: 'young', text: '大人になる前に、一生を終えた' });
  const { kids, grand } = descendants(g, r);
  if (kids.length + grand.length >= 6) out.push({ id: 'clan', text: `子と孫、あわせて${kids.length + grand.length}人に囲まれた` });
  const top = SKILLS.filter((id) => skill(r, id) >= 90);
  for (const id of top) out.push({ id: `master:${id}`, text: `「${SKILL_NAMES[id]}」の技を極めた` });
  const visited = Object.keys(r.deedsOf ?? {}).filter((k) => k.startsWith('v')).length;
  if (visited >= 4) out.push({ id: 'roamer', text: `${visited}つの集落を訪ねた` });
  if (visited <= 1 && r.age >= 30) out.push({ id: 'homebody', text: '生まれた集落から、ほとんど出なかった' });
  if (r.lineage) out.push({ id: 'scion', text: `名のある騎士${r.lineage}の血を引いた` });
  const jobs = new Set(r.record.filter((n) => n.text.endsWith('の務めを負った。')).map((n) => n.text));
  if (jobs.size >= 3) out.push({ id: 'jobs', text: `${jobs.size}つの務めを渡り歩いた` });
  return out;
}

/** 暮らした集落が、その人の一生の間に育っていれば一文にする（「柵もない開墾地だった麦の里が、石垣の郷になるまで生きた」。§32）。 */
function grewWith(g: Game, r: Resident): string {
  const s = g.settlement(r.sid) ?? g.settlement(r.restSid);
  if (!s || !s.stages.length) return '';
  const from = stageOn(s, Math.max(r.bornDay ?? 0, s.foundedDay));
  const to = stageOn(s, r.deathDay ?? g.clock.day);
  if (to <= from) return '';
  return `${from === 0 ? '柵もない' : ''}${stageName(s.kind, from)}だった${s.name}が、${stageName(s.kind, to)}になるまで生きた。`;
}

/** 振り返りを作る。経歴の数え（この世界で何人目か）もここで記録する。 */
export function review(g: Game, r: Resident): Review {
  const birth = r.birth ? birthName(r.birth) : '';
  const s = g.settlement(r.sid);
  const head = `${birth ? birth + '。' : ''}${s ? s.name + 'の' : ''}${personLabel(r.age, r.job, r.sex, r.role)}・${r.sex === 'm' ? '男' : '女'}`;
  const born = `${yearLabel(g, bornEra(g, r), kanjiNum)}に生まれた。`;
  const dEra = eraOf(g.cal, r.deathDay ?? g.clock.day);
  const death = (r.alive ? `${Math.floor(r.age)}歳。まだ生きている。` : `${eraText(dEra, kanjiNum)}の${seasonName(g.cal, r.deathDay ?? g.clock.day)}（${r.deathDay}日目）、${Math.floor(r.age)}歳で死んだ。${r.deathCause ?? ''}。`) + grewWith(g, r);
  // 歩んだ道：大事な出来事を、古い順に。
  const key = /初めて|結ばれ|生まれた|亡くした|騎士|移り住|開いた|務め|弔|討|落ち|逃げ延|感染|大人になった|旅|誓い|形見|祖|預け|記憶は？|生きる？|縁がある/;
  const notes = r.record.filter((n) => key.test(n.text));
  const path = (notes.length > 18 ? [...notes.slice(0, 6), ...notes.slice(-12)] : notes).map((n) => ({ age: n.age ?? null, day: n.day, text: n.text }));
  const fam: string[] = [];
  const f = rel(g, r.parents[0]), mo = rel(g, r.parents[1]);
  for (const p of [f, mo]) if (p) fam.push(`${p.sex === 'm' ? '父' : '母'}：${p.name}${p.alive ? '' : '（故）'}`);
  const sp = rel(g, r.spouseId);
  if (sp) fam.push(`${sp.sex === 'm' ? '夫' : '妻'}：${sp.name}${sp.alive ? '' : '（故）'}`);
  const { kids, grand } = descendants(g, r);
  if (kids.length) fam.push(`子：${kids.map((k) => `${k.name}${k.alive ? `（${Math.floor(k.age)}）` : '（故）'}`).join('、')}`);
  if (grand.length) fam.push(`孫：${grand.length}人（生きている者 ${grand.filter((x) => x.alive).length}人）`);
  if (!fam.length) fam.push('身寄りはなかった。');
  const sk = SKILLS.filter((id) => skill(r, id) >= 1).sort((a, b) => skill(r, b) - skill(r, a)).slice(0, 4).map((id) => `${SKILL_NAMES[id]} ${Math.floor(skill(r, id))}`);
  // 珍しい経歴：この世界で何人目か。
  const tally = g.life.titles ?? (g.life.titles = {});
  const titles = titlesOf(g, r).map((t) => {
    const done = g.life.counted?.includes(r.id);
    if (!done) tally[t.id] = (tally[t.id] ?? 0) + 1;
    return { ...t, nth: tally[t.id] ?? 1 };
  });
  if (!g.life.counted) g.life.counted = [];
  if (!g.life.counted.includes(r.id)) g.life.counted.push(r.id);
  const peers = g.life.peers.filter((id) => id !== r.id).map((id) => rel(g, id)).filter((o): o is Resident => !!o).map((p) => {
    const ps = g.settlement(p.sid);
    return p.alive
      ? `${p.name}（${ps?.name ?? '旅の空'}・${personLabel(p.age, p.job, p.sex, p.role)}・${Math.floor(p.age)}歳）`
      : `${p.name}（${p.deathDay}日目、${Math.floor(p.age)}歳で死んだ。${p.deathCause ?? ''}）`;
  });
  return { name: r.name, head, born, death, path, answers: (r.answers ?? []).filter((a) => a.q).sort((a, b) => a.age - b.age), family: fam, skills: sk, titles, peers };
}

// ---- 誰として続けるか ----

export interface Successor {
  kind: 'child' | 'kin' | 'bond' | 'neighbor' | 'lottery' | 'drifter';
  /** 住民 ID（新しく生まれる誰か・流れ着いた誰かは -1）。 */
  rid: number;
  label: string;
  note: string;
  /** 生まれを選ぶ誰か：選んだ候補（§26 A。選ばずに来たら、ランダムに一人）。 */
  cand?: import('./candidates').Candidate;
}

function usable(g: Game, o: Resident | undefined): o is Resident {
  // 聖都の住民は続けられない（主人公はまだ聖都に住まない。設計書 §13・§56）。
  const s = o && o.sid >= 0 ? g.settlement(o.sid) : undefined;
  return !!o && o.alive && o.age >= 15 && !!s && !s.fallen && !s.holy && !o.trip;
}

/** 続けられる人（3〜5 人）。 */
export function successors(g: Game, r: Resident): Successor[] {
  const out: Successor[] = [];
  const seen = new Set<number>([r.id]);
  const add = (kind: Successor['kind'], o: Resident, label: string) => {
    if (seen.has(o.id)) return;
    seen.add(o.id);
    const s = g.settlement(o.sid);
    out.push({ kind, rid: o.id, label: kind === 'bond' ? `${label}${o.name}` : `${label}の${o.name}`, note: `${personLabel(o.age, o.job, o.sex, o.role)}・${Math.floor(o.age)}歳・${s?.name ?? ''}` });
  };
  const { kids, grand } = descendants(g, r);
  for (const k of kids.filter((o) => usable(g, o)).sort((a, b) => b.age - a.age).slice(0, 2)) add('child', k, k.sex === 'm' ? '息子' : '娘');
  if (out.length < 2) for (const gc of grand.filter((o) => usable(g, o)).slice(0, 2 - out.length)) add('child', gc, '孫');
  const { sibs, nieces } = kin(g, r);
  const sp = rel(g, r.spouseId);
  const kinPool = [...sibs.map((o) => [o, o.sex === 'm' ? (o.age > r.age ? '兄' : '弟') : o.age > r.age ? '姉' : '妹'] as const), ...nieces.map((o) => [o, o.sex === 'm' ? '甥' : '姪'] as const), ...(sp ? [[sp, sp.sex === 'm' ? '夫' : '妻'] as const] : [])];
  const k = kinPool.find(([o]) => usable(g, o));
  if (k) add('kin', k[0], k[1]);
  const bond = rel(g, r.bondId ?? null);
  if (usable(g, bond)) add('bond', bond, '縁のある');
  const s = g.settlement(r.sid);
  const pool = s ? g.rOf(s).filter((o) => usable(g, o) && !seen.has(o.id) && o.age >= 15) : [];
  if (pool.length) add('neighbor', pool[(r.id * 7) % pool.length], `${s!.name}`);
  if (g.settlements.some((o) => !o.fallen && !o.holy)) out.push({ kind: 'lottery', rid: -1, label: '生まれを選ぶ誰か', note: 'この世界のどこかの集落の、まだ知らない誰か（候補から選ぶ）' });
  // 続けられる人が誰もいない：遠くから流れ着いた誰かとして続ける（§30）。
  if (!out.length) out.push({ kind: 'drifter', rid: -1, label: '遠くから流れ着いた誰か', note: '滅びた土地に、ひとりで来た大人の流れ者' });
  return out;
}

/** 家族か（形見を受け継ぐ）。 */
export function isFamily(g: Game, dead: Resident, o: Resident): boolean {
  const { kids, grand } = descendants(g, dead);
  const { sibs, nieces } = kin(g, dead);
  return [...kids, ...grand, ...sibs, ...nieces].includes(o) || o.id === dead.spouseId;
}

/** 選んだ人に乗り移って、一生を続ける。家族なら形見を受け継ぐ。 */
export function continueAs(g: Game, dead: Resident, o: Resident): string {
  const heir = isFamily(g, dead, o);
  const kit = dead.kit;
  // 聖堂の剣と鎧は誓いに付いて授かった物なので、亡骸と共に葬られ、家族にも残らない。鍛冶場で打ち直した物は形見に残る。
  if (kit && dead.oathGear) returnGear(kit.gear, dead.oathGear);
  let text = '';
  if (heir && kit && (kit.relics.length || kit.gear.sword + kit.gear.armor + kit.gear.shield > 0)) {
    const mine = o.kit ?? { gear: { sword: 0, armor: 0, shield: 0 }, relics: [], equip: { sword: null, armor: null, shield: null } };
    o.kit = {
      gear: { sword: Math.max(mine.gear.sword, kit.gear.sword), armor: Math.max(mine.gear.armor, kit.gear.armor), shield: Math.max(mine.gear.shield, kit.gear.shield) },
      relics: [...new Set([...mine.relics, ...kit.relics])],
      equip: { ...kit.equip },
    };
    const names = kit.relics.map((id) => relicName(g, id));
    text = `${dead.name}の形見${names.length ? `（${names.join('・')}）` : ''}を受け継いだ。`;
    g.note(o, text);
    dead.kit = undefined;
  }
  // これまで（§33 の 31）を記録に残す。生まれを選ぶ誰か（lottery）と同じく、手帳と次の振り返りに出る。
  mergeMemories(g, o);
  g.note(o, `${dead.name}の死の後、その歩みを継いだ。`);
  Hero.possess(g, o);
  g.lifeOver = null;
  g.life.interlude = undefined;
  g.life.lives.push(o.id);
  g.life.since = g.clock.day;
  g.addLog(`${o.name}として、一生が続く。`, 'info', true);
  return text;
}

/**
 * 世界で暮らしてきた人の記録に、これまで（§33 の 31）を年の順に差し込む。後ろに足すと、本当に記した行（同じ季節の生まれ・務め・誓い）より
 * 幼い年の行が後に並ぶ。本当に記した行と重なる行と、本当の務めがあるのに「いまの務めに十五でついた」とする行は入れない。
 */
function mergeMemories(g: Game, o: Resident): void {
  const have = new Set(o.record.map((n) => n.text));
  const worked = o.record.some((n) => /務めを負った|誓いを立て/.test(n.text));
  // 世界で育った人には、本当に記した「初めて」の行がある（言葉は、その時の親で決まったので文が違うことがある）。
  const firsts = new Set(o.firsts ?? []);
  const lived = (t: string) => (firsts.has('walk') && t === '初めて歩いた。') || (firsts.has('word') && t.startsWith('初めての言葉は')) || (firsts.has('adult') && t === '大人になった。');
  // 家族の生まれと死は、本当に記した行（「子の◯◯が生まれた」「◯◯を亡くした」）と言い方が違うので、名前で見る。
  const kinLine = (t: string) => {
    const m = /^(?:父|母|連れ合い|息子|娘|弟|妹|兄|姉|祖父|祖母)の(.+?)が(死んだ|生まれた)。/.exec(t);
    if (!m) return false;
    return m[2] === '死んだ' ? have.has(`${m[1]}を亡くした。`) || have.has(`連れ合いの${m[1]}を亡くした。`) : have.has(`子の${m[1]}が生まれた。`);
  };
  const add = memories(g, o)
    .filter((l) => !have.has(l.text) && !lived(l.text) && !kinLine(l.text) && !(worked && l.text.endsWith('の務めについた。')))
    .map((l) => ({ n: { day: g.clock.day, age: l.age, text: l.text }, at: l.day ?? -Infinity }));
  // 年の順、同じ年なら起きた日の順（日の分からない思い出は、その年の初め）。本当に記した行どうしの順は崩さない。
  const all = [...add, ...o.record.map((n) => ({ n, at: n.day }))];
  all.sort((a, b) => (a.n.age ?? 0) - (b.n.age ?? 0) || a.at - b.at);
  o.record = all.map((x) => x.n);
  // 記録の上限（g.note と同じく、最初の行は残して古い方から）。
  if (o.record.length > 60) o.record.splice(1, o.record.length - 60);
}

/** 流れ着いた誰かが持ってくる食べ物（家がないので、しばらくはこれで食いつなぐ）。 */
export const DRIFTER_FOOD = 4;

/**
 * 遠くから流れ着いた誰かとして続ける（§30）。生まれの乱数は引かない。他人なので形見は受け継がない。
 * 夜や夕方なら、次の朝まで時を進めてから着く（最初の夜にすぐ倒れないよう、一日分の明るさを渡す）。
 */
export function continueAsDrifter(g: Game, dead: Resident): Resident {
  if (g.night || g.clock.t > dayLen(g.cal, g.clock.day) / 2) g.passNight();
  const o = Travel.drifter(g);
  if (dead.job === 'knight') g.addLog(`${dead.name}の剣と鎧は、弔う者もないまま野に残された。`, 'info');
  g.note(o, `${dead.name}の死の後、その土地に流れ着いた。`);
  Hero.possess(g, o);
  g.body.carrying = { food: DRIFTER_FOOD };
  g.body.gifts = undefined;
  // これまでを持たないので、いちばん古い記憶は問わない（何のために生きるかだけ、着いた日に問う。§26 K）。
  o.answers = [{ age: MEMORY_AGE, q: '', a: '' }];
  g.lifeOver = null;
  g.life.interlude = undefined;
  g.life.lives.push(o.id);
  g.life.since = g.clock.day;
  g.addLog(`${o.name}として、一生が続く。遠くから、この滅びた土地へ流れ着いた。`, 'info', true);
  g.banner = { text: '流れ着いた', sub: `${o.name}は、灯の消えた土地にひとりで立っている。`, t: 0 };
  return o;
}

/** 経歴の「この世界で◯人目」の言い方。 */
export function nthText(n: number): string {
  return n <= 1 ? 'この世界で初めて' : `この世界で${n}人目`;
}
