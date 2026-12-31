import type { Game } from '../game/game';
import { knows } from '../game/learn';
import { sight } from '../game/shot-path';
import type { BuildKind, Structure } from '../game/types';
import type { DefenseRecord } from '../game/hordes';
import { placement } from '../game/kindling';
import { earnsExtra } from '../game/rewards';
import { hordeKind, SCATTERED } from '../game/hordes';
import { BUILDS, BUILD_KINDS } from '../game/builds';
import { FOES } from '../game/foes';
import { weakness } from './opponents';
import { btn, el, width } from './dom';

const advice: Record<string, string> = {
  zombie: '列を細くして油火を置け。先頭を杭で止めれば、後ろの連中も火の中へ来る。',
  skeleton: '寄せの合間に足跡の上へ杭の床を移せ。骨には突きより鈍器が効く。',
  banner: '角笛で兵の足が速くなる。列が散る前に横へ回り、旗持ちを狙え。',
  deadknight: '盾を上げたら横に回れ。重い一撃で崩せば、盾を下ろす。',
  hanged: '縄を横にかわせ。引きずられて灯から離される前に懐へ入れ。',
  horse: '馬が足を揃えたら、走る先を空けろ。駆け抜けた脇腹を叩け。',
  cart: '杭だけでは車輪を止められない。壁を破る前に、横から火を掛けろ。',
  rammer: '丸太を振りかぶる間に崩せ。壁の向こうへ出られるように門を一つ残せ。',
  beetle: '殻には刃が滑る。転がる先に杭を敷き、向きを変える所を鈍器で叩け。',
  armor: '鎧は二度払う。壁を挟んで待ち、二度目の音を聞いてから踏み込め。',
  gleaner: '落穂拾いの袋を見ろ。鼠が散る前に鎌の脇を抜けて仕留めろ。',
  pavise: '大盾の正面から射るな。門で弩の矢を受け、回り込んで横から崩せ。',
  stilt: '嘴の先で待つな。脚を畳んだら腹の下に入って打て。',
  boglight: '迷い火は壁を抜け、灯と守り火を削る。灯から離れて誘え。緑の印は着弾前に回避で踏み消せ。',
  kite: '影を追え。飛んでいる間は見張り台で狙い、次の石を拾う所を斬れ。',
  coal: '火が道を塞ぐ前に、籠を持ち上げた脇へ回り込め。',
  hand: '歌が終わる前に骸を使い切れ。這い出した手は退路を塞ぐ。足元でまとめて砕け。',
  penitent: '膝をつくとそばの兵を庇う。石壁で引き離すか、先に僧を崩せ。',
  harrow: '鎌の下へ入れ。膝の縄が光ったら斬れ。刃が飛んで、外側の連中を刈る。',
  keel: '泡を横に避け、光った顎の輪を狙え。網が取れると兵が束になる。弩の前へ誘え。',
  kiln: '拳の間から背へ抜けろ。通風口を破れば正面に火が噴き出す。後続を前へ回せ。',
  shrinebearer: '香炉が戻る前に足元へ。腰の枷を壊せば小箱が落ちる。六秒、輪の中へ矢は届かない。',
  organ: '三つの音は隣り合う列を走る。灯へ向かう列を石壁で切り、脇から楽器を焼け。',
  werewolf: '人狼は跳びかかる先でまとめて斬る。灯のすぐそばで構えず、罠へ誘え。',
  leech: '川の水は柵で止まる。裏に火を残し、回り込んだところで焼け。',
  rat: '鼠が食う前に骸を使え。群れは杭で足を止めてまとめて斬れる。',
  climber: '鎖を張った坑夫を叩くか、鎖を横切るように回避して切れ。',
  archer: '建築中に襲撃を辿り、赤い矢の筋を門で塞げ。内側から弩で射返せる。',
  crow: '飛んでいる間は地上の罠を踏まない。見張り台のそばに引き寄せて斬れ。',
  wraith: '石壁はすり抜ける。通り道に沿って聖灯を離して置き、「裁きの光」で迎え撃て。',
  dog: '犬は壁の内へ跳ぶ。着地する場所に杭の床を。',
  bloated: '腹が膨れてきたら、灯から押し離せ。倒れても近寄るな。',
  worm: '地面が動いたら足を止めるな。灯から離れて誘い出せ。',
};

