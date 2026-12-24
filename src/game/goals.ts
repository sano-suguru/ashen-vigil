// いま何をすればよいか。画面の上に一行で出す。進み方は一つに決めず、次に開ける物だけを示す。
import type { Game } from './game';
import { LANDS, WORLD } from './places';
import { DUSK } from './clock';

export function goal(g: Game): string {
  const f = g.flags, day = g.plan ? g.plan.day - g.day : 9;
  if (g.horde) return '灯を守れ';
  if (g.boss) return '';
  if (g.zone.id === 'home' && day === 0 && g.time > DUSK - 60) return '大群に備える';
  if (g.zone.id !== 'home' && day === 0 && g.time > DUSK - 40) return '日暮れまでに門へ戻る';
  if (f['slain:firstkeeper']) return g.depth ? '深い夜を歩く' : '門へ戻り、選ぶ';
  if (g.zone.id === 'home' && !f['built:smithy'] && f['slain:headsman'] === undefined && f['seen:field'] === undefined) return '東の道から、農地と古戦場へ';
  if (!f['built:smithy'] && g.store.wood >= 20 && g.store.stone >= 20 && g.store.iron >= 6) return '本拠地に鍛冶場を置く';
  const land = LANDS[Math.min(LANDS.length - 1, g.landsWon)];
  if (g.lordDown() > g.landsWon) return `${day <= 0 ? '今夜' : `${day} 日後`}の大群を退け、先の道を開く`;
  const left = land.sites.filter((s) => WORLD[s] && !f[`site:${s}`]), here = g.zone.id;
  if (left.includes(here)) return `${WORLD[here].name}の主を倒す`;
  const lord = WORLD[land.at];
  // 主のいる最後の場所は、いつ向かってもよい。強さの目安だけを示す。
  const next = left.find((s) => s !== land.at) ?? land.at;
  return next === land.at ? `土地の主を倒す（${lord?.name ?? ''}）` : `${WORLD[next].name}を探る`;
}
