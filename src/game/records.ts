// 人物の記録（設計書 §8・§19）と、遊んでいる間に起きたことから作る身の上・住民の言葉（§15 の 5）。
//   - 世界を閉じる時に一人を選ぶと、その人の記録が次の世界へ引き継がれ、流れ者として門に来る（§30）。
//   - 生き残りがいなければ、亡くなった人の一人が新しい世界の「古い記録」に言い伝えとして残る。
//   - 記録は世界の外へ持ち出せる形式（小さな JSON）。エクスポート・インポートができる。第9段階でそのままサーバーへ送る。
import * as Miasma from './miasma';
import type { Game } from './game';
import type { Resident, PersonRecord, Settlement, Deed, DeedHero } from './types';
import { RECORDS_KEY, RING_R, WORLD_W, WORLD_H } from './constants';
import { JOB_NAMES, personLabel } from './lines';
import { TRAITS } from '../world/traits';
import { dist } from '../core/math';
import { LOOK_COUNTS, type Job } from '../art/kinds';
import { reveal } from './lore';

const JOBS: Job[] = ['farmer', 'gatherer', 'hunter', 'carpenter', 'blacksmith', 'priest', 'watchman', 'none'];

/** 次の世界へ持っていく物（ブラウザに保存する）。 */
interface Bequest {
  person?: PersonRecord;
  legend?: PersonRecord;
}

// ---- 記録の形式 ----

