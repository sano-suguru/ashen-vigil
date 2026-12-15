// 人狼（設計書 §28 の十三体目）。昼は住民として暮らし、夜に獣になって集落の中から出てくる。
//   - 呪い：獣の姿の人狼に傷を負わされると 3 割で呪われる。呪われた流れ者が門に来ることもある。手帳には出ない。
//   - 変わる夜：呪われた日を 1 日目として、3 日目の夜から一晩おき。夕暮れから少しして、その場で獣になる（家の中なら戸を内から破る）。
//   - 夜明け：人へ戻り、その場に倒れて眠る。眠っている所を見られると、正体が知られる。祓い手は、近くに寄れば見抜く。
//   - 治す：初めて変わる前なら、司祭が薬草一つで治す。一度でも変わったら、もう治らない。
//   - 追い出す：住民は疑いの強い者を追い出す（濡れ衣のこともある）。主人公が決められる集落では、主人公が言い渡す。
//   - まれにならず、多すぎもしない：6 日目から。呪われた者のいない日が続くと、呪われた流れ者が来やすくなる。同時に 2 人まで。
// 獣の姿の動き（柵を跳ぶ・一撃離脱・闇へ退いて癒える・火の傷は癒えない）は undead.ts。
import * as Holy from './holy';
import type { Game } from './game';
import type { Resident, Settlement, Undead, Building } from './types';
import { dist } from '../core/math';
import { Rng } from '../core/rng';
import { PROWLING, BEAST_SLAIN } from './constants';
import { dayLen } from './time';
import { isStanding } from './buildings';
import { damageBuilding } from './village';
import { spawn } from './undead';
import * as Residents from './residents';
import * as Hero from './hero';
import * as Jobs from './jobs';
import { startTrip, heroDecides, followers, follow } from './travel';
import { lowerCorpse } from './funeral';
import { nearestSettlement, chapelOf } from './settlement';
import { personLabel } from './lines';
import { tally } from './tally';
import * as Watch from './watch';
import { returnGear } from './oath';
import { forgeIron } from './expedition';
import { outdoorsOf as outdoorsOf_, whereIs as whereIs_, knightBody } from './whereabouts';
/** 人の居場所（whereabouts.ts）。毎フレーム住民の数だけ呼ぶので、手元に写す。 */
const outdoorsOf = outdoorsOf_, whereIs = whereIs_;

export const WOLF = {
  /** 獣の姿に傷を負わされた時に呪われる確率。 */
  curse: 0.3,
  /** 何日目から出るか。 */
  from: 6,
  /** 呪われた者のいない日がこれだけ続くと、呪われた流れ者が来やすくなる。 */
  quiet: 8,
  /** その後、一日ごとに上がる確率と、その上限。 */
  ramp: 0.12,
  rampMax: 0.6,
  /** 世界に同時にいる呪われた者の上限。 */
  cap: 2,
  /** 呪われた日を 1 日目として、何日目の夜に初めて変わるか。そのあと何晩おきに変わるか。 */
  first: 3,
  every: 2,
  /** 夕暮れから何秒で獣になるか。 */
  after: 40,
  /** 昼の兆し：傷の癒え方と、腹の減り方の倍率。 */
  heal: 2,
  eat: 1.5,
  /** 夜明けに倒れて眠る秒。眠っている所を見つける距離（主人公・住民）。 */
  slumber: 30,
  seeHero: 60,
  seeResident: 40,
  /** 祓い手が見抜く距離。 */
  scent: 50,
  /** 戸を内から破る傷。 */
  door: 40,
  /** 遠くの集落（数字の暮らし）：変わる夜に誰かが死ぬ確率、呪われる確率、正体が知られる確率。 */
  farKill: 0.5,
  farCurse: 0.3,
  farExpose: 0.25,
  /** 遠くの集落：変わる夜に、見張りか騎士が獣を討つ確率（守り手のいない集落はその 3 割）。 */
  farSlay: 0.2,
  /** 獣に一人奪われるごとに、次の変わる夜から討つ確率に足す分と、その上限。獣の出ない夜がこれだけ続くと、構えが解ける。 */
  farAlert: 0.2,
  farSlayMax: 0.8,
  alertNights: 8,
  /** 正体の知られていない集落で、住民が疑いの強い者を追い出す確率と、疑いの境。 */
  suspect: 0.35,
  suspectAt: 1.8,
};

/** 呪われているか（生きていて）。 */
export function cursed(r: Resident): boolean {
  return r.alive && r.curseDay != null;
}

/** 世界にいる、呪われた者の数。 */
export function cursedCount(g: Game): number {
  let n = 0;
  for (const r of g.residents) if (cursed(r)) n++;
  return n;
}

