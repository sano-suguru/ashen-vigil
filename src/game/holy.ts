// 聖都の暮らし。
//   - 住民を置く：灯る町家ごとに一家、聖域に大司教・司祭・修道士・鐘つき・墓守・聖騎士団。家の区画で役目が決まる（門の内は衛兵、市は商人とパン焼き、ほかは職人）。
//   - 区画の LOD：主人公のいる区画と隣だけ住民を一人ずつ動かし、ほかの区画の住民は家の中にいることにする。
//   - 役目ごとの一日：時課の鐘で修道士が小礼拝堂から列になって大聖堂へ入る。昼に大司教が騎士を連れて参道を下りる。衛兵は門に立つ。
//     商人は市に、職人は家の前に、大工は焼けた家を建て直す。門前の流れ者は施しを受け、空いた家を得て町の人になる。
// 聖都の住民は村の規則（residents.ts の仕事・夜番）では動かさず、ここで動かす。歩く・入る・出るだけ residents.ts の物を使う。
import type { Game } from './game';
import type { Building, Resident, Settlement, Task } from './types';
import type { Job, HolyGarb } from '../art/kinds';
import { Rng } from '../core/rng';
import { dist as dist_ } from '../core/math';
import { dayLen } from './time';
import { HOLY_WALL, HOLY_LAND } from './constants';
import { buildWards, wardAt as wardAt_, type Wards, type WardKind } from './holywards';
import * as Residents from './residents';
import * as Kin from './kin';
import { ROLE_NAMES } from './lines';

// 住民ごとのループ（区画の LOD）で読むのでローカル変数にコピーする（AGENTS.md）。
const dist = dist_, wardAt = wardAt_;

export type HolyRole =
  | 'archbishop' | 'priest' | 'monk' | 'bellringer' | 'gravekeeper' | 'templar'
  | 'guard' | 'merchant' | 'baker' | 'smith' | 'carpenter' | 'weaver' | 'townsfolk' | 'newcomer';

/** 役目の姿（描く時の務め）。新しい姿は look.job と役目から art で描き分ける。 */
export const ROLE_JOB: Record<HolyRole, Job> = {
  archbishop: 'priest', priest: 'priest', monk: 'priest', bellringer: 'bellringer', gravekeeper: 'gravekeeper', templar: 'watchman',
  guard: 'watchman', merchant: 'none', baker: 'none', smith: 'blacksmith', carpenter: 'carpenter', weaver: 'none', townsfolk: 'none', newcomer: 'none',
};

/** 役目の装い（姿の上に重ねる。art/stack/resmats.ts の holyGarb）。 */
const ROLE_GARB: Partial<Record<HolyRole, HolyGarb>> = {
  archbishop: 'archbishop', monk: 'monk', templar: 'templar', guard: 'guard', merchant: 'merchant', baker: 'baker', weaver: 'weaver',
};

/** 誓いを立てて独り身で仕える役目（修道士・司祭・大司教・聖騎士団）。結婚の相手にならない（結婚すると、聖域と町家に分かれて住む夫婦ができる）。 */
const VOWED: ReadonlySet<HolyRole> = new Set(['archbishop', 'priest', 'monk', 'templar']);

/** 聖都の役目を外す（聖都を出てほかの集落に住んだ人）。聖都の誓いも解く。 */
export function clearRole(r: Resident): void {
  if (r.role == null) return;
  if (VOWED.has(r.role)) r.vow = undefined;
  r.role = undefined;
  r.newDay = undefined;
  if (r.look.garb) { const { garb: _g, ...rest } = r.look; r.look = rest; }
}

/** 役目を決める：務めの姿と装いも合わせる（子どもは子どもの姿のまま）。 */
export function setRole(r: Resident, role: HolyRole): void {
  // 誓いの役目に就けば誓いを立て、離れれば解く（村の修道院の誓い（events.ts）と同じ r.vow で、結婚の相手から外れる）。
  if (VOWED.has(role)) r.vow = true;
  else if (r.role && VOWED.has(r.role)) r.vow = undefined;
  r.role = role;
  const job = r.age < 15 ? 'none' : ROLE_JOB[role];
  r.job = job;
  const garb = r.age < 15 ? undefined : ROLE_GARB[role];
  r.look = { ...r.look, job, ...(garb ? { garb } : {}) };
  if (!garb) delete r.look.garb;
}

/** 一人ずつ動かす聖都の住民の目安。区画を足す時、これを越える隣の区画は足さない（全体の上限は life.ts の DETAIL_CAP）。 */
export const HOLY_CAP = 50;
/** 時課の鐘（昼の長さに対する割合）。朝課・昼の祈り・晩課。 */
export const BELLS = [0.08, 0.45, 0.8];
/** 鐘の後、修道士と司祭が大聖堂にいる長さ（昼の長さに対する割合）。 */
export const OFFICE = 0.1;
/** 大司教が参道を下りる頃合い（昼の長さに対する割合）。 */
const BLESS = [0.5, 0.64];
/** 門前で家を待てる流れ者の数。これより多ければ、聖都はそれ以上迎えない（門前の区画に人が溜まり続けないように）。 */
export const NEWCOMER_CAP = 6;
/** 流れ者が門前で過ごしてから、空いた家に移れるまでの日数。 */
const NEWCOMER_DAYS = 3;
/** 焼けた町家を一段建て直す手間（大工が家の前で働く秒数の合計）。 */
export const MEND_WORK = 240;
/** 町家の形の数（holycity.ts の TOWNHOUSE_SHAPES と同じ。焼け・崩れは variant をこの数ずつ進める）。 */
const SHAPES = 8;

// ---- 聖都と区画 ----

export function holyOf(g: Game): Settlement | undefined {
  for (const s of g.settlements) if (s.holy) return s;
  return undefined;
}

export function wardsOf(g: Game): Wards {
  return (g.holyWards ??= buildWards(g.world.holy.plan));
}

