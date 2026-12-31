// いま何をすればよいか。画面の上に一行で出す。進み方は一つに決めず、次に開ける物だけを示す。
import type { Game } from './game';
import { WORLD } from './places';
import { FORECOURT } from '../world/gen/home';
import { DUSK, HORDE_AT, MIDNIGHT, RECALL_TIME, reached } from './clock';

// 大群が聖堂に着く時刻と、留守のまま防衛の結果が決まる時刻は違う。
// 交戦中も時刻を進めるので、両方の残り時間を主の名前に重ならない長さで示す。
export function defenseClock(g: Game): string {
  if (!g.plan || g.horde) return '';
  const days = g.plan.day - g.day;
  if (days > 0) return '大群まで ' + days + ' 日';
  if (days < 0 || g.flags['horde:' + g.day]) return '';
  if (g.time < DUSK - 40) return '今夜、大群';
  if (!reached(g.time, HORDE_AT)) return '襲来まで' + Math.ceil(HORDE_AT - g.time) + '秒';
  return g.zone.id !== 'home' && g.time < MIDNIGHT ? '帰還期限 ' + Math.ceil(MIDNIGHT - g.time) + '秒' : '';
}

function recallGoal(g: Game, key: string): string {
  if (g.boss) return '主と戦う間は帰れない';
  if (g.recall > 0) return '門へ帰るまで動かずに待つ';
  if (reached(g.time + RECALL_TIME, MIDNIGHT)) return '門へ帰る術は間に合わない';
  return key ? key + ' で帰還　' + RECALL_TIME + '秒間静止' : '大群に備え、門へ帰る';
}

const settingOut = (g: Game) => g.zone.id === 'home' && !g.flags['seen:field'] && !g.flags['slain:headsman'] &&
  !g.flags['slain:firstkeeper'] && !g.depth && !g.horde && !g.boss && !(g.plan?.day === g.day && g.time > DUSK - 60);

/** 初めての目標だけは、入口でなく灯の手前を指す。直接だと墓に突き当たる。
 * 自分で建て始めた後や、入口を自分で使える位置では、行き方を決めつけない。 */
export function firstRoad(g: Game) {
  if (!settingOut(g) || g.structs.length || g.hero.dead > 0) return;
  const door = g.zone.portals.find(p => p.to === 'field');
  const h = g.hero;
  if (!door || Math.hypot(h.x - door.x, h.y - door.y) <= door.r) return;
  const [turn, shop, edge] = FORECOURT;
  if (h.x < turn.x - 36 || h.x < turn.x + 68 && Math.abs(h.y - turn.y) > 33) return turn;
  if (h.x < shop.x - 29) return shop;
  if (h.x < edge.x - 36) return edge;
  for (let i = 0; ; i++) {
    const p = g.zone.marks.get('east' + i);
    if (!p) return door;
    if (h.x < p.x - 45) return p;
  }
}

export function goal(g: Game, recallKey = '', heading = ''): string {
  const f = g.flags, day = g.plan ? g.plan.day - g.day : 9;
  if (g.horde) return '灯を守れ';
  if (day === 0 && !f['horde:' + g.day] && g.time < MIDNIGHT && g.hero.dead <= 0) {
    if (g.zone.id === 'home' && g.time > DUSK - 60) return '大群に備える';
    if (g.zone.id !== 'home' && g.time >= DUSK - 40) return recallGoal(g, recallKey);
  }
  if (g.boss) return '';
  if (g.zone.id === 'saltcellar' && g.mechState.carry > 0) return `塩袋　残り${Math.ceil(g.mechState.carry * 100)}％　水に入ると溶ける`;
  if (g.zone.id === 'foundry' && g.mechState.silent > 0) return `鐘を打てるまで あと${Math.ceil(g.mechState.silent)}秒`;
  if (g.zone.id === 'candlehouse' && g.mechState.wax > 0) return `蝋燭　残り${Math.ceil(g.mechState.wax)}秒　回避で5秒失う`;
  if (f['slain:firstkeeper']) return g.zone.id === 'home' ? '門で棺を覗く' : '門へ戻り、棺を覗く';
  if (settingOut(g)) {
    const [turn, shop] = FORECOURT;
    if (g.hero.x < turn.x + 65 && g.hero.y > turn.y + 33) return '灯の手前を東へ　農地と古戦場';
    return g.hero.x < shop.x + 65 ? '赤い屋根の前を通り、東の農地へ' : '東の道から、農地と古戦場へ';
  }
  // 戦闘・帰還期限・その場の仕掛けを優先する。深い夜はどこから向かってもよい。
  if (heading) return heading;
  if (g.depth) {
    if (g.zone.id === 'home') return g.wish ? '◇ 探す品の手掛かりは地図に' : '深い夜　行き先を地図で選ぶ';
    if (g.zone.packs.some(p => p.boss && !f['slain:' + p.boss])) return g.zone.name + 'の主を倒す';
    return '深い夜　' + g.depth;
  }
  if (!f['built:smithy'] && g.store.wood >= 20 && g.store.stone >= 20 && g.store.iron >= 6) return '本拠地に鍛冶場を置く';
  const land = g.land();
  if (g.nextLand()) return `${day <= 0 ? '今夜' : `${day} 日後`}の大群を退け、先の道を開く`;
  const left = land.sites.filter((s) => WORLD[s] && !f[`site:${s}`]), here = g.zone.id;
  if (left.includes(here)) return `${WORLD[here].name}の主を倒す`;
  const lord = WORLD[land.at];
  // 主のいる最後の場所は、いつ向かってもよい。強さの目安だけを示す。
  const next = left.find((s) => s !== land.at) ?? land.at;
  return next === land.at ? `土地の主を倒す（${lord?.name ?? ''}）` : `${WORLD[next].name}を探る`;
}