/** その日の夜に獣になるか（呪われた日を 1 日目として、3 日目から一晩おき）。 */
export function turnsOn(r: Resident, day: number): boolean {
  if (r.curseDay == null) return false;
  const n = day - r.curseDay + 1;
  return n >= WOLF.first && (n - WOLF.first) % WOLF.every === 0;
}

/** 呪う（上限に届いていれば呪わない）。呪ったら true。 */
export function curse(g: Game, r: Resident): boolean {
  if (!r.alive || r.curseDay != null || cursedCount(g) >= WOLF.cap) return false;
  r.curseDay = g.clock.day;
  r.turnedDay = undefined;
  // 手帳には出さない。主人公だけは、傷の様子に気づく（何の傷かは書かない）。
  if (r.id === g.heroRid) {
    g.addLog('裂かれた傷が、妙に熱を持っている。', 'bad');
    // 主人公だけは、傷が鼓動に合わせて暗い赤に疼くのを見て、聞く（何の呪いかは見せない。住民には出さない：誰が呪われたかが分かってしまう。設計書 §28）。
    g.addFx({ kind: 'heat', x: g.body.x, y: g.body.y, z: 10, life: 2 });
    g.play('heartbeat', g.body.x, g.body.y, 0.9);
  }
  return true;
}

/** 獣の姿に傷を負わされた：3 割で呪われる。 */
export function maybeCurse(g: Game, r: Resident | undefined): void {
  if (!r || !r.alive || r.curseDay != null) return;
  if (!g.rng.chance(WOLF.curse)) return;
  curse(g, r);
}

/** 呪いを治す（司祭と薬草。初めて変わる前だけ）。治ったら true。 */
export function cure(g: Game, s: Settlement, r: Resident, by: Resident | null): boolean {
  if (r.curseDay == null || r.turnedDay != null) return false;
  const cost = Jobs.herbCost(g, s);
  if (s.stock.herb < cost) return false;
  s.stock.herb -= cost;
  r.curseDay = undefined;
  tally(s, 'heals');
  // 治れば、もう獣ではない（また呪われても、知られていない所から始まる）。
  r.exposedDay = undefined;
  g.note(r, `${by ? by.name : '司祭'}が薬草を煎じ、獣の呪いを祓った。`);
  g.report(s, `${s.id === g.homeSid ? '' : s.name + 'で、'}${by ? by.name : '司祭'}が薬草で${r.name}の呪いを祓った。（薬草 -${cost}）`, 'good', true);
  return true;
}

/** 獣の姿（その住民の）。 */
export function beastOf(g: Game, r: Resident): Undead | undefined {
  return r.beast == null ? undefined : g.undead.find((u) => u.id === r.beast && u.deadT <= 0);
}

/** 人狼の人の姿の住民。 */
export function personOf(g: Game, u: Undead): Resident | undefined {
  return u.wolf == null ? undefined : g.resident(u.wolf);
}

// ---- 毎 tick ----

/** 主人公が獣の姿で夜を過ごしたあと、野で目を覚ました（main.ts が「閂を外した」の代わりに使う。保存しない）。 */
export function takeWoke(g: Game): boolean {
  const w = g.wokeAfield;
  g.wokeAfield = false;
  return w;
}