// 建てる時に変えられるのは、壁の角度、道の幅、罠を挟む順番。手持ちの品で実行できる手を一つだけ添える。
export function buildingTip(g: Game, k: BuildKind): string {
  const has = (id:string) => g.flag('v.' + id);
  switch (sight(g,k)) {
    case 'bank': return k === 'gate'
      ? '金の点線は初弾の往路。門は通り抜け、その先の柵や石壁で跳ねる。'
      : '金の点線は壁の中央を狙う初弾の往路。丸は反射点。敵がいない時の筋を示す。';
    case 'stake': return has('snatch')
      ? '金の点線は大矢の射程。手前に杭、奥に壁を。「連ね矢」で引き、通常射撃で壁へ押す。'
      : '金の点線は大矢の射程。敵の背に壁が来る角度から射ると、縫い止められる。';
    case 'drill': return '金の点線は初弾の射程。道を細く絞り、一列に並んだ敵を貫ける。';
  }
  const wall = BUILDS[k].walls;
  if (wall || k === 'spikes') {
    if (has('wallop')) return '壁激突で追い打ちを狙うなら、壁の手前に杭を敷いてそこへ突き飛ばす。';
    if (has('batter')) return '突き破りは敵を左右にはじく。通り道の両脇に杭を敷くと刺しやすい。';
    if (has('spit')) return '串刺しは柵を抜け、石壁で止まる。杭の列に沿って三突き目を通す。';
    if (has('snatch') || has('harpoon')) return '敵と自分の間に杭を敷く。遠い相手を手元へ引けば杭を踏ませられる。';
    if (has('hook')) return '巻き込みは横の敵を正面へ集める。三打目を落とす所に杭を。';
    if (has('gatewall')) return '盾の衝撃で敵を押し返す。杭の床を背負った敵に正面から打たせる。';
    if (has('quake')) return '余震は壁を越えない。口を狭めた所で三打目を落とし、後続を巻き込む。';
    if (has('reflect') && wall) return '盾反射で射返すなら、矢が壁に刺さる前に前へ出て盾を向ける。';
    if (has('tripwire')) return '弦の罠を道に渡せるように、二射目と三射目を両脇へ撃ち分ける。';
  }
  if (k === 'holylamp') return '実線は選んだ聖灯、青い破線はほかの聖灯。道に沿ってずらすと長く足を鈍らせる。';
  if (k === 'firepot' && has('flame')) return '火炎で狙いを付けた敵が油の標的。杭の床を隣に敷けば火の中に残せる。';
  return wall === 'wall' ? '敵の矢を止める。壁際へ敵を押し込むときや、バウンドで矢を返すときにも使える。' : '';
}

const actions: Partial<Record<BuildKind, string>> = {
  spikes: '押し込み', tower: '空中・霊', ballista: '縫い止め', firepot: '火の筋', holylamp: '消した弾・印',
};
export function postEffect(k: BuildKind, n?: number): string {
  return n === undefined ? '部材なし' : `${actions[k]}　${n}`;
}
function total(r: DefenseRecord, kind: BuildKind): number | undefined {
  let n: number | undefined;
  for (const [key, post] of Object.entries(r.posts)) {
    if (key.startsWith(kind + '/') && post.aided !== undefined) n = (n ?? 0) + post.aided;
  }
  return n;
}

export function fieldNote(g: Game, b: Structure): string {
  const log = placement(g, b);
  if (!log) return '';
  const time = g.horde ? '今夜の累計' : `${g.lastDefense!.day}日目`;
  const wall = BUILDS[b.kind].walls;
  if (!wall) return `${time}　この位置で作動 ${log.fired}　直撃 ${log.hits}　${postEffect(b.kind, log.aided)}`;
  const bank = log.bank, guard = `${time}　敵弾を ${log.aided ?? 0} 発防いだ`;
  if (!bank) return wall === 'wall' && (g.horde?.record ?? g.lastDefense)?.player.banks !== undefined
    ? guard + '　この面での反射なし' : guard;
  const marks = bank.marks.length ? '　青は命中跡（小は破片）' : '';
  return `${guard}　反射 ${bank.banks}　直撃 ${bank.hits}　破片命中 ${bank.shards}${marks}`;
}

// 作動に対して成果が 0 なら、装備を捨てる前に角度や敵の通る位置を疑える。
export function fieldwork(r: DefenseRecord): string[] {
  const p = r.player;
  const rows: string[] = [];
  const pair = (a: string, b: string) => { if (a || b) rows.push([a, b].filter(Boolean).join('　　')); };
  if (p.cleared) rows.push(`迷い火の印を消した数　${p.cleared}`);
  if (Object.keys(r.fired).length) rows.push(`守り火を補った攻撃　${p.filled ?? 0}回`);
  pair(p.fronts !== undefined ? `盾で受けた攻撃　${p.fronts}回` : '',
    p.reflected !== undefined ? `盾反射　${p.reflected}発` : '');
  if (p.banks !== undefined) {
    rows.push(`地形を含む反射　${p.banks}回　　反射後の直撃　${p.turned ?? 0}回`);
    let walls = false, banks = 0, hits = 0, shards = 0;
    for (const [key, post] of Object.entries(r.posts)) {
      if (!key.startsWith('wall/') && !key.startsWith('palisade/')) continue;
      walls = true;
      if (post.bank) {
        banks += post.bank.banks;
        hits += post.bank.hits;
        shards += post.bank.shards;
      }
    }
    if (walls) rows.push(`うち柵・石壁で反射　${banks}回　直撃 ${hits}　破片命中 ${shards}`,
      '建築中に壁を指すと、近くにまとまった命中跡を4か所まで示す。');
  }
  if (p.through !== undefined) rows.push(`貫通で後ろの敵にも命中　${p.through}回`);
  pair(p.pinned !== undefined ? `大矢で縫い止め　${p.pinned}回` : '',
    p.crashes !== undefined ? `壁激突　${p.crashes}回` : '');
  const cover = [];
  for (const k of BUILD_KINDS) if (BUILDS[k].walls) {
    const n = total(r, k);
    if (n !== undefined) cover.push(`${BUILDS[k].name} ${n}発`);
  }
  if (cover.length) rows.push(`敵弾を防いだ数　${cover.join('　')}`);
  return rows;
}

