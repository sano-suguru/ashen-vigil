// テストの共通のセットアップ。世界を作る・時を進める・主人公を動かす・状態を用意する。
// 主人公の操作は、瞬間移動と単純な自動操作で代わりに行う（遊びやすさではなく、仕組みが繋がっているかを見る）。
// 画面なしのツール（tools/sim）からも使える。
import { Game, type SaveData } from '../../src/game/game';
import type { BodyInput } from '../../src/game/body';
import type { Resident, Settlement, Site, Undead } from '../../src/game/types';
import * as Ex from '../../src/game/expedition';
import * as Miasma from '../../src/game/miasma';
import * as Residents from '../../src/game/residents';
import * as Downed from '../../src/game/downed';
import * as Places from '../../src/game/settlement';
import * as Oath from '../../src/game/oath';
import * as Village from '../../src/game/village';
import type { NpcKnight } from '../../src/game/types';
import { findPath, cellCenter } from '../../src/world/nav';
import { G_WATER, makeGates as makeGates_, ROAD_IN as ROAD_IN_, ROAD_OUT as ROAD_OUT_, type World } from '../../src/world/world';
import { CELL, RING_RADII } from '../../src/game/constants';
import { bodyBox, isWall, isRemnant } from '../../src/game/buildings';
import { ringR } from '../../src/game/ring';
import { FALL_NIGHT_CAUSE } from '../../src/game/fallen';
import { dayLen, nightLen } from '../../src/game/time';

/** テストで使うシード。 */
export const SEED = 12345;
/** 1 フレームの長さ（秒）。 */
export const STEP = 1 / 20;

export function newGame(seed = SEED): Game {
  return new Game(seed);
}

/** 保存して、JSON を通して読み込み直す。 */
export function reload(g: Game): Game {
  const save = JSON.parse(JSON.stringify(g.save())) as SaveData;
  return new Game(save.seed, save);
}

export interface RunOpts {
  /** 主人公の操作。省略時は何もしない。 */
  input?: () => BodyInput | null;
  /** 真になったら止める。 */
  until?: () => boolean;
  /** 毎フレーム、進める前に行う処理。 */
  each?: () => void;
  /** 主人公の体力を毎フレーム満たす（倒れないように）。既定は true。 */
  keepKnight?: boolean;
  step?: number;
}

/** 時を sec 秒進める。until が真になったら止めて true を返す。 */
export function run(g: Game, sec: number, opts: RunOpts = {}): boolean {
  const step = opts.step ?? STEP;
  const keep = opts.keepKnight ?? true;
  for (let t = 0; t < sec; t += step) {
    if (keep) g.body.hp = g.body.maxHp;
    opts.each?.();
    g.update(step, opts.input?.() ?? null);
    if (opts.until?.()) return true;
  }
  return !!opts.until?.();
}

/**
 * 主人公の手作業（g.body.channel）を終えるまで進める。道具を振る作業は、長さを越えた後の最初の打つ瞬間に仕上がるので、
 * 長さちょうどでは終わらない（一振り分まで延びる）。
 */
export function workOff(g: Game, opts: RunOpts = {}): boolean {
  return run(g, (g.body.channel?.total ?? 0) + 2, { ...opts, until: () => !g.body.channel || !!opts.until?.() });
}

/** 主人公を (x, y) へ瞬間移動し、近くの集落の詳しさを切り替える。 */
export function teleport(g: Game, x: number, y: number): void {
  g.body.x = x;
  g.body.y = y;
  g.update(STEP, null);
  g.detailT = 0;
  g.update(STEP, null);
}

/** 主人公を (x, y) へ置くだけ（時を進めない）。 */
export function place(g: Game, x: number, y: number): void {
  g.body.x = x;
  g.body.y = y;
}

/** 昼の、20 秒を過ぎた所まで進める。 */
export function toDay(g: Game, opts: Omit<RunOpts, 'until'> = {}): void {
  while (g.night) run(g, 5, opts);
  if (g.clock.t < 20) run(g, 20 - g.clock.t, opts);
}

