// 投影した中心点が画面内にあるかと、絵として見えるかを分ける。姿勢・手前の物・暗さまでは投影だけでは判定できない。
import { EMERGE_ENDS } from '../art/kinds';
import type { ModelName } from '../art/models';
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
import { place, PLACE_ID } from './survey';

export interface InspectOptions { target?: string; visible?: boolean; limit?: number }
type Occluders = Pick<Renderer, 'paneHidden'>;
type Blocker = { id: string; kind: ModelName; samples: number };
type Point = { x: number; y: number; z?: number; half?: number };
const round = (n: number) => Math.round(n * 1000) / 1000;
const angle = (r: number) => round(r * 180 / Math.PI);

function project(cam: Camera, p: Point) {
  const q = cam.toScreen(p.x, p.y, p.z ?? 0);
  const u = q.x / cam.w, v = q.y / cam.h, h = (p.half ?? 0) * cam.zoom;
  // 端までの余白は、体の高さを含めた目安。inFrame は中心点だけを見る。
  const edge = Math.min(u - h / cam.w, 1 - u - h / cam.w, v - h / cam.h, 1 - v - h / cam.h);
  return {
    x: round(q.x), y: round(q.y), u: round(u), v: round(v), inFrame: q.x >= 0 && q.x < cam.w && q.y >= 0 && q.y < cam.h,
    edge: round(edge), height: round(2 * h / cam.h),
  };
}

/**
 * 建物の外枠だけでは、尖塔の脇の空や門の隙間まで隠れてしまう。焼き込みと同じ向き・縮尺で、
 * 頭・胴・脚に相当する画面の三点から模型へ逆にたどり、中身に重なる点の数を返す。
 * 人物を透かす処理、損傷・雪・枝の揺れは含まないので、隠れた画素の割合とは区別する。
 */
function blocked(cam: Camera, screen: Point, half: number, kind: ModelName, variant: number, at: Point, rot: number, scale: number) {
  const m = model(kind, variant, false), base = cam.toScreen(at.x, at.y);
  const angle = angleIndex(cam.angle + rot) * 2 * Math.PI / ANGLE_STEPS;
  const c = Math.cos(angle), s = Math.sin(angle), unit = cam.zoom * scale;
  const x = (screen.x - base.x) / unit;
  const hit = (offset: number) => {
    const y = (screen.y - base.y) / unit + offset / scale;
    // 画面上で同じ点に写る模型の各層。縦のつぶれ（SQ）の分、奥行きも細かくたどる。
    for (let z = SQ / 2; z < m.h; z += SQ) {
      const d = (y + z) / SQ;
      if (m.get(Math.floor(m.w / 2 + x * c + d * s), Math.floor(m.d / 2 - x * s + d * c), Math.floor(z))) return 1;
    }
    return 0;
  };
  return hit(-half * 0.7) + hit(0) + hit(half * 0.7);
}

function actorScreen(g: Game, cam: Camera, a: Actor, time: number, renderer?: Occluders) {
  const p = actorPoint(g, a, time), s = project(cam, p);
  let occlusion = 'unknown';
  let blocker: Blocker | undefined;
  if (s.inFrame) {
    if (cam.buried(p.x, p.y) >= p.z) occlusion = 'terrain';
    else if (renderer?.paneHidden(g, { ...p, nx: 0, ny: 0 }, true, true, (id, kind, variant, at, rot, scale) => {
      const samples = blocked(cam, s, p.half, kind, variant, at, rot, scale);
      if (samples) blocker = { id, kind, samples };
      return samples > 0;
    })) occlusion = 'possible';
  }
  return { ...s, occlusion, blocker };
}

function potentialEnemy(u: Undead) {
  return u.hp > 0 && u.deadT <= 0 && !u.lurk && (u.kind !== 'tree' || (u.shown ?? 0) > 0)
    && (!u.rising || emergeProgress(u) >= EMERGE_ENDS[0]);
}

function inFrame(cam: Camera, p: Point) {
  const q = cam.toScreen(p.x, p.y, p.z ?? 0);
  return q.x >= 0 && q.x < cam.w && q.y >= 0 && q.y < cam.h;
}