/** 住民の区画：家のある区画。家のない流れ者は、本門の内の区画。 */
export function wardOf(g: Game, r: Resident): number {
  const wd = wardsOf(g);
  const home = g.building(r.homeId);
  if (home) return wardAt(wd, home.x, home.y);
  const gt = g.world.holy.plan.gates[0], h = g.world.holy;
  const a = Math.atan2(gt.y - h.y, gt.x - h.x);
  return wardAt(wd, gt.x - Math.cos(a) * 60, gt.y - Math.sin(a) * 60);
}

export function isHoly(g: Game, r: Resident): boolean {
  return r.role != null && r.sid >= 0 && !!g.settlement(r.sid)?.holy;
}

/** 住民を一人ずつ動かしているか（その人の区画が動いている）。 */
export function live(g: Game, r: Resident): boolean {
  return g.holyLive.has(wardOf(g, r));
}

/** 主人公のいる区画と隣の区画（主人公が壁の外なら、いちばん近い区画と隣）。住民が HOLY_CAP を越えない所まで、近い区画から足す。 */
export function liveWards(g: Game, s: Settlement, focus: { x: number; y: number }): Set<number> {
  const wd = wardsOf(g);
  let k = wardAt(wd, focus.x, focus.y);
  if (k < 0) k = wd.list.reduce((m, w) => (dist(w.x, w.y, focus.x, focus.y) < dist(wd.list[m].x, wd.list[m].y, focus.x, focus.y) ? w.id : m), 0);
  const count = new Map<number, number>();
  for (const r of g.rOf(s)) { const w = wardOf(g, r); count.set(w, (count.get(w) ?? 0) + 1); }
  const out = new Set([k]);
  let n = count.get(k) ?? 0;
  const near = [...wd.list[k].adj].sort((a, b) => dist(wd.list[a].x, wd.list[a].y, focus.x, focus.y) - dist(wd.list[b].x, wd.list[b].y, focus.x, focus.y));
  for (const a of near) {
    const m = count.get(a) ?? 0;
    if (n + m > HOLY_CAP) continue;
    out.add(a);
    n += m;
  }
  return out;
}

/** 一人ずつ動かしている聖都の住民の数（life.ts の DETAIL_CAP に数える）。 */
export function liveCount(g: Game, s: Settlement, wards: Set<number>): number {
  let n = 0;
  for (const r of g.rOf(s)) if (wards.has(wardOf(g, r))) n++;
  return n;
}

/**
 * 動かす区画を切り替える（life.ts の updateDetail から）。止める区画の住民は家に入れる（姿を出したまま止めると、通りの先で人が固まって見える）。
 * 動かし始める区画の住民は家の中から始まり、朝なら自分で出てくる。
 */
export function setLive(g: Game, s: Settlement | undefined, wards: Set<number>): void {
  const was = g.holyLive;
  g.holyLive = wards;
  if (!s) return;
  for (const r of g.rOf(s)) {
    const w = wardOf(g, r);
    if (was.has(w) && !wards.has(w)) fold(g, r);
  }
}

function fold(g: Game, r: Resident): void {
  r.task = null;
  r.path = [];
  r.pathFor = '';
  r.moving = false;
  r.sayText = null;
  const home = shelter(g, r);
  if (home) Residents.enter(g, r, home);
}

// ---- 住民を置く ----

/** 町家に住む一家の頭の役目：区画の種類と、もう決まった頭の数から。 */
function headRole(kind: WardKind, n: Map<HolyRole, number>, gates: number): HolyRole {
  const lt = (r: HolyRole, k: number) => (n.get(r) ?? 0) < k;
  if (kind === 'gate' && lt('guard', gates * 3)) return 'guard';
  if (kind === 'market') {
    if (lt('merchant', 4)) return 'merchant';
    if (lt('baker', 2)) return 'baker';
  }
  if (kind === 'craft' || kind === 'market') {
    if (lt('carpenter', 3)) return 'carpenter';
    if (lt('smith', 2)) return 'smith';
    if (lt('weaver', 3)) return 'weaver';
  }
  if (lt('guard', gates * 2)) return 'guard';
  return 'townsfolk';
}

