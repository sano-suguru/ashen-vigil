// 主人公の集落の夜襲と人の出入りを、夜ごとに並べる。npm run sim:raid -- <日数> <シード…> [--away] [--birth=farmer]
//   主人公は何もしない（倒れないよう毎フレーム体を戻す）。--away なら主人公を世界の隅に置き、主人公の集落も数字で進める。
//   夜ごとに：襲撃の大きさと強さ・守りの数字（life.ts の defenseOf）・人の数・見張りと騎士の数・出た敵と討った数・
//   数字の夜襲（resolveRaid）なら出たはずの死者の期待値と、実際にその夜に死んだ人（死因ごと）。集落が落ちた夜も一行に出す。
//   最後に、人の出入り（夜と昼の死と死因・出ていった・移ってきた・生まれた）をまとめる。
//   集落の騎士が弔われずに屍騎士として起き上がった夜は「屍騎士」と付け、最後に騎士の亡骸の行く末（弔われた・起き上がった）を数える（§29）。
//   一人ずつ動かす時と数字で進める時の夜襲の重さを比べ、守り手や人の出入りを変えた時に前後を比べる。通る・通らないはない。
//   シードを並べると前のシードの覚えが残って成り行きが変わることがあるので、前後を比べる時はシードごとに別に走らせる。
import { Game } from '../../src/game/game';
import { gameOpts } from './opts';
import { defenseOf, wraithDeaths, holdLossChance } from '../../src/game/life';
import { wraithsOf, USTATS } from '../../src/game/undead';

const ai = process.argv.indexOf('--away');
const away = ai >= 0;
if (away) process.argv.splice(ai, 1);
const days = Number(process.argv[2] ?? 20);
const seeds = (process.argv.length > 3 ? process.argv.slice(3) : ['1', '2', '3', '42', '12345']).map(Number);
const r1 = (v: number) => v.toFixed(1);
/** 主人公を置く世界の隅。 */
const CORNER = 150;

/**
 * 数字の夜襲の死者の期待値（resolveRaid の floor(excess / 9 + くじ × 0.7) の平均に、死霊に啜り殺される見込みを足す。柵を叩く強さからは
 * 死霊の分を除く。守り切った夜も前に立つ者が一人斃れる見込みがあり、負けた夜はその一人と式の死者の多い方。鐘と大群の騎士の決まり・
 * 守り切った夜に前に立つ者がいるかは入れない）。
 * 夕方の強さのすべてと夕方の守りで数える（一人ずつ動かす夜に、その夜を丸ごと数字で決めたらどうだったか）。
 */
function numericDeaths(budget: number, def: number, wraiths = 0): number {
  const power = Math.max(0, budget - wraiths * USTATS.wraith.cost);
  const excess = power - def;
  const hold = holdLossChance(power, def);
  if (excess <= 0) return hold;
  const x = excess / 9, f = x - Math.floor(x);
  return Math.max(hold, Math.floor(x) + Math.max(0, f - 0.3) / 0.7);
}

