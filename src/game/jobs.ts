// 第6段階で足した職業（設計書 §26 G）：墓守・薬師・行商人・鐘つき・祓い手。
//   どれも、見た目・できること・育つ技・手放す物をそろえる。住民（NPC）も主人公も同じ決まりで動く。
//   - 墓守：夕暮れに、今夜起き上がるはずの亡骸を見守って一晩遅らせる（一人一度）。皆に少し避けられる（結ばれにくい）。
//   - 薬師：沼の薬草を遠くまで摘みに出て、煎じて使う。薬師のいる集落では薬草一つで二人を治せる。遠出の危険。
//   - 行商人：余っている物を足りない集落へ運び、礼の物を持ち帰る。遠くの集落の様子を伝える。家を空け、道中が危ない。
//   - 鐘つき：夕方に鐘を鳴らす。皆が早く籠もり、兆しを掴みそこねない。鐘の音が死者を寄せる（襲撃が少し強い）。
//   - 祓い手：祭壇のない地を司祭より強く清め、騎士が主に挑む時に主を弱らせる。穢れに触れて感染しやすい。
import type { Game } from './game';
import type { Resident, Settlement, Resource } from './types';
import type { Job } from '../art/kinds';
import { dist } from '../core/math';
import { dayLen } from './time';
import { B_SWAMP } from '../world/terrain';
import { chapelStanding, canReach } from './settlement';
import * as Funeral from './funeral';
import * as Miasma from './miasma';
import { practice } from './skills';
import * as Keepsakes from './keepsakes';
import { die } from './residents';
import { hordeDay, HORDE_WARN } from './horde';

/** その集落の、主人公ではない、その務めの大人。 */
export function workers(g: Game, s: Settlement, job: Job): Resident[] {
  return g.rOf(s).filter((r) => r.job === job && r.age >= 15 && r.id !== g.heroRid && r.infectedDay == null);
}

/** その集落にその務めの人がいるか（主人公も含む）。 */
export function has(g: Game, s: Settlement, job: Job): boolean {
  return g.rOf(s).some((r) => r.job === job && r.age >= 15);
}

// ---- 務めの割り当て（residents.assignJobs から） ----

/** 新しい務めを置くか（基本の務めが満ちた後）。 */
export function wantSpecial(g: Game, s: Settlement, n: number, count: (j: Job) => number): Job | null {
  const graves = g.bOf(s).filter((b) => b.type === 'graveplot').reduce((a, b) => a + (b.graves?.length ?? 0), 0);
  if (n >= 7 && count('gravekeeper') < 1 && (graves >= 3 || Funeral.corpsesOf(g, s).length >= 2)) return 'gravekeeper';
  const swampy = s.biome === B_SWAMP || s.kind === 'stilt' || g.world.props.some((p) => p.kind === 'herb' && Math.abs(p.x - s.x) < 900 && Math.abs(p.y - s.y) < 900);
  if (n >= 6 && count('herbalist') < 1 && swampy) return 'herbalist';
  const others = g.settlements.some((o) => !o.fallen && o !== s && dist(o.x, o.y, s.x, s.y) < 2600);
  if (n >= 8 && count('peddler') < 1 && others) return 'peddler';
  if (n >= 9 && count('bellringer') < 1 && chapelStanding(g, s)) return 'bellringer';
  const tainted = g.world.sites.some((o) => !Miasma.altarUp(g, o) && Miasma.miasma(g, o) > 0 && dist(o.x, o.y, s.x, s.y) < 900);
  if (n >= 8 && count('exorcist') < 1 && (s.kind === 'abbey' || tainted)) return 'exorcist';
  return null;
}

// ---- 墓守 ----

/** 夕暮れ（亡骸が起き上がる前）：墓守が、今夜起き上がるはずの亡骸を見守って一晩遅らせる（一人一度、一晩に二人まで）。 */
export function keepVigil(g: Game): void {
  const day = g.clock.day;
  for (const s of g.settlements) {
    if (s.fallen) continue;
    const keepers = workers(g, s, 'gravekeeper');
    if (!keepers.length) continue;
    let n = keepers.length * 2;
    for (const c of Funeral.corpsesOf(g, s)) {
      if (n <= 0) break;
      if (c.kept || c.bones || c.infected || c.riseDay > day) continue;
      c.kept = true;
      c.riseDay += 1;
      n--;
      const k = keepers[n % keepers.length];
      practice(g, k, 'rite', 60);
      g.report(s, `墓守${k.name}が、${Funeral.corpseName(g, c)}の亡骸に塩を撒いて見守った。起き上がりが一晩遅れる。`, 'info');
    }
  }
}

