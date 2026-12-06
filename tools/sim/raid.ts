// 主人公の集落の夜襲と人の出入りを、夜ごとに並べる。npm run sim:raid -- <日数> <種…> [--away] [--birth=farmer]
//   主人公は何もしない（倒れないよう毎コマ体を戻す）。--away なら主人公を世界の隅に置き、主人公の集落も数字で進める。
//   夜ごとに：襲撃の大きさと強さ・守りの数字（life.ts の defenseOf）・人の数・見張りと騎士の数・出た敵と討った数・
//   数字の夜襲（resolveRaid）なら出たはずの死者の見込みと、実際にその夜に死んだ人（死因ごと）。集落が落ちた夜も一行に出す。
//   最後に、人の出入り（夜と昼の死と死因・出ていった・移ってきた・生まれた）をまとめる。
//   一人ずつ動かす時と数字で進める時の夜襲の重さを比べ、守り手や人の出入りを変えた時に前後を比べる。通る・通らないはない。
//   種を並べると前の種の覚えが残って成り行きが変わることがあるので、前後を比べる時は種ごとに別に走らせる。
import { Game } from '../../src/game/game';
import { gameOpts } from './opts';
import { defenseOf } from '../../src/game/life';

const ai = process.argv.indexOf('--away');
const away = ai >= 0;
if (away) process.argv.splice(ai, 1);
const days = Number(process.argv[2] ?? 20);
const seeds = (process.argv.length > 3 ? process.argv.slice(3) : ['1', '2', '3', '42', '12345']).map(Number);
const r1 = (v: number) => v.toFixed(1);
/** 主人公を置く世界の隅。 */
const CORNER = 150;

/**
 * 数字の夜襲の死者の見込み（resolveRaid の floor(excess / 9 + くじ × 0.7) の平均。鐘と大群の騎士の決まりは入れない）。
 * 夕方の強さのすべてと夕方の守りで数える（一人ずつ動かす夜に、その夜を丸ごと数字で決めたらどうだったか）。
 */
function numericDeaths(budget: number, def: number): number {
  const excess = budget - def;
  if (excess <= 0) return 0;
  const x = excess / 9, f = x - Math.floor(x);
  return Math.floor(x) + Math.max(0, f - 0.3) / 0.7;
}

/** 死因の頭（読点・句点より前）。 */
const causeOf = (c: string | undefined) => (c ?? '?').replace(/[、。].*/, '');

for (const seed of seeds) {
  const g = new Game(seed, undefined, gameOpts);
  const home = g.home, hid = g.homeSid;
  const place = () => { if (away) { g.body.inside = null; g.body.x = CORNER; g.body.y = CORNER; } };
  place();
  const pop0 = g.rOf(home).length;
  const flow: Record<string, number> = {};
  const add = (k: string) => { flow[k] = (flow[k] ?? 0) + 1; };
  /** 行商に出たことのある人（戻った時に「移ってきた」に数えない）。 */
  const peddled = new Set<number>();
  const prev = new Map<number, { alive: boolean; sid: number }>(g.residents.map((r) => [r.id, { alive: r.alive, sid: r.sid }]));
  type Night = { day: number; size: string; budget: number; def: number; pop: number; watch: number; knights: number; spawned: number; killed0: number; dead: Record<string, number> };
  let night: Night | null = null, wasNight = g.night, fellDay = 0;
  let sumPred = 0, sumReal = 0;
  const rows: string[] = [];
  const close = (n: Night, fell: boolean) => {
    const real = Object.values(n.dead).reduce((a, b) => a + b, 0);
    const pred = numericDeaths(n.budget, n.def);
    sumPred += pred; sumReal += real;
    const causes = Object.entries(n.dead).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k}${v}`).join(' ');
    rows.push(`${String(n.day).padStart(3)}日 ${n.size.padEnd(8)} 強さ${r1(n.budget).padStart(5)} 守り${r1(n.def).padStart(5)} 人${String(n.pop).padStart(3)} 見張り${n.watch} 騎士${n.knights} 出た${String(n.spawned).padStart(3)} 討った${String(g.stats.killed - n.killed0).padStart(3)} 数字なら死者≈${r1(pred)} 実際${real}${causes ? `（${causes}）` : ''}${fell ? '　落ちた' : ''}`);
  };
  while (g.clock.day <= days) {
    g.update(1 / 30, null);
    g.body.hp = g.body.maxHp;
    g.body.dead = false;
    place();
    // 人の出入り。
    for (const r of g.residents) {
      const p = prev.get(r.id);
      if (!p) { if (r.alive && r.sid === hid) add('生まれた・来た'); prev.set(r.id, { alive: r.alive, sid: r.sid }); continue; }
      if (p.alive && !r.alive && p.sid === hid) {
        const k = causeOf(r.deathCause);
        // 夜の死：夜の間の死と、夜明けの一コマで数字の夜襲（resolveRaid。死因が「夜襲」で始まる）が決めた死。
        //   夜明けの一コマのほかの死（老衰・感染など）は昼に数える。
        const ofNight = !!night && (g.night || (r.deathCause ?? '').startsWith('夜襲'));
        add(`死（${ofNight ? '夜' : '昼'}）${k}`);
        if (ofNight) night!.dead[k] = (night!.dead[k] ?? 0) + 1;
      } else if (r.trip?.kind === 'peddler' || r.trip?.back) {
        // 行商人の行き帰りは、出入りに数えない（戻ってくる旅）。
      } else if (p.alive && r.alive && p.sid === hid && r.sid !== hid) add(`出ていった${r.trip ? `（${r.trip.kind}）` : ''}`);
      else if (p.alive && r.alive && p.sid !== hid && r.sid === hid && !(r.trip == null && p.sid === -1 && peddled.has(r.id))) add('移ってきた');
      if (r.trip?.kind === 'peddler') peddled.add(r.id);
      p.alive = r.alive;
      p.sid = r.sid;
    }
    // 夜の始まりと終わり。
    if (g.night && !wasNight && home.raid && !home.fallen) {
      night = {
        day: g.clock.day, size: home.raid.size, budget: home.raid.budget, def: defenseOf(g, home), pop: g.rOf(home).length,
        watch: g.rOf(home).filter((r) => r.job === 'watchman' && r.age >= 15 && r.hp > 30 && r.id !== g.heroRid).length,
        knights: g.npcs.filter((n) => n.sid === hid && !n.dead && !n.gone).length,
        spawned: 0, killed0: g.stats.killed, dead: {},
      };
    }
    if (night && home.raid) night.spawned = home.raid.spawned;
    if (night && home.fallen) { close(night, true); night = null; fellDay = g.clock.day; break; }
    if (night && !g.night && wasNight) { close(night, false); night = null; }
    if (home.fallen) { fellDay = g.clock.day; break; }
    wasNight = g.night;
  }
  console.log(`== 種 ${seed}${away ? '（主人公は世界の隅）' : ''}　${fellDay ? `${fellDay}日目に落ちた` : `${days}日まで残った`}　人 ${pop0}→${g.rOf(home).length}　夜の死者：数字なら≈${r1(sumPred)}・実際 ${sumReal}`);
  for (const r of rows) console.log(r);
  console.log(`  人の出入り：${Object.entries(flow).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join('・') || 'なし'}`);
}