export function update(g: Game, dt: number): void {
  if (g.night) {
    const since = g.clock.t - dayLen(g.cal, g.clock.day);
    if (since >= WOLF.after) for (const r of g.residents) {
      if (!cursed(r) || r.beast != null || r.beastDay === g.clock.day || !turnsOn(r, g.clock.day)) continue;
      if (!here(g, r)) continue; // 遠くの集落・旅の途中は、夜明けに数字で決める
      // 体のない騎士は、どこにもいないので変わらない。夜明けに数字でも決めない（一人ずつ動かしている集落で、見えない獣に人を死なせない）。
      if (!whereIs(g, r)) { r.beastDay = g.clock.day; r.turnedDay ??= g.clock.day; continue; }
      turn(g, r);
    }
    // 人の姿が別の理由（飢えなど）で死んだ獣は消える。
    if (g.undead.some((u) => u.kind === 'werewolf' && u.deadT <= 0 && !personOf(g, u)?.alive)) {
      g.undead = g.undead.filter((u) => !(u.kind === 'werewolf' && u.deadT <= 0 && !personOf(g, u)?.alive));
    }
    // 主人公が獣になっている間は、画面が獣を映す。
    const hero = Hero.heroOf(g);
    const hb = hero ? beastOf(g, hero) : undefined;
    if (hb) { g.body.x = hb.x; g.body.y = hb.y; }
    return;
  }
  // 昼：夜明けに倒れて眠っている者。見られると正体が知られる。
  const k = g.body;
  for (const r of g.residents) {
    if (!r.alive || r.slumberT == null) continue;
    r.slumberT -= dt;
    r.moving = false;
    r.task = null;
    // 眠っている所（騎士は体の所。whereabouts.ts）。
    const lie = whereIs(g, r);
    if (r.exposedDay == null && lie) {
      if (!k.dead && k.inside == null && dist(k.x, k.y, lie.x, lie.y) < WOLF.seeHero) expose(g, r, 'hero');
      else {
        const by = g.residents.find((o) => {
          if (o === r || !o.alive || o.sid !== r.sid || o.sid < 0 || o.slumberT != null || o.id === g.heroRid || o.age < 15) return false;
          const at = outdoorsOf(g, o); // 見る側も、騎士は体の所
          return !!at && Math.abs(at.x - lie.x) < WOLF.seeResident && dist(at.x, at.y, lie.x, lie.y) < WOLF.seeResident;
        });
        if (by) expose(g, r, 'resident', by);
      }
    }
    if (r.slumberT <= 0) { r.slumberT = undefined; r.state = 'idle'; }
  }
  // 祓い手は、近くに寄れば見抜く（香炉の煙が乱れる）。
  for (const e of g.residents) {
    if (!e.alive || e.job !== 'exorcist' || e.age < 15 || e.sid < 0 || !g.detailed.has(e.sid)) continue;
    const ea = outdoorsOf(g, e);
    if (!ea) continue;
    for (const r of g.rOf(g.settlement(e.sid)!)) {
      if (r === e || !cursed(r) || r.exposedDay != null) continue;
      const at = outdoorsOf(g, r); // 騎士は体の所（whereabouts.ts）
      if (!at || dist(ea.x, ea.y, at.x, at.y) > WOLF.scent) continue;
      expose(g, r, 'exorcist', e);
    }
  }
}

/** 一人ずつ動かしている所にいるか（その夜、本当に獣になる）。 */
function here(g: Game, r: Resident): boolean {
  if (r.id === g.heroRid) return !g.body.dead && !g.flowing;
  // 聖都の住民は、その人の区画を一人ずつ動かしている時だけ（§56）。
  return !r.trip && r.sid >= 0 && g.detailed.has(r.sid) && (r.role == null || Holy.live(g, r));
}

/** 獣になる。その人のいる所（騎士は体の所）で変わり、家の中にいれば、戸を内から破って出る。 */
export function turn(g: Game, r: Resident): Undead {
  const day = g.clock.day;
  r.beastDay = day;
  if (r.turnedDay == null) r.turnedDay = day;
  const isHero = r.id === g.heroRid;
  const k = g.body;
  // 高い所の上で変われば、登り口に下りてから（獣を建物の上に出さない。§36）。
  if (isHero) Watch.dropHero(g); else Watch.dropResident(g, r);
  const at = whereIs(g, r) ?? r;
  const inside = at.inside;
  const b = inside != null && inside >= 0 ? g.building(inside) : undefined;
  let x = at.x, y = at.y;
  // 騎士の体は、獣の間どこにもいない（見回り・守りに出ない）。務めの途中なら、やめる。
  const n = knightBody(g, r);
  if (n) {
    n.inside = PROWLING;
    n.moving = false;
    n.action = 'none';
    n.actionT = 0;
    n.combo = undefined;
    n.dodge = undefined; // 振りかけ・跳び退きかけのまま、人へ戻った所で続きを始めない（主人公と同じ）
    n.path = [];
    n.pathFor = '';
    n.patrol = -1;
    n.assault = undefined;
    n.duel = undefined;
    n.guardRid = undefined;
    // 担いでいた鉄は、変わった所に落ちる（世界から消さない。npc.ts の fall と同じ）。
    if (n.haul?.got) g.drops.push({ id: g.id(), x: n.x, y: n.y + 2, load: { iron: n.haul.got } });
    n.haul = undefined;
  }
  if (b) {
    b.occupants = b.occupants.filter((id) => id !== r.id);
    x = b.doorX; y = b.doorY + 4;
    clawDoor(g, b);
  }
  if (r.carrying) Residents.deposit(g, r);
  r.task = null;
  r.path = [];
  r.moving = false;
  r.x = x; r.y = y;
  r.inside = PROWLING;
  const u = spawn(g, 'werewolf', x, y, -1);
  u.wolf = r.id;
  u.sid = r.sid;
  u.victims = [];
  r.beast = u.id;
  g.play('howl', x, y, 1);
  g.addFx({ kind: 'dust', x, y, z: 8, life: 0.6 });
  if (isHero) {
    // 主人公は、変わる夜を自分では操れない。画面が暗くなり、夜明けに目を覚ます。
    // 担いでいた亡骸は下ろし、連れていた人は放す（獣の後をついて歩かせない）。
    if (k.corpse != null) lowerCorpse(g);
    for (const o of followers(g)) follow(g, o, false);
    k.inside = PROWLING;
    k.channel = null;
    k.moving = false;
    // 振りかけの剣・守りの構えは解く（夜明けに人へ戻った所で、振りの続きから始めないように。Hero.shelter と同じ）。
    k.action = 'none';
    k.actionT = 0;
    k.blocking = false;
    g.resting = 'dawn';
    g.banner = { text: '体が、裂ける', sub: '骨が軋み、喉の奥から獣の声が漏れた。', t: 0 };
  }
  g.flowDirty = true;
  return u;
}