/** その日の夕暮れ（夜の始まり）まで進める。 */
export function toDusk(g: Game, opts: Omit<RunOpts, 'until'> = {}): void {
  const d = g.clock.day;
  run(g, 1200, { ...opts, until: () => (g.night && g.clock.day === d) || g.clock.day > d });
}

/** 次の夜明けまで進める。 */
export function toDawn(g: Game, opts: Omit<RunOpts, 'until'> = {}): void {
  const d = g.clock.day;
  run(g, 1200, { ...opts, until: () => g.clock.day > d });
}

/**
 * 時計を夕暮れ・夜明けの直前まで飛ばし、切り替わりの処理が走るまでだけ進める（間の暮らしは進めない）。
 * 途中の暮らしを見る必要のないテストで、待ち時間を省くために使う。暮らしを進めたい時は toDusk・toDawn を使う。
 */
export function jumpToDusk(g: Game, opts: Omit<RunOpts, 'until'> = {}): void {
  if (g.night) jumpToDawn(g, opts);
  g.clock.t = Math.max(g.clock.t, dayLen(g.cal, g.clock.day) - 0.2);
  run(g, 5, { ...opts, until: () => g.night });
}

export function jumpToDawn(g: Game, opts: Omit<RunOpts, 'until'> = {}): void {
  const d = g.clock.day;
  g.clock.t = Math.max(g.clock.t, dayLen(g.cal, d) + nightLen(g.cal, d) - 0.2);
  run(g, 5, { ...opts, until: () => g.clock.day > d });
}

/** 主人公と村を守る（試しの途中で倒れたり陥落したりしないように）。夜の襲撃は村に着く前に崩す。 */
export function guard(g: Game, s: Settlement = g.home): void {
  g.body.hp = g.body.maxHp;
  for (const u of g.undead) if (u.leash == null && u.deadT <= 0 && Math.hypot(u.x - s.x, u.y - s.y) < 420) u.deadT = 2.4;
  for (const r of g.residents) if (r.alive) r.hp = Math.max(r.hp, 60);
}

/** 何もしない入力。 */
export function idle(g: Game): BodyInput {
  return { mx: 0, my: 0, aimX: g.body.x, aimY: g.body.y + 1, attack: false, block: false, dodge: false, swap: false };
}

/** 決まった向きへ歩く入力。 */
export function walk(g: Game, mx: number, my: number, aim?: { x: number; y: number }): BodyInput {
  return { mx, my, aimX: aim?.x ?? g.body.x + mx * 10, aimY: aim?.y ?? g.body.y + my * 10, attack: false, block: false, dodge: false, swap: false };
}

/** 近くの敵（または target）へ向かって斬る入力を作る。廃墟や岩に引っかかったら、横へ回り込む。
 * （住民の経路探索は物をすり抜けるので、主人公の回り込みには使えない。） */
export function fighter(g: Game, target?: () => { x: number; y: number } | null, step = STEP): () => BodyInput {
  const st = { clock: 0, check: 0, x: 0, y: 0, until: 0, side: 1 };
  return () => {
    const k = g.body;
    let t = target?.() ?? null;
    if (!t) {
      let bd = 1e9;
      for (const u of g.undead) {
        if (u.deadT > 0 || u.burnT > 0) continue;
        const d = Math.hypot(u.x - k.x, u.y - k.y);
        if (d < bd && d < 400) { bd = d; t = u; }
      }
    }
    if (!t) return idle(g);
    const dx = t.x - k.x, dy = t.y - k.y, l = Math.hypot(dx, dy);
    st.clock += step;
    if (st.clock - st.check > 1) {
      // 一秒たっても動けていなければ、横へ 1.5 秒回り込む。回り込みの最中にまた詰まったら、反対の側へ。
      if (l > 34 && Math.hypot(k.x - st.x, k.y - st.y) < 6) {
        if (st.clock < st.until) st.side = -st.side;
        st.until = st.clock + 1.5;
      }
      st.check = st.clock; st.x = k.x; st.y = k.y;
    }
    let mx = l > 24 ? dx / l : 0, my = l > 24 ? dy / l : 0;
    if (st.clock < st.until && l > 34) {
      const [a, b] = [mx, my];
      [mx, my] = [-b * st.side + a * 0.25, a * st.side + b * 0.25];
    }
    return { mx, my, aimX: t.x, aimY: t.y, attack: l < 34 && k.stamina > 30, block: false, dodge: false, swap: false };
  };
}

