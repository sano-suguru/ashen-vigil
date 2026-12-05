// 「最後に見た景色」の試し（開発用。capture-fp-deaths.cjs が開発サーバーのページの中で読み込む）。
// 一つの世界で一生をいくつも流し、主人公が死んだ瞬間に、その目の高さから見た一人称の絵を撮る。
// 生き方は 3 つを順に回す（死に方がばらけるように）：
//   home：家で時を流し続け（5 年ずつ）、老いの最期の一日は家の前で暮らす（sim:lives と同じ流し方）。
//   defend：夜ごとに自分の村の前に立ち、近い敵へ向かって斬る単純な自動操作で守る。6 夜を越えたら explore へ。
//   explore：いちばん近い、祭壇の立つ場所の手前に夜に立ち、近い敵へ向かって斬る。2 夜を越えたら、斬るのをやめて立つ（死に方を増やす作り物）。
// 問いには一つ目で答え、申し出は受け、死んだら一人目の候補として続ける。
import type { Game } from '../../src/game/game';
import type { BodyInput } from '../../src/game/body';
import type { Renderer } from '../../src/render/renderer';
import * as Hero from '../../src/game/hero';
import * as Flow from '../../src/game/flow';
import * as Birth from '../../src/game/birth';
import * as Review from '../../src/game/review';
import * as Milestones from '../../src/game/milestones';
import * as Miasma from '../../src/game/miasma';
import * as Places from '../../src/game/settlement';
import { renderFirstPerson, sceneItems, openness, blockedAt } from '../../src/render/firstperson';
import { Rng } from '../../src/core/rng';
import { jumpToDusk } from '../../tests/helpers/game';

export type Way = 'home' | 'defend' | 'explore';

export interface Death {
  life: number;
  way: Way;
  name: string;
  age: number;
  job: string;
  cause: string;
  day: number;
  night: boolean;
  weather: string;
  /** 死んだ所（集落の名・場所の名・野）。 */
  where: string;
  /** 見た物（敵の種類・聖堂・向いていた方）。 */
  look: string;
  /** 一人称の絵（JPEG の data URL）。 */
  fp: string;
}

const STEP = 1 / 20;

interface Av { game: Game; renderer: Renderer }