/** 戸が内から破られる（家に傷・印が残る。朝、住民の噂になる）。 */
function clawDoor(g: Game, b: Building): void {
  b.clawedDay = g.clock.day;
  // 戸を破った傷で家が壊れたら、中の者は逃げ出す（屍者に破られた時と同じ）。
  if (isStanding(b) && damageBuilding(g, b, WOLF.door) && b.occupants.length) Residents.evacuate(g, b);
  g.play('door_break', b.doorX, b.doorY, 0.9);
}

/** 夜明け：獣は人へ戻り、その場に倒れて眠る。主人公は野で目を覚ます。 */
export function onDawn(g: Game): void {
  for (const u of g.undead) {
    if (u.kind !== 'werewolf' || u.deadT > 0) continue;
    const r = personOf(g, u);
    u.deadT = 9; // 獣の姿は消える（下の filter で除く）
    if (!r || !r.alive) continue;
    unturn(g, r, u, true);
  }
  g.undead = g.undead.filter((u) => !(u.kind === 'werewolf' && u.deadT > 0));
  // 遠くの集落・旅の途中の呪われた者は、昨夜の分を数字で決める。
  const night = g.clock.day - 1;
  for (const r of [...g.residents]) {
    if (!cursed(r) || r.beastDay === night || !turnsOn(r, night)) continue;
    farNight(g, r, night);
  }
  // 正体が知られた者を、住民が追い出す。知られていなくても、獣が出た集落では疑いの強い者を追い出すことがある。
  for (const s of g.settlements) {
    if (s.fallen) continue;
    const people = g.rOf(s);
    const decides = s.id === g.homeSid && heroDecides(g);
    for (const r of [...people]) {
      if (!cursed(r) || r.exposedDay == null || r.id === g.heroRid) continue;
      if (r.turnedDay == null) {
        // 変わる前に知られた：司祭が治す（薬草があれば）。
        const priest = people.find((o) => o.job === 'priest' && o.age >= 15 && o !== r);
        if (priest && cure(g, s, r, priest)) continue;
      }
      if (decides) {
        // 主人公が決める集落：主人公が言い渡すまで、皆の目が主人公に向く。
        const h = Hero.heroOf(g);
        if (h && h.sid === s.id) h.stigmaUntil = Math.max(h.stigmaUntil ?? 0, g.clock.day + 2);
        // できごとには、正体が知られてから最初の夜明けに一度だけ。その後は、まわりの住民が口々に迫る（lineFor。設計書 §41）。
        // 知られるのは昼のうち（眠っているところ・祓い手）が多いので、知られた日では決めず、出したかを覚えておく。
        const key = `${r.id}:${r.exposedDay}`;
        if (!g.wolfPressed.has(key)) { g.wolfPressed.add(key); g.addLog(`皆が、${r.name}を追い出せと${Hero.heroCall(g)}に迫っている。`, 'bad'); }
        continue;
      }
      banish(g, r, false);
    }
    if (!decides && s.wolfDay === night && !people.some((r) => r.exposedDay != null && cursed(r))) suspect(g, s);
  }
  // 呪われた者がいる間は、流れ者の間隔を数え直さない。
  if (cursedCount(g) > 0) g.wolfFree = g.clock.day;
}

/** 獣のいた所で、人の体に戻す（主人公は体、騎士は騎士の体も）。 */
function backToPerson(g: Game, r: Resident, u: Undead): { x: number; y: number } {
  const p = Residents.standPoint(g, u.x, u.y);
  r.beast = undefined;
  r.inside = null;
  r.x = p.x; r.y = p.y;
  if (r.id === g.heroRid) { g.body.inside = null; g.body.x = p.x; g.body.y = p.y; }
  const n = knightBody(g, r);
  if (n) { n.inside = null; n.x = p.x; n.y = p.y; n.moving = false; n.path = []; n.pathFor = ''; }
  return p;
}