/** 聖都の住民を置く（settlement.ts の holyStart から。建物を置いた後）。人数は灯る町家の数で決まる。 */
export function populate(g: Game, s: Settlement): void {
  const rng = new Rng(g.world.seed ^ 0x6a09e667);
  const wd = wardsOf(g);
  const bs = g.bOf(s);
  const one = (t: string) => bs.find((b) => b.type === t);
  const cathedral = one('cathedral'), oratory = one('oratory') ?? cathedral, belltower = one('belltower') ?? cathedral, ossuary = one('ossuary') ?? cathedral;
  const note = `聖都${s.name.replace(/^聖都/, '')}で、大崩れの後も祈りを絶やさずに生きてきた。`;
  const make = (role: HolyRole, age: number, sex: 'm' | 'f', home: Building | undefined): Resident => {
    const r = g.makeResident(s.id, sex, age, ROLE_JOB[role], 'founder', home?.doorX ?? s.x, (home?.doorY ?? s.y) + 4, undefined, rng);
    setRole(r, age < 15 ? 'townsfolk' : role);
    r.homeId = home?.id ?? null;
    g.note(r, note);
    return r;
  };
  // 聖域：大司教・司祭・修道士は大聖堂と小礼拝堂に、鐘つきは鐘楼に、墓守は納骨堂に、聖騎士団は大聖堂に住む。
  make('archbishop', rng.int(34, 38), 'm', cathedral);
  for (let i = 0; i < 2; i++) make('priest', rng.int(26, 36), rng.chance(0.5) ? 'm' : 'f', cathedral);
  for (let i = 0; i < 6; i++) make('monk', rng.int(18, 36), 'm', oratory);
  make('bellringer', rng.int(20, 34), rng.chance(0.5) ? 'm' : 'f', belltower);
  make('gravekeeper', rng.int(24, 36), rng.chance(0.5) ? 'm' : 'f', ossuary);
  for (let i = 0; i < 6; i++) make('templar', rng.int(20, 34), rng.chance(0.7) ? 'm' : 'f', cathedral);
  // 町家：灯る家ごとに一家（頭、連れ合い、子）。区画の真ん中から順に（同じ世界なら同じ割り振り）。
  const homes = bs.filter((b) => b.type === 'townhouse' && !b.unlit).sort((a, b) => a.id - b.id);
  const n = new Map<HolyRole, number>();
  const gates = g.world.holy.plan.gates.length;
  const full = () => g.rOf(s).length >= 96;
  for (const h of homes) {
    if (full()) break;
    const k = wardAt(wd, h.x, h.y);
    const role = headRole(k >= 0 ? wd.list[k].kind : 'craft', n, gates);
    n.set(role, (n.get(role) ?? 0) + 1);
    const sex = role === 'guard' || role === 'smith' ? 'm' : rng.chance(0.5) ? 'm' : 'f';
    const head = make(role, rng.int(20, 37), sex, h);
    if (full() || !rng.chance(0.7)) continue;
    const mate = make('townsfolk', Math.max(18, Math.min(37, head.age + rng.int(-6, 6))), sex === 'm' ? 'f' : 'm', h);
    head.spouseId = mate.id;
    mate.spouseId = head.id;
    g.note(head, `${mate.name}と夫婦である。`);
    g.note(mate, `${head.name}と夫婦である。`);
    for (let c = rng.int(0, 2); c > 0 && !full(); c--) {
      // 子は、若い方の親が十六を過ぎてから生まれた歳にする。
      const kid = make('townsfolk', rng.int(1, Math.max(1, Math.min(13, Math.min(head.age, mate.age) - 16))), rng.chance(0.5) ? 'm' : 'f', h);
      const [m, f] = head.sex === 'm' ? [head, mate] : [mate, head];
      kid.parents = [m.id, f.id];
      Kin.inherit(m, f, kid);
      m.children.push(kid.id);
      f.children.push(kid.id);
    }
  }
  g.residentsChanged();
  // 灯りは人の住む家だけ（人数の上限で住む人の来なかった家は空き家）。
  const lived = new Set(g.rOf(s).map((r) => r.homeId));
  for (const h of homes) if (!lived.has(h.id)) h.unlit = true;
  // 始まりは家の中（主人公が近づいた区画から、朝に出てくる）。
  for (const r of g.rOf(s)) { const b = g.building(r.homeId); if (b) Residents.enter(g, r, b); }
}

// ---- 一日 ----

/** 夜を過ごす建物：家。家のない流れ者は、門前の大門の下。 */
function shelter(g: Game, r: Resident): Building | undefined {
  const home = g.building(r.homeId);
  if (home) return home;
  const s = g.settlement(r.sid);
  return s && mainGate(g, s);
}

/** 本門（いちばん近い昔の町へ向く門）。門前の流れ者はここで暮らす（区画の LOD の wardOf と同じ門）。 */
function mainGate(g: Game, s: Settlement): Building | undefined {
  const m = g.world.holy.plan.gates[0];
  let best: Building | undefined;
  for (const b of g.bOf(s)) if (b.type === 'citygate' && (!best || dist(b.x, b.y, m.x, m.y) < dist(best.x, best.y, m.x, m.y))) best = b;
  return best;
}

function first(g: Game, s: Settlement, type: string): Building | undefined {
  return g.bOf(s).find((b) => b.type === type);
}

/** 今が鐘の後の祈りの間か（昼の割合 f）。 */
export function inOffice(f: number): boolean {
  return BELLS.some((b) => f >= b && f < b + OFFICE);
}

/** 住民の一つ前の割合から今の割合までに鐘が鳴ったか。 */
function bellBetween(f0: number, f1: number): boolean {
  return BELLS.some((b) => f0 < b && f1 >= b);
}

/** 鐘を鳴らす（聖都を一人ずつ動かしていて、主人公に聞こえる時だけ音を出す）。Game.update の後半から毎フレーム。 */
export function update(g: Game, dt: number): void {
  const s = holyOf(g);
  if (!s || !g.detailed.has(s.id) || g.night) return;
  const dl = dayLen(g.cal, g.clock.day);
  const f1 = g.clock.t / dl, f0 = (g.clock.t - dt) / dl;
  if (bellBetween(f0, f1)) {
    const bt = first(g, s, 'belltower') ?? first(g, s, 'cathedral');
    if (bt) g.play('bell_toll', bt.x, bt.y);
  }
}

/** 一人ずつ動かしている聖都の住民の一コマ（residents.ts の update から。needs の後）。 */
export function step(g: Game, r: Resident, dt: number): void {
  const s = g.settlement(r.sid)!;
  // 腹が減れば倉から食べる（市で買う）。聖都はいまは飢えない：倉が尽きても腹は減り切らない。
  if (r.satiety < 45 && s.stock.food >= 1) { s.stock.food -= 1; r.satiety = Math.min(100, r.satiety + 55); r.lastAte = g.clock.day; }
  if (r.satiety < 40) r.satiety = 40;
  const dl = dayLen(g.cal, g.clock.day);
  const f = g.clock.t / dl;
  const evening = !g.night && g.clock.t > dl - 35;
  // そばに敵がいれば、家（なければ本門の下）に逃げ込む。聖都の者は戦わない（町の守りは衛兵、神の都は騎士団。いまは襲われないので逃げるだけ）。
  if (r.inside == null && Residents.foeNear(g, r.x, r.y, 90)) {
    const home = shelter(g, r);
    if (home) { r.task = null; if (Residents.walkToDoor(g, r, home, dt, 6)) Residents.enter(g, r, home); return; }
  }
  if (r.inside != null && r.task == null && Residents.foeNear(g, r.x, r.y, 120)) return;
  if (g.night || evening) { night(g, r, s, dt); return; }
  if (r.inside != null) {
    const b = g.building(r.inside);
    if (b && !mayLeave(g, r, s, b, f, dl)) return;
    Residents.leave(g, r);
  }
  if (!r.task) pick(g, r, s, f);
  if (r.task) run(g, r, dt);
}

/** 鐘の少し前か（修道士が小礼拝堂に集まる間）。 */
function beforeBell(f: number): boolean {
  return BELLS.some((b) => f >= b - 0.04 && f < b);
}

