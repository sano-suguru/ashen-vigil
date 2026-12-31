// 装備・技の説明を組み立てる。
import { skillPrice, support } from './skill-support';
import { missingSkills } from '../game/gift-skills';
import { reservations } from '../game/outfits';
import { FERRY_WAIT } from '../game/javelins';
import type { Game } from '../game/game';
import type { Item, Mat, Mats, StatKey, Wound } from '../game/types';
import { FAMILY_NAMES, MAT_NAMES, WOUND_NAMES } from '../game/types';
import { affixText, changeLabel, changeUnit, BASES, basicType, baseStats, compareItems, familyOf, overlaps, fmt, shownDelta, shownValue, itemLore, itemOwner, patternName, RANK_NAMES, SLOTS, slotFor } from '../game/gear';
import { openWork, tempered } from '../game/craft';
import { affinity, type Opponent } from '../game/matchup';
import { currentOpponent } from './opponents';
import { FOES } from '../game/foes';
import { UNIQUES } from '../game/uniques';
import { VIRTUES } from '../game/properties';
import { overLimit, taintNote } from './stains';
import { TAINTS } from '../game/taints';
import { BREAK_TIME, SKILLS, WAX_GAIN, WAX_TIME } from '../game/skills';
import { skillsWith } from '../game/learn';
import { artStep } from '../game/relic-arts';
import { statsFor } from '../game/hero';
import { armorCut, LIMITED, LIMITS } from '../game/scale';
import { lastStandReady } from '../game/keepsakes';
import { handling } from '../game/handling';
import { WEAPONS } from '../game/weapons';
import type { Forecast } from '../game/skill-forecast';
import { el, img, type Child } from './dom';
import { itemArt, miscIcon } from './icons';

// 初めの一撃と地図で相手の性質を、個別の品や技でどれほど通るかを伝える。
function matchup(f: Opponent | undefined, type: Wound): HTMLElement | null {
  if (!f) return null;
  const k = affinity(f, type);
  if (!k) return null;
  return el('span', k > 0 ? 'up' : 'down', `${f.name ?? FOES[f.kind].name}に${k > 0 ? ' +' : ' −'}${Math.round(Math.abs(k) * 100)}%`);
}

export function lockLabel(g: Game, it: Item): string {
  if (g.reserved.has(it.id)) return it.lock ? '手動保護を外す' : '別に保護する';
  return it.lock ? '保護を外す' : '保護する';
}

/** 持ち主と型の名の間で折る。ツヴァイヘンダーなどの一語を途中で割らない。 */
export function itemLabel(it: Item): HTMLElement {
  const owner = itemOwner(it);
  return el('span', 'item-name rank' + it.rank, owner ? el('span', 'owner', owner) : null, el('span', '', patternName(it)));
}

export function lastStandLine(g: Game): HTMLElement {
  return lastStandReady(g)
    ? el('div', 'small gold', '今日の守り　あと一度')
    : el('div', 'small down', '今日の守りは使い切った。兜を替えても次の夜明けまで戻らない。');
}

const cappedLabel = {
  resist: '火・聖・穢れ耐性', leech: '体力吸収', cdr: changeLabel('cdr'), cost: changeLabel('cost'),
  move: '移動速度', speed: '攻撃速度', dodge: '連続回避',
};