/** 人へ戻す。slumber なら、その場に倒れて眠る（主人公は眠らずに目を覚ます。騎士も体で眠る）。 */
function unturn(g: Game, r: Resident, u: Undead, slumber: boolean): void {
  backToPerson(g, r, u);
  r.task = null;
  r.path = [];
  r.state = 'idle';
  r.muddyDay = g.clock.day;
  if (r.id === g.heroRid) {
    if (slumber) {
      g.wokeAfield = true;
      const v = u.victims ?? [];
      g.addLog(`見知らぬ場所で目を覚ました。体じゅうが泥と血にまみれている。${v.length ? `昨夜、${v.join('、')}が獣に襲われたという。` : '昨夜のことは、何も覚えていない。'}`, 'bad', true);
      g.banner = { text: '夜が明けた', sub: '口の中に、血の味が残っている。', t: 0 };
    }
    return;
  }
  if (slumber) r.slumberT = WOLF.slumber;
}

/** 獣の姿で出ている人を、獣のいた所で人へ戻す（主人公がその人を継ぐ時。眠り込まずに目を覚ます。§28）。 */
export function wake(g: Game, r: Resident): void {
  const u = r.beast == null ? undefined : g.undead.find((o) => o.id === r.beast);
  if (!u) { r.beast = undefined; if (r.inside === PROWLING) r.inside = null; return; }
  unturn(g, r, u, false);
  g.undead = g.undead.filter((o) => o !== u);
}

/** 正体が知られた。 */
export function expose(g: Game, r: Resident, how: 'hero' | 'resident' | 'exorcist' | 'slain', by?: Resident): void {
  if (r.exposedDay != null) return;
  r.exposedDay = g.clock.day;
  const s = g.settlement(r.sid);
  const where = s && s.id !== g.homeSid ? `${s.name}の` : '';
  const label = `${where}${r.name}（${personLabel(r.age, r.job, r.sex, r.role)}）`;
  switch (how) {
    case 'hero':
      g.addLog(`柵の外で、${label}が泥と血にまみれて眠っていた。夜の獣は、${r.name}だったのだ。`, 'bad', true);
      break;
    case 'resident':
      g.report(s, `${by?.name ?? '誰か'}が、泥と血にまみれて眠る${label}を見つけた。夜の獣は、${r.name}だった。`, 'bad', true);
      break;
    case 'exorcist':
      g.report(s, `祓い手の${by?.name ?? ''}の香炉の煙が、${label}の傍で乱れた。${r.name}は、獣の呪いを受けている。`, 'bad', true);
      break;
    case 'slain':
      break;
  }
  g.note(r, '獣の呪いを受けていることが、皆に知られた。');
}

/** 追い出す（主人公が言い渡す・住民が決める）。濡れ衣のこともある。追い出された者は流れ者になり、ほかの集落へ向かう。 */
export function banish(g: Game, r: Resident, byHero: boolean): string {
  const s = g.settlement(r.sid);
  if (!s || !r.alive) return '';
  r.banishedDay = g.clock.day;
  r.banishedFrom = [...(r.banishedFrom ?? []), s.id];
  const innocent = r.curseDay == null;
  const to = nearestSettlement(g, s.x, s.y, (o) => !o.fallen && !o.holy && o.id !== s.id);
  if (r.inside != null && r.inside >= 0) Residents.leave(g, r);
  if (r.job === 'knight') leaveOath(g, r, s); // 体の所から旅立つ
  startTrip(g, r, 'wanderer', to, to?.x ?? r.x, to?.y ?? r.y);
  r.trip!.from = -1;
  r.origin = 'wanderer';
  r.hidden = undefined;
  r.exiled = undefined;
  // 正体を知っているのは、追い出した集落の人だけ。移り住んだ先では、また知られていない所から始まる。
  const known = r.exposedDay != null;
  r.exposedDay = undefined;
  r.slumberT = undefined; // 眠り込んでいた所を追い出されれば、目を覚まして出ていく（そばの者に、また見つかったことにしない）
  g.note(r, innocent ? `人狼と疑われ、${s.name}を追い出された。身に覚えはなかった。` : `人狼だと知られ、${s.name}を追い出された。`);
  for (const id of [r.spouseId, ...r.children, ...r.parents]) {
    const o = g.resident(id);
    if (o && o.alive && o.sid === s.id) g.note(o, `${r.name}が、人狼と${innocent ? '疑われて' : 'して'}追い出された。`);
  }
  const text = byHero
    ? `${Hero.heroCall(g)}は、${r.name}に${s.name}を出ていけと言い渡した。${r.name}は振り返らずに去った。`
    : `${s.id === g.homeSid ? '' : s.name + 'で、'}皆が${r.name}を人狼と${known ? 'して' : '疑い'}、集落から追い出した。`;
  g.report(s, text, 'bad', true);
  return text;
}