/** 襲撃の死（死者・獣・数字の夜襲）の死因。 */
const RAID_DEATH = /襲われ|斬られ|啜られ|裂かれ|つつかれ|噛まれ|貫かれ|食われ|打ち倒され|討たれ|夜襲/;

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
  /** 主人公の集落の人か（行商に出ている間も、戻ってくるので集落の人に数える）。 */
  const homeOf = (r: { sid: number; trip?: { kind: string; from: number } | null }) => r.sid === hid || (r.trip?.kind === 'peddler' && r.trip.from === hid);
  const prev = new Map<number, { alive: boolean; home: boolean }>(g.residents.map((r) => [r.id, { alive: r.alive, home: homeOf(r) }]));
  type Night = { day: number; size: string; budget: number; def: number; wraiths: number; wraithDead: number; pop: number; watch: number; knights: number; spawned: number; killed0: number; dead: Record<string, number>; risenKnights: Set<number> };
  let night: Night | null = null, wasNight = g.night, fellDay = 0;
  let sumPred = 0, sumReal = 0;
  const rows: string[] = [];
  const kc = new Map<number, { day: number; night: boolean; carried: boolean; staged: boolean; hands: number; pop: number; cause: string; csid: number; d: number }>();
  const close = (n: Night, fell: boolean) => {
    const real = Object.values(n.dead).reduce((a, b) => a + b, 0);
    const pred = numericDeaths(n.budget, n.def, n.wraiths) + n.wraithDead;
    sumPred += pred; sumReal += real;
    const causes = Object.entries(n.dead).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k}${v}`).join(' ');
    const dk = n.risenKnights.size ? `　屍騎士${n.risenKnights.size}` : '';
    rows.push(`${String(n.day).padStart(3)}日 ${n.size.padEnd(8)} 強さ${r1(n.budget).padStart(5)} 守り${r1(n.def).padStart(5)} 人${String(n.pop).padStart(3)} 見張り${n.watch} 騎士${n.knights} 出た${String(n.spawned).padStart(3)} 討った${String(g.stats.killed - n.killed0).padStart(3)} 数字なら死者≈${r1(pred)} 実際${real}${causes ? `（${causes}）` : ''}${dk}${fell ? '　落ちた' : ''}`);
  };
  while (g.clock.day <= days) {
    g.update(1 / 30, null);
    g.body.hp = g.body.maxHp;
    g.body.dead = false;
    place();
    // 夜の始まり（日暮れの 1 フレームの死も、その夜に数えるよう、人の出入りより先に開く）。
    if (g.night && !wasNight && home.raid && !home.fallen) {
      night = {
        day: g.clock.day, size: home.raid.size, budget: home.raid.budget, def: defenseOf(g, home), wraiths: wraithsOf(g, home, home.raid.budget), wraithDead: wraithDeaths(g, home, wraithsOf(g, home, home.raid.budget)), pop: g.rOf(home).length,
        watch: g.rOf(home).filter((r) => r.job === 'watchman' && r.age >= 15 && r.hp > 30 && r.id !== g.heroRid).length,
        knights: g.npcs.filter((n) => n.sid === hid && !n.dead && !n.gone).length,
        spawned: 0, killed0: g.stats.killed, dead: {}, risenKnights: new Set(),
      };
    }
    // 人の出入り。
    for (const r of g.residents) {
      const p = prev.get(r.id);
      const h = homeOf(r);
      if (!p) { if (r.alive && h) add('生まれた・来た'); prev.set(r.id, { alive: r.alive, home: h }); continue; }
      if (p.alive && !r.alive && p.home) {
        const k = causeOf(r.deathCause);
        // 夜の死は、夜の間の死と、夜明けの 1 フレームで数字で決まった襲撃の死（数字の夜襲・人狼など）。
        const ofNight = !!night && (g.night || RAID_DEATH.test(r.deathCause ?? ''));
        add(`死（${ofNight ? '夜' : '昼'}）${k}`);
        // その夜の列には、襲撃の死（死者・獣に殺された・数字の夜襲）だけを数える。感染・老衰・飢えなどは入れない。
        if (ofNight && RAID_DEATH.test(r.deathCause ?? '')) night!.dead[k] = (night!.dead[k] ?? 0) + 1;
      } else if (p.alive && r.alive && p.home && !h) add(`出ていった${r.trip ? `（${r.trip.kind}）` : ''}`);
      else if (p.alive && r.alive && !p.home && h) add('移ってきた');
      p.alive = r.alive;
      p.home = h;
    }
    // 集落の騎士の亡骸：倒れた時（昼か夜か）と、運ばれたか・弔いの場へ着いたか、その日の弔い手の数。
    for (const c of g.corpses) {
      const r = g.resident(c.rid);
      if (!r || r.job !== 'knight' || r.sid !== hid) continue;
      let e = kc.get(r.id);
      if (!e) {
        const hands = g.rOf(home).filter((o) => o.age >= 15 && ['priest', 'gatherer', 'carpenter', 'gravekeeper', 'exorcist'].includes(o.job)).length;
        kc.set(r.id, (e = { day: g.clock.day, night: g.night, carried: false, staged: false, hands, pop: g.rOf(home).length, cause: causeOf(r.deathCause), csid: c.sid, d: Math.round(Math.hypot(c.x - home.x, c.y - home.y)) }));
      }
      if (c.carrier != null) e.carried = true;
      if (c.staged) e.staged = true;
    }
    // 集落の騎士が起き上がった屍騎士（rid のある屍騎士）。
    if (night) for (const u of g.undead) if (u.kind === 'deadknight' && u.rid != null && g.resident(u.rid)?.sid === hid) night.risenKnights.add(u.rid);
    // 夜の終わり。
    if (night && home.raid) night.spawned = home.raid.spawned;
    if (night && home.fallen) { close(night, true); night = null; fellDay = g.clock.day; break; }
    if (night && !g.night && wasNight) { close(night, false); night = null; }
    if (home.fallen) { fellDay = g.clock.day; break; }
    wasNight = g.night;
  }
  console.log(`== シード ${seed}${away ? '（主人公は世界の隅）' : ''}　${fellDay ? `${fellDay}日目に落ちた` : `${days}日まで残った`}　人 ${pop0}→${g.rOf(home).length}　夜の死者：数字なら≈${r1(sumPred)}・実際 ${sumReal}`);
  for (const r of rows) console.log(r);
  const knightsDead = g.residents.filter((r) => !r.alive && r.job === 'knight' && r.sid === hid && r.id !== g.heroRid);
  const fate = (k: string) => knightsDead.filter((r) => (r.rest ?? '') === k).length;
  console.log(`  騎士の亡骸：死んだ ${knightsDead.length}・弔われた ${fate('buried') + fate('burned')}・屍騎士として起き上がった ${fate('risen') + fate('slain')}（うち討たれた ${fate('slain')}）・まだ弔われていない ${fate('')}（死因：${knightsDead.map((r) => causeOf(r.deathCause)).join('・') || 'なし'}）`);
  for (const [rid, e] of kc) console.log(`    騎士${g.resident(rid)?.name}：${e.day}日${e.night ? '夜' : '昼'}に倒れた（${e.cause}。人${e.pop}・弔い手${e.hands}。亡骸の集落${e.csid === hid ? 'ここ' : e.csid}・遠さ${e.d}） 運ばれ${e.carried ? 'た' : 'ない'}・弔いの場${e.staged ? 'へ着いた' : 'なし'} → ${g.resident(rid)?.rest ?? 'まだ'}`);
  console.log(`  人の出入り：${Object.entries(flow).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join('・') || 'なし'}`);
}