// 体力と鎧を交換する時の見当。敵の強さで変わるので、同レベルの直撃だけを基準にする。
function protection(g: Game, it: Item, vs: Item | null | undefined, comparison: {
  choice: ReturnType<typeof compareItems>; shown: Item; baseline?: Item | null;
  preview: boolean; effective: Set<StatKey>;
}): HTMLElement | null {
  const { choice, shown, baseline, preview, effective } = comparison;
  const slot = slotFor(g.gear, vs ?? it);
  if (g.gear[slot] === it || g.gear[slot] && g.gear[slot] !== vs) return null;
  // 右の指輪を試す時に左を外さないよう、部位を決めてから見本に差し替える。
  const base = preview && baseline ? statsFor(g, { ...g.gear, [slot]: baseline }).stats : g.stats;
  const { stats } = statsFor(g, { ...g.gear, [slot]: shown });
  const hp = Math.round(base.hp), next = Math.round(stats.hp);
  const cut = (armor: number) => Math.round(1000 * armorCut(armor, g.level)) / 10;
  const a = cut(base.armor), b = cut(stats.armor);
  const flasks = base.flask, loss = preview ? '' : overLimit(g, stats);

  const row = (name: string, a: number, b: number, unit = '') => el('div', '', name,
    el('span', '', `${a}${unit} → `, el('b', b > a ? 'up' : 'down', `${b}${unit}`)));
  const capped: Child[] = [];
  const { after: picked, before: prior } = choice;
  for (const k of LIMITED) {
    const unit = k === 'dodge' ? '回' : '%';
    const from = shownValue(k, base[k]), to = shownValue(k, stats[k]);
    const at = stats[k] >= LIMITS[k];
    if (from === to && !(at && picked.get(k) !== prior.get(k))) continue;
    if (!at && base[k] < LIMITS[k] && k !== 'resist' && k !== 'dodge') continue;
    // 品そのものの付加値は残す。上限で消える差に緑の矢印を出さない。
    effective.add(k);
    capped.push(from === to
      ? el('div', '', cappedLabel[k], el('span', '', `上限 ${to}${unit}のまま`))
      : row(cappedLabel[k] + (at ? '（上限）' : ''), from, to, unit));
  }
  if (!capped.length && hp === next && a === b && flasks === stats.flask) return null;
  return el('div', 'small shelter', hp !== next ? row('最大体力', hp, next) : null,
    flasks !== stats.flask ? row('薬の上限', flasks, stats.flask, '本') : null,
    a !== b ? row('防御で軽減', a, b, '%') : null,
    ...capped,
    a !== b ? el('span', '', '防御は同レベルの敵の直撃で計算') : null,
    loss ? el('b', 'down', loss) : null);
}

