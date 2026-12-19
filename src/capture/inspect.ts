// 中心点が画面内に投影されても、姿勢や手前の物体、暗さで被写体が見えない場合がある。
import { EMERGE_ENDS } from '../art/kinds';
import type { ModelName } from '../art/models';
import { nameOf } from '../game/buildings';
import { PROWLING } from '../game/constants';
import type { Game } from '../game/game';
import { heroOf, weaponOf } from '../game/hero';
import { phaseName, seasonOf } from '../game/time';
import type { Building, Undead } from '../game/types';
import { emergeProgress } from '../game/undead';
import { heroAloft } from '../game/watch';
import type { Camera } from '../render/camera';
import type { Renderer } from '../render/renderer';
import { angleIndex, ANGLE_STEPS, model, SQ } from '../render/stack';
import { actor, actorPoint, type Actor } from './camera';
import { canCast } from './actors';
import { sceneChoices } from './scene';
import { BUILT, buildingAppearance, place, PLACE_ID, sceneBuilding } from './survey';

export interface InspectOptions { target?: string; visible?: boolean; job?: string; limit?: number }
type Occluders = Pick<Renderer, 'paneHidden'>;
const PARTS = ['head', 'torso', 'legs'] as const;
type Blocker = { id: string; kind: ModelName; samples: number };
type Point = { x: number; y: number; z?: number; half?: number; extent?: number };
const round = (n: number) => Math.round(n * 1000) / 1000;
const angle = (r: number) => round(r * 180 / Math.PI);

export function project(cam: Camera, p: Point) {
  const q = cam.toScreen(p.x, p.y, p.z ?? 0);
  const u = q.x / cam.w, v = q.y / cam.h, h = (p.half ?? 0) * cam.zoom;
  // edge は体の大きさを考慮した画面端までの余白の推定値で、inFrame は中心点だけで判定する。
  const r = p.extent != null ? p.extent * cam.zoom : h;
  const edge = Math.min(u - r / cam.w, 1 - u - r / cam.w, v - r / cam.h, 1 - v - r / cam.h);
  return {
    x: round(q.x), y: round(q.y), u: round(u), v: round(v), inFrame: q.x >= 0 && q.x < cam.w && q.y >= 0 && q.y < cam.h,
    edge: round(edge), height: round(2 * h / cam.h),
  };
}

/**
 * 建物の外接矩形で遮蔽を判定すると、尖塔の脇や門の隙間でも誤検出する。
 * ベイク時の向きと縮尺で頭・胴・脚の画面座標をモデルに逆投影し、ボクセルと交差する部位を返す。
 * 透過処理・損傷・雪・枝の揺れは考慮しないため、実際に隠れた画素の割合は分からない。
 */
function blocked(cam: Camera, screen: Point, half: number, kind: ModelName, variant: number, at: Point, rot: number, scale: number) {
  const m = model(kind, variant, false), base = cam.toScreen(at.x, at.y);
  const angle = angleIndex(cam.angle + rot) * 2 * Math.PI / ANGLE_STEPS;
  const c = Math.cos(angle), s = Math.sin(angle), unit = cam.zoom * scale;
  const x = (screen.x - base.x) / unit;
  const hit = (offset: number) => {
    const y = (screen.y - base.y) / unit + offset / scale;
    // 同じ画面座標に投影されるボクセルを調べる。奥行き方向でボクセルを飛ばさないよう縦の圧縮率 SQ を刻み幅にする。
    for (let z = SQ / 2; z < m.h; z += SQ) {
      const d = (y + z) / SQ;
      if (m.get(Math.floor(m.w / 2 + x * c + d * s), Math.floor(m.d / 2 - x * s + d * c), Math.floor(z))) return 1;
    }
    return 0;
  };
  return PARTS.filter((_, i) => hit((i - 1) * half * 0.7));
}