/** 修道士の、列の中の順番。 */
function monkOrder(g: Game, s: Settlement, r: Resident): number {
  return g.rOf(s).filter((o) => o.role === 'monk').sort((a, b) => a.id - b.id).indexOf(r);
}

/**
 * 中にいる建物から出てよいか。朝は人ごとに少しずらして出る。祈りの間の修道士・司祭は大聖堂に、大司教は祝福の時のほかは大聖堂にいる。
 * 鐘が鳴ると、小礼拝堂に集まった修道士は順に間を空けて出る（同じ戸口から同じ道を行くので、参道に列ができる）。
 */
function mayLeave(g: Game, r: Resident, s: Settlement, b: Building, f: number, dl: number): boolean {
  if (r.role === 'archbishop') return f >= BLESS[0] && f < BLESS[1];
  if ((r.role === 'monk' || r.role === 'priest') && inOffice(f)) {
    if (b.type === 'cathedral') return false;
    if (r.role === 'monk' && b.type === 'oratory') {
      const bell = BELLS.find((x) => f >= x && f < x + OFFICE)!;
      return g.clock.t >= bell * dl + monkOrder(g, s, r) * 2.2;
    }
  }
  if (r.role === 'monk' && b.type === 'oratory' && beforeBell(f)) return false;
  return g.clock.t >= 6 + (r.id % 7) * 2;
}

/** 夕暮れと夜：家に入る。夜番の衛兵は門に、夜番の騎士は大聖堂の戸口に立つ。 */
function night(g: Game, r: Resident, s: Settlement, dt: number): void {
  const nightShift = (r.id + g.clock.day) % 2 === 0;
  if (r.role === 'guard' && nightShift) {
    const p = guardPost(g, s, r);
    if (p) { stand(g, r, p, dt); return; }
  }
  if (r.role === 'templar' && nightShift) {
    const c = first(g, s, 'cathedral');
    if (c) { stand(g, r, around(g, Residents.doorSpot(g, c), r.id, 18), dt); return; }
  }
  if (r.inside != null) return;
  const home = shelter(g, r);
  if (!home) return;
  if (Residents.walkToDoor(g, r, home, dt, 6)) Residents.enter(g, r, home);
}

/** 決まった所に立ち続ける（持ち場）。 */
function stand(g: Game, r: Resident, p: { x: number; y: number }, dt: number): void {
  if (r.inside != null) Residents.leave(g, r);
  if (Residents.walkTo(g, r, p.x, p.y, dt, 6)) { r.moving = false; r.state = 'idle'; }
}

/** 点のまわりの、人ごとに決まった少しずれた立ち所（同じ所に重ならない）。 */
function around(g: Game, p: { x: number; y: number }, seed: number, r: number): { x: number; y: number } {
  const a = (seed * 2.399) % (Math.PI * 2), d = r * (0.5 + ((seed * 0.618) % 1) * 0.5);
  return Residents.standPoint(g, p.x + Math.cos(a) * d, p.y + Math.sin(a) * d * 0.7);
}

/** 衛兵の持ち場：門の内側。衛兵の番号で門を割り振る。 */
function guardPost(g: Game, s: Settlement, r: Resident): { x: number; y: number } | null {
  const gates = g.bOf(s).filter((b) => b.type === 'citygate').sort((a, b) => a.id - b.id);
  if (!gates.length) return null;
  const guards = g.rOf(s).filter((o) => o.role === 'guard').sort((a, b) => a.id - b.id);
  const i = guards.indexOf(r);
  // 門ごとに、一人目と二人目は両脇、三人目からは一列奥に立つ（同じ所に重ならない）。
  const row = Math.floor(Math.max(0, i) / gates.length);
  const gt = gates[Math.max(0, i) % gates.length], side = row % 2 ? 1 : -1, back = 46 + Math.floor(row / 2) * 22;
  const h = g.world.holy, a = Math.atan2(gt.y - h.y, gt.x - h.x);
  const tx = -Math.sin(a), ty = Math.cos(a);
  return Residents.standPoint(g, gt.x - Math.cos(a) * back + tx * side * 26, gt.y - Math.sin(a) * back + ty * side * 26);
}

function setTask(g: Game, r: Resident, kind: Task['kind'], p: { x: number; y: number }, targetId = -1, len = 10): void {
  const t = Residents.setTask(g, r, kind, p.x, p.y, targetId);
  t.n = len;
}