/** 中身のチェック（書き換えや壊れを見分けるための、簡単なハッシュ）。 */
export function checksum(r: Omit<PersonRecord, 'check'>): string {
  const body = JSON.stringify([r.format, r.v, r.name, r.house, r.sex, r.age, r.job, r.look, r.world, r.events, r.death ?? null]);
  let h = 2166136261;
  for (let i = 0; i < body.length; i++) {
    h ^= body.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}

/** 住民から人物の記録を作る。 */
export function makeRecord(g: Game, r: Resident): PersonRecord {
  const s = g.settlement(r.sid) ?? g.settlement(r.restSid) ?? g.settlement(r.trip?.from);
  const base: Omit<PersonRecord, 'check'> = {
    format: 'lychgate/person',
    v: 2,
    name: r.name,
    house: r.house,
    sex: r.sex,
    age: Math.floor(r.age),
    job: r.job,
    look: { hair: r.look.hair, skin: r.look.skin, cloth: r.look.cloth },
    world: { seed: g.world.seed, trait: TRAITS[g.world.traits[0]].name, settlement: s?.name ?? '旅の空', day: g.clock.day },
    events: notableEvents(g, r),
    ...(r.alive ? {} : { death: { day: r.deathDay ?? g.clock.day, cause: r.deathCause ?? '' } }),
  };
  return { ...base, check: checksum(base) };
}

/** その人の主な出来事（3 つまで）。人物の記録から、生き死にに関わる物を選ぶ。 */
function notableEvents(g: Game, r: Resident): string[] {
  const weight = (t: string): number => {
    if (/亡くした|起き上がった|葬った|荼毘|落ち|逃げ延び/.test(t)) return 3;
    if (/生まれた|結ばれ|夫婦|開いた|迎えられ|移り住/.test(t)) return 2;
    if (/建てた|打ち上げ|治した/.test(t)) return 1;
    return 0;
  };
  const notes = r.record.filter((n) => !n.text.startsWith('「') && weight(n.text) > 0);
  const top = notes.slice().sort((a, b) => weight(b.text) - weight(a.text) || b.day - a.day).slice(0, 3).sort((a, b) => a.day - b.day);
  return top.map((n) => `${n.day}日目、${n.text}`).map((t) => t.slice(0, 80));
  void g;
}

/** 読み込んだ物が人物の記録として正しいかを確かめる。正しければ記録、だめなら理由。 */
export function validate(raw: unknown): PersonRecord | string {
  if (!raw || typeof raw !== 'object') return '記録の形をしていない。';
  const r = raw as Partial<PersonRecord>;
  if (r.format !== 'lychgate/person') return 'Lychgate の人物の記録ではない。';
  if (r.v !== 2) return `この版（${String(r.v)}）の記録は読めない。`;
  if (typeof r.name !== 'string' || !r.name || r.name.length > 16) return '名前が読めない。';
  if (typeof r.house !== 'string' || r.house.length > 16) return '家の名が読めない。';
  if (r.sex !== 'm' && r.sex !== 'f') return '性別が読めない。';
  if (typeof r.age !== 'number' || r.age < 0 || r.age > 99) return '年齢が読めない。';
  if (!JOBS.includes(r.job as Job)) return '職業が読めない。';
  if (!r.look || typeof r.look.hair !== 'number' || typeof r.look.skin !== 'number' || typeof r.look.cloth !== 'number') return '見た目が読めない。';
  if (!r.world || typeof r.world.settlement !== 'string') return 'どこの人か読めない。';
  if (!Array.isArray(r.events) || r.events.length > 3 || r.events.some((e) => typeof e !== 'string' || e.length > 120)) return '出来事が読めない。';
  const { check, ...rest } = r as PersonRecord;
  if (checksum(rest) !== check) return '記録が書き換えられているか、壊れている。';
  return r as PersonRecord;
}

/** エクスポートする文字列（数 KB に収まる）。 */
export function serialize(rec: PersonRecord): string {
  return JSON.stringify(rec, null, 1);
}

/** ブラウザに記録をファイルとして渡す。 */
export function download(rec: PersonRecord): void {
  const blob = new Blob([serialize(rec)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `人物の記録_${rec.name}.json`;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}

/** ファイルを選ばせて読み込む。 */
export function pickFile(onLoad: (text: string) => void): void {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = 'application/json,.json';
  input.onchange = () => {
    const f = input.files?.[0];
    if (!f) return;
    if (f.size > 16 * 1024) { onLoad(''); return; }
    f.text().then(onLoad).catch(() => onLoad(''));
  };
  input.click();
}

/** 記録を読み込んで、今の世界に流れ者として迎える（次の朝、門に来る）。結果の一言を返す。 */
export function importText(g: Game, text: string): string {
  let raw: unknown;
  try { raw = JSON.parse(text); } catch { return 'ファイルを読み込めなかった。'; }
  const rec = validate(raw);
  if (typeof rec === 'string') return rec;
  if (rec.death) return `${rec.name}はもう亡くなっている。亡き人は流れ者にはなれない。`;
  if (g.incoming.some((o) => o.check === rec.check) || g.residents.some((o) => o.legacy?.check === rec.check)) return `${rec.name}は、もうこの世界に来ている。`;
  g.incoming.push(rec);
  g.addLog(`遠い土地の${rec.name}の噂を聞いた。近いうちに、門に来るだろう。`, 'info', true);
  return `${rec.name}の記録を読み込んだ。次の朝、流れ者として門に来る。`;
}

// ---- この世界を閉じる時と、次の世界（§30：世界は終わらない。閉じるのは主人公が選んだ時だけ） ----

/** 世界を閉じる時に選べる人：いま生きている、名前を知っている人。 */
export function endCandidates(g: Game): Resident[] {
  const known = (r: Resident) => {
    if (r.trip?.follow) return true;
    const s = g.settlement(r.sid);
    return !!s && (s.id === g.homeSid || !!s.seen);
  };
  return g.residents.filter((r) => r.alive && r.age >= 6 && known(r)).sort((a, b) => b.record.length - a.record.length).slice(0, 12);
}

/** 生き残りがいない時に、言い伝えになる人（記録の一番長い故人）。 */
export function legendCandidate(g: Game): Resident | undefined {
  return g.residents.filter((r) => !r.alive && r.age >= 15).sort((a, b) => b.record.length - a.record.length)[0];
}

/** 次の世界へ引き継ぐ。 */
export function bequeath(g: Game, r: Resident | undefined): void {
  const b: Bequest = {};
  if (r && r.alive) b.person = makeRecord(g, r);
  else if (r) b.legend = makeRecord(g, r);
  try { localStorage.setItem(RECORDS_KEY, JSON.stringify(b)); } catch { /* 保存できない環境では引き継がない */ }
}

/** 新しい世界：前の世界から来る人と言い伝えを受け取る。 */
export function arriveFromPast(g: Game): void {
  let b: Bequest | null = null;
  try {
    const raw = localStorage.getItem(RECORDS_KEY);
    if (raw) b = JSON.parse(raw) as Bequest;
    // 生まれの候補を待つ世界は、選ぶまで保存しない。その間に読み込み直しても受け取れるよう、消すのは最初の保存の時（Game.persist）。
    if (g.life.lives.length) localStorage.removeItem(RECORDS_KEY);
    else if (raw) g.bequestHeld = true;
  } catch { b = null; }
  if (!b) return;
  if (b.person && typeof validate(b.person) !== 'string') g.incoming.push(b.person);
  if (b.legend && typeof validate(b.legend) !== 'string') {
    const l = b.legend;
    const text = `遠い土地の言い伝え。${l.world.settlement}という集落に、${l.name}という${JOB_NAMES[l.job] || '者'}がいた。${l.events.map((e) => e.replace(/^\d+日目、/, '')).join('')}${l.death ? `${l.death.cause}。` : ''}その名を覚えている者は、もうこの灰の野にしかいない。`;
    g.extraLore.push({ id: 'legend', title: `${l.name}の言い伝え`, text });
    reveal(g, 'legend', true);
  }
}

/** 夜明け：待っている人を門に向かわせる（新しい世界では二日目から）。 */
export function onDawn(g: Game, spawn: (rec: PersonRecord) => void): void {
  if (!g.incoming.length || g.clock.day < 2) return;
  spawn(g.incoming.shift()!);
}

/** 記録の人の身の上（前の世界の地名や人名を「遠い土地の話」として語る）。 */
export function legacyStory(rec: PersonRecord): string {
  const ev = rec.events.map((e) => e.replace(/^\d+日目、/, '').replace(/。$/, '')).filter(Boolean);
  const parts = [`遠い土地から来た。${rec.world.settlement}という集落にいた。${rec.world.trait}土地だった。`];
  if (ev.length) parts.push(`${ev.slice(-2).join('。')}。`);
  parts.push('あそこの灯も、もう消えただろう。');
  return parts.join('');
}

/** 記録の人を住民の形にする。 */
export function residentFrom(g: Game, rec: PersonRecord, x: number, y: number): Resident {
  const r = g.makeResident(-1, rec.sex, Math.max(15, Math.min(37, rec.age)), rec.job === 'none' ? 'gatherer' : rec.job, 'wanderer', x, y, rec.name);
  r.house = rec.house;
  r.look = { ...r.look, hair: wrapN(rec.look.hair, LOOK_COUNTS.hair), skin: wrapN(rec.look.skin, LOOK_COUNTS.skin), cloth: wrapN(rec.look.cloth, LOOK_COUNTS.cloth) };
  r.legacy = rec;
  g.note(r, `遠い土地、${rec.world.settlement}から来た。`);
  for (const e of rec.events) g.note(r, `（遠い日）${e.replace(/^\d+日目、/, '')}`);
  g.note(r, `「${legacyStory(rec)}」`);
  return r;
}

function wrapN(v: number, n: number): number {
  return ((Math.trunc(v) % n) + n) % n;
}

// ---- 遊んでいる間に起きたことから作る、流れ者の身の上（§15 の 5・§19） ----

/** 年代記の事実から身の上を一つ作る（シャッフルバッグ：同じ出来事を続けて使わない）。なければ null。 */
export function eventStory(g: Game): string | null {
  const facts = storyFacts(g).filter((f) => !g.lineBag.includes(f.key));
  if (!facts.length) return null;
  const f = g.rng.pick(facts);
  g.lineBag.push(f.key);
  if (g.lineBag.length > 24) g.lineBag.shift();
  return f.text;
}

/** 記録に残った主人公を、話しかけている今の主人公に向けて呼ぶ（§31）。今の主人公なら「騎士様」か「あんた」。 */
function heroToYou(g: Game, h: DeedHero): string {
  const now = g.body.rid === h.rid;
  if (h.knight) return now ? '騎士様' : `騎士${h.name}様`;
  return now ? 'あんた' : h.name;
}

/** 噂で聞いた主人公（流れ者の身の上。§31）：騎士なら「騎士」、そうでなければ「○○という人」。 */
function heroRumor(h: DeedHero | undefined): string {
  if (!h) return '誰か';
  return h.knight ? '騎士' : `${h.name}という人`;
}

function storyFacts(g: Game): { key: string; text: string }[] {
  const out: { key: string; text: string }[] = [];
  for (const d of g.deeds.slice(-40)) {
    const r = g.resident(d.rid ?? null);
    const s = g.settlement(d.sid ?? null);
    const site = d.site != null ? g.world.sites[d.site] : undefined;
    switch (d.kind) {
      case 'risen':
        if (r && s) out.push({ key: `risen:${r.id}`, text: `${s.name}にいた頃、${r.name}が弔われないまま起き上がるのを見た。${d.day}日目の夜だった。あの顔のまま歩いていた。` });
        break;
      case 'slain':
        if (r) out.push({ key: `slain:${r.id}`, text: `${r.job === 'knight' ? '屍騎士' : '屍者'}になった${r.name}を、${heroRumor(d.hero)}が斬ったと聞いた。せめて、それで眠れたならいい。` });
        break;
      case 'fell':
        if (s) out.push({ key: `fell:${s.id}`, text: `${s.name}が落ちたのは${d.day}日目だった。${s.fallRecord?.last ? `最後まで残ったのは${s.fallRecord.last}だったそうだ。` : ''}私はその前の日に出ていた。` });
        break;
      case 'defiled':
        if (site) out.push({ key: `defiled:${site.id}`, text: `${site.name}がまた穢れたのを、この目で見た。${Miasma.sourceName(site)}に、黒いものが戻っていた。` });
        break;
      case 'purified':
        if (site) out.push({ key: `purified:${site.id}`, text: `${site.name}が鎮まったと聞いて、こっちへ歩いてきた。` });
        break;
      case 'altar':
        if (site) out.push({ key: `altar:${site.id}:${d.day}`, text: d.by ? (d.byWatch ? `見張りの${d.by}が、仲間を率いて${Miasma.sourceTitle(site)}を${Miasma.quell(site).did}のを見た。` : `騎士${d.by}様が、${Miasma.sourceTitle(site)}を${d.withHero ? 'もう一人と共に' : '一人で'}${Miasma.quell(site).did}のを見た。`) : `${!d.hero ? '誰か' : d.hero.knight ? 'どこかの騎士' : `${d.hero.name}という人`}が${Miasma.sourceTitle(site)}を${Miasma.quell(site).did}と聞いた。` });
        break;
      case 'bones':
        if (site && d.by) out.push({ key: `bones:${site.id}`, text: `${site.name}で、${d.by}が名もない骨を弔っていた。あの骨にも、名前はあったはずだ。` });
        break;
      case 'buried':
        if (r && s) out.push({ key: `buried:${r.id}`, text: `${s.name}で、${heroRumor(d.hero)}が${r.name}の亡骸を担いで墓地まで運ぶのを見た。あんな${d.hero?.knight === false ? '人' : '騎士'}がいるなら、と思った。` });
        break;
      case 'missing': {
        const mk = g.world.history.knights.find((k) => k.fate === 'missing');
        if (mk) out.push({ key: 'missing', text: `行方知れずだった騎士${mk.name}様が、ようやく弔われたと聞いた。` });
        break;
      }
    }
  }
  return out;
}

/** 集落が落ちる最後の夜に逃げ延びた人の身の上。 */
export function fledStory(s: Settlement, others: Resident[]): string {
  const names = others.slice(0, 2).map((r) => r.name);
  return `${s.name}が落ちた夜、私は門から逃げた。${names.length ? `${names.join('と')}は、間に合わなかった。` : ''}振り返ったら、聖堂の灯が消えるところだった。`;
}

// ---- 実在の人と出来事に触れる住民の言葉（§19） ----

const EMPTY_AFTER: Record<string, string> = {
  farmer: '畑が広く感じる', gatherer: '薪の山が減るばかりだ', hunter: '森へ行く足音がひとつ足りない', carpenter: '槌の音がしない日が増えた',
  blacksmith: '炉の火が寂しい', priest: '祈りの声がひとつ足りない', watchman: '門の前が寒々しい', none: '笑い声が聞こえない', elder: '昔話をしてくれる人がいない',
};

/** その集落の住民が口にする、実際に起きたことの言葉。 */
export function memoryLines(g: Game, s: Settlement | undefined, speaker?: Resident): string[] {
  if (!s) return [];
  const out: string[] = [];
  const day = g.clock.day;
  // 同じ集落で亡くなった人（最近の）。
  const dead = g.residents.filter((r) => !r.alive && (r.restSid === s.id || r.sid === s.id) && (r.deathDay ?? 0) >= day - 8).slice(-4);
  for (const r of dead) {
    const key = r.age < 15 ? 'none' : r.greyDay != null ? 'elder' : r.job;
    out.push(`${r.name}が死んでから、${EMPTY_AFTER[key] ?? '何かが足りない'}。`);
    if (r.rest === 'buried') out.push(`${r.name}の墓に、今朝も誰かが花を置いていた。`);
    if (r.rest === 'burned') out.push(`灰の碑に${r.name}の名が増えた。刻む音が、まだ耳に残ってる。`);
    if (r.rest === 'risen') out.push(`${r.name}が起き上がった夜のことは、忘れられない。あの子の顔のままだった。`);
    if (r.rest === 'slain') {
      const h = g.deeds.find((d) => d.kind === 'slain' && d.rid === r.id)?.hero;
      out.push(h ? `起き上がった${r.name}を、${heroToYou(g, h)}が斬ってくれた。……ありがとう、とは言えなかった。` : `起き上がった${r.name}は、斬られて崩れた。……あれで眠れたのなら、いい。`);
    }
  }
  for (const d of g.deeds.slice(-30)) {
    // 話し手自身がした事は、人ごとのようには語らない。
    if (speaker && (d.byRid === speaker.id || d.hero?.rid === speaker.id)) continue;
    if (d.kind === 'buried' && d.sid === s.id) {
      const r = g.resident(d.rid ?? null);
      if (r) out.push(`${d.hero ? heroToYou(g, d.hero) : '誰か'}が${r.name}を担いで帰ってきてくれた。これで、あの人も眠れる。`);
    }
    if (d.kind === 'fell' && d.sid !== s.id) {
      const o = g.settlement(d.sid ?? null);
      if (o && dist(o.x, o.y, s.x, s.y) < 3200) out.push(`${o.name}が落ちたそうだ。${o.fallRecord?.last ? `最後は${o.fallRecord.last}だったと。` : ''}次はどこだろう。`);
    }
    if (d.kind === 'defiled' && d.site != null) {
      const site = g.world.sites[d.site];
      if (site && dist(site.x, site.y, s.x, s.y) < 2400) out.push(`${site.name}がまた穢れたらしい。弔われない死者が多すぎたんだ。`);
    }
    if (d.kind === 'purified' && d.site != null) {
      const site = g.world.sites[d.site];
      if (site && dist(site.x, site.y, s.x, s.y) < 2000) out.push(`${site.name}が鎮まったそうだ。夜が少しだけ短くなった気がする。`);
    }
    if (d.kind === 'altar' && d.site != null && d.by) {
      const site = g.world.sites[d.site];
      if (site && dist(site.x, site.y, s.x, s.y) < 2000) out.push(`${d.byWatch ? `見張りの${d.by}` : `騎士${d.by}様`}が${Miasma.sourceTitle(site)}を${Miasma.quell(site).did}。あとは弔いで鎮めるだけだ。`);
    }
    if ((d.kind === 'bones' || d.kind === 'cleanse') && d.site != null && d.by && d.day >= g.clock.day - 4) {
      const site = g.world.sites[d.site];
      if (site && dist(site.x, site.y, s.x, s.y) < 1200) out.push(`${d.by.replace(/^司祭/, '司祭の')}様が${site.name}へ清めに行ってくれた。名もない骨にも、弔いは要る。`);
    }
    if (d.kind === 'missing') {
      const mk = g.world.history.knights.find((k) => k.fate === 'missing');
      if (mk) out.push(`騎士${mk.name}様は、ようやく眠りにつかれたそうだ。`);
    }
  }
  // 家族の死。
  if (speaker) {
    for (const id of [speaker.spouseId, ...speaker.children, ...speaker.parents]) {
      const o = g.resident(id);
      if (o && !o.alive && (o.deathDay ?? 0) >= day - 10) {
        const rel = id === speaker.spouseId ? (o.sex === 'm' ? '夫' : '妻') : speaker.children.includes(o.id) ? (o.sex === 'm' ? '息子' : '娘') : o.sex === 'm' ? '父さん' : '母さん';
        out.push(o.rest === 'risen' ? `${rel}の${o.name}は、弔ってやれなかった。起き上がったあの姿が、目に焼きついている。` : `${rel}の${o.name}のことを、まだ考えてしまう。`);
      }
    }
  }
  // 落ちた集落から逃げてきた人。
  if (speaker?.record.some((n) => n.text.includes('逃げ延びた'))) out.push('ここの聖堂の灯が消えないうちは、まだ眠れる。');
  return out;
}

/** 感染した人のつぶやき。 */
export const SICK_LINES = ['傷が黒ずんできた。熱い……', '司祭様は、薬草さえあればって。', '夢の中で、誰かが土の下から呼ぶんだ。', '噛まれた所が、自分のものじゃないみたいだ。'];

/** 同じ言葉が続かないように選ぶ（シャッフルバッグ。§15 の 4）。 */
export function pickFresh(g: Game, lines: string[]): string | null {
  const fresh = lines.filter((l) => !g.lineBag.includes(l));
  if (!fresh.length) return null;
  const l = g.rng.pick(fresh);
  g.lineBag.push(l);
  if (g.lineBag.length > 24) g.lineBag.shift();
  return l;
}

/** 世界を閉じる画面の一言。 */
export function personLine(r: Resident): string {
  const s = r.alive ? `${personLabel(r.age, r.job, r.sex, r.role)}・${Math.floor(r.age)}歳` : `故人・享年${Math.floor(r.age)}`;
  return s;
}

/** 世界のどこかの、門から少し離れた所。 */
export function nearGate(g: Game, s: Settlement): { x: number; y: number } {
  for (let t = 0; t < 30; t++) {
    const a = g.rng.range(0, Math.PI * 2), d = g.rng.range(RING_R + 300, RING_R + 600);
    const x = s.x + Math.cos(a) * d, y = s.y + Math.sin(a) * d * 0.8;
    if (x < 60 || y < 60 || x > WORLD_W - 60 || y > WORLD_H - 60) continue;
    if (g.world.baseNav[g.world.cellOf(x, y)] !== 0) continue;
    return { x, y };
  }
  return { x: s.x, y: s.y + RING_R + 200 };
}

export type { Deed };
