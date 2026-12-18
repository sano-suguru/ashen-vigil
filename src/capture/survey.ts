// 候補の並び順に依存しない場所 ID を発行し、カメラとシーンの設定で再利用する。
import { BUILD_DEFS, chapelTier, isGate, isRemnant, isStanding, modelOf, nameOf } from '../game/buildings';
import { WORLD_W, WORLD_H } from '../game/constants';
import type { Game } from '../game/game';
import { famishedSite, plagueSite, lordName } from '../game/expedition';
import type { Building, BuildingType, Site } from '../game/types';
import { miasma } from '../game/miasma';
import { reachR } from '../game/ring';
import { tier } from '../game/village';
import { wildAt } from '../game/wander';
import { onRing } from '../world/execution';
import { BIOME_NAMES, B_FOREST, B_HIGH } from '../world/terrain';

// 設定が有効でも指定した世界や時点に被写体が存在しない場合は、比較対象からその候補だけを除外できる。
export class MissingSubject extends Error {
  readonly missingSubject = true;
}

// 種類を省略した下見では、家や柵などを個別に列挙せず、集落や地形を優先する。
const DEFAULT_KINDS = [
  'holy', 'village', 'bridge', 'ruin', 'graveyard', 'special', 'forest', 'hill', 'river', 'lake',
  'graveplot', 'cathedral', 'gate', 'horde', 'wild', 'road', 'knightgrave', 'origin', 'remnant',
] as const;
const lords = { famished: famishedSite, plague: plagueSite };
const lordKinds = Object.keys(lords) as (keyof typeof lords)[];
const buildingKinds = Object.keys(BUILD_DEFS) as BuildingType[];
export const PLACE_KINDS = [...new Set([...DEFAULT_KINDS, ...lordKinds, ...buildingKinds])];
type Kind = typeof PLACE_KINDS[number];
type Point = { x: number; y: number };
export interface SurveyOptions {
  kind?: string;
  material?: 'stone' | 'wood' | 'log';
  minEnemies?: number;
  minBuildings?: number;
  offset?: number;
  limit?: number;
}

interface Landmark extends Point {
  id: string;
  name: string;
  kind: Kind;
  r: number;
  material?: string;
  angle?: number;
  miasma?: number;
  special?: string;
  entrances?: ReturnType<typeof entrances>;
  home?: boolean;
  /** 場所が属する集落の ID を格納する。 */
  sid?: number;
  /** 垣をめぐらせた家の建物 ID。 */
  houseId?: number;
  /** 集落の発展段階を 1〜4 で表す。廃村は 0 とする。 */
  stage?: number;
  stageName?: string;
  model?: ReturnType<typeof modelOf>;
  tier?: number;
  trees?: number;
}
export interface Place extends Landmark {
  biome: string;
  wild: number;
  buildings: number;
  remnants?: number;
  types: string[];
  residents: number;
  enemies: number;
}

// 名前のない場所は同じ地点を後から指定できるように、グリッドのインデックスを ID に使う。
const STEP = 200, COLS = Math.floor(WORLD_W / STEP), ROWS = Math.floor(WORLD_H / STEP);
function cell(index: number): Point {
  return { x: (index % COLS + 0.5) * STEP, y: (Math.floor(index / COLS) + 0.5) * STEP };
}

function middle<T>(xs: T[]) { return xs[Math.floor(xs.length / 2)]; }
export const PLACE_ID = /^(?:home|gate|holy|famished|plague|site:\d+(?::(?:gate|breach))?|(?:village|building|bridge|river|lake|road|forest|hill|wild):\d+)$/;

/** 生成時の柵の向きから門と破れ目の座標を求める。門の外に立つ番人の座標とは異なる。 */
function entrances(s: Site) {
  const e = s.enclosure;
  if (!e) return;
  const point = (key: 'gate' | 'breach') => ({
    id: `site:${s.id}:${key}`, ...onRing(s, e[key], e.r),
  });
  return { gate: point('gate'), breach: point('breach') };
}

/** 世界の更新で ID の採番が変わっても、シーンで建てた建物を同じ名前で参照する。 */
export const BUILT = /^built:[\p{L}\p{N}_-]{1,40}$/u;

export function sceneBuilding(g: Game, ref: number | string) {
  if (typeof ref === 'number') return g.building(ref);
  const id = ref.startsWith('building:') ? Number(ref.slice(9)) : g.captureBuildings?.get(ref);
  return id == null ? undefined : g.building(id);
}