/** 昼の仕事を選ぶ。 */
function pick(g: Game, r: Resident, s: Settlement, f: number): void {
  const bs = g.bOf(s);
  const plan = g.world.holy.plan;
  const home = g.building(r.homeId);
  const kid = r.age < 15;
  const rnd = (n: number) => g.rng.int(0, n - 1);
  const pickOf = (type: string) => { const l = bs.filter((b) => b.type === type); return l.length ? l[rnd(l.length)] : undefined; };
  const cathedral = first(g, s, 'cathedral');
  // 鐘の後は、修道士と司祭は大聖堂へ（修道士は小礼拝堂から、番号の順に間を空けて出るので、参道に列ができる）。
  const oratory = first(g, s, 'oratory');
  if (r.role === 'monk' && beforeBell(f) && oratory) {
    setTask(g, r, 'home', Residents.doorSpot(g, oratory), oratory.id, 0);
    return;
  }
  if ((r.role === 'monk' || r.role === 'priest') && inOffice(f) && cathedral) {
    setTask(g, r, 'home', Residents.doorSpot(g, cathedral), cathedral.id, 0);
    return;
  }
  switch (kid ? 'child' : r.role) {
    case 'archbishop': {
      // 昼の祝福：大聖堂から参道を下り、大階段の下で町を祝福して戻る。
      if (f >= BLESS[0] && f < BLESS[1]) {
        const stair = bs.find((b) => b.type === 'grandstair' && b.variant === 0);
        const p = stair ? Residents.doorSpot(g, stair) : plan.plaza;
        setTask(g, r, 'pray', around(g, p, 1, 10), -1, 20);
        return;
      }
      if (cathedral) { setTask(g, r, 'home', Residents.doorSpot(g, cathedral), cathedral.id, 0); return; }
      break;
    }
    case 'templar': {
      // 大司教が出ている間は、二人がそばに付く。ほかは参道と聖域を見回る。
      const ab = g.rOf(s).find((o) => o.role === 'archbishop');
      const escorts = g.rOf(s).filter((o) => o.role === 'templar').sort((a, b) => a.id - b.id).slice(0, 2);
      if (ab && ab.inside == null && escorts.includes(r)) { setTask(g, r, 'guard', ab, ab.id, 3); return; }
      const spots = [...plan.avenue.map((a) => ({ x: (a.ax + a.bx) / 2, y: (a.ay + a.by) / 2 })), plan.plaza];
      setTask(g, r, 'wander', around(g, spots[rnd(spots.length)], r.id, 20), -1, g.rng.range(6, 14));
      return;
    }
    case 'monk': {
      // 墓所の聖者の棺の前で祈る。昼の祈りの後は一人が門前へ施しに下りる。
      const alms = f > BELLS[1] + OFFICE && f < 0.7 && g.rOf(s).filter((o) => o.role === 'monk').sort((a, b) => a.id - b.id)[0] === r;
      const gate = mainGate(g, s);
      if (alms && gate && g.rOf(s).some((o) => o.role === 'newcomer')) { setTask(g, r, 'wander', around(g, inward(g, gate, 70), 3, 14), -1, 25); return; }
      const tomb = pickOf('tomb') ?? cathedral;
      if (tomb) { setTask(g, r, 'pray', around(g, Residents.doorSpot(g, tomb), r.id, 12), tomb.id, g.rng.range(10, 18)); return; }
      break;
    }
    case 'priest': {
      const t = pickOf(g.rng.chance(0.5) ? 'wayshrine' : 'saint') ?? cathedral;
      if (t) { setTask(g, r, 'pray', around(g, Residents.doorSpot(g, t), r.id, 10), t.id, g.rng.range(10, 16)); return; }
      break;
    }
    case 'bellringer': {
      const bt = first(g, s, 'belltower');
      if (bt) { setTask(g, r, 'wander', around(g, Residents.doorSpot(g, bt), r.id, 16), -1, g.rng.range(8, 14)); return; }
      break;
    }
    case 'gravekeeper': {
      const t = pickOf('tomb') ?? first(g, s, 'ossuary');
      if (t) { setTask(g, r, 'forge', around(g, Residents.doorSpot(g, t), r.id, 10), t.id, g.rng.range(10, 16)); return; }
      break;
    }
    case 'guard': {
      const p = guardPost(g, s, r);
      if (p) { setTask(g, r, 'wander', p, -1, 30); return; }
      break;
    }
    case 'merchant':
    case 'baker': {
      // 市は朝から夕方まで。売り場は露店と市の館の前。
      if (f > 0.12 && f < 0.78) {
        const at = (r.role === 'baker' ? first(g, s, 'markethall') : pickOf('stall') ?? first(g, s, 'markethall'));
        if (at) { setTask(g, r, 'wander', around(g, Residents.doorSpot(g, at), r.id, 22), -1, 30); return; }
      }
      if (home) { setTask(g, r, 'forge', around(g, Residents.doorSpot(g, home), r.id, 6), home.id, 20); return; }
      break;
    }
    case 'carpenter': {
      const b = mendTarget(g, s);
      if (b) { setTask(g, r, 'build', around(g, Residents.doorSpot(g, b), r.id, 10), b.id, 20); return; }
      if (home) { setTask(g, r, 'forge', around(g, Residents.doorSpot(g, home), r.id, 6), home.id, 20); return; }
      break;
    }
    case 'smith':
    case 'weaver':
      if (home && f < 0.75) { setTask(g, r, 'forge', around(g, Residents.doorSpot(g, home), r.id, 6), home.id, 25); return; }
      break;
    case 'newcomer': {
      // 門前で施しを待つ（門の少し内の祠や門の脇）。
      const gate = mainGate(g, s);
      if (gate) { setTask(g, r, 'wander', around(g, inward(g, gate, 80), r.id, 30), -1, g.rng.range(10, 20)); return; }
      break;
    }
    case 'townsfolk': {
      // 町の人の用事：市へ買いに行く・辻の祠で祈る・家の前で立ち話・大聖堂前の広場へ。
      const k = g.rng.int(0, 9);
      const mk = plan.squares[plan.squares.length - 1];
      if (k < 3 && f > 0.15 && f < 0.75) { setTask(g, r, 'wander', around(g, mk, r.id + g.clock.day, mk.r * 0.8), -1, g.rng.range(8, 16)); return; }
      if (k < 5) { const t = pickOf('wayshrine'); if (t) { setTask(g, r, 'pray', around(g, Residents.doorSpot(g, t), r.id, 10), t.id, g.rng.range(6, 10)); return; } }
      if (k < 6) { setTask(g, r, 'wander', around(g, plan.plaza, r.id + g.clock.day, plan.plaza.r * 0.7), -1, g.rng.range(8, 14)); return; }
      break;
    }
  }
  // 子ども・手の空いた者は、家のまわりをぶらつく。
  const base = home ? Residents.doorSpot(g, home) : { x: r.x, y: r.y };
  setTask(g, r, 'wander', around(g, base, r.id + g.rng.int(0, 99), kid ? 70 : 40), -1, g.rng.range(3, 8));
}

/** 門の、都の内へ d だけ入った所。 */
function inward(g: Game, gate: Building, d: number): { x: number; y: number } {
  const h = g.world.holy, a = Math.atan2(gate.y - h.y, gate.x - h.x);
  return Residents.standPoint(g, gate.x - Math.cos(a) * d, gate.y - Math.sin(a) * d);
}

