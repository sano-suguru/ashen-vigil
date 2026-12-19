// 地形や人物の位置に依存するシーンをここで準備する。固定の配置・入力・パラメーターは tools/capture/scenes で指定する。
import type { Game } from '../game/game';
import type { UndeadKind } from '../art/kinds';
import type { Settlement } from '../game/types';
import { GRAVE_SLOTS } from '../game/buildings';
import * as Flow from '../game/flow';
import * as Funeral from '../game/funeral';
import * as Life from '../game/life';
import * as R from '../game/residents';
import * as Review from '../game/review';
import { yieldMul } from '../game/skills';
import * as Wander from '../game/wander';
import * as Watch from '../game/watch';
import { forceDeath, moveResident, standing, wave } from './actors';
import type { CameraSpec } from './camera';
import type { Scene } from './scene';
import type { StageState } from './stage';
import { MissingSubject, place } from './survey';

function holy(g: Game, time: number): CameraSpec {
  const pl = g.world.holy?.plan, cat = pl?.pieces.find(q => q.type === 'cathedral');
  if (!pl || !cat) throw new MissingSubject('この世界には聖都の大聖堂がありません。seed を変えてください。');
  const main = Math.atan2(pl.plaza.y - cat.y, pl.plaza.x - cat.x);
  const rot = ((Math.round((Math.PI / 2 - main) / (Math.PI / 4)) % 8) + 9) % 8;
  const angle = 22.5 + rot * 45;
  g.body.x = pl.plaza.x;
  g.body.y = pl.plaza.y;
  const dx = Math.cos(main), dy = Math.sin(main);
  const x = pl.precinct.x + dx * pl.precinct.r * 0.55, y = pl.precinct.y + dy * pl.precinct.r * 0.55;
  return { x: x + dx * 60, y: y + dy * 60, frame: 0.045, angle: angle + 12.6, keys: [{ time, x, y, frame: 0.055, angle: angle + 24 }] };
}

function emerge(g: Game, state: StageState, time: number): CameraSpec {
  const sites = g.world.sites.filter(s => s.kind === 'graveyard');
  const s = sites.find(o => o.name.startsWith(g.home.name)) ?? sites[0];
  if (!s) throw new MissingSubject('この世界には墓所がありません。seed を変えてください。');
  g.body.x = s.x + 160;
  g.body.y = s.y + 160;
  const spots = [[-10, 8, 0], [22, -6, 12], [-34, -18, 26], [40, 20, 40], [4, -34, 52], [-46, 22, 64], [30, -30, 76], [-20, 36, 88]];
  const kinds: UndeadKind[] = ['zombie', 'skeleton', 'zombie', 'zombie', 'skeleton', 'zombie', 'bloated', 'zombie'];
  spots.forEach(([dx, dy, at], i) => {
    wave(g, state, { x: s.x + dx, y: s.y + dy, kinds: [kinds[i]], rise: true }, 0, at / 30);
  });
  return { target: 'enemies', radius: 350, frame: 0.28, keys: [{ time, frame: 0.31 }] };
}

function horde(g: Game, time: number): CameraSpec {
  const stone = g.world.bridges.filter(b => b.kind === 'stone');
  const br = stone.sort((a, b) => Wander.wildAt(g, b.x, b.y) - Wander.wildAt(g, a.x, a.y))[0];
  if (!br) throw new MissingSubject('この世界には石橋がありません。seed を変えてください。');
  const src = Wander.sourceAt(g, br.x, br.y);
  const roster = src ? Wander.rosterAt(g, src, br.x, br.y).w : { zombie: 1 };
  const kinds = Object.entries(roster).sort((a, b) => b[1] - a[1]).map(([k]) => k as UndeadKind);
  const ax = Math.cos(br.ang), ay = Math.sin(br.ang);
  for (let i = 0; i < 18; i++) {
    const along = -br.half - 30 - (i % 6) * 18, side = ((i * 37) % 11 - 5) * 9;
    const p = standing(g, br.x + ax * along - ay * side, br.y + ay * along + ax * side);
    const u = g.spawnUndead(i % 5 === 3 && kinds[1] ? kinds[1] : kinds[0], p.x, p.y, -1);
    u.wander = true;
    u.heading = br.ang;
    u.anchor = { x: br.x + ax * (br.half + 120), y: br.y + ay * (br.half + 120), r: 60 };
  }
  g.body.x = br.x + ax * (br.half + 520);
  g.body.y = br.y + ay * (br.half + 520);
  return {
    x: br.x - ax * 50, y: br.y - ay * 50 - 30, frame: 0.15,
    keys: [{ time, x: br.x - ax * 20, y: br.y - ay * 20 - 30, frame: 0.165 }],
  };
}