/** 目的地へ道を探して歩く入力（主人公は経路の上を当たり判定なしで動く）。連れている人が遅れたら待つ。 */
export function walker(g: Game, x: number, y: number, people: Resident[] = [], step = STEP): () => BodyInput | null {
  let path: number[] | null = null;
  return () => {
    const k = g.body;
    if (!path) path = findPath(g.world, k.x, k.y, x, y, -1, 400000) ?? [];
    let tx = x, ty = y;
    while (path.length) {
      const c = cellCenter(path[0]);
      if (Math.hypot(c.x - k.x, c.y - k.y) < 6) path.shift();
      else { tx = c.x; ty = c.y; break; }
    }
    const lag = people.some((r) => r.alive && r.trip?.follow && Math.hypot(r.x - k.x, r.y - k.y) > 70);
    const dx = tx - k.x, dy = ty - k.y, l = Math.hypot(dx, dy);
    if (!lag && l > 0.5) {
      const st = Math.min(l, 50 * step);
      k.x += (dx / l) * st;
      k.y += (dy / l) * st;
    }
    return null;
  };
}

/** 集落の NPC の騎士（一人目）。 */
export function knightOf(g: Game, s: Settlement): NpcKnight | undefined {
  return Oath.knightsOf(g, s)[0];
}

/** NPC の騎士のいる集落（始まりの柵の村）。 */
export function fencedOf(g: Game): Settlement {
  return g.settlements.find((s) => s.id !== g.homeSid && Oath.knightsOf(g, s).length > 0)!;
}

/** 騎士のいない集落（主人公の集落を除く。始まりの野営地）。 */
export function campOf(g: Game): Settlement {
  return g.settlements.find((s) => s.id !== g.homeSid && Oath.knightsOf(g, s).length === 0)!;
}

/** 主人公を倒す（体力を 1 にして、そばに屍者を置く）。倒れたら屍者を片付ける。騎士でも、その場で死ぬ（§29）。 */
export function knockDown(g: Game, leash = -1): boolean {
  g.body.hp = 1;
  const z = g.spawnUndead('zombie', g.body.x + 8, g.body.y, leash);
  if (leash >= 0) z.leash = leash;
  // 体力が尽きた主人公は倒れ伏す（§45）。そばに味方が立っていれば屍者は狙わないので、倒れたらとどめを刺す。
  //   そばの住民が倒れ伏すと（§45）屍者が倒されることがあるので、屍者は主人公だけを狙い続け、倒されない。
  run(g, 20, { keepKnight: false, each: () => { if (g.body.down) Downed.bodyStruckDown(g); z.targetKind = 'body'; z.hp = Math.max(z.hp, 1); z.deadT = 0; }, until: () => g.body.dead });
  g.undead = g.undead.filter((u) => u !== z);
  return g.body.dead;
}