/** 建て直す町家：建て直している家、なければ破れ目に近い焼けた家から（襲撃の傷の口から塞ぐ）。 */
export function mendTarget(g: Game, s: Settlement): Building | undefined {
  const cur = s.mend && g.building(s.mend.id);
  if (cur && cur.variant >= SHAPES) return cur;
  const br = g.world.holy.plan.breach;
  const burnt = g.bOf(s).filter((b) => b.type === 'townhouse' && b.variant >= SHAPES).sort((a, b) => dist(a.x, a.y, br.x, br.y) - dist(b.x, b.y, br.x, br.y) || a.id - b.id);
  const b = burnt[0];
  s.mend = b ? { id: b.id, work: 0 } : undefined;
  return b;
}

/** 建て直しの手間を積む。一段分たまれば、焼けの段が一つ下がる（焼け殻 → 傷んだ家 → 空き家）。 */
export function addMend(g: Game, s: Settlement, work: number): void {
  const b = mendTarget(g, s);
  if (!b || !s.mend) return;
  s.mend.work += work;
  if (s.mend.work < MEND_WORK) return;
  b.variant -= SHAPES;
  s.mend.work = 0;
  if (b.variant < SHAPES) {
    b.unlit = true; // 建て直した空き家（住む者が来れば灯る）
    s.mend = undefined;
    if (g.detailed.has(s.id)) g.report(s, `${s.name}で、焼けていた町家が一軒、建て直された。`, 'good');
  }
}

/** 仕事を進める。 */
function run(g: Game, r: Resident, dt: number): void {
  const t = r.task!;
  const len = t.n ?? 10;
  switch (t.kind) {
    case 'home': {
      const b = g.building(t.targetId);
      if (!b) { r.task = null; return; }
      if (Residents.walkToDoor(g, r, b, dt, 6)) { Residents.enter(g, r, b); r.task = null; }
      return;
    }
    case 'guard': {
      // 付き従う：相手の少し後ろを歩く。
      const o = g.resident(t.targetId);
      if (!o || !o.alive || o.inside != null) { r.task = null; return; }
      const back = o.heading + Math.PI + (r.id % 2 ? 0.6 : -0.6);
      const p = Residents.standPoint(g, o.x + Math.cos(back) * 22, o.y + Math.sin(back) * 22);
      if (Residents.walkTo(g, r, p.x, p.y, dt, 8)) { r.moving = false; r.state = 'idle'; r.heading = o.heading; t.t += dt; if (t.t > len) r.task = null; }
      return;
    }
    default: {
      if (!Residents.walkTo(g, r, t.x, t.y, dt, 6)) return;
      r.moving = false;
      if (t.kind === 'pray') { r.state = 'work'; r.heading = -Math.PI / 2; }
      else if (t.kind === 'forge' || t.kind === 'build') {
        r.state = 'work';
        const b = g.building(t.targetId);
        if (b) r.heading = Math.atan2(b.y - r.y, b.x - r.x);
        if (t.kind === 'build') addMend(g, g.settlement(r.sid)!, dt);
      } else r.state = 'idle';
      t.t += dt;
      if (t.t > len) r.task = null;
    }
  }
}

// ---- 夜明け・人の出入り・弔い ----

/**
 * 夜明け（Game.onDawn から）：夫婦と子が生まれ、欠けた役目を埋める。数字で進める区画の大工の手間を積む。門前で日を過ごした流れ者は、空いた町家を得て町の人になる。
 */
export function onDawn(g: Game): void {
  const s = holyOf(g);
  if (!s) return;
  Residents.marriages(g, s);
  houseCouples(g, s);
  births(g, s);
  refill(g, s);
  marketDawn(g, s);
  // 一人ずつ動いていない大工の、昼の分の手間。
  const idle = g.rOf(s).filter((r) => r.role === 'carpenter' && !(g.detailed.has(s.id) && live(g, r))).length;
  if (idle) addMend(g, s, idle * dayLen(g.cal, g.clock.day) * 0.4);
  for (const r of g.rOf(s)) {
    if (r.role !== 'newcomer' || r.newDay == null || g.clock.day - r.newDay < NEWCOMER_DAYS) continue;
    const taken = new Set(g.rOf(s).map((o) => o.homeId));
    const free = g.bOf(s).find((b) => b.type === 'townhouse' && b.variant < SHAPES && !taken.has(b.id));
    if (!free) continue;
    settle(g, s, r, free);
  }
}

/**
 * 夫婦は一つの町家に住む：別々の町家に住む夫婦は、人の少ない方の家の者がもう一方の家へ移る（連れ子も一緒に）。
 * 村は assignHomes が一家をまとめるが、聖都は家を holy.ts で決めるのでここでまとめる。誰も住まなくなった町家は灯りが消える。
 */
function houseCouples(g: Game, s: Settlement): void {
  const count = (id: number) => g.rOf(s).filter((o) => o.homeId === id).length;
  for (const a of g.rOf(s)) {
    const b = g.resident(a.spouseId);
    if (!b || !b.alive || b.sid !== s.id || a.id > b.id) continue;
    const ha = g.building(a.homeId), hb = g.building(b.homeId);
    if (!ha || !hb || ha === hb || ha.type !== 'townhouse' || hb.type !== 'townhouse') continue;
    const [mover, to] = count(ha.id) <= count(hb.id) ? [a, hb] : [b, ha];
    const from = g.building(mover.homeId)!;
    for (const o of [mover, ...mover.children.map((id) => g.resident(id))]) {
      if (!o || !o.alive || o.sid !== s.id || o.homeId !== from.id || (o.age >= 15 && o !== mover)) continue;
      if (o.inside != null) Residents.leave(g, o);
      o.homeId = to.id;
      if (!live(g, o)) fold(g, o);
    }
    if (!g.rOf(s).some((o) => o.homeId === from.id)) from.unlit = true;
  }
}

/** 同じ家に住む十五に満たない子がいるか（誓いの役目に就くと、子を残して聖域に入ることになる）。 */
function youngAtHome(g: Game, r: Resident): boolean {
  return r.children.some((id) => { const c = g.resident(id); return !!c && c.alive && c.age < 15 && c.homeId === r.homeId; });
}

/** 役目ごとの人数（住民を置いた時の数。衛兵は門の数で決まる）。 */
function roleWant(g: Game): [HolyRole, number][] {
  return [['archbishop', 1], ['priest', 2], ['monk', 6], ['bellringer', 1], ['gravekeeper', 1], ['templar', 6], ['guard', g.world.holy.plan.gates.length * 2], ['merchant', 4], ['baker', 2], ['carpenter', 3]];
}