function actorScreen(g: Game, cam: Camera, p: ReturnType<typeof actorPoint>, renderer?: Occluders) {
  const s = project(cam, p);
  let occlusion = 'unknown';
  let blocker: Blocker | undefined;
  const covered = new Set<typeof PARTS[number]>();
  if (s.inFrame) {
    if (cam.buried(p.x, p.y) >= p.z) occlusion = 'terrain';
    else if (renderer) {
      const hidden = renderer.paneHidden(g, { ...p, nx: 0, ny: 0 }, true, true, (id, kind, variant, at, rot, scale) => {
        const hits = blocked(cam, s, p.half, kind, variant, at, rot, scale);
        for (const part of hits) covered.add(part);
        if (hits.length > (blocker?.samples ?? 0)) blocker = { id, kind, samples: hits.length };
        // 垣の後に別の建物がある場合も、3点すべてが重なるまで調べる。
        return covered.size === PARTS.length;
      });
      if (hidden || covered.size) occlusion = 'possible';
    }
  }
  return { ...s, occlusion, blocker, covered: covered.size ? PARTS.filter(part => covered.has(part)) : undefined };
}

function potentialEnemy(u: Undead) {
  return u.hp > 0 && u.deadT <= 0 && !u.lurk && (u.kind !== 'tree' || (u.shown ?? 0) > 0)
    && (!u.rising || emergeProgress(u) >= EMERGE_ENDS[0]);
}

function canAppear(g: Game, a: Actor) {
  if ('kind' in a) return potentialEnemy(a);
  if ('job' in a) return a.alive && a.inside == null && a.job !== 'knight' && a.id !== g.heroRid;
  if ('offhand' in a) return !a.dead && a.inside == null;
  return !a.gone && !a.dead && a.inside !== PROWLING;
}

/** 画角内の人数とは別に、指定した1人の位置と遮蔽を検査する。屋内や出現前は座標を返さない。 */
export function subjectView(g: Game, cam: Camera, id: string, renderer: Occluders, time: number) {
  const a = actor(g, id);
  if (!a || g.flowing?.between || !canAppear(g, a)) return { id, present: false };
  return { id, present: true, screen: actorScreen(g, cam, actorPoint(g, a, time), renderer) };
}

function inFrame(cam: Camera, p: Point) {
  const q = cam.toScreen(p.x, p.y, p.z ?? 0);
  return q.x >= 0 && q.x < cam.w && q.y >= 0 && q.y < cam.h;
}

/** 探索と検証では住民や建物の一覧を省き、主人公の投影位置と画面内の敵の数を取得する。 */
export function measure(g: Game, cam: Camera, renderer?: Occluders, time = g.clock.t) {
  const k = g.body;
  const center = actorPoint(g, k, time);
  const screen = actorScreen(g, cam, center, renderer);
  const present = !k.dead || k.action === 'down' || (g.lifeOver && g.corpses.some(c => c.rid === k.rid));
  const heroVisible = !!present && !g.flowing?.between && k.inside == null && screen.inFrame && screen.occlusion !== 'terrain';
  const front = cam.screenDirToWorld(0, 1);
  let visibleEnemies = 0, enemyOverlap = 0;
  if (!g.flowing?.between) {
    for (const u of g.undead) {
      if (!potentialEnemy(u)) continue;
      const p = actorPoint(g, u, time), q = cam.toScreen(p.x, p.y, p.z);
      if (q.x < 0 || q.x >= cam.w || q.y < 0 || q.y >= cam.h) continue;
      visibleEnemies++;
      // 主人公の中心に手前の敵の胴体が重なるかを推定する。姿勢や武器の形は考慮しない。
      if (heroVisible && (p.x - center.x) * front.x + (p.y - center.y) * front.y > 0 &&
          Math.abs(q.x - screen.x) <= (p.extent ? p.extent * 0.4 : 6) * cam.zoom && Math.abs(q.y - screen.y) <= p.half * 0.85 * cam.zoom) enemyOverlap++;
    }
  }
  return {
    heroVisible, visibleEnemies, enemyOverlap, hero: { alive: !g.body.dead && !g.lifeOver, screen },
    camera: { x: round(cam.x), y: round(cam.y), angle: angle(cam.angle), frame: cam.frame, zoom: round(cam.zoom) },
  };
}

