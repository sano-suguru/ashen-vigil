import type { BuildKind } from '../game/types';
import type { DefenseRecord } from '../game/hordes';
import { earnsExtra } from '../game/rewards';
import { hordeKind } from '../game/hordes';
import { BUILDS, BUILD_KINDS } from '../game/builds';
import { FOES } from '../game/foes';
import { el, width } from './dom';

const advice: Record<string, string> = {
  organ: '三つの音は隣り合う列を走る。灯へ向かう列を石壁で切り、脇から楽器を焼け。',
  werewolf: '人狼は跳びかかる先でまとめて斬る。灯のすぐそばで構えず、罠へ誘え。',
  leech: '蛭を乗せた波は柵で止まる。裏に火を残し、回り込んだところで焼け。',
  rat: '鼠が食う前に骸を使え。群れは杭で足を止めてまとめて斬れる。',
  climber: '鎖を張った坑夫を叩くか、鎖を横切るように回避して切れ。',
  archer: '建築中に襲撃を辿り、赤い矢の筋を門で塞げ。内側から弩で射返せる。',
  crow: '鴉は地上の罠を踏まない。見張り台のそばに引き寄せて斬れ。',
  wraith: '石壁も霊は通す。聖灯のすぐそばで迎え撃て。',
  dog: '犬は壁の内へ跳ぶ。着地する場所に杭の床を。',
  bloated: '腹が膨れてきたら、灯から押し離せ。倒れても近寄るな。',
  worm: '地面が動いたら足を止めるな。灯から離れて誘い出せ。',
};

const actions: Partial<Record<BuildKind, string>> = {
  spikes: '押し込み', tower: '空中・霊', ballista: '縫い止め', firepot: '火の筋', holylamp: '防いだ弾',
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

export function wardbook(body: HTMLElement, r: DefenseRecord): void {
  const raid = hordeKind(r.kind);
  body.append(el('div', 'balance', `${r.day}日目　${raid.name}`,
    r.won ? el('span', 'up', `灯の残り　${Math.ceil(r.hp - 1e-8)} / ${Math.round(r.max)}`) : el('span', 'down', '灯が消えた')));
  if (r.won) body.append(earnsExtra(r.hp, r.max) ? el('div', 'small up', '灯を6割より多く残した。逸品をもう一点得た。')
    : el('div', 'small', '灯を6割より多く残すと、逸品をもう一点得られる。'));
  const harm = Object.entries(r.damage).sort((a, b) => b[1] - a[1]);
  if (harm.length) {
    body.append(el('h3', '', '灯が受けた傷', el('span', 'small', '　回復分を引く前の合計')));
    for (const [id, d] of harm) {
      const bar = el('i', ''); width(bar, d / harm[0][1]);
      body.append(el('div', 'foe-loss', FOES[id].name, el('div', 'gash', bar), el('span', '', String(Math.round(d)))));
    }
  } else body.append(el('h3', '', '敵の攻撃で灯は傷つかなかった。'));
  if (r.deaths) body.append(el('div', 'small down', `灯を使って復帰　${r.deaths}回　1回につき22％消費。`));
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
  if (r.traces.length) body.append(el('div', 'small', '建築中に「前回の襲撃を辿る」で、灯を襲った敵の足取りを見られる。'));
  if (harm.length) body.append(el('div', 'counsel', advice[harm[0][0]] ?? raid.hint));
}