/**
 * 追い出された騎士は、誓いを終えて務めのない人に戻る（§28）。体を集落に残さない（同じ人が二人にならない）。
 * 聖堂の剣と鎧は聖堂に返し、ほかの武具は持っていく。仕える集落が落ちた騎士の誓いの終わり方（hero.ts の endOath）にならう。
 */
function leaveOath(g: Game, r: Resident, s: Settlement): void {
  const n = knightBody(g, r);
  if (n) {
    // 居場所と傷は体から写す（騎士の記録は誓った時のまま動かない）。
    r.x = n.x; r.y = n.y;
    r.hp = Math.max(1, (n.hp / Math.max(1, n.maxHp)) * 100);
    if (n.haul?.got) g.drops.push({ id: g.id(), x: n.x, y: n.y + 2, load: { iron: n.haul.got } });
    // 体の武具は本人の物として持っていく（鍛冶場が打った物も。乗り移る時と同じく、聖堂の物は下で返す）。
    r.kit = { gear: { ...n.gear }, relics: r.kit?.relics ?? [], equip: r.kit?.equip ?? { sword: null, armor: null, shield: null } };
    r.oathGear ??= { sword: 0, armor: 0 };
    // 打ちかけの物の鉄は、蓄えに戻す（打ち上がっても渡す相手がいない）。
    const f = s.forge;
    if (f && f.npc === n.id) { s.stock.iron += forgeIron(s, f.slot, f.level); s.forge = null; }
    g.npcs = g.npcs.filter((o) => o !== n);
  }
  if (r.kit) returnGear(r.kit.gear, r.oathGear); // 聖堂の剣と鎧は返す
  r.oathGear = undefined;
  r.job = 'none';
  r.look = { ...r.look, job: 'none' };
  s.knightGoneDay = g.clock.day;
  g.residentsChanged();
}

/** 正体の知られていない集落で、獣が出た翌朝：住民は兆しの多い者を疑い、追い出すことがある。兆しには紛れがある。 */
function suspect(g: Game, s: Settlement): void {
  const rng = new Rng((g.world.seed ^ s.id * 6151) + g.clock.day * 17);
  if (!rng.chance(WOLF.suspect)) return;
  let best: Resident | undefined, bs = 0;
  for (const r of g.rOf(s)) {
    if (r.age < 15 || r.id === g.heroRid || r.job === 'knight') continue;
    // 泥だらけで戻った・よく食べる・傷の治りが速い（呪われた者）。夜遅く戻る者・よく食べる若者・狩人も疑われる（紛れ）。
    let sc = rng.range(0, 1.4);
    if (r.muddyDay === g.clock.day) sc += 1.4;
    if (cursed(r)) sc += 0.5;
    if (r.job === 'hunter' || r.job === 'gravekeeper') sc += 0.4;
    if (r.age < 25) sc += 0.2;
    if (sc > bs) { bs = sc; best = r; }
  }
  if (best && bs >= WOLF.suspectAt) banish(g, best, false);
}

/**
 * 遠くの集落で、守り手がその夜に獣を討つ確率（守り手のいない集落はこの 3 割）。獣に人を奪われた集落は、守り手が獣を待ち構えるので、
 * 奪われた人が多いほど討ちやすい。構えがないと、運の悪い集落では一体の獣が何晩も人を奪い続ける。獣の出ない夜が続けば構えは解ける。
 * 構えはこの夜より前に奪われた分だけで決める（この夜の分は、次の変わる夜から効く）。
 */
export function farSlayChance(s: Settlement, night: number): number {
  return Math.min(WOLF.farSlayMax, WOLF.farSlay + WOLF.farAlert * alertLost(s, night));
}

/** その夜の構えに数える、獣に奪われた人の数（獣の出ない夜が続いた後は 0）。 */
function alertLost(s: Settlement, night: number): number {
  return s.wolfLostDay != null && night - s.wolfLostDay > WOLF.alertNights ? 0 : s.wolfLost ?? 0;
}

/** 獣に人を奪われた夜を、その集落の構えに数える（一人ずつ動かす夜も、数字の夜も）。 */
export function noteWolfLoss(s: Settlement, night: number): void {
  s.wolfLost = alertLost(s, night) + 1;
  s.wolfLostDay = night;
}