interface CardOptions { copies?: boolean; keys?: string[]; foe?: Opponent; preview?: boolean }
export function itemCard(it: Item, vs?: Item | null, g?: Game, { copies = false, keys, foe, preview = false }: CardOptions = {}): HTMLElement {
  const u = it.unique ? UNIQUES[it.unique] : null, b = BASES[it.base];
  // 細工と穢れの重なりは現物で調べる。鍛冶場で見せるのと同じ見本を数値だけに使う。
  const shown = preview && g ? tempered(it, g.level) : it;
  const baseline = preview && vs && g ? tempered(vs, g.level) : vs;
  const out = el('div', `card rank${it.rank}`, el('div', 'head', el('span', `cell rank${it.rank}`, img(itemArt(it), 'art')), el('div', '', el('div', 'nm', itemLabel(it)), el('div', 'sub', `${RANK_NAMES[it.rank]}・${b.fam ? FAMILY_NAMES[b.fam] : SLOTS.find((s) => s.kind === it.kind)!.name}・レベル ${shown.level}`))));
  if (g?.reserved.has(it.id)) {
    const saved = reservations(g,it);
    const title = it.lock ? '手動と支度で保護' : '支度で保護';
    if (saved.length>1) {
      out.append(el('details','small engraved reserved',el('summary','',title+'　'+saved.length+'組'),
        ...saved.map(name=>el('div','',name))));
    } else out.append(el('div','small engraved reserved',title+'　'+saved[0]));
  }
  // 同型の二品では、どちらも装備していない時に今着ている品が差を打ち消さないようにする。
  const other = overlaps(copies ? {} : g?.gear ?? {}, vs ?? it);
  const choice = compareItems(shown, baseline, other);
  const { after, before, lost, shared, onlyBefore } = choice;
  const effective = new Set<StatKey>();
  const change = g && !copies ? protection(g, it, vs, { choice, shown, baseline, preview, effective }) : null;
  const diff = (k: StatKey, v: number): Child => {
    if (!vs || effective.has(k)) return null;
    const d = shownDelta(k, v, before.get(k) ?? 0);
    if (d === 0) return null;
    const label = v && (k === 'cost' || k === 'cdr') ? ' ' + (k === 'cost' ? '軽減' : '短縮') : '';
    return el('span', (d > 0) !== (k === 'taken') ? 'up' : 'down',
      `${label} ${d > 0 ? '▲' : '▼'}${Math.abs(d)}${changeUnit(k)}`);
  };
  const base = new Set(baseStats(it).map(([k]) => k));
  for (const [k, v] of after) if (base.has(k)) out.append(el('div', 'base', affixText(k, v), diff(k, v)));
  if (change) out.append(change);
  const changing = g && !copies && b.fam && b.fam !== g.family() ? skillsWith(g, b.fam) : null;
  if (b.fam && !copies) {
    const type = basicType(it), native = WEAPONS[b.fam].type;
    out.append(el('div', 'facts', el('span', '', '通常攻撃　' + WOUND_NAMES[type]),
      type === native ? null : el('span', 'small', WOUND_NAMES[native] + 'の補正も有効'), g ? matchup(foe ?? currentOpponent(g), type) : null));
  }
  if (changing) {
    const arts = changing.flatMap((q, i) => q && SKILLS[q.id].fam === b.fam
      ? [el('span', '', keys && el('span', 'kbd', keys[i]), SKILLS[q.id].name)] : []);
    out.append(arts.length ? el('div', 'small hand-arts', '持ち替え後', ...arts)
      : el('div', 'small', '武器の技は、持ち替えた後に技の欄で選べる。'));
  }
  if (b.fam && !u) {
    const hint = handling(b.fam, it).hint;
    const replaces = b.fam === 'bow' && (it.virtues.includes('plunge') || it.virtues.includes('stake'));
    out.append(el('div', 'method', replaces
      ? it.virtues.includes('plunge') ? '三射目は曲射が優先される。' : '大矢に合わせ、三射目も一本ずつ放つ。'
      : hint));
  }
  if (u && !copies) {
    out.append(el('div', 'uniq', u.text));
    if (g && u.flags?.laststand) out.append(lastStandLine(g));
    if (g && u.skill) {
      const s = SKILLS[u.skill], hand = it.kind === 'weapon' ? familyOf(it) : g.family();
      const step = artStep(g, s.id, hand, changing ?? g.skillBar);
      if (step.kind !== 'ready') {
        const how = step.kind === 'learn' ? `レベル ${step.level} で覚える` : step.kind === 'weapon' ? `${FAMILY_NAMES[step.family]}を持つと使える` : '装備して「装備と技」で欄を選べる';
        out.append(el('div', 'small gold', `${s.name}　${how}`));
      }
    }
  }
  if (shared.length) out.append(el('div', 'small down', `${shared.join('・')}はほかの装備と重複。数値は両方、働きは一つ。`));
  if (vs?.taint && it.taint !== vs.taint) out.append(el('div', 'small', `外れる穢れ　${TAINTS[vs.taint].name}`));
  if (lost.length) out.append(el('div', 'small down', `外れる効果　${lost.join('・')}`));
  // 右手と左手に同名の指輪を着けることがある。選んだ手だけを替えた状態で見る。
  const worn = g && Object.values(g.gear).includes(it);
  const gaps = g && !copies && it.virtues.length
    ? missingSkills(g,worn ? g.gear : { ...g.gear, [slotFor(g.gear,vs ?? it)]:it },changing ?? g.skillBar) : [];
  for (const id of it.virtues) {
    const v = VIRTUES[id];
    const pull = id === 'stake' ? other.gifts.has('snatch') : id === 'snatch' && other.gifts.has('stake');
    out.append(el('div', 'uniq virtue', el('b', '', v.label), '　', v.text));
    const hint=gaps.find(e=>e.id===id);
    if (hint) out.append(el('div','small gold',hint.need+'　例「'+SKILLS[hint.choices[0]].name+'」'));
    if (pull) out.append(el('div', 'small gold', '大矢と引き寄せ　「連ね矢」で遠くの敵を手前に引き、通常射撃で押し返す。'));
  }
  if (openWork(shown)) out.append(el('div', 'small gold work-hint', '鍛冶場で空き枠に基本の細工を一つ足せる。'));
  for (const [k, v] of after) if (!base.has(k)) out.append(el('div', 'aff', affixText(k, v), diff(k, v)));
  for (const [k] of onlyBefore) if (!effective.has(k)) out.append(el('div', 'aff small', changeLabel(k), diff(k, 0)));
  if (!copies) out.append(el('div', 'lore', itemLore(it)));
  if (it.taint) {
    const t = TAINTS[it.taint], note = g && !copies && taintNote(g, it, vs);
    out.append(el('div', 'taint', `宿る穢れ「${t.name}」`));
    if (note) out.append(el('div', '', note));
    out.append(el('div', 'up', t.gain), el('div', 'down', t.loss));
  }
  return out;
}
export const itemIcon = (it: Item): HTMLElement => { const e = el('span', `cell rank${it.rank}${it.taint ? ' bound' : ''}`, img(itemArt(it), 'art')); return e; };
/** 固有装備や包囲で変わった本数を、元の技の説明と同時に出さない。 */
export function skillText(f: Forecast): string {
  const { s, P, count, command, throwNext } = f;
  if (command) return `次は${command}。もう一度押して合図する。`;
  switch (s.id) {
    case 'shroud':
      if (P.f.has('painless')) return '近くの骸を食べて敵を腐らせる。骸が切れるか、自分で脱ぐと腐りが弾ける。';
      break;
    case 'bash':
      if (P.trap) return '敵が踏むと盾が飛び出し、体勢を大きく削る。';
      break;
    case 'volley':
      if (f.pullArrow) return (P.ring ? '前後左右に大矢を一本ずつ。' : '大矢を一本。') + '遠い敵は引き寄せ、近い敵は押し返す。';
      if (P.f.has('stake')) return P.ring ? '前後左右に大矢を一本ずつ放つ。壁際の敵を縫い止める。' : '重い矢を一本放つ。壁際の敵を縫い止め、巨体の体勢を崩す。';
      if (P.ring) return `前後左右に${count}本ずつ放つ。一本は照準の先へ飛ぶ。`;
      return `扇に${count}本の矢を放つ。寄られた時ほどまとめて当たる。`;
    case 'sending':
      if (P.f.has('moths')) return P.ring ? '前後左右に蛾の輪を作る。内側へ飛んでから敵を追う。' : '狙った所を蛾が囲む。内側へ飛んでから敵を追う。';
      return P.ring ? `前後左右に灯を${count}つずつ放つ。近い敵を追う。` : `小さな灯を${count}つ放つ。灯は近い敵を自分で追う。`;
    case 'hurl':
      if (throwNext?.passage) return '銅貨の印まで渡り、道中の敵を貫く。抜くのは印の一本だけ。';
      if (throwNext?.back) return throwNext.tied ? '狙った所に集めて敵を二度まで突く。束ねた槍は盾を貫き、手元へ戻る。' : '次は投げた槍を一斉に呼び戻す。帰りも敵を貫く。';
      if (throwNext?.tied) return `槍を${count}本投げる。一体に一撃。地に12秒残り、六本で束ねて戻せる。`;
      break;
    case 'orbit':
      if (P.f.has('stay')) return '狙った所に燭台を据える。次の合図で運び、三度目で灯を放つ。';
      break;
    case 'hammers':
      if (P.f.has('hanging')) return '光の鐘が宙に留まる。攻撃に移った敵を狙って落ちる。';
      break;
    case 'knell':
      if (P.f.has('carry')) return '鐘を携えて歩く。移動を続けると間隔が縮まり、近くの敵を何度も打つ。';
      break;
    case 'mire':
      if (P.f.has('mandibles')) {
        if (!P.f.has('carry')) return '敵が倒れると沼が広がる。最初の列の端にある殻を踏むと、敵を中央へかき寄せる。';
        return P.trap ? '罠から沼が広がる。端の殻を踏んで敵を寄せる。回避で沼を流した後も使える。'
          : '回避で足元の沼を送り出す。止まった沼の端で殻を踏むと、敵を中央へかき寄せる。';
      }
      if (P.f.has('carry')) return P.trap ? '回避すると罠から進む方向へ沼が流れる。' : '足元に沼をまとう。回避すると進む方向へ沼が流れる。';
      break;
    case 'rain':
      if (P.f.has('weather')) return P.trap ? '罠の上から雨矢を降らせる。通常攻撃で敵に雨雲を移す。' : '雨矢が自分について回る。通常攻撃で敵に雨雲を移す。';
      break;
  }
  return s.desc;
}