// ---- 鐘つき ----

/** 毎秒ほど：夕方に、鐘つきが鐘を鳴らす（住民のいる集落）。 */
export function ringBells(g: Game): void {
  if (g.night) return;
  const dl = dayLen(g.clock.day);
  // 大群の日は、午後のうちに早鐘を打つ（§33 の 29）。
  const horde = hordeDay(g);
  if (g.clock.t < dl - (horde ? HORDE_WARN : 75)) return;
  for (const s of g.settlements) {
    if (s.fallen || s.belledDay === g.clock.day || !chapelStanding(g, s)) continue;
    const ringer = workers(g, s, 'bellringer')[0];
    if (!ringer) continue;
    s.belledDay = g.clock.day;
    Keepsakes.rang(g, s);
    practice(g, ringer, 'talk', 20);
    if (s.id === g.homeSid || g.detailed.has(s.id)) {
      g.play('bell_dusk');
      if (horde) g.play('bell_dusk', undefined, undefined, 0.7);
      g.report(s, horde ? `鐘つき${ringer.name}が、いつもより早く、早鐘を打ち続けた。皆が薪を運び、子どもを家に入れる。` : `鐘つき${ringer.name}が鐘を鳴らした。皆が戸口へ急ぐ。`, horde ? 'bad' : 'info');
    }
  }
}

/** 今日、鐘が鳴ったか。 */
export function belled(g: Game, s: Settlement | undefined): boolean {
  return !!s && s.belledDay === g.clock.day;
}

// ---- 薬師 ----

/** 感染を治すのに要る薬草（薬師がいれば半分。§26 G）。 */
export function herbCost(g: Game, s: Settlement): number {
  return has(g, s, 'herbalist') ? 0.5 : 1;
}

/** 数字で進める集落の薬師：遠くの沼で薬草を摘み、ときどき帰らない。 */
export function abstractHerbalist(g: Game, s: Settlement, dt: number): void {
  for (const r of workers(g, s, 'herbalist')) {
    if (s.stock.herb < 12) s.stock.herb += 0.012 * dt;
    // 遠出の危険（一日にほぼ 1%）。
    if (g.rng.chance((dt / 360) * 0.01)) {
      g.report(s, `薬師${r.name}が、沼から戻らなかった。`, 'bad', true);
      die(g, r, '沼の深みに沈んだ');
    }
  }
}

// ---- 行商人 ----

const TRADE: Resource[] = ['food', 'wood', 'stone', 'iron', 'herb'];

/** 余っている物（人数に比べて）。 */
export function surplus(g: Game, s: Settlement, res: Resource): number {
  const pop = Math.max(1, g.rOf(s).length);
  const keep: Record<Resource, number> = { food: pop * 5, wood: 40, stone: 30, iron: 6, herb: 4 };
  return s.stock[res] - keep[res];
}

/** 行商の行き先と荷：余っている物を、足りない集落へ。 */
export function tradePlan(g: Game, s: Settlement): { to: Settlement; res: Resource; amt: number } | null {
  let best: { to: Settlement; res: Resource; amt: number; score: number } | null = null;
  for (const res of TRADE) {
    const have = surplus(g, s, res);
    if (have < 8) continue;
    for (const o of g.settlements) {
      if (o.fallen || o === s || dist(o.x, o.y, s.x, s.y) > 2600) continue;
      const need = -surplus(g, o, res);
      if (need <= 0) continue;
      // 今の川の様子で歩いて行けない集落へは運ばない。
      if (!canReach(g, s.x, s.y, o)) continue;
      const score = Math.min(need, have) - dist(o.x, o.y, s.x, s.y) / 400;
      if (!best || score > best.score) best = { to: o, res, amt: Math.min(10, Math.floor(have)), score };
    }
  }
  return best ? { to: best.to, res: best.res, amt: best.amt } : null;
}

/** 礼の物：相手の集落で一番余っている物（運んできた物とは別の物）。 */
export function gift(g: Game, o: Settlement, not: Resource, amt: number): { res: Resource; amt: number } | null {
  const res = TRADE.filter((x) => x !== not).sort((a, b) => surplus(g, o, b) - surplus(g, o, a))[0];
  const n = Math.min(Math.floor(amt * 0.6), Math.floor(surplus(g, o, res)));
  return n >= 1 ? { res, amt: n } : null;
}

export { TRADE };