/** シーンの準備で座標を調整しても元の集落や建物が移動しないよう、座標のコピーを返す。 */
export function place(g: Game, id: string): Point {
  const w = g.world;
  const [kind, index, part] = id.split(':'), i = Number(index);
  let p: Point | undefined;
  if (PLACE_ID.test(id)) switch (kind) {
    case 'home': p = g.home; break;
    case 'gate': p = g.home.gates[0]; break;
    case 'holy': p = w.holy; break;
    case 'famished': case 'plague': {
      const s = lords[kind](g);
      if (s) p = { x: s.sourceX, y: s.sourceY };
      break;
    }
    case 'village': p = g.settlement(i); break;
    case 'site': {
      const s = w.sites[i];
      if (s) p = part === 'gate' || part === 'breach' ? entrances(s)?.[part] : s;
      break;
    }
    case 'building': p = g.building(i); break;
    case 'bridge': p = w.bridges[i]; break;
    case 'river': p = middle(w.rivers[i]?.pts ?? []); break;
    case 'lake': p = w.lakes[i]; break;
    case 'road': p = middle(w.oldRoads[i] ?? []); break;
    case 'forest': case 'hill': case 'wild':
      if (i < COLS * ROWS) {
        const q = cell(i);
        if (kind === 'wild' || w.biomeAt(q.x, q.y) === (kind === 'forest' ? B_FOREST : B_HIGH)) p = q;
      }
  }
  if (!p) throw new MissingSubject(`場所「${id}」がない。survey でこのシードの ID を確認してください。`);
  return { x: p.x, y: p.y };
}

function terrain(g: Game, kind: Kind): Landmark[] {
  const w = g.world, points: (Landmark & { score: number })[] = [];
  const forest = B_FOREST, high = B_HIGH, wild = wildAt;
  for (let i = 0; i < COLS * ROWS; i++) {
    const { x, y } = cell(i), biome = w.biomeAt(x, y), id = `${kind}:${i}`;
    if (kind === 'forest' && biome === forest) {
      let trees = 0;
      w.eachPropNear(x - 100, y - 100, x + 100, y + 100, j => {
        const t = w.props[j];
        if (t.kind === 'tree' && !t.hidden && (t.x - x) ** 2 + (t.y - y) ** 2 < 100 ** 2) trees++;
      });
      if (trees) points.push({ id, kind, x, y, r: 100, name: '深い森', trees, score: trees });
    } else if (kind === 'hill' && biome === high) {
      points.push({ id, kind, x, y, r: 150, name: '高地', score: w.terrain.hAt(x, y) });
    } else if (kind === 'wild') {
      const score = wild(g, x, y);
      if (score > 0.3) points.push({ id, kind, x, y, r: 150, name: '穢れた野', score });
    }
  }
  // 森は木の数、高地は標高、野は穢れの濃さで候補を選び、近接する候補を除外する。
  const spots: Landmark[] = [];
  for (const { score: _, ...q } of points.sort((a, b) => b.score - a.score)) {
    if (!spots.some(p => (p.x - q.x) ** 2 + (p.y - q.y) ** 2 < (STEP * 3) ** 2)) spots.push(q);
  }
  return spots;
}

function settlements(g: Game, kind: 'village' | 'holy' | 'ruin'): Landmark[] {
  return g.settlements.filter(s => kind === 'ruin' ? s.fallen : !s.fallen && !!s.holy === (kind === 'holy')).map(s => {
    const t = tier(g, s);
    return {
      kind, id: s.holy ? 'holy' : `village:${s.id}`, name: s.name, x: s.x, y: s.y, sid: s.id, home: s === g.home,
      r: reachR(s), stage: t.index + 1, stageName: t.name,
    };
  });
}

/** 建物の種類が同じでも、聖堂の格で名前と描画モデルが変わる。 */
export function buildingAppearance(b: Building) {
  const tier = b.type === 'chapel' ? chapelTier(b) : b.type === 'smithy' ? b.tier ?? 1 : undefined;
  return { model: modelOf(b), tier };
}

function landmarks(g: Game, kind: Kind): Landmark[] {
  const w = g.world;
  if (kind === 'gate' || kind === 'remnant' || Object.hasOwn(BUILD_DEFS, kind)) {
    return g.buildings.filter(b => {
      if (kind === 'gate') return isGate(b.type);
      if (kind === 'remnant') return isRemnant(b.type);
      return b.type === kind;
    }).map(b => ({
      kind, id: `building:${b.id}`, name: `${g.settlement(b.sid)?.name ?? ''}の${nameOf(b)}`, ...buildingAppearance(b),
      x: b.x, y: b.y, sid: b.sid, houseId: b.house, r: Math.ceil(Math.hypot(b.w, b.d) / 2),
    }));
  }
  switch (kind) {
    case 'holy': case 'village': return settlements(g, kind);
    // 町の中心から離れた穢れの元で戦う。出現前から実際の戦場を下見できるようにする。
    case 'famished': case 'plague': {
      const s = lords[kind](g);
      return s ? [{ kind, id: kind, name: lordName(g, s), x: s.sourceX, y: s.sourceY, r: s.r, miasma: miasma(g, s) }] : [];
    }
    case 'bridge':
      return w.bridges.map((b, i) => ({
        kind, id: `bridge:${i}`, name: { log: '丸木橋', wood: '木橋', stone: '石橋' }[b.kind], material: b.kind,
        x: b.x, y: b.y, r: b.half, angle: Math.round(b.ang * 180 / Math.PI),
      }));
    case 'river': case 'road': {
      const paths = kind === 'river' ? w.rivers.map(v => v.pts) : w.oldRoads;
      return paths.flatMap((path, i) => {
        const p = middle(path);
        return p ? [{ kind, id: `${kind}:${i}`, x: p.x, y: p.y, r: 120, name: kind === 'river' ? '川' : '古い街道' }] : [];
      });
    }
    case 'lake': return w.lakes.map(({ x, y, r }, i) => ({ kind, id: `lake:${i}`, name: '湖', x, y, r }));
    case 'horde':
      return g.undead.filter(u => u.hp > 0 && u.deadT <= 0).map(u => ({
        kind, id: `enemy:${u.id}`, name: u.kind, x: u.x, y: u.y, r: 140,
      }));
    case 'forest': case 'hill': case 'wild': return terrain(g, kind);
    default: {
      const sites = w.sites.filter(s => s.kind === kind).map(s => ({
        kind, id: `site:${s.id}`, name: s.name, special: s.special, x: s.x, y: s.y, r: s.r,
        miasma: miasma(g, s), entrances: entrances(s),
      }));
      return kind === 'ruin' ? [...settlements(g, kind), ...sites] : sites;
    }
  }
}