/** 集落に大人を足す（はじめの四人だけでは足りないテストのため）。家も二つ建てる。 */
export function addAdults(g: Game, s: Settlement, n: number): Resident[] {
  const jobs = ['farmer', 'gatherer', 'carpenter', 'hunter', 'watchman', 'farmer', 'gatherer', 'farmer'] as const;
  const out: Resident[] = [];
  for (let i = 0; i < n; i++) out.push(g.makeResident(s.id, i % 2 ? 'm' : 'f', 20 + i * 3, jobs[i % jobs.length], 'founder', s.x + (i % 4) * 12 - 20, s.y + 50));
  // 足した人がみな住めるまで家を建てる。大工と同じ探し方で空いた所に建てる（決めた位置だと聖堂などに重なり、重なりのテストが誤って落ちる）。
  // 輪の内に空きがなくなったら、残りの人は家なしのまま（重なる所へは建てない）。家に住むことを確かめる時は、返した人の homeId を見る。
  g.residentsChanged();
  Residents.assignHomes(g, s);
  while (out.some((r) => r.homeId == null)) {
    const at = Village.findHouseSpot(g, s);
    if (!at) break;
    g.addBuilding(s, 'house', at.x, at.y, 0, true, undefined, at.variant);
    Residents.assignHomes(g, s);
  }
  g.residentsChanged();
  return out;
}

/** 集落の大人（司祭を除く）を一人。 */
export function adultOf(g: Game, s: Settlement, notJob?: string): Resident | undefined {
  return g.rOf(s).find((r) => r.age >= 15 && r.job !== notJob && r.job !== 'priest');
}

/** 集落の住民を全員死なせる（陥落のテストのため）。 */
export function killAll(g: Game, s: Settlement): void {
  for (const r of [...g.rOf(s)]) Residents.die(g, r, '確かめのため');
}

/**
 * 誰もいない世界にする（§30）：すべての集落の住民と旅人を死なせ、どの集落も落とす。
 * keepHero なら主人公だけは生かし、家のない身（住んでいた集落が落ちた）にする。でなければ主人公も死ぬ（振り返りを待つ）。
 */
export function emptyWorld(g: Game, keepHero = false): void {
  const hero = g.resident(g.heroRid);
  if (keepHero && hero) {
    hero.sid = -1;
    hero.homeId = null;
    g.residentsChanged();
  } else if (hero?.alive) Residents.die(g, hero, '確かめのため');
  for (const s of g.settlements) killAll(g, s);
  for (const r of g.residents) if (r.alive && r.trip) Residents.die(g, r, '確かめのため');
  g.npcs = [];
}

/**
 * 落ちた町の跡（§55）を取り払う：片付ける跡と、昨夜倒れた町の人の亡骸。
 * 一日目の弔いや住民の仕事を見るテストで、跡の片付けと町の死者の弔いが割り込まないように。
 */
export function clearFallen(g: Game): void {
  for (const b of g.buildings.filter((o) => isRemnant(o.type))) g.removeBuilding(b);
  const dead = new Set(g.residents.filter((r) => !r.alive && r.deathCause === FALL_NIGHT_CAUSE).map((r) => r.id));
  g.corpses = g.corpses.filter((c) => !dead.has(c.rid));
}

/** (cx, cy) から半径 r の円の上で、人が立てる所を探す。 */
export function standSpot(g: Game, cx: number, cy: number, r: number, ok: (x: number, y: number) => boolean = () => true): { x: number; y: number } | null {
  for (let a = 0; a < 6.3; a += 0.1) {
    const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
    if (Residents.canStand(g, x, y) && ok(x, y)) return { x, y };
  }
  return null;
}

/** 集落から離れた野で、人が立てる所。 */
export function fieldSpot(g: Game, s: Settlement, r = 520): { x: number; y: number } {
  return standSpot(g, s.x, s.y, r, (x, y) => !Places.settlementAt(g, x, y, 60)) ?? { x: s.x + r, y: s.y };
}

/**
 * 歩けるマスを手で書く。元の通行（baseNav）にも書いておき、どこかの集落で建物が建って歩けるマスが作り直されても消えないようにする。
 */
export function setNav(g: Game, k: number, v: number): void {
  g.world.nav[k] = v;
  g.world.baseNav[k] = v;
}

/** 自分の集落から一番近い廃村。 */
export function nearestRuin(g: Game, from: { x: number; y: number } = g.home): Site {
  return g.world.sites.filter((s) => s.kind === 'ruin').sort((a, b) => Math.hypot(a.x - from.x, a.y - from.y) - Math.hypot(b.x - from.x, b.y - from.y))[0];
}

