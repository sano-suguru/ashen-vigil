// 技の欄で、敵に与える一撃と自分が受ける働きを区別する。
import type { Game } from '../game/game';
import { SKILL_IDS } from '../game/skills';
import { skillSlots } from '../game/learn';
import type { Forecast } from '../game/skill-forecast';
import {
  PARRY_SPIRIT, parryTime, WARCRY_POWER, WARCRY_HURT, cryTime, tremorTime, tremorSteps,
  wardSize, wardTime, SMOKE_INTERVAL, smokeHeal, smokeTime, healing, novaHeal,
  shadeTime, shadeLife, wingLife, thrallCount, thrallLimit, thrallTime, thrallLife, shroudDrain,
  spiritPerHit, spiritPerSecond,
} from '../game/skill-measures';

const whole = (n: number) => Math.round(n);
const seconds = (n: number) => `${Number(n.toFixed(2))}秒`;
const fraction = (n: number) => Number(n.toFixed(1));
export const skillPrice = (n: number) => Math.ceil(n * 10) / 10;

/** 目安に選んだ一回の境だけ、灯の数字を判定と同時に進める。
 * それ以外は目まぐるしく小数が動かないよう整数で描く。 */
export function spiritNumber(n: number, mark = 0): number {
  if (mark > 0 && n >= Math.floor(mark) && n < Math.ceil(mark)) {
    const line = skillPrice(mark), shown = Math.floor(n * 10) / 10;
    return n < mark ? shown : Math.max(line, shown);
  }
  return Math.floor(n);
}

/** 先に入る効果を左に、付随する一撃をその右に並べる。回復は満タンで切る前の値。 */
export function support(g: Game, { s, P }: Forecast) {
  const st = g.stats;
  switch (s.id) {
    case 'riposte':
      return { first: [`構え ${seconds(parryTime(P))}`, `弾くと気力 +${PARRY_SPIRIT}`], strike: '反撃 ' };
    case 'aegis':
      return { first: [`護り ${whole(wardSize(st, P))}`, `最長 ${seconds(wardTime(P))}`], strike: '消滅時 ' };
    case 'warcry':
      return {
        first: [`威力 +${whole((WARCRY_POWER - 1) * 100)}%`, `受ける傷 -${whole((1 - WARCRY_HURT) * 100)}%`, seconds(cryTime(P))],
        strike: '発動時 ',
      };
    case 'tremor':
      return { first: [`最大 ${tremorSteps(P)}回`, seconds(tremorTime(P))], strike: '一踏み ' };
    case 'smoke':
      return { first: [`${SMOKE_INTERVAL}秒ごとに回復 ${fraction(healing(st, smokeHeal(st)))}`, seconds(smokeTime(P))], strike: '煙 ' };
    case 'nova':
      return { first: [`一体につき回復 ${fraction(novaHeal(st))}`], strike: '光の輪 ' };
    case 'warden':
      return {
        first: [`影の体力 ${whole(shadeLife(st))}`, ...(P.f.has('pincer') ? [`両翼 各${whole(wingLife(st))}`] : []), seconds(shadeTime(P))],
        strike: P.f.has('pincer') ? '中央 ' : '影の一撃 ',
      };
    case 'raise':
      return {
        first: [`一度に${thrallCount(P)}体まで`, `上限 ${thrallLimit(P)}体`, `一体の体力 ${whole(thrallLife(st, P))}`, seconds(thrallTime(P))],
        strike: '骸の一撃 ',
      };
    case 'shroud': {
      const drain = shroudDrain(P);
      return { first: [drain ? `毎秒 体力 -${fraction(st.hp * drain)}` : '血の代わりに骸'], strike: '衣 ' };
    }
  }
}

/** 一時的な効果を含めない、今の装備での基本回復量。 */
export function spiritLine(g: Game): string {
  const st = g.stats;
  return `気力は毎秒 ${fraction(spiritPerSecond(g.level, st))} 回復。通常攻撃を当てるとさらに ${fraction(spiritPerHit(st))}。`
    + (g.flag('v.rearguard') ? '近くに見える敵が四体以上いると毎秒の回復が三倍になる。' : '');
}

/** 気力の灯に残す印は旅ごとに一つ。欄や武器を替えても、同じ技を戻すとまた見える。
 * 無料の再入力と血による肩代わりは一時的なため、基本の一回分を示す。 */
export function markedArt(g: Game, id: string): boolean {
  return !!id && g.flags['lamp:' + id] === 1;
}
export function markArt(g: Game, id: string): void {
  if (!markedArt(g, id) && !charge(g, id)) return;
  const remove = markedArt(g, id);
  for (const key of SKILL_IDS) delete g.flags['lamp:' + key];
  if (!remove) g.flags['lamp:' + id] = 1;
}

export function charge(g: Game, id: string): number {
  const i = g.skillBar.findIndex(s => s?.id === id);
  return i >= 0 && i < skillSlots(g.level) ? Math.max(0, g.params[i]?.cost ?? 0) : 0;
}

export function lampTarget(g: Game): number {
  for (const q of g.skillBar) if (q && markedArt(g, q.id)) return charge(g, q.id);
  return 0;
}