/**
 * 夜明け：欠けた役目を埋める。大司教は司祭から、司祭は修道士から上がり、ほかは若い町の人から就く（埋めないと、何十年かで修道士も大工もいない都になる）。
 * 聖域の役目に就いた人は、家を出て聖域に住む（修道士は小礼拝堂、騎士と司祭は大聖堂、鐘つきは鐘楼、墓守は納骨堂）。
 */
function refill(g: Game, s: Settlement): void {
  const bs = g.bOf(s);
  const one = (t: string) => bs.find((b) => b.type === t);
  const cathedral = one('cathedral');
  const HOME: Partial<Record<HolyRole, Building | undefined>> = {
    archbishop: cathedral, priest: cathedral, templar: cathedral, monk: one('oratory') ?? cathedral, bellringer: one('belltower') ?? cathedral, gravekeeper: one('ossuary') ?? cathedral,
  };
  const FROM: Partial<Record<HolyRole, HolyRole>> = { archbishop: 'priest', priest: 'monk' };
  // 二度回す（大司教へ司祭が上がって欠けた司祭を、同じ夜明けに修道士から埋める）。
  for (let pass = 0; pass < 2; pass++) for (const [role, want] of roleWant(g)) {
    for (let n = g.rOf(s).filter((r) => r.role === role).length; n < want; n++) {
      // 誓いの役目には、連れ合いのいない者だけが就く（家族を残して聖域に入らない）。
      const pool = g.rOf(s).filter((r) => r.role === (FROM[role] ?? 'townsfolk') && r.age >= 16 && !Residents.isOld(r) && !(VOWED.has(role) && (g.resident(r.spouseId)?.alive || youngAtHome(g, r))));
      // 上の役目へは年長の者から、町の人からは若い者から。
      const r = pool.sort((a, b) => (FROM[role] ? b.age - a.age : a.age - b.age) || a.id - b.id)[0];
      if (!r) break;
      setRole(r, role);
      const home = HOME[role];
      if (home) {
        const was = g.building(r.homeId);
        r.homeId = home.id;
        if (was && was.type === 'townhouse' && !g.residents.some((o) => o.alive && o.homeId === was.id)) was.unlit = true;
      }
      if (r.inside != null) Residents.leave(g, r);
      if (!live(g, r)) fold(g, r);
      g.note(r, `${s.name}の${ROLE_NAMES[role]}になった。`);
    }
  }
}

/** 門前の流れ者が町家に移り、町の人になる。 */
function settle(g: Game, s: Settlement, r: Resident, b: Building): void {
  if (r.inside != null) Residents.leave(g, r);
  r.homeId = b.id;
  b.unlit = false;
  setRole(r, 'townsfolk');
  r.newDay = undefined;
  // 連れ合いと子も同じ家へ。
  for (const id of [r.spouseId, ...r.children]) {
    const o = g.resident(id);
    if (!o || !o.alive || o.sid !== s.id || o.role !== 'newcomer') continue;
    if (o.inside != null) Residents.leave(g, o);
    o.homeId = b.id;
    setRole(o, 'townsfolk');
    o.newDay = undefined;
    if (!live(g, o)) fold(g, o);
  }
  g.note(r, `${s.name}の町家に住まいを得て、町の人になった。`);
  if (g.detailed.has(s.id)) g.report(s, `門前に身を寄せていた${r.name}が、${s.name}の町家に住まいを得た。`, 'good');
  // 止めている区画なら家に入れる（大門の下から出したまま、外に立たせない）。
  if (!live(g, r)) fold(g, r);
}

/** 聖都に着いた流れ者・移り住む人（travel.ts から。sid を聖都にした後）。まず門前に身を寄せる。 */
export function admit(g: Game, r: Resident): void {
  setRole(r, 'newcomer');
  r.newDay = g.clock.day;
  r.homeId = null;
  // 本門の内に身を寄せる。止めた区画なら門の下へ入れ（下）、動いている区画なら自分で本門まで歩く（目の前で跳ばない）。
  const s = g.settlement(r.sid), gate = s && mainGate(g, s);
  if (gate && !live(g, r)) { const p = inward(g, gate, 80); r.x = p.x; r.y = p.y; }
  g.note(r, `${g.settlement(r.sid)?.name ?? '聖都'}の門前に身を寄せ、施しを受けた。`);
  // 止めている区画なら、門の下に入れる（着いた所で立ったまま止めない）。
  if (!live(g, r)) fold(g, r);
}

/**
 * 聖都の住民が死んだ（residents.ts の die から）：亡骸を残さず、聖域の墓所に葬る（聖都は墓守と修道士が欠かさず弔う）。
 * 一人ずつ動かしている区画なら、墓守と修道士が家の前に来て祈る（葬列）。住む者のいなくなった町家は灯りが消える。
 */
export function entomb(g: Game, r: Resident): boolean {
  if (!isHoly(g, r)) return false;
  const s = g.settlement(r.sid)!;
  r.rest = 'buried';
  r.restDay = g.clock.day;
  r.restSid = s.id;
  const home = g.building(r.homeId);
  if (g.detailed.has(s.id) && live(g, r) && home && home.type === 'townhouse') {
    const at = Residents.doorSpot(g, home);
    // 一人ずつ動いている墓守と修道士だけが来る（止めた区画の者に仕事を残すと、何日も後に祈りに出てしまう）。夜は来ない。
    const mourners = g.night ? [] : g.rOf(s).filter((o) => o !== r && o.inside == null && (o.role === 'gravekeeper' || o.role === 'monk') && live(g, o)).slice(0, 3);
    for (const o of mourners) setTask(g, o, 'pray', around(g, at, o.id, 18), home.id, 15);
  }
  if (home && home.type === 'townhouse' && !g.residents.some((o) => o !== r && o.alive && o.homeId === home.id)) home.unlit = true;
  g.report(s, `${r.name}は、${s.name}の聖域の墓所に葬られた。`, 'info');
  return true;
}