/** 一生を一つ流し、死んだ瞬間の絵と様子を返す。時間切れ（budgetSec）なら null。 */
export function runLife(life: number, way: Way, budgetSec = 240): Death | null {
  const { game: g, renderer } = (window as unknown as { __av: Av }).__av;
  const pilot = new Rng(g.world.seed ^ (life * 7919));
  const r = Hero.heroOf(g)!;
  const t0 = performance.now();
  const timeUp = () => performance.now() - t0 > budgetSec * 1000;
  let goal: { x: number; y: number } = { x: g.home.x, y: g.home.y + 30 };
  // 祭壇へ向かう一生で、2 夜を越えても死なない時は、剣を振るのをやめて敵の方を向いて立つ（試しのために死に方を増やす作り物）。
  let worn = false;

  // 近い敵へ向かって斬る。いなければ goal へ戻る。
  const auto = (): BodyInput => {
    const k = g.body;
    let best: (typeof g.undead)[number] | null = null, bd = 1e9;
    for (const u of g.undead) {
      if (u.deadT > 0 || u.burnT > 0) continue;
      const d = Math.hypot(u.x - k.x, u.y - k.y);
      if (d < 260 && d < bd) { bd = d; best = u; }
    }
    if (best) {
      const dx = best.x - k.x, dy = best.y - k.y, l = Math.hypot(dx, dy);
      if (worn) return { mx: 0, my: 0, aimX: best.x, aimY: best.y, attack: false, block: false, dodge: false, swap: false };
      return { mx: l > 24 ? dx / l : 0, my: l > 24 ? dy / l : 0, aimX: best.x, aimY: best.y, attack: l < 32 && pilot.chance(0.1), block: false, dodge: false, swap: false };
    }
    const dx = goal.x - k.x, dy = goal.y - k.y, l = Math.hypot(dx, dy);
    return { mx: l > 20 ? dx / l : 0, my: l > 20 ? dy / l : 0, aimX: k.x + Math.cos(k.facing), aimY: k.y + Math.sin(k.facing), attack: false, block: false, dodge: false, swap: false };
  };
  const dead = () => !r.alive || g.body.dead;
  /** sec 秒だけ暮らす（自動操作つき）。死んだら true。 */
  const live = (sec: number, input: () => BodyInput | null): boolean => {
    for (let t = 0; t < sec; t += STEP) {
      g.update(STEP, input());
      if (dead()) return true;
    }
    return false;
  };
  const answer = (f: ReturnType<typeof Flow.run>) => {
    if (f.stop?.kind === 'milestone') Milestones.answer(g, r, Milestones.questionFor(g, r, f.stop.age!), 0);
    if (f.stop?.kind === 'proposal') { const o = g.resident(f.stop.rid!)!; r.spouseId = o.id; o.spouseId = r.id; }
  };

  let nights = 0;
  let mode: Way = way;
  while (!dead() && !timeUp()) {
    if (mode === 'home') {
      if (!Hero.housed(g)) { if (live(600, auto)) break; continue; }
      const place = Hero.restPlace(g);
      if (place) { g.body.x = place.x; g.body.y = place.y; goal = { x: place.x, y: place.y + 10 }; }
      g.life.flowDay = -99;
      const f = Flow.run(g, 5);
      if (dead()) break;
      answer(f);
      if (f.stop?.kind === 'oldage') {
        // 最期の一日：家の前で、夜まで暮らす。
        if (live(120, auto)) break;
        jumpToDusk(g);
        if (live(400, auto)) break;
      }
    } else {
      // 夜まで飛ばし、守る所（村の前・祭壇の手前）に立って一夜を過ごす。
      jumpToDusk(g);
      if (dead()) break;
      if (mode === 'explore') {
        const site = g.world.sites
          .filter((s) => Miasma.altarUp(g, s))
          .sort((a, b) => Math.hypot(a.x - g.body.x, a.y - g.body.y) - Math.hypot(b.x - g.body.x, b.y - g.body.y))[0];
        if (!site) { mode = 'defend'; continue; }
        const a = Math.atan2(g.home.y - site.altarY, g.home.x - site.altarX);
        goal = { x: site.altarX + Math.cos(a) * 40, y: site.altarY + Math.sin(a) * 40 };
        g.body.x = site.altarX + Math.cos(a) * (site.r + 60);
        g.body.y = site.altarY + Math.sin(a) * (site.r + 60);
      } else {
        goal = { x: g.home.x, y: g.home.y + 40 };
        g.body.x = goal.x; g.body.y = goal.y;
      }
      g.body.facing = Math.atan2(goal.y - g.body.y, goal.x - g.body.x);
      if (live(500, auto)) break;
      if (mode === 'defend' && ++nights >= 6) { mode = 'explore'; nights = 0; }
      else if (mode === 'explore' && ++nights >= 2) worn = true;
    }
  }
  if (!dead()) return null;

  // どこを見るか（設計の試し）：
  // ・近くに敵がいれば、その敵（最期に向き合っていた相手）。近すぎる時は、敵から 34 単位まで目を引いて、群れの中に目が入らないようにする。
  // ・いなければ、近くの集落の聖堂（老いや病で死んだ人が最後に目にする物として）。
  // ・どちらもなければ、最後に向いていた方。
  // 見たい向きが手前の物で塞がれている（36 単位より近くで遮られる）なら、近い向きから順に、見通せる向きを探す。
  const k = g.body;
  let yaw = k.facing, ex = k.x, ey = k.y;
  let foe: (typeof g.undead)[number] | null = null, fd = 120;
  for (const u of g.undead) { const d = Math.hypot(u.x - k.x, u.y - k.y); if (u.deadT <= 0 && d < fd) { fd = d; foe = u; } }
  const home = g.settlements.filter((s) => !s.fallen).sort((a, b) => Math.hypot(a.x - k.x, a.y - k.y) - Math.hypot(b.x - k.x, b.y - k.y))[0];
  const chapel = home && Math.hypot(home.x - k.x, home.y - k.y) < 420 ? Places.chapelOf(g, home) : undefined;
  let look = '向いていた方';
  if (foe) {
    yaw = Math.atan2(foe.y - k.y, foe.x - k.x); look = foe.kind;
    if (fd < 34) { ex = foe.x - Math.cos(yaw) * 34; ey = foe.y - Math.sin(yaw) * 34; }
  } else if (chapel && Math.hypot(chapel.x - k.x, chapel.y - k.y) > 30) { yaw = Math.atan2(chapel.y - k.y, chapel.x - k.x); look = '聖堂'; }
  const items = sceneItems(g, renderer, ex, ey);
  // 見たい物そのものは遮る物に数えない（敵・聖堂）。
  const target = (it: (typeof items)[number]) => (foe != null && Math.hypot(it.x - foe.x, it.y - foe.y) < 2) || (chapel != null && Math.hypot(it.x - chapel.x, it.y - chapel.y) < 2);
  // 目が建物などの中にあれば、いちばん近い外へ出す（体が戸口や壁ぎわにある時）。
  if (blockedAt(items, ex, ey, undefined, 3)) {
    let moved = false;
    for (let rr = 6; rr <= 60 && !moved; rr += 6)
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2, x = ex + Math.cos(a) * rr, y = ey + Math.sin(a) * rr;
        if (!blockedAt(items, x, y, undefined, 3)) { ex = x; ey = y; moved = true; look += `（目を ${rr} 単位外へ出した）`; break; }
      }
  }
  const open = (a: number) => openness(items, ex, ey, a, 200, 10, target);
  if (open(yaw) < 36) {
    const want = yaw;
    let found = false;
    for (let i = 1; i <= 8 && !found; i++) for (const sgn of [1, -1]) {
      const a = want + sgn * i * (Math.PI / 8);
      if (open(a) >= 60) { yaw = a; found = true; look += `（塞がれていたので ${Math.round((sgn * i * 180) / 8)}° ずらした）`; break; }
    }
  }
  const eye = r.age < 15 ? 15 : 24;
  const fp = renderFirstPerson(g, renderer, { x: ex, y: ey, z: eye, yaw, clear: 10, width: innerWidth, height: innerHeight }).toDataURL('image/jpeg', 0.88);
  const near = g.settlements.find((s) => Math.hypot(s.x - g.body.x, s.y - g.body.y) < 260);
  const site = g.world.sites.find((s) => Math.hypot(s.x - g.body.x, s.y - g.body.y) < s.r + 120);
  return {
    life, way, name: r.name, age: Math.floor(r.age), job: r.job, cause: r.deathCause ?? '?', day: g.clock.day, night: g.night, weather: g.weather,
    where: near ? `${near.name}${near.fallen ? '（廃村）' : ''}` : site ? `${site.name ?? '名のない場所'}` : '野',
    look, fp,
  };
}

/** 次の一生へ（一人目の候補として続ける）。続けられなければ false。 */
export function nextLife(): boolean {
  const g = (window as unknown as { __av: Av }).__av.game;
  const r = Hero.heroOf(g)!;
  const c = Review.successors(g, r)[0];
  if (!c) return false;
  if (c.kind === 'lottery') Birth.lotteryLife(g);
  else if (c.kind === 'drifter') Review.continueAsDrifter(g, r);
  else Review.continueAs(g, r, g.resident(c.rid)!);
  return true;
}

/** 死んだ所を、ゲームの見下ろしの画面で描く（比べる用。撮るのは呼んだ側）。 */
export function drawTopDown(): void {
  const { game: g, renderer } = (window as unknown as { __av: Av }).__av;
  const cam = renderer.cam;
  cam.x = g.body.x; cam.y = g.body.y;
  renderer.overlay.style.visibility = 'hidden'; // 文字の層は前の一生のまま止まっているので隠す
  for (let i = 0; i < 40; i++) renderer.render(g, 1 / 60, { prompt: null, tracked: null, placing: null, time: i / 60 });
}