/**
 * 祭壇の主を起こしに行く立ち位置：祭壇から r 離れ、祭壇までまっすぐ立てる所が続く所と、祭壇へ向かう歩みの向き。
 * 祭壇のまわりには瓦礫や壺が転がるので、決まった向きから歩くと世界によって塞がれる。
 */
export function sourceApproach(g: Game, site: Site, r: number): { x: number; y: number; dx: number; dy: number } {
  for (let k = 0; k < 32; k++) {
    const a = Math.PI / 2 + (k % 2 ? -1 : 1) * Math.ceil(k / 2) * (Math.PI / 16);
    const dx = -Math.cos(a), dy = -Math.sin(a);
    let open = true;
    for (let d = r; d >= 20 && open; d -= 4) open = Residents.canStand(g, site.sourceX - dx * d, site.sourceY - dy * d);
    if (open) return { x: site.sourceX - dx * r, y: site.sourceY - dy * r, dx, dy };
  }
  throw new Error(`祭壇 ${site.id} へまっすぐ歩いて近づける向きがない`);
}

/** 番人（祭壇の主を除く、場所に繋がれた立っている死者）。 */
export function guardsOf(g: Game, site: Site): Undead[] {
  return g.undead.filter((u) => u.leash === site.id && u.deadT <= 0 && u.burnT <= 0 && u.kind !== 'sourcelord');
}

/** 主人公が主を討ち、その骸をすぐ火に送る（主との戦いと、燃える間は省く）。 */
export function slayLord(g: Game, s: Site): void {
  g.siteState[s.id].lordDownDay = g.clock.day;
  g.undead = g.undead.filter((u) => u.leash !== s.id);
  teleport(g, s.sourceX, s.sourceY + 40);
  g.undead = g.undead.filter((u) => u.leash !== s.id);
  const f = g.world.sourceFront(s);
  Miasma.lordFell(g, s, { x: f.x, y: f.y, rot: 0 }, null);
  Miasma.sendRemains(g, s, null);
}

/** 鎮まりかけの場所を、司祭の清めで浄化まで仕上げる。 */
export function finishCleanse(g: Game, s: Site): void {
  for (let n = 0; n < 20 && Miasma.calming(g, s); n++) Miasma.cleanse(g, s, null);
}

/** 祭壇の主を起こして討ち、骸を火に送り、清めで浄化まで仕上げる（主人公の剣の強さはテストのヘルパーが肩代わりする）。 */
export function cleanse(g: Game, s: Site): { name: string; boss: string | undefined } {
  while (g.night) run(g, 5);
  g.siteState[s.id].guardDay = g.clock.day;
  g.undead = g.undead.filter((u) => u.leash !== s.id);
  teleport(g, s.sourceX, s.sourceY + 40);
  run(g, 1);
  const lord = Ex.lordOf(g, s.id);
  const name = lord ? Ex.lordName(g, s) : '';
  const boss = lord?.boss;
  if (lord) { lord.hp = 0; lord.deadT = 0.01; Ex.onLordDown(g, lord, { x: lord.x, y: lord.y }, true); }
  g.undead = g.undead.filter((u) => u.leash !== s.id);
  // 骸のそばへ行き、木を積んで火を付ける。近くをうろつく死者や獣に手を止められたら、片付けてやり直す。
  for (let tries = 0; tries < 3 && Ex.canLightPyre(g, s); tries++) {
    g.undead = g.undead.filter((u) => Math.hypot(u.x - s.x, u.y - s.y) > 700);
    const rm = g.siteState[s.id].remains!;
    teleport(g, rm.x, rm.y + 10);
    Ex.startPyre(g, s);
    run(g, Ex.PYRE_LIGHT_TIME + 1); // 積み終えた後の一振りで火が付く
  }
  Miasma.settlePyres(g); // 燃え尽きるまでは待たない
  finishCleanse(g, s);
  return { name, boss };
}