/** 聖都の子の誕生（夜明け。町家の一家が多すぎない時）。 */
export function births(g: Game, s: Settlement): void {
  for (const f of g.rOf(s)) {
    if (f.sex !== 'f' || f.age < 17 || f.age > 36 || Residents.isOld(f) || f.role === 'newcomer') continue;
    const m = g.resident(f.spouseId);
    const home = g.building(f.homeId);
    if (!m || !m.alive || !home || home.type !== 'townhouse') continue;
    if (g.rOf(s).filter((o) => o.homeId === home.id).length >= 5) continue;
    if (f.children.some((c) => { const ch = g.resident(c); return ch && ch.age < 2; })) continue;
    if (!g.rng.chance(0.04)) continue;
    const baby = g.makeResident(s.id, g.rng.chance(0.5) ? 'm' : 'f', 0, 'none', 'born', home.doorX, home.doorY);
    setRole(baby, 'townsfolk');
    baby.parents = [m.id, f.id];
    Kin.inherit(m, f, baby);
    baby.homeId = home.id;
    f.children.push(baby.id);
    m.children.push(baby.id);
    g.note(baby, `${s.name}で、${m.name}と${f.name}の子として生まれた。`);
    g.note(f, `子の${baby.name}が生まれた。`);
    g.note(m, `子の${baby.name}が生まれた。`);
    g.stats.births++;
    g.residentsChanged();
    if (!live(g, baby)) Residents.enter(g, baby, home);
    return;
  }
}

/** 門前で家を待つ流れ者が、もういっぱいか（限りがないと、家が空くより速く人が来て門前に溜まり続ける）。 */
export function gateFull(g: Game, s: Settlement): boolean {
  return g.rOf(s).filter((o) => o.role === 'newcomer').length >= NEWCOMER_CAP;
}

/** 空いた町家（焼けていない、誰も住んでいない）があるか。移り住む人を迎える余地。 */
export function hasRoom(g: Game, s: Settlement): boolean {
  const taken = new Set(g.rOf(s).map((o) => o.homeId));
  const free = g.bOf(s).filter((b) => b.type === 'townhouse' && b.variant < SHAPES && !taken.has(b.id)).length;
  // 門前で家を待つ人と、聖都へ向かっている移り住む人の分は、もう埋まっているものとする。
  let waiting = 0;
  for (const o of g.residents) if (o.alive && ((o.sid === s.id && o.role === 'newcomer') || (o.trip?.kind === 'migrant' && o.trip.to === s.id))) waiting++;
  return free > waiting;
}

// ---- 寄りかかる村から市へ ----

/** 一度に担いで運ぶ食べ物。 */
const MARKET_LOAD = 4;

/** 聖都に寄りかかって暮らす村か（聖都のまわりの人の土地にある）。 */
export function leans(g: Game, s: Settlement): Settlement | undefined {
  if (s.holy || s.fallen) return undefined;
  const h = holyOf(g);
  return h && dist(h.x, h.y, s.x, s.y) < HOLY_WALL + HOLY_LAND ? h : undefined;
}

/** 村に、市へ出す余りがあるか（運んだ後も、村の皆が数日食べられるだけ残す）。 */
function surplus(g: Game, s: Settlement): boolean {
  return s.marketDay !== g.clock.day && s.stock.food >= g.rOf(s).length * 3 + MARKET_LOAD;
}

/** 市の売り場（市の館の戸口。なければ市の広場）。 */
function marketSpot(g: Game, h: Settlement): { x: number; y: number } {
  const b = first(g, h, 'markethall');
  if (b) return Residents.doorSpot(g, b);
  const mk = g.world.holy.plan.squares[g.world.holy.plan.squares.length - 1];
  return Residents.standPoint(g, mk.x, mk.y);
}

/** 寄りかかる村の農夫が、朝のうちに余った実りを担いで聖都の市へ向かう（一日に一人）。residents.ts の農夫の仕事選びから。 */
export function marketTask(g: Game, r: Resident, s: Settlement): boolean {
  const h = leans(g, s);
  if (!h) return false;
  // 担いだまま仕事が途切れた（夕暮れ・食事）：その日のうちなら市へ向かい直す。
  if (r.carrying?.res === 'food' && s.marketDay === g.clock.day && s.marketRid === r.id) {
    s.marketRid = -1; // 向かい直すのは一度だけ（道を諦め続けて、一日じゅう行き来しない）
    const p = marketSpot(g, h);
    Residents.setTask(g, r, 'market', p.x, p.y);
    return true;
  }
  if (r.carrying || g.clock.t > dayLen(g.cal, g.clock.day) * 0.5 || !surplus(g, s)) return false;
  s.marketDay = g.clock.day;
  s.marketRid = r.id;
  s.stock.food -= MARKET_LOAD;
  r.carrying = { res: 'food', amt: MARKET_LOAD };
  const p = marketSpot(g, h);
  Residents.setTask(g, r, 'market', p.x, p.y);
  g.note(r, `${h.name}の市へ、畑の実りを担いで運んだ。`);
  return true;
}

/** 市に着いて荷を下ろす：聖都の倉に入る。 */
export function unload(g: Game, r: Resident): void {
  const h = holyOf(g);
  if (h && r.carrying) h.stock[r.carrying.res] += r.carrying.amt;
  r.carrying = null;
  r.task = null;
}

/** 夜明け：一人ずつ動いていない寄りかかる村は、その日の運び込みを数字で済ませる。 */
function marketDawn(g: Game, h: Settlement): void {
  // 一人ずつ動いていない住民の、一日分の食べ物（倉にある分だけ）。
  const away = g.rOf(h).filter((r) => !(g.detailed.has(h.id) && live(g, r))).length;
  h.stock.food = Math.max(0, h.stock.food - away);
  for (const s of g.settlements) {
    if (!leans(g, s) || g.detailed.has(s.id) || !surplus(g, s)) continue;
    s.marketDay = g.clock.day;
    s.stock.food -= MARKET_LOAD;
    h.stock.food += MARKET_LOAD;
  }
}