/** 梯子の登り口か石段の下端で、登り切った後に足場がある所を選ぶ。 */
function archer(g: Game, scene: Scene, state: StageState): CameraSpec {
  const distance = (s: Settlement) => Math.hypot(s.x - g.home.x, s.y - g.home.y);
  // buildings は先に state.sid の集落に適用済みなので、変えた建物が映るよう、その集落の中だけで探す。
  const only = scene.settlement ?? (scene.buildings?.length ? state.sid : undefined);
  const towns = g.settlements.filter(s => !s.fallen && (only == null || only === s.id));
  towns.sort((a, b) => distance(a) - distance(b));
  for (const tower of [true, false]) for (const s of towns) for (const b of g.bOf(s)) {
    if (tower ? b.type !== 'watchtower' : !Watch.hasStair(b)) continue;
    const foot = tower ? Watch.standAt(g, b.doorX, b.doorY) : Watch.stairOf(b).foot;
    g.body.x = foot.x;
    g.body.y = foot.y;
    // 元の集落の LOD が切り替わると所属住民全員の見張りが解除されるため、別の集落の見張り台に登る前に LOD を更新する。
    if (!Watch.heroClimbAt(g, foot.x, foot.y)) continue;
    Life.updateDetail(g, false);
    if (!Watch.heroClimb(g)) continue;
    const e = Watch.heroAloft(g)!;
    e.h = 1;
    Watch.placeAloft(g.body, e);
    if (!Watch.perchStanding(g, e) || !Watch.perchStep(g, e, e.perch.x, e.perch.y)) { Watch.clearHero(g); continue; }
    state.sid = e.sid;
    const town = g.settlement(e.sid)!;
    town.arrows = Math.max(town.arrows ?? 0, 60);
    const a = g.body.facing = Math.atan2(e.perch.y - town.y, e.perch.x - town.x);
    const ax = Math.cos(a), ay = Math.sin(a);
    const x = e.perch.x + ax * 40, y = e.perch.y + ay * 40;
    return {
      x: x - ay * 10, y: y + ax * 10, frame: 0.12,
      keys: [{ time: scene.duration, x: x + ay * 10, y: y - ax * 10, frame: 0.13 }],
    };
  }
  throw new MissingSubject('登れる見張り台や石段がありません。seed か settlement を変えてください。');
}

function cemetery(g: Game, s: Settlement) {
  const gp = Funeral.freePlot(g, s);
  if (!gp) throw new MissingSubject(`${s.name} に空きのある墓地がありません。buildings で graveplot を追加してください。`);
  const priest = g.rOf(s).find(r => r.job === 'priest' && r.id !== g.heroRid && !r.down && r.beast == null && !r.trip && !r.hidden && r.task?.kind !== 'haul')
    ?? g.makeResident(s.id, 'm', 50, 'priest', 'founder', gp.x, gp.y);
  // 既にある墓は残す。墓石の並びが分かるよう、空きが多ければ以前に弔われた故人を加える。
  const graves = gp.graves ??= [];
  while (graves.length < GRAVE_SLOTS - 2) {
    const r = g.makeResident(s.id, 'm', 40, 'farmer', 'founder', gp.x, gp.y);
    r.alive = false;
    r.hp = 0;
    r.deathDay = r.restDay = g.clock.day - 1;
    r.deathCause = '夜襲で屍者に襲われた';
    r.restSid = s.id;
    r.rest = 'buried';
    graves.push(r.id);
    g.residentsChanged();
  }
  return { gp, priest };
}

