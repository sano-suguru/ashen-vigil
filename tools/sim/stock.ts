// 資源の流れを数える。npm run sim:stock -- <日数> <シード…>
//   主人公は立っているだけ。資源ごとに、蓄え（自分の集落／NPC の集落）の移り変わりと、入った量・出た量をシードごとに表で出す。
//   入った・出たは、集落ごとの蓄えの増減を足したもの（採る・届く・作るは入る、食べる・建てる・打つ・運び出すは出る。集落の間の受け渡しは両方に数える）。
//   鉄は村では採れないので、世界の鉄の山の合計・NPC の騎士が持ち帰った量・陥落の跡で増えた量も出す。
//   通る・通らないはない。資源の量や出どころを変えた時に前後を比べる。
import { Game } from '../../src/game/game';
import { gameOpts } from './opts';
import type { Stock } from '../../src/game/types';

const days = Number(process.argv[2] ?? 60);
const seeds = (process.argv.length > 3 ? process.argv.slice(3) : ['1', '2', '3', '42', '12345']).map(Number);
const marks = [20, 40, 60, 90, 120].filter((d) => d <= days);
const RES: (keyof Stock)[] = ['food', 'wood', 'stone', 'herb', 'iron'];
const NAMES: Record<keyof Stock, string> = { food: '食料', wood: '木材', stone: '石', herb: '薬草', iron: '鉄' };
/** 主人公の集落から、この遠さまでの鉄の山を「近くの鉄」として数える。 */
const NEAR = 1500;
const r0 = (v: number) => Math.round(v);

for (const seed of seeds) {
  const g = new Game(seed, undefined, gameOpts);
  const home = g.home;
  const own = () => (home.fallen ? null : home.stock);
  const npcSum = (res: keyof Stock) => g.settlements.filter((s) => !s.fallen && s.id !== g.homeSid).reduce((a, s) => a + s.stock[res], 0);
  const snap = () => RES.map((res) => `${r0(own()?.[res] ?? 0)}／${r0(npcSum(res))}`);
  const piles = () => g.piles.reduce((a, b) => a + Math.max(0, b), 0);
  const near = () => g.piles.reduce((a, b, i) => {
    const p = g.world.piles[i];
    return a + (p && Math.hypot(p.x - home.x, p.y - home.y) < NEAR ? Math.max(0, b) : 0);
  }, 0);
  const gear = () => g.npcs.reduce((a, n) => a + (n.gear.sword ?? 0) + (n.gear.armor ?? 0) + (n.gear.shield ?? 0), 0);
  const cols: string[][] = [snap()];
  const inflow: Record<string, number> = {}, outflow: Record<string, number> = {};
  for (const res of RES) { inflow[res] = 0; outflow[res] = 0; }
  const last = new Map<number, Stock>(g.settlements.map((s) => [s.id, { ...s.stock }]));
  const pile0 = piles(), near0 = near(), gear0 = gear();
  let len = g.piles.length, prev = pile0, taken = 0, added = 0, day = g.clock.day;
  const pileAt: number[] = [];
  while (g.clock.day <= days) {
    g.update(1 / 30, null);
    g.body.hp = g.body.maxHp;
    g.body.dead = false;
    for (const s of g.settlements) {
      if (s.fallen) { last.delete(s.id); continue; }
      const was = last.get(s.id);
      if (was) for (const res of RES) {
        const d = s.stock[res] - was[res];
        if (d > 0) inflow[res] += d; else outflow[res] -= d;
      }
      last.set(s.id, { ...s.stock });
    }
    // 増えた山は陥落の跡、減った分は（主人公が掘らないので）NPC の騎士が持ち帰った分。
    if (g.piles.length > len) {
      const fresh = g.piles.slice(len).reduce((a, b) => a + b, 0);
      added += fresh;
      prev += fresh;
      len = g.piles.length;
    }
    const now = piles();
    if (now < prev) taken += prev - now;
    prev = now;
    if (g.clock.day !== day) {
      day = g.clock.day;
      if (marks.includes(day - 1)) { cols.push(snap()); pileAt.push(now); }
    }
  }
  const fallen = g.settlements.filter((s) => s.fallen).length;
  console.log(`\nシード ${seed}（落ちた集落 ${fallen}）　蓄えは「自分の集落／NPC の集落の合計」`);
  console.log(`| 資源 | 始め | ${marks.map((d) => `${d}日目`).join(' | ')} | 入った | 出た |`);
  console.log(`|${'---|'.repeat(4 + marks.length)}`);
  RES.forEach((res, i) => console.log(`| ${NAMES[res]} | ${cols.map((c) => c[i]).join(' | ')} | ${r0(inflow[res])} | ${r0(outflow[res])} |`));
  console.log(`鉄の山：${pile0} → ${pileAt.join(' → ')}　騎士が持ち帰った ${taken}・陥落で増えた ${added}・近くの鉄 ${near0}→${near()}・騎士の武具が上がった ${gear() - gear0}`);
  const smiths = g.settlements.filter((s) => !s.fallen && s.id !== g.homeSid).map((s) => g.bOf(s).find((b) => b.type === 'smithy' && b.progress >= 1)?.tier ?? 0);
  const homeSmith = home.fallen ? '落ちた' : (g.bOf(home).find((b) => b.type === 'smithy' && b.progress >= 1)?.tier ?? 0);
  const homeKnights = g.npcs.filter((n) => n.sid === home.id && !n.gone && !n.dead).length;
  console.log(`鎮まった場所 ${g.world.sites.filter((o) => o.purified).length}・鍛冶場の段（0 はなし）自分の集落 ${homeSmith}（騎士 ${homeKnights}・${g.rOf(home).length} 人）／NPC の集落 ${smiths.join(' ') || '-'}`);
}