/** ふだんの出来事がテストを乱さないよう、夜の襲撃を止める（世界の性格の襲撃の強さを 0 に）。 */
export function noRaids(g: Game): void {
  (g.world.mods as { raidMul: number }).raidMul = 0;
}

/**
 * 集落のまわりを、橋も浅瀬もない水の堀で囲む（川向こうの、歩いて行けない集落を作る）。
 * 堀は川と同じ水なので、川が凍れば渡れる。堀の内側の半径を返す。
 */
export function moat(g: Game, s: Settlement, r = ringR(s) + 120, width = 40): number {
  const w = g.world;
  for (let y = s.y - r - width; y <= s.y + r + width; y += CELL)
    for (let x = s.x - r - width; x <= s.x + r + width; x += CELL) {
      const d = Math.hypot(x - s.x, y - s.y);
      if (d > r && d < r + width) w.ground[w.cellOf(x, y)] = G_WATER;
    }
  w.rebuildBaseNav();
  g.navDirty = true;
  return r;
}

/** 体が重なっている建物の組（柵・門のほか、建て始めていない物と壊れた物は見ない）。回して置いた建物は回した体を囲む枠で見る。重なりは縦横とも 2 より深い物。 */
export function overlappingBuildings(g: Game): string[] {
  // 聖都の建物はレイアウトが回した長方形で重ならないように並べる（軸にそろえた外枠では重なって見える。holycity.test）。
  const bs = g.buildings.filter((b) => !isWall(b.type) && b.progress > 0 && !b.broken && !g.settlement(b.sid)?.holy);
  const rs = bs.map((b) => bodyBox(b));
  const out: string[] = [];
  for (let i = 0; i < bs.length; i++)
    for (let j = i + 1; j < bs.length; j++) {
      // 輪の線の上の町の壁の残りは、柵と同じく隣と重ねて線をつなぐ（§55）。
      if (bs[i].type === 'wallstub' && bs[j].type === 'wallstub') continue;
      const a = rs[i], b = rs[j];
      const ox = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0), oy = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0);
      if (ox > 2 && oy > 2) out.push(`${g.settlement(bs[i].sid)?.name}の${bs[i].type}と${g.settlement(bs[j].sid)?.name}の${bs[j].type}`);
    }
  return out;
}

// ループの中で読むのでローカル変数にコピーする（world.ts から読む値は vi.mock の Proxy を通って重い）。
const makeGates = makeGates_, ROAD_IN = ROAD_IN_, ROAD_OUT = ROAD_OUT_;

/**
 * 最初の集落の門の前が水に掛かっている所（設計書 §48「門の前」）。東西の門ごとに、いまの門（一番内側の輪）から
 * 輪を広げた先の門を通り、道を探し始める門の外の点までと、門から出入りする道（一番内側の門から、一番外の門を出て門から ROAD_IN 離れるまで）を見る。
 * その先の道は、川を渡るなら橋を架けるので見ない。
 */