/** 遠くの集落・旅の途中の呪われた者の変わる夜を、数字で決める。 */
function farNight(g: Game, r: Resident, night: number): void {
  r.beastDay = night;
  if (r.turnedDay == null) r.turnedDay = night;
  const s = r.sid >= 0 ? g.settlement(r.sid) : undefined;
  if (!s || s.fallen) return;
  const rng = new Rng((g.world.seed ^ r.id * 3301) + night * 13);
  const others = g.rOf(s).filter((o) => o !== r && o.id !== g.heroRid);
  const slay = farSlayChance(s, night);
  if (others.length && rng.chance(WOLF.farKill)) {
    const v = others[rng.int(0, others.length - 1)];
    s.wolfDay = night;
    noteWolfLoss(s, night);
    Residents.die(g, v, '夜、獣に裂かれた', false, true, true);
    s.lossDay = night; // 夜明けに決まるので、その夜の日付で覚える（騎士の誓い・襲撃の和らぎ）
  } else if (others.length && rng.chance(WOLF.farCurse)) curse(g, others[rng.int(0, others.length - 1)]);
  // 見張りや騎士が、獣の姿のまま討つことがある（討たれれば、人の亡骸が残り、誰だったかが知られる）。
  const guards = g.rOf(s).some((o) => (o.job === 'watchman' || o.job === 'knight') && o.age >= 15 && o !== r);
  if (rng.chance(guards ? slay : slay * 0.3)) {
    s.wolfDay = night;
    r.exposedDay = g.clock.day;
    g.addChronicle(`${s.name}で、夜の獣が討たれた。人の姿に戻ったそれは、${r.name}だった。`, 'bad');
    Residents.die(g, r, BEAST_SLAIN);
    return;
  }
  if (r.exposedDay == null && rng.chance(WOLF.farExpose)) {
    r.exposedDay = g.clock.day;
    g.addChronicle(`${s.name}の${r.name}が、夜明けに柵の外で泥と血にまみれて眠っているのを見つかった。`, 'bad');
  }
}

/** 獣の姿で討たれた：人の姿に戻り、亡骸になる（誰だったかがその場で分かる）。 */
export function slain(g: Game, u: Undead): void {
  const r = personOf(g, u);
  if (!r || !r.alive) return;
  // 亡骸は獣の倒れた所に（騎士は体ごと。Residents.die が体の所に亡骸を置く）。
  backToPerson(g, r, u);
  if (r.id === g.heroRid) g.resting = false;
  r.exposedDay = r.exposedDay ?? g.clock.day;
  const s = g.settlement(r.sid);
  g.report(s, `獣が倒れ、人の姿に戻った。${s && s.id !== g.homeSid ? s.name + 'の' : ''}${r.name}（${personLabel(r.age, r.job, r.sex, r.role)}）だった。`, 'death', true);
  Residents.die(g, r, BEAST_SLAIN);
}

/** 集落が数字に畳まれる：外にいる獣は、人の姿に戻って家へ帰る（その夜の残りは、夜明けに数字で決めない）。 */
export function fold(g: Game, s: Settlement): void {
  for (const u of g.undead) {
    if (u.kind !== 'werewolf' || u.deadT > 0 || u.sid !== s.id) continue;
    const r = personOf(g, u);
    u.deadT = 9;
    if (!r || !r.alive) continue;
    unturn(g, r, u, false);
    if (r.id === g.heroRid || r.job === 'knight') continue; // 主人公は獣のいた所で人に戻る（家には入れない）。騎士は体で立つ（家に入らない）
    const home = Residents.shelterOf(g, r, s);
    if (home) Residents.enter(g, r, home);
  }
  g.undead = g.undead.filter((u) => !(u.kind === 'werewolf' && u.deadT >= 9));
}

/** 読み込んだ時：獣の姿のまま保存されていたら、人へ戻して始める（主人公は外に出して始めるので、それと揃える）。 */
export function onLoad(g: Game): void {
  for (const u of g.undead) {
    if (u.kind !== 'werewolf') continue;
    const r = personOf(g, u);
    u.deadT = 9;
    if (r && r.alive) unturn(g, r, u, false);
  }
  g.undead = g.undead.filter((u) => u.kind !== 'werewolf');
  for (const r of g.residents) if (r.inside === PROWLING) { r.inside = null; r.beast = undefined; }
  if (g.body.inside === PROWLING) g.body.inside = null;
  for (const n of g.npcs) if (n.inside === PROWLING) n.inside = null;
}

// ---- 流れ者が持ち込む ----

/** 呪われた流れ者が来る確率（呪われた者のいない日が 8 日続いた後、一日ごとに上がる）。 */
export function wandererChance(g: Game): number {
  if (g.clock.day < WOLF.from || cursedCount(g) >= WOLF.cap) return 0;
  const quiet = g.clock.day - g.wolfFree;
  if (quiet < WOLF.quiet) return 0;
  return Math.min(WOLF.rampMax, WOLF.ramp * (quiet - WOLF.quiet + 1));
}

