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

  // 何を写すか（設計の試し・ゲームは変えない）：その時その場にある物から、写す相手を一つ決め、それが画面に収まる所に目を置く。
  // 目の位置そのものではなく「その人の最期を表す一枚」の構図にする。先にある物ほど強い：
  //   1. 手を下した相手：近くの敵（アンデッド。敵に殺されたのでなければ「そばにいた敵」と書く）か、獣の姿で討たれたなら、近くで戦っている住民・騎士。
  //   2. 看取りの人：近くにいる家族（いなければ、近くの住民。家の中の人は写らないので数えない）。
  //   3. 自分の家（家の前で死んだ人。夜は人が家の中にいるので、多くはここになる）。
  //   4. 近くの集落の聖堂。
  //   5. 倒れた本人（亡骸と、その周り）。収まる所がなければ、だんだん高く遠くから見下ろす（最後は真上寄りから。必ず撮れる）。
  // 景色（何もない向き）には落とさない。
  const k = g.body;
  const items = sceneItems(g, renderer, k.x, k.y);
  const dist = (o: { x: number; y: number }) => Math.hypot(o.x - k.x, o.y - k.y);
  // 写し方は相手ごとに変える：fov は横の画角（度）、eye は目の高さ、fill は相手の背丈が画面の高さに占める割合。
  //   手を下した相手：低い所から見上げる（威圧）。看取り・居合わせた人：少し高い所から見下ろす（静けさ）。家と聖堂：ふつうの高さで、建物全体を。
  //   eyes は試す目の高さの順。人を写す時に置き場所がなければ、人の頭越しに見下ろせる高さまで上げる。
  type Subject = { x: number; y: number; r: number; h: number; what: string; fov: number; eyes: readonly number[]; fill: number };
  const LOOK = {
    foe: { fov: 50, eyes: [11, 22, 36], fill: 0.62 }, people: { fov: 42, eyes: [40, 62, 90], fill: 0.5 }, house: { fov: 58, eyes: [18, 40], fill: 0.55 },
    chapel: { fov: 58, eyes: [16, 40], fill: 0.62 }, body: { fov: 48, eyes: [46, 70, 100], fill: 0.3 },
  } as const;
  let subj: Subject | null = null;
  const foe = g.undead.filter((u) => u.deadT <= 0 && dist(u) < 140).sort((p, q) => dist(p) - dist(q))[0];
  const people = g.residents.filter((o) => o.alive && o !== r && o.inside == null && !o.trip && dist(o) < 160);
  const fighters = people.filter((o) => o.state === 'fight').sort((p, q) => dist(p) - dist(q));
  const fam = people.filter((o) => Review.isFamily(g, r, o)).sort((p, q) => dist(p) - dist(q));
  const group = (list: typeof people, what: string): Subject => {
    const pick = list.sort((p, q) => dist(p) - dist(q)).slice(0, 3);
    const cx = pick.reduce((a, o) => a + o.x, 0) / pick.length, cy = pick.reduce((a, o) => a + o.y, 0) / pick.length;
    const spread = Math.max(8, ...pick.map((o) => Math.hypot(o.x - cx, o.y - cy)));
    return { x: cx, y: cy, r: spread, h: 30, what: `${what}（${pick.map((o) => o.name).join('・')}）`, ...LOOK.people };
  };
  const house = g.building(r.homeId ?? null);
  const home = g.settlements.filter((s) => !s.fallen).sort((p, q) => dist(p) - dist(q))[0];
  const chapel = home && dist(home) < 420 ? Places.chapelOf(g, home) : undefined;
  // 敵に手を下されて死んだ時だけ「手を下した相手」と書く。老衰・飢え・病などの時に近くにいた敵は「そばにいた敵」。
  // （死に方の記録に手を下した者は残っていないので、死因の言葉で見分ける。獣の姿で討たれたのは住民の手なので数えない。）
  const slain = /斬られ|噛まれ|貫かれ|裂かれ|啜られ|襲われ|斃れ|つつかれ|食われ/.test(r.deathCause ?? '');
  if (foe) subj = { x: foe.x, y: foe.y, r: 8, h: 30, what: `${slain ? '手を下した相手' : 'そばにいた敵'}（${foe.kind}）`, ...LOOK.foe };
  else if (/獣/.test(r.deathCause ?? '') && fighters.length) subj = group(fighters, '討った人');
  else if (fam.length) subj = group(fam, '看取りの家族');
  else if (people.length) subj = group(people, '居合わせた人');
  else if (house && !house.broken && dist(house) < 120) subj = { x: house.x, y: house.y, r: Math.max(house.w, house.d) / 2, h: 50, what: '自分の家', ...LOOK.house };
  else if (chapel) subj = { x: chapel.x, y: chapel.y, r: Math.max(chapel.w, chapel.d) / 2, h: 80, what: '聖堂', ...LOOK.chapel };

  // 目の置き場所：写す相手から d 離れた輪の上で、死んだ所に近い側から順に、立てる所（物の中でない）で、相手まで見通せる所を探す。
  let ex = k.x, ey = k.y, yaw = k.facing, pitch = -0.04, look: string;
  let cur: Subject | null = null;
  const isSubj = (it: (typeof items)[number]) => cur != null && Math.hypot(it.x - cur.x, it.y - cur.y) < cur.r + 2;
  const aspect = innerWidth / innerHeight;
  let fov = 50, eye = r.age < 15 ? 15 : 24;
  // 同じ家の前の死が続いても同じ絵にならないよう、探し始める角度を人ごとに少しずらす（-60°〜+60°）。
  const spin = (((r.id * 0.6180339) % 1) - 0.5) * (Math.PI * 2 / 3);
  const framed = (sb: Subject): boolean => {
    cur = sb;
    // 相手が収まる距離：背丈が画面の高さの fill、幅が画面の幅の 0.6 に収まるように。
    const fx = (sb.fov * Math.PI) / 180, fy = 2 * Math.atan(Math.tan(fx / 2) / aspect);
    const d0 = Math.max(sb.h / sb.fill / (2 * Math.tan(fy / 2)), (2 * sb.r) / 0.6 / (2 * Math.tan(fx / 2)), sb.r + 14);
    // 倒れた本人の側から写す（本人が手前に入るように）。そこから輪の上を、近い角度から順に探す。
    const base = Math.atan2(k.y - sb.y, k.x - sb.x) + (sb === body ? 0 : spin);
    for (const e of sb.eyes)
      for (const m of [1, 1.25, 0.85, 1.6, 2.1]) {
        // 高くするほど、同じ大きさに見えるよう少し遠くへ。
        const d = d0 * m * (1 + Math.max(0, e - sb.eyes[0]) / 120);
        for (let i = 0; i <= 8; i++) for (const sgn of i ? [1, -1] : [1]) {
          const a = base + sgn * i * (Math.PI / 8);
          const x = sb.x + Math.cos(a) * d, y = sb.y + Math.sin(a) * d;
          // 目の高さより低い物の上なら置ける（高い所から見る時は、屋根より上なら構わない）。
          if (blockedAt(items, x, y, undefined, 4, Math.max(4, e - 4))) continue;
          const to = Math.atan2(sb.y - y, sb.x - x);
          // 見通し：目から相手の真ん中へ向かう線より低い物は遮らない。本人の絵は、低い物（畑・柵・瓦礫）も数える。
          const ray = { from: e, to: sb.h * 0.5 };
          if (openness(items, x, y, to, d, 6, isSubj, sb === body ? 4 : 14, ray) < d - sb.r - 4) continue;
          ex = x; ey = y; fov = sb.fov; eye = e;
          // 三分割：本人（亡骸）が画面に入るなら、相手を反対側の三分の一の線へ寄せる（本人を真ん中寄りに）。
          const toBody = Math.atan2(k.y - y, k.x - x);
          let rel = toBody - to; while (rel > Math.PI) rel -= 2 * Math.PI; while (rel < -Math.PI) rel += 2 * Math.PI;
          yaw = sb === body || Math.abs(rel) > fx / 2 || Math.abs(rel) < 0.02 ? to : to + Math.sign(rel) * Math.min(fx / 6, Math.abs(rel));
          pitch = Math.atan2(sb.h * 0.45 - eye, d);
          return true;
        }
      }
    return false;
  };
  const body: Subject = { x: k.x, y: k.y, r: 8, h: 10, what: '倒れた本人', ...LOOK.body };
  if (subj && framed(subj)) look = subj.what;
  else if (framed(body)) { look = subj ? `倒れた本人（${subj.what}は収まる所がなかった）` : '倒れた本人'; subj = body; }
  else {
    // 最後の手段：本人の真上寄り（高さ 130、少し引いた所）から見下ろす。上には何もないので必ず撮れる。
    const a = k.facing + Math.PI;
    ex = k.x + Math.cos(a) * 40; ey = k.y + Math.sin(a) * 40; eye = 130; fov = 50;
    yaw = Math.atan2(k.y - ey, k.x - ex); pitch = Math.atan2(5 - eye, 40);
    look = subj ? `真上寄りから本人（${subj.what}は収まる所がなかった）` : '真上寄りから本人';
    subj = body;
  }
  // 相手と目の間にいる小さな物（他の敵・人・亡骸・小物）は描かない。相手そのものと、倒れた本人は残す。
  const sb = subj;
  const corridor = sb && sb !== body ? { x: sb.x, y: sb.y, w: 9, keep: (it: (typeof items)[number]) => Math.hypot(it.x - k.x, it.y - k.y) < 4 || Math.hypot(it.x - sb.x, it.y - sb.y) < sb.r + 2 } : undefined;
  const fp = renderFirstPerson(g, renderer, { x: ex, y: ey, z: eye, yaw, pitch, fov, clear: 8, memory: true, corridor, width: innerWidth, height: innerHeight }).toDataURL('image/jpeg', 0.9);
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