function describe(g: Game, p: Landmark): Place {
  const near = (q: Point) => (p.x - q.x) ** 2 + (p.y - q.y) ** 2 <= Math.max(p.r, 140) ** 2;
  const village = p.stage != null;
  // 残骸も isStanding を満たすが、集落の規模や minBuildings の集計から除く。
  const nearby = g.buildings.filter(b => isStanding(b) && (village ? b.sid === p.sid : near(b)));
  const bs = nearby.filter(b => !isRemnant(b.type));
  const residents = g.residents.filter(r => r.alive && (village ? r.sid === p.sid : near(r))).length;
  const enemies = g.undead.filter(u => u.hp > 0 && u.deadT <= 0 && near(u)).length;
  return {
    ...p, biome: BIOME_NAMES[g.world.biomeAt(p.x, p.y)], wild: Math.round(wildAt(g, p.x, p.y) * 1000) / 1000,
    remnants: nearby.length - bs.length || undefined,
    buildings: bs.length, types: [...new Set(bs.map(b => b.type))], residents, enemies,
  };
}

/** 種類を指定しなければ、各種類の最初の候補を先に返す。 */
export function survey(g: Game, options: SurveyOptions = {}): Place[] {
  if (!options || typeof options !== 'object' || Array.isArray(options)) throw new Error('survey はオブジェクトで指定してください。');
  for (const k of Object.keys(options)) {
    if (!['kind', 'material', 'minEnemies', 'minBuildings', 'limit', 'offset'].includes(k)) throw new Error(`survey.${k} は使えません。`);
  }
  const { kind, material, minEnemies = 0, minBuildings = 0, limit = 12, offset = 0 } = options;
  const kinds = kind === undefined ? DEFAULT_KINDS : PLACE_KINDS.filter(k => k === kind);
  if (!kinds.length) throw new Error(`survey.kind は ${PLACE_KINDS.join(' / ')} から選んでください。`);
  if (material !== undefined && (!['stone', 'wood', 'log'].includes(material) || (kind && kind !== 'bridge'))) {
    throw new Error('survey.material は橋の種類（stone / wood / log）を指定します。');
  }
  for (const [key, v] of Object.entries({ minEnemies, minBuildings, limit, offset })) {
    if (!Number.isSafeInteger(v) || v < 0 || (key === 'limit' && (v < 1 || v > 200))) {
      throw new Error(`survey.${key} は${key === 'limit' ? '1〜200' : '0以上'}の整数で指定してください。`);
    }
  }
  const prior = g.wild;
  try {
    const groups = kinds.filter(k => !material || k === 'bridge').map(k => {
      const list = landmarks(g, k).filter(p => !material || p.material === material).map(p => describe(g, p))
        .filter(p => p.enemies >= minEnemies && p.buildings >= minBuildings);
      if (k === 'village') list.sort((a, b) => b.buildings - a.buildings);
      if (k === 'bridge' || k === 'road') list.sort((a, b) => b.wild - a.wild);
      if (k === 'horde') {
        const groups: Place[] = [];
        for (const p of list.sort((a, b) => b.enemies - a.enemies)) {
          if (!groups.some(q => (q.x - p.x) ** 2 + (q.y - p.y) ** 2 < p.r ** 2)) groups.push(p);
        }
        return groups;
      }
      return list;
    });
    const out: Place[] = [];
    for (let i = 0; groups.some(group => i < group.length) && out.length < offset + limit; i++) {
      for (const list of groups) if (list[i]) out.push(list[i]);
    }
    return out.slice(offset, offset + limit);
  } finally {
    // wildAt は穢れのグリッドを遅延生成する。探索の有無で最初のフレームが変わらないように元の状態に戻す。
    g.wild = prior;
  }
}