/** 探索と検証では、住民や建物の一覧を作らず、主人公の投影と生きた敵の数を返す。 */
export function measure(g: Game, cam: Camera, renderer?: Occluders, time = g.clock.t) {
  const k = g.body;
  const screen = actorScreen(g, cam, k, time, renderer);
  const present = !k.dead || k.action === 'down' || (g.lifeOver && g.corpses.some(c => c.rid === k.rid));
  const heroVisible = !!present && !g.flowing?.between && k.inside == null && screen.inFrame && screen.occlusion !== 'terrain';
  let visibleEnemies = 0;
  if (!g.flowing?.between) {
    for (const u of g.undead) if (potentialEnemy(u) && inFrame(cam, actorPoint(g, u, time))) visibleEnemies++;
  }
  return {
    heroVisible, visibleEnemies, hero: { alive: !g.body.dead && !g.lifeOver, screen },
    camera: { x: round(cam.x), y: round(cam.y), angle: angle(cam.angle), frame: cam.frame, zoom: round(cam.zoom) },
  };
}

function person(g: Game, cam: Camera, a: Actor, time: number, renderer?: Occluders) {
  const p = { x: round(a.x), y: round(a.y), hp: round(a.hp), screen: actorScreen(g, cam, a, time, renderer) };
  if ('kind' in a) return {
    ...p, id: `enemy:${a.id}`, kind: a.kind, alive: a.hp > 0 && a.deadT <= 0, facing: angle(a.heading),
    action: a.deadT > 0 ? 'dead' : a.rising ? 'rising' : a.staggerT > 0 ? 'stagger' : a.winding ? 'attack' : a.moving ? 'walk' : 'idle',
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
    weapon: perch?.ammo ?? weaponOf(g).kind, offhand: a.offhand, gear: { ...a.gear },
    target: perch?.aim != null ? `enemy:${perch.aim}` : undefined,
  };
}

function buildingInfo(cam: Camera, b: Building) {
  return {
    id: `building:${b.id}`, kind: b.type, sid: b.sid, x: round(b.x), y: round(b.y), hp: round(b.hp), maxHp: b.maxHp,
    progress: round(b.progress), broken: b.broken, open: b.open, screen: project(cam, b),
  };
}

function subject(g: Game, cam: Camera, id: string, time: number, renderer?: Occluders) {
  if (PLACE_ID.test(id)) {
    const p = place(g, id);
    if (id.startsWith('building:')) return buildingInfo(cam, g.building(Number(id.split(':')[1]))!);
    return { id, ...p, screen: project(cam, p) };
  }
  const a = actor(g, id);
  if (a) return person(g, cam, a, time, renderer);
  throw new Error(`inspect.target に「${id}」が見つかりません。inspect --visible または survey で ID を確認してください。`);
}

export function inspect(g: Game, cam: Camera, options: InspectOptions = {}, renderer?: Occluders, time = g.clock.t) {
  if (!options || typeof options !== 'object' || Array.isArray(options)) throw new Error('inspect はオブジェクトで指定してください。');
  for (const k of Object.keys(options)) {
    if (!['target', 'visible', 'limit'].includes(k)) throw new Error(`inspect.${k} は使えません。`);
  }
  const { target, visible, limit = 12 } = options;
  if (!Number.isInteger(limit) || limit < 1 || limit > 200) throw new Error('inspect.limit は 1〜200 の整数で指定してください。');
  if (visible !== undefined && typeof visible !== 'boolean') throw new Error('inspect.visible は true か false で指定してください。');
  if (target !== undefined && (typeof target !== 'string' || !target)) throw new Error('inspect.target は ID で指定してください。');
  const m = measure(g, cam, renderer, time);
  const hero = { ...m.hero, ...heroInfo(g) };
  const warnings: string[] = [];
  if (target === 'hero' && !m.heroVisible) warnings.push('主人公を画面内で確認できません。位置・生死・屋内・地形の遮りを確認してください。');
  if (m.heroVisible) {
    if (hero.screen.edge < 0.025) warnings.push('主人公の体が画面の端に近く、見切れるおそれがあります。');
    if (hero.screen.occlusion === 'possible') warnings.push('主人公が木か建物、柵などに隠れている可能性があります。画像を確認してください。');
  }
  const residents: Actor[] = [];
  if (!g.flowing?.between) {
    for (const r of g.residents) {
      if (r.alive && r.inside == null && r.job !== 'knight' && r.id !== g.heroRid && inFrame(cam, actorPoint(g, r, time))) residents.push(r);
    }
    for (const n of g.npcs) if (!n.gone && !n.dead && n.inside !== PROWLING && inFrame(cam, actorPoint(g, n, time))) residents.push(n);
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
    buildings: visible ? buildings.slice(0, limit).map(b => buildingInfo(cam, b)) : undefined,
  };
}