function units({ s, P, count, throwNext }: Forecast): string {
  if (s.id === 'hurl' && throwNext?.back) return `回収 ${count}本`;
  if (count === 1) return '';
  const unit = ['volley', 'hurl', 'bones'].includes(s.id) ? '本'
    : s.id === 'wave' ? '筋' : s.id === 'rain' || s.id === 'toll' ? '回'
    : ['keg', 'knell', 'hammers'].includes(s.id) ? '個' : s.id === 'mire' ? 'か所'
    : ['flurry', 'whirl', 'lunge'].includes(s.id) ? '連撃' : '発';
  return P.ring ? `${count}${unit}ずつ` : `${count}${unit}`;
}

export function skillNote(f: Forecast): string {
  if (f.command) return '';
  const out: string[] = [];
  if (f.P.firstHit?.blood) out.push(`${VIRTUES.martyr.label}。気力の代わりに体力を払い、着弾点から刃が戻る。`);
  if (f.gift.pawn) out.push(`${VIRTUES.pawned.label}。押し直すと体力で補う。長押しなら気力を待つ。`);
  if (f.P.trap) out.push(`狙った所に仕掛け、踏んだ敵を狙う。${WAX_TIME}秒待って火が三つ灯ると威力が${WAX_GAIN}%増す。`);
  if (f.P.ring) {
    if (f.s.id !== 'volley' && f.s.id !== 'sending') out.push('十字撃ちで前後左右に放つ。');
    out.push('一体に当たるのは最初に届いた一方向分だけ。');
  }
  if (f.s.id === 'riposte' || f.s.id === 'bash' && !f.P.trap)
    out.push((f.s.id === 'riposte' ? '弾いて' : '正面に当てて') + '1秒以内に通常攻撃。照準の脇に印が二つ出る。');
  if (f.s.id === 'bash' || f.s.id === 'crush') out.push('主の体勢を削り切ると、動きが止まり、追撃の隙ができる。');
  if (f.s.id === 'break') out.push(`主に骨割りを決めると、追撃の隙が最大${BREAK_TIME}秒縮む。`);
  if (f.s.id === 'aegis') out.push('体力を囲む金の帯が残りの護り。重ねると量は多い方、残り時間は長い方が残る。');
  if (f.s.id === 'tremor') out.push('最初の一踏みも回数に入る。立ち止まっている間も残り時間は減る。');
  if (f.s.id === 'raise') out.push('一体も起こせなければ、払った体力は戻る。');
  if (f.s.id === 'oil') out.push('隣り合う敵にまとめて火をつけると、爆風の威力は最大1.5倍。一体に当たるのは0.25秒に一度。');
  if (f.pullArrow) out.push('壁際に縫い止めるなら通常射撃。遠くの巨体は引けず、印が付き体勢が削れる。');
  if (f.s.id === 'volley' && f.count > 1) out.push('一度に同じ敵に当たる矢は、二本目から威力が7割になる。');
  if (f.s.id === 'snare') out.push('主は足が止まらない。踏んだ後の動きを読んで次の矢を放つ。');
  if (f.s.id === 'longshot') out.push('遠くに届くほど威力が上がる。');
  if (f.throwNext?.passage) out.push('銅貨の印を外せば、いつもの投げ槍に戻る。');
  if (f.throwNext?.back && f.throwNext.tied) out.push('集まった本数が多いほど、戻る槍束の威力が増す。');
  return out.join('');
}