// どの大群に混ざっていても、実際に傷を負わせた相手への備えを返す。
export function counsel(kind: string, g?: Game): string {
  if (kind === 'wraith' && g && knows(g, 'nova')) {
    return knows(g, 'warden')
      ? '壁は抜ける。道に沿って聖灯を離して置け。「守り人の影」を呼び、灯に群れたら「巡りの祈り」で払え。'
      : '壁は抜ける。道に沿って聖灯を離して置き、灯に群れたら「巡りの祈り」で払え。';
  }
  return advice[kind] ?? weakness({ kind, traits: [] });
}

// 記録から入った時の一枚目。建築中に敵を替えるだけなら、向きも移設中の物も選び直さない。
export function firstDefense(q: import('../game/approach').Incursion): BuildKind {
  if (q.arrow || q.kind === 'pavise' || q.kind === 'archer') return 'gate';
  if (FOES[q.kind].sound === 'ghost') return 'holylamp';
  switch (q.kind) {
    case 'crow': case 'kite': return 'tower';
    case 'organ': case 'cart': case 'rammer': return 'wall';
    case 'leech': return 'palisade';
    case 'zombie': return 'firepot';
    default: return 'spikes';
  }
}

export function wardbook(body: HTMLElement, r: DefenseRecord, g: Game, follow?: (n: number) => void): void {
  const raid = hordeKind(r.kind);
  body.append(el('div', 'balance', `${r.day}日目　${raid.name}`,
    r.won ? el('span', 'up', `灯の残り　${Math.ceil(r.hp - 1e-8)} / ${Math.round(r.max)}`) : el('span', 'down', '灯が消えた')));
  if (r.won) body.append(earnsExtra(r.hp, r.max) ? el('div', 'small up', '灯を6割より多く残した。逸品をもう一点得た。')
    : el('div', 'small', '灯を6割より多く残すと、逸品をもう一点得られる。'));
  const harm = Object.entries(r.damage).sort((a, b) => b[1] - a[1]);
  if (harm.length) {
    const lead = harm[0][0], tip = counsel(lead, g);
    if (tip) body.append(el('div', 'counsel', el('b', '', FOES[lead].name), '　' + tip));
    const n = r.traces.findIndex(q => q.kind === lead);
    if (n !== -1 && follow) {
      const q = r.traces[n];
      body.append(btn([el('span', 'nm', '建築で足取りを辿る'), el('span', 'small', `${q.bout + 1}度目の寄せ　${FOES[lead].name} 1体`)], () => follow(n), 'trace'));
    } else if (r.traces.length) body.append(el('div', 'small', '建築中に「前回の襲撃を辿る」で、灯を襲った敵の足取りを見られる。'));
    body.append(el('h3', '', '灯が受けた傷', el('span', 'small', '　回復分を引く前の合計')));
    for (const [id, d] of harm) {
      const bar = el('i', ''); width(bar, d / harm[0][1]);
      body.append(el('div', 'foe-loss', FOES[id].name, el('div', 'gash', bar), el('span', '', String(Math.max(1, Math.round(d))))));
    }
  } else body.append(el('h3', '', '敵の攻撃で灯は傷つかなかった。'));
  if (r.vigil) body.append(el('div', 'small down', `死者を焼くために灯を ${Math.ceil(r.vigil - 1e-8)} 消費。鐘の後、${SCATTERED}体まで減らせば灯は減らない。`));
  if (r.deaths) body.append(el('div', 'small down', `灯を使って復帰　${r.deaths}回　1回につき22％消費。`));
  const work = fieldwork(r);
  if (work.length) body.append(el('h3', '', '武器と備え'), ...work.map(s => el('div', 'small', s)));
  const fixtures = BUILD_KINDS.filter(k => r.fired[k] !== undefined);
  if (fixtures.length) {
    body.append(el('h3', 'volley', '迎撃', el('span', 'small', '作動'), el('span', 'small', '命中'), el('span', 'small', '仕掛けの働き')));
    for (const k of fixtures) {
      const n = total(r, k);
      body.append(el('div', 'volley', BUILDS[k].name,
        el('span', r.fired[k] ? '' : 'down', String(r.fired[k])), el('span', '', String(r.hits[k] ?? 0)),
        el('span', n ? 'small gold' : 'small', postEffect(k, n))));
    }
    body.append(el('div', 'small', '命中は直撃した数。貫いた敵も数える。'),
      el('div', 'small', '建築中に仕掛けを指すと、その位置の記録が読める。'));
    if (r.dry) body.append(el('div', 'small down', `守り火なし　${Math.max(0.1, r.dry).toFixed(1)}秒。通常攻撃か技で守り火が戻る。`));
  }
}
