// 帳面で示すのは、敵の鎧・耐性や急所を計算する前の一撃。複数の飛び道具を
// すべて同じ敵に当てる前提で足すと、離れて戦う武器ほど見かけの値が高くなる。
import type { Game } from './game';
import { paramsOf } from './hero';
import { castParams } from './accessories';
import { skillGift } from './virtues';
import { SKILLS, bellDamage, longshotScale, shower, type Params } from './skills';
import { nextThrow, RECALL, TIED_IN, FERRY } from './javelins';
import { ARROW_RADIUS, STAKE_RADIUS, STAKE_VOLLEY } from './ballistics';

/** 技をもう一度押すと、すでに出ている物に働きかける。 */
function commandOf(g: Game, id: string): string {
  if (g.toggles[id]) return '穢れの衣を脱ぐ';
  if (id === 'orbit' && g.lit()) {
    if (g.orbs.some(o => o.watch?.ready && o.still)) return '燭台を運ぶ';
    let n = 0;
    for (const o of g.orbs) if (!o.satellite) n += o.fuel.filter(left => left > 0).length;
    return `灯を${n}発放つ`;
  }
  const cmd = g.relics.dead.command(g, id);
  if (cmd) return id === 'shadow' ? '影と入れ替わる' : `骨を${cmd.slice(1)}本放つ`;
  return '';
}

function strikes(id: string, P: Params): number {
  switch (id) {
    case 'lunge': return P.f.has('veil') ? 3 : 1;
    case 'volley': case 'sending': return shower(P);
    case 'rain': return P.f.has('weather') ? 13 : 9;
    case 'whirl': case 'toll': case 'orbit': return 3 + P.n;
    case 'wave': case 'pierce': case 'lance': case 'keg': case 'mire': return 1 + P.n;
    case 'knell': return P.f.has('choir') ? 3 : 1;
    case 'hammers': return P.f.has('hanging') ? 5 : 6 + P.n * 2;
    case 'flurry': return 6 + P.n * 2;
    case 'bones': return (P.f.has('ribs') ? 6 : 12) + P.n * 4;
    default: return 1;
  }
}

export function forecast(g: Game, id: string) {
  const s = SKILLS[id], base = paramsOf(g, id), P = castParams(g, s, base);
  const gift = skillGift(g, s, P.cost), command = commandOf(g, id);
  const throwNext = id === 'hurl' ? nextThrow(g, P, true) : null;
  const count = throwNext?.count ?? strikes(id, P);
  let mult = s.mult;
  if (P.f.has('stake')) mult *= STAKE_VOLLEY;
  if (id === 'hammers') mult = bellDamage(P);
  if (throwNext?.passage) mult = RECALL * FERRY;
  else if (throwNext?.back) mult = RECALL * (throwNext.tied ? TIED_IN : 1);
  const width = ['volley', 'longshot', 'sending', 'hurl', 'bones', 'lance'].includes(id)
    ? P.area * (P.f.has('stake') ? STAKE_RADIUS / ARROW_RADIUS : 1) : undefined;
  const power = P.power * mult * P.dmg * gift.k;
  const near = id === 'longshot' ? power * longshotScale(1 / 60) : power;
  const far = id === 'longshot' ? power * longshotScale(1) : power;
  return {
    s, P, gift, count, command, throwNext, near, far, width, expanded: P.area > base.area,
    pullArrow: P.f.has('stake') && !!g.flag('v.snatch'),
    spirit: command ? 0 : gift.spirit, hp: command ? 0 : P.hp * g.stats.hp + gift.pawn,
    cooldown: g.hero.cds[id] ?? 0,
  };
}

export type Forecast = ReturnType<typeof forecast>;