function enemyAction(a: Undead) {
  if (a.deadT > 0) return 'dead';
  if (a.rising) return 'rising';
  if (a.staggerT > 0) return 'stagger';
  if (a.form) {
    if (a.feeding || (a.eat && !a.moving)) return 'feed';
    if (a.pin) return 'pin';
    if (a.chainT) return 'chain';
    if (a.leapT) return 'leap';
    if (a.crouchT) return 'crouch';
    if (a.slamT) return 'slam';
    if (a.grabT || a.armT) return 'grab';
    if (a.landT) return 'land';
  }
  return a.winding ? 'attack' : a.moving ? 'walk' : 'idle';
}

function person(g: Game, cam: Camera, a: Actor, time: number, renderer?: Occluders) {
  const p = { x: round(a.x), y: round(a.y), hp: round(a.hp), screen: actorScreen(g, cam, actorPoint(g, a, time), renderer) };
  if ('kind' in a) return {
    ...p, id: `enemy:${a.id}`, kind: a.kind, form: a.form, alive: a.hp > 0 && a.deadT <= 0, facing: angle(a.heading),
    action: enemyAction(a),
    target: a.targetKind === 'none' ? null : a.targetKind === 'body' ? 'hero' : `${a.targetKind}:${a.targetId}`,
  };
  if ('job' in a) return {
    ...p, id: `resident:${a.id}`, sid: a.sid, kind: a.job, name: a.name, alive: a.alive, facing: angle(a.heading),
    action: a.state, task: a.task?.kind, targetId: a.task?.targetId, inside: a.inside,
  };
  if ('offhand' in a) return { ...p, ...heroInfo(g), alive: !a.dead && !g.lifeOver };
  return {
    ...p, id: `npc:${a.id}`, sid: a.sid, kind: 'knight', name: a.name, alive: !a.dead && !a.gone, facing: angle(a.facing),
    action: a.action, gear: { ...a.gear }, rid: a.rid,
  };
}

function heroInfo(g: Game) {
  const a = g.body, r = heroOf(g), perch = heroAloft(g);
  return {
    id: 'hero', rid: g.heroRid, kind: r?.job, name: r?.name, x: round(a.x), y: round(a.y), facing: angle(a.facing),
    hp: round(a.hp), maxHp: a.maxHp, stamina: round(a.stamina), action: a.action, moving: a.moving, blocking: a.blocking,
    step: a.action === 'attack' ? (a.combo ?? 0) + 1 : undefined, inside: a.inside, down: !!a.down,
    pinnedBy: a.pinned && `enemy:${a.pinned.by}`,
    weapon: perch?.ammo ?? weaponOf(g).kind, offhand: a.offhand, gear: { ...a.gear },
    target: perch?.aim != null ? `enemy:${perch.aim}` : undefined,
  };
}

function buildingInfo(cam: Camera, b: Building) {
  return {
    id: `building:${b.id}`, kind: b.type, sid: b.sid, houseId: b.house, x: round(b.x), y: round(b.y), hp: round(b.hp), maxHp: b.maxHp,
    name: nameOf(b), ...buildingAppearance(b), upgrade: b.upgrade && { ...b.upgrade },
    progress: round(b.progress), broken: b.broken, open: b.open, left: b.left && { ...b.left }, screen: project(cam, b),
  };
}