function funeral(g: Game, s: Settlement, time: number): CameraSpec {
  // 集落の LOD が個別シミュレーションに切り替わると住民のタスクが解除されるため、弔いの割り当て前に LOD を更新する。
  g.body.x = s.x;
  g.body.y = s.y;
  Life.updateDetail(g, false);
  const { gp, priest } = cemetery(g, s);
  const x = gp.x - 10, y = gp.y + gp.d / 2 + 10;
  const victim = g.makeResident(s.id, 'f', 38, 'farmer', 'founder', x, y);
  R.die(g, victim, '夜襲で屍者に襲われた');
  const c = g.corpses.find(c => c.rid === victim.id);
  if (!c) throw new Error('弔う亡骸を用意できませんでした。');
  c.staged = true;
  moveResident(g, priest, c.x + 4, c.y + 10);
  const task = R.setTask(g, priest, 'rite', c.x, c.y, c.id);
  task.phase = 1;
  task.t = Math.max(0, Funeral.RITE_SECONDS / yieldMul(priest, 'rite') - Math.min(time / 2, 1.5));
  priest.state = 'work';
  priest.heading = -Math.PI / 2;
  for (let i = 0; i < 3; i++) {
    const r = g.makeResident(s.id, i % 2 ? 'm' : 'f', 24 + i * 5, i % 2 ? 'gatherer' : 'farmer', 'founder', x, y);
    moveResident(g, r, gp.x - 30 + i * 22, y + 30);
    r.heading = -Math.PI / 2;
    R.setTask(g, r, 'pray', r.x, r.y);
  }
  R.assignHomes(g, s);
  g.body.x = gp.x + 46;
  g.body.y = y + 24;
  g.body.facing = -Math.PI / 2;
  return { x: x - 4, y: y + 10, frame: 0.14, keys: [{ time, x: x + 14, y: y + 2, frame: 0.158 }] };
}

/** 継承画面と墓参りを独立して撮影できるように、各シーンで主人公の死亡処理を実行する。 */
function succession(g: Game, choose: boolean, time: number): CameraSpec {
  const home = g.home;
  forceDeath(g);
  const dead = g.lifeOver && g.resident(g.lifeOver.rid);
  if (!dead) throw new Error('主人公の一生を閉じられませんでした。');
  if (choose) { g.lifeOverT = 3; return { target: 'home' }; }
  const pick = Review.successors(g, dead).find(c => c.rid >= 0);
  if (!pick) throw new Error('続ける人がいません。seed か birth を変えてください。');
  Review.continueAs(g, dead, g.resident(pick.rid)!);
  const { gp, priest } = cemetery(g, home);
  const c = g.corpses.find(c => c.rid === dead.id);
  if (!c || !Funeral.finishRite(g, home, c, priest) || !gp.graves?.includes(dead.id)) throw new Error('以前の主人公を埋葬できませんでした。');
  g.body.x = gp.x + 6;
  g.body.y = gp.y + gp.d / 2 + 18;
  g.body.facing = -Math.PI / 2;
  return { x: gp.x, y: gp.y + 8, frame: 0.17, keys: [{ time, x: (gp.x + home.x) / 2, y: (gp.y + 8 + home.y) / 2, frame: 0.07 }] };
}

export function preparePreset(g: Game, scene: Scene, state: StageState): CameraSpec {
  const s = g.settlement(state.sid)!;
  switch (scene.preset) {
    case 'holy': return holy(g, scene.duration);
    case 'emerge': return emerge(g, state, scene.duration);
    case 'horde': return horde(g, scene.duration);
    case 'archer': return archer(g, scene, state);
    case 'funeral': return funeral(g, s, scene.duration);
    case 'choose': case 'grave': return succession(g, scene.preset === 'choose', scene.duration);
    case 'lapse': {
      s.stock.wood += 300;
      s.stock.stone += 200;
      s.stock.food += 100;
      Flow.start(g, 3);
      return { target: `village:${s.id}` };
    }
    case 'gallows': {
      const site = g.world.sites.find(o => o.special === 'gallows');
      if (!site) throw new MissingSubject('この世界には処刑場の丘がありません。seed を変えてください。');
      g.body.x = site.x + 10;
      g.body.y = site.y + 40;
      return { target: 'battle' };
    }
    case 'siege': {
      const gate = s.gates[scene.gate ?? 0];
      if (!gate) throw new MissingSubject(`${s.name} に指定した門がありません。gate か settlement を変えてください。`);
      g.body.x = gate.x - Math.cos(gate.angle) * (scene.inner ?? 30);
      g.body.y = gate.y - Math.sin(gate.angle) * (scene.inner ?? 30);
      g.body.facing = gate.angle;
      return { target: 'battle' };
    }
    default: {
      if (scene.place) {
        const p = typeof scene.place === 'string' ? place(g, scene.place) : scene.place;
        g.body.x = p.x;
        g.body.y = p.y;
      }
      return { target: 'hero' };
    }
  }
}