/** 新しい流れ者が呪われているかを決める。呪われていれば、昨日噛まれた（明日の夜に初めて変わる）。 */
export function maybeCursedWanderer(g: Game, r: Resident): void {
  const p = wandererChance(g);
  if (p <= 0 || !g.rng.chance(p)) return;
  r.curseDay = g.clock.day - 1;
  g.wolfFree = g.clock.day;
}

// ---- 兆し：住民のつぶやき ----

const CURSED_LINES = ['夜になると、体の奥が熱いんだ。', '月の夢を見た。走っても走っても、止まらない夢だ。', '腹が減って仕方がない。いくら食べても足りない。', '獣の匂いがしないか？　……いや、何でもない。', '傷の治りが、近ごろやけに早い。', '眠ると、喉の奥で何かが唸る気がする。'];

/** 人狼の兆しのつぶやき（昼）。なければ null。呪われた本人の言葉と、まわりの噂。 */
export function lineFor(g: Game, r: Resident): string | null {
  if (g.night) return null;
  const rng = new Rng((g.world.seed ^ r.id * 911) + Math.floor(g.clock.t / 20) + g.clock.day * 7);
  if (cursed(r) && rng.chance(0.35)) return CURSED_LINES[rng.int(0, CURSED_LINES.length - 1)];
  const s = r.sid >= 0 ? g.settlement(r.sid) : undefined;
  // 正体が知られた者の裁きを主人公に委ねている間は、皆が口々に迫る（設計書 §41）。
  if (s && s.id === g.homeSid && heroDecides(g) && rng.chance(0.7)) {
    const wolf = g.rOf(s).find((o) => o !== r && o.id !== g.heroRid && cursed(o) && o.exposedDay != null);
    if (wolf) {
      const call = Hero.heroCall(g);
      const lines = [`${wolf.name}を、柵の外へ出してくれ。`, `${call}、${wolf.name}のことを早く決めてくれ。`, `${wolf.name}を置いておく気か？　次は誰が裂かれる。`, `子どもを${wolf.name}に近づけたくない。`];
      return lines[rng.int(0, lines.length - 1)];
    }
  }
  if (!s || !rng.chance(0.4)) return null;
  const out: string[] = [];
  for (const o of g.rOf(s)) {
    if (o === r || o.id === g.heroRid) continue;
    if (o.muddyDay === g.clock.day && o.slumberT == null) out.push(`今朝、${o.name}が泥だらけで戻ってきた。夜のうちに、どこにいたんだか。`);
  }
  for (const b of g.bOf(s)) {
    if (b.clawedDay == null || g.clock.day - b.clawedDay > 1) continue;
    const who = b.occupants.map((id) => g.resident(id)).find((o) => o && o.homeId === b.id) ?? g.rOf(s).find((o) => o.homeId === b.id);
    if (who && who !== r) out.push(`${who.name}の家の戸が、内から破られていた。屍者は外から叩くものだろう？`);
  }
  if (s.wolfDay != null && g.clock.day - s.wolfDay <= 1) out.push('昨夜、獣を見た。屍者じゃない。もっと速い何かだ。');
  const far = g.settlements.find((o) => o !== s && !o.fallen && o.wolfDay != null && g.clock.day - o.wolfDay <= 4);
  if (far) out.push(`${far.name}では、一晩おきに人が消えるそうだ。`);
  return out.length ? out[rng.int(0, out.length - 1)] : null;
}

/** 流れ者が腕に巻いた布（呪われた流れ者と、紛れの何人か）。話した時の様子に出す。 */
export function bandaged(g: Game, r: Resident): boolean {
  if (r.origin !== 'wanderer') return false;
  if (cursed(r) && r.turnedDay == null) return true;
  return new Rng((g.world.seed ^ r.id * 4241) >>> 0).chance(0.15);
}

/** 主人公が呪いを治してもらう（聖堂の司祭。初めて変わる前なら薬草で治る）。 */
export function heroCure(g: Game, s: Settlement | undefined): string | null {
  const r = Hero.heroOf(g);
  if (!r || r.curseDay == null || !s) return null;
  if (r.turnedDay != null) return null; // もう治らない（司祭にも分からない）
  const ch = chapelOf(g, s);
  if (!ch) return null;
  const cost = Jobs.herbCost(g, s);
  return cure(g, s, r, null) ? `司祭が傷を見て、眉をひそめた。薬草を煎じて傷に当て、長く祈った。熱が引いていく。（薬草 -${cost}）` : null;
}