function subject(g: Game, cam: Camera, id: string, time: number, renderer?: Occluders) {
  if (BUILT.test(id) || /^building:\d+$/.test(id)) {
    const b = sceneBuilding(g, id);
    if (b) return buildingInfo(cam, b);
  } else if (PLACE_ID.test(id)) {
    const p = place(g, id);
    return { id, ...p, screen: project(cam, p) };
  }
  const a = actor(g, id);
  if (a) return person(g, cam, a, time, renderer);
  throw new Error(`inspect.target に「${id}」が見つかりません。inspect --visible または survey で ID を確認してください。`);
}

export function inspect(g: Game, cam: Camera, options: InspectOptions = {}, renderer?: Occluders, time = g.clock.t) {
  if (!options || typeof options !== 'object' || Array.isArray(options)) throw new Error('inspect はオブジェクトで指定してください。');
  for (const k of Object.keys(options)) {
    if (!['target', 'visible', 'job', 'limit'].includes(k)) throw new Error(`inspect.${k} は使えません。`);
  }
  const { target, visible, job, limit = 12 } = options;
  if (job !== undefined && !sceneChoices.jobs.includes(job)) throw new Error(`inspect.job は ${sceneChoices.jobs.join(' / ')} から選んでください。`);
  if (!Number.isInteger(limit) || limit < 1 || limit > 200) throw new Error('inspect.limit は 1〜200 の整数で指定してください。');
  if (visible !== undefined && typeof visible !== 'boolean') throw new Error('inspect.visible は true か false で指定してください。');
  if (target !== undefined && (typeof target !== 'string' || !target)) throw new Error('inspect.target は ID で指定してください。');
  const m = measure(g, cam, renderer, time);
  const hero = { ...m.hero, ...heroInfo(g) };
  const warnings: string[] = [];
  if (target === 'hero' && !m.heroVisible) warnings.push('主人公を画面内で確認できません。位置・生死・屋内・地形の遮りを確認してください。');
  if (m.heroVisible) {
    if (m.enemyOverlap) warnings.push(`手前の敵${m.enemyOverlap}体が主人公の中心に重なっている可能性があります。`);
    if (hero.screen.edge < 0.025) warnings.push('主人公の体が画面の端に近く、見切れるおそれがあります。');
    if (hero.screen.occlusion === 'possible') warnings.push('主人公が木か建物、柵などに隠れている可能性があります。画像を確認してください。');
  }
  const residents: Actor[] = [];
  if (!g.flowing?.between) {
    for (const r of g.residents) {
      if (canAppear(g, r) && inFrame(cam, actorPoint(g, r, time))) residents.push(r);
    }
    for (const n of g.npcs) if (canAppear(g, n) && inFrame(cam, actorPoint(g, n, time))) residents.push(n);
  }
  const buildings = g.buildings.filter(b => inFrame(cam, b));
  const enemies = visible && !g.flowing?.between ? g.undead.filter(u => potentialEnemy(u) && inFrame(cam, actorPoint(g, u, time))) : [];
  return {
    ...m, hero, warnings, visibleResidents: residents.length, visibleBuildings: buildings.length,
    world: {
      seed: g.world.seed, day: g.clock.day, t: round(g.clock.t), season: ['spring', 'summer', 'autumn', 'winter'][seasonOf(g.cal, g.clock.day)],
      phase: phaseName(g.cal, g.clock), night: g.night, weather: g.weather, frame: g.frame, flowing: !!g.flowing,
      lifeOver: !!g.lifeOver, home: g.homeSid,
    },
    subject: target && target !== 'hero' ? subject(g, cam, target, time, renderer) : undefined,
    actors: visible ? [...enemies, ...residents].slice(0, limit).map(a => person(g, cam, a, time, renderer)) : undefined,
    cast: job ? g.residents.filter(r => r.job === job && canCast(g, r)).slice(0, limit)
      .map(r => ({ id: r.id, sid: r.sid, job: r.job, name: r.name, age: Math.floor(r.age), x: round(r.x), y: round(r.y) })) : undefined,
    buildings: visible ? buildings.slice(0, limit).map(b => buildingInfo(cam, b)) : undefined,
  };
}