export function wetGateFronts(w: World): string[] {
  const roads = (w as unknown as { roads: { x: number; y: number }[][] }).roads;
  const bad: string[] = [];
  for (const st of w.starts) {
    const lvs = RING_RADII.map((_, lv) => makeGates(st.x, st.y, lv));
    for (let j = 0; j < 2; j++) {
      const outer = lvs[lvs.length - 1][j], ox = Math.cos(outer.angle), oy = Math.sin(outer.angle);
      const lines = [[...lvs.map((g) => g[j]), { x: outer.x + ox * ROAD_OUT, y: outer.y + oy * ROAD_OUT }]];
      // 道は一番内側の門から出る（集落どうしの道は、受ける側の一番内側の門で終わる）。そこから一番外の門を通り、門から ROAD_IN 離れるまでの道を見る。
      const g0 = lvs[0][j], off = (p: { x: number; y: number }) => Math.hypot(p.x - outer.x, p.y - outer.y) > ROAD_IN;
      for (const road of roads)
        for (const r of [road, road.slice().reverse()]) {
          if (Math.hypot(r[0].x - g0.x, r[0].y - g0.y) > 1) continue;
          const m = r.findIndex((p) => !off(p)), n = r.findIndex((p, i) => i > m && off(p));
          if (m < 0) { bad.push(`集落 ${st.x | 0},${st.y | 0} の${j ? '西' : '東'}の門から出る道が、一番外の門を通らない`); continue; }
          lines.push(r.slice(0, n < 0 ? r.length : n + 1));
        }
      for (const line of lines) {
        let wet: string | null = null;
        for (let i = 0; i + 1 < line.length && !wet; i++) {
          const a = line[i], b = line[i + 1], n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 4));
          for (let t = 0; t <= n; t++) {
            const x = a.x + ((b.x - a.x) * t) / n, y = a.y + ((b.y - a.y) * t) / n;
            if (w.waterEdge(x, y) < 0) { wet = `集落 ${st.x | 0},${st.y | 0} の${j ? '西' : '東'}の門の前（${x | 0},${y | 0}）が水`; break; }
          }
        }
        if (wet && !bad.includes(wet)) bad.push(wet);
      }
    }
  }
  return bad;
}

/**
 * 道が集落の一番外の輪の内を、門の線（一番内側の門から一番外の門まで）から外れて通る所（§48「門と道」）。
 * 輪の内は、輪を広げると柵と家が建つ所で、そこを通る道は柵を門以外で横切る。
 */
export function roadsThroughVillages(w: World): string[] {
  const roads = (w as unknown as { roads: { x: number; y: number }[][] }).roads;
  const R = RING_RADII[RING_RADII.length - 1];
  const seg = (x: number, y: number, a: { x: number; y: number }, b: { x: number; y: number }) => {
    const dx = b.x - a.x, dy = b.y - a.y, t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy)));
    return Math.hypot(x - a.x - dx * t, y - a.y - dy * t);
  };
  const bad: string[] = [];
  for (const st of w.starts) {
    const lvs = RING_RADII.map((_, lv) => makeGates(st.x, st.y, lv));
    const lines = [0, 1].map((j) => lvs.map((g) => g[j]));
    for (const r of roads)
      for (let i = 0; i + 1 < r.length; i++) {
        const a = r[i], b = r[i + 1], n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 4));
        for (let t = 0; t <= n; t++) {
          const x = a.x + ((b.x - a.x) * t) / n, y = a.y + ((b.y - a.y) * t) / n;
          if (Math.hypot(x - st.x, y - st.y) > R) continue;
          if (lines.some((l) => l.some((p, k) => k + 1 < l.length && seg(x, y, p, l[k + 1]) < 20))) continue;
          const s = `集落 ${st.x | 0},${st.y | 0} の輪の内（${x | 0},${y | 0}）を道が通る`;
          if (!bad.includes(s)) bad.push(s);
          t = n; i = r.length;
        }
      }
  }
  return bad;
}

/** 道の出る門のうち、道が一番内側の門まで届いていない所（届かないと、小さな輪の集落では道が門の手前で切れる）。 */
export function roadsShortOfGate(w: World): string[] {
  const roads = (w as unknown as { roads: { x: number; y: number }[][] }).roads;
  const bad: string[] = [];
  for (const st of w.starts)
    for (let j = 0; j < 2; j++) {
      const g0 = makeGates(st.x, st.y, 0)[j], outer = makeGates(st.x, st.y)[j];
      const used = roads.some((r) => r.some((p) => Math.hypot(p.x - outer.x, p.y - outer.y) < ROAD_IN));
      const reach = roads.some((r) => [r[0], r[r.length - 1]].some((p) => Math.hypot(p.x - g0.x, p.y - g0.y) < 1));
      if (used && !reach) bad.push(`集落 ${st.x | 0},${st.y | 0} の${j ? '西' : '東'}の門`);
    }
  return bad;
}