export function skillFacts(g: Game, f: Forecast, detail = false, foe = currentOpponent(g)): HTMLElement {
  if (f.command) return el('span', 'facts', el('span', '', '消費なし'));
  const { P, s, gift, count, spirit, hp, near, far } = f;
  const amount = Math.round(near) + (near === far ? '' : '〜' + Math.round(far));
  const bonus = support(g, f), unit = bonus?.strike ?? (count > 1 || P.ring ? '一撃 ' : '');
  const out = [`${unit}${WOUND_NAMES[P.type]} ${amount}${s.id === 'corpseburst' ? '〜' : ''}`];
  if (P.ring) out.push('四方向');
  const n = units(f);
  if (n) out.push(n);
  if (P.trap) {
    out.push('設置');
    const k = 1 + WAX_GAIN / 100;
    if (detail) out.push(`火が三つ ${Math.round(near * k)}${near === far ? '' : '〜' + Math.round(far * k)}`);
  }
  if (gift.twice) out.push(VIRTUES.sentry.label);
  if (P.echo) out.push(VIRTUES.echo.label);
  if (gift.free) out.push(VIRTUES.tally.label);
  if (gift.full) out.push('溢れ');
  const scope = f.width ?? P.area;
  if (detail && !s.tags.includes('ally') && (f.expanded || Math.abs(scope - 1) >= 0.005)) {
    out.push(`${f.width ? '当たる幅' : '範囲'} ${Math.round(scope * 100)}%${f.expanded ? '（拡大込み）' : ''}`);
  } else if (f.expanded) out.push(VIRTUES.radius.label);
  if (spirit) out.push(`気力 ${skillPrice(spirit)}`);
  if (hp) {
    const n = hp * 100 / g.stats.hp;
    const cost = Number(n.toFixed(1));
    out.push(`体力 ${cost || '0.1%未満'}${cost ? '%' : ''}`);
  }
  if (f.throwNext?.passage) out.push(`渡った後 ${FERRY_WAIT}秒`);
  else if (P.cd > 0.05) out.push(`クールダウン ${fmt(P.cd)}秒`);
  const e = el('span', 'facts', ...(bonus?.first ?? []).map(t => el('span', '', t)), el('span', '', out[0]), matchup(foe, P.type), ...out.slice(1).map(t => el('span', '', t)));
  if (detail) {
    if (f.cooldown > 0) e.append(el('span', 'down', `あと${fmt(f.cooldown)}秒`));
    if (spirit > g.hero.spirit || hp >= g.hero.hp - 1) e.append(el('span', 'down', spirit > g.hero.spirit ? '気力不足' : '体力不足'));
  }
  return e;
}
export function costRow(cost: Partial<Mats>, have: Mats): HTMLElement {
  const e = el('span', 'cost');
  for (const [k, n] of Object.entries(cost)) e.append(img(miscIcon(k), 'mi'), el('span', have[k as Mat] >= (n as number) ? '' : 'down', String(n)));
  e.title = Object.entries(cost).map(([k, n]) => `${MAT_NAMES[k as Mat]} ${n}`).join('、');
  return e;
}
