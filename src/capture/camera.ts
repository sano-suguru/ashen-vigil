// 固定座標と追従対象を現在のワールド座標に変換し、キーフレーム間でカメラの焦点を補間する。
// frame は Camera.fit と同じく騎士の身長が画面の高さに占める割合を表す。angle は度で指定する。
import { lerp, smoothstep } from '../core/math';
import { WORLD_H, WORLD_W } from '../game/constants';
import type { Game } from '../game/game';
import { undeadZ } from '../game/height';
import type { Body, NpcKnight, Resident, Undead } from '../game/types';
import { BEAST } from '../game/undead';
import { heroPose, poseOf } from '../game/watch';
import { brokenBridgeOf, deckLift } from '../render/bridges';
import { CAM_BASE, FRAME_STD, type Camera } from '../render/camera';
import { bossLook, clampCam } from '../render/renderer';
import { SQ } from '../render/stack';
import { BUILT, MissingSubject, place, PLACE_ID, sceneBuilding } from './survey';

interface View {
  target?: string | string[];
  x?: number;
  y?: number;
  dx?: number;
  dy?: number;
  angle?: number;
  frame?: number;
  /** 焦点の画面座標を左上 [0,0]、右下 [1,1] に正規化して指定する。 */
  anchor?: [number, number];
  /** frame を上限に、指定した被写体がすべて収まるようにズームアウトする。 */
  fit?: boolean;
  /** enemies と battle の追従範囲をワールド座標の半径で指定する。 */
  radius?: number;
}
export interface CameraKey extends View { time: number }
export interface CameraSpec extends View { lag?: number; keys?: CameraKey[] }
type Focus = { keyTime: number; x: number; y: number; gz: number; z: number; u: number; v: number; frame: number };
export interface CameraState {
  time: number;
  x: number;
  y: number;
  gz: number;
  angle: number;
  frame: number;
  target?: string | string[];
  /** 見失った追従対象の ID を記録する。 */
  lost?: string[];
  clamped: boolean;
  /** 追従対象が消えた場合に備えて、補間区間の始点と終点の焦点を個別に保持する。 */
  from?: Focus;
  to?: Focus;
}

const DEG = Math.PI / 180, MIN_FRAME = 0.015;
const LIMITS: Record<string, [number, number]> = {
  x: [0, WORLD_W], y: [0, WORLD_H], dx: [-WORLD_W, WORLD_W], dy: [-WORLD_H, WORLD_H],
  angle: [-3600, 3600], frame: [MIN_FRAME, 1], radius: [1, WORLD_W], lag: [0, 60], time: [0, 86400],
};
const ACTOR = /^(?:hero|battle|enemies|(?:enemy|resident|npc):\d+)$/;

function validateView(v: unknown, path: string, key: boolean): asserts v is View {
  if (!v || typeof v !== 'object' || Array.isArray(v)) throw new Error(`${path} はオブジェクトで指定してください。`);
  for (const [k, value] of Object.entries(v)) {
    const name = `${path}.${k}`;
    if (k === 'keys' && !key) continue;
    if (k === 'target') {
      const targets = Array.isArray(value) ? value : [value];
      if (!targets.length || targets.length > 256 || !targets.every(t => typeof t === 'string' && (ACTOR.test(t) || PLACE_ID.test(t) || BUILT.test(t)))) {
        throw new Error(`${name} は hero, battle, enemies, enemy:番号, resident:番号, npc:番号, built:名前, survey の ID またはその配列です。`);
      }
    } else if (k === 'anchor') {
      if (!Array.isArray(value) || value.length !== 2 || !value.every(n => Number.isFinite(n) && n >= 0 && n <= 1)) {
        throw new Error(`${name} は 0〜1 の [横, 縦] で指定してください。`);
      }
    } else if (k === 'fit') {
      if (typeof value !== 'boolean') throw new Error(`${name} は true か false で指定してください。`);
    } else if (Object.hasOwn(LIMITS, k) && k !== (key ? 'lag' : 'time')) {
      const [lo, hi] = LIMITS[k];
      if (typeof value !== 'number' || !Number.isFinite(value) || value < lo || value > hi) {
        throw new Error(`${name} は ${lo}〜${hi} の数で指定してください。`);
      }
    } else throw new Error(`${name} は使えません。`);
  }
  if (('x' in v) !== ('y' in v) || ('x' in v && 'target' in v)) {
    throw new Error(`${path} の焦点は x と y の組か、target の一方を指定してください。`);
  }
}

export function validateCamera(spec: unknown): asserts spec is CameraSpec {
  validateView(spec, 'camera', false);
  if (!('keys' in spec)) return;
  if (!Array.isArray(spec.keys) || spec.keys.length > 1024) throw new Error('camera.keys は1024件までの配列です。');
  let last = -1;
  for (const [i, key] of spec.keys.entries()) {
    validateView(key, `camera.keys[${i}]`, true);
    if (!('time' in key) || typeof key.time !== 'number' || key.time <= last) {
      throw new Error(`camera.keys[${i}].time に秒を指定し、時刻が増える順に並べてください。`);
    }
    last = key.time;
  }
}

/** 上書きした項目だけを既存の全キーフレームで固定し、ほかのカメラワークを維持する。 */
export function mergeCamera(base: CameraSpec, patch?: CameraSpec): CameraSpec {
  if (!patch) return base;
  validateCamera(patch);
  const result = { ...base, ...patch };
  if (patch.target != null) { delete result.x; delete result.y; }
  if (patch.x != null) delete result.target;
  if (base.keys && !patch.keys) {
    const overrides = new Set(Object.keys(patch));
    if (patch.target != null || patch.x != null) for (const k of ['target', 'x', 'y']) overrides.add(k);
    result.keys = base.keys.map(({ time, ...key }) => ({
      time, ...Object.fromEntries(Object.entries(key).filter(([k]) => !overrides.has(k))),
    }));
  }
  return result;
}

/** 集団を追う時は、敵の出入りで焦点が急に動かないよう、最初から追従に遅延を加える。 */
export function cameraLag(spec: CameraSpec): number {
  if (spec.lag != null) return spec.lag;
  const group = (name?: string) => name === 'enemies' || name === 'battle';
  const follows = ({ target }: View) => Array.isArray(target) ? target.some(group) : group(target);
  return follows(spec) || spec.keys?.some(follows) ? 0.13 : 0;
}

export type Actor = Body | Resident | NpcKnight | Undead;
type Point = { x: number; y: number; z: number };
type Subject = Point & { half: number; extent?: number };

// 主の頭・脚の位置は胴体の高さ half から、画面端の余白は腕や鼻先まで含めた半径 extent から求める。
// 攻撃中や横を向いたときも収まるよう全姿勢のボクセルの投影範囲を使う（capture-lord.test.ts）。
function lordSize(a: Undead) {
  if (a.form === 'famished') return { half: 35, extent: 68 };
  if (a.form === 'plague') return { half: 23, extent: 62 };
  const scale = (a.boss && bossLook(a.boss)?.scale) || 1;
  return { half: 22 * scale, extent: 36 * scale };
}

/** 見張り台・橋・空中では足元の高さを加算する。姿勢による身長の変化は概算する。 */
export function actorPoint(g: Game, a: Actor, time: number, purpose: 'inspect' | 'follow' = 'inspect'): Subject {
  const corpse = 'offhand' in a && a.dead && g.lifeOver ? g.corpses.find(c => c.rid === a.rid) : undefined;
  const pose = 'offhand' in a ? heroPose(g) : 'job' in a ? poseOf(g, a) : null;
  const { x, y } = corpse ?? pose ?? a;
  let z = pose?.z ?? deckLift(g.world.bridges, x, y);
  const bb = g.world.brokenBridge;
  if (bb && !pose && !z && Math.abs(x - bb.x) < bb.half + 100 && Math.abs(y - bb.y) < bb.half + 100) {
    const b = brokenBridgeOf(bb);
    z = deckLift([g.world.sites[bb.siteId].purified ? b.as : b.asShut], x, y);
  }
  if ('kind' in a && a.deadT <= 0) z += undeadZ(a, BEAST.hop, time);
  if ('kind' in a && a.deadT <= 0 && a.kind === 'sourcelord') {
    const size = lordSize(a);
    return { x, y, z: z + size.half, ...size };
  }
  // 地面から這い出す演出がない死者は、起きる直前まで伏せた姿で描かれる。
  // 遮蔽は低い位置で調べる。カメラは立ち上がった時に跳ねないよう、立った時の高さで追う。
  if (purpose === 'inspect' && 'kind' in a && a.rising && !a.emerge) return { x, y, z: z + 5, half: 5, extent: 15 };
  if (corpse?.carrier != null) z += 15;
  const half = ('dead' in a && a.dead) || ('down' in a && a.down) || ('kind' in a && a.deadT > 0) ? 5 : 15;
  return { x, y, z: z + half, half };
}

export function actor(g: Game, id: string): Actor | undefined {
  if (!ACTOR.test(id)) return;
  const [kind, index] = id.split(':'), i = Number(index);
  if (id === 'hero') return g.body;
  if (kind === 'enemy') return g.undead.find(u => u.id === i);
  if (kind === 'npc') return g.npc(i);
  if (kind === 'resident') {
    if (i === g.heroRid) return g.body;
    const r = g.resident(i);
    return r?.job === 'knight' ? g.npcs.find(n => n.rid === i) ?? r : r;
  }
}

function subjects(g: Game, v: View, lost: string[], time: number): Subject[] {
  if (v.x != null) return [{ x: v.x, y: v.y!, z: 0, half: 0 }];
  const list: Subject[] = [], ids = Array.isArray(v.target) ? v.target : [v.target ?? 'hero'];
  for (const id of ids) {
    if (id === 'battle' || id === 'enemies') {
      // battle では主人公の重みを増やし、敵が倒れた時の焦点移動を抑える。
      if (id === 'battle') list.push(...Array<Subject>(4).fill(actorPoint(g, g.body, time, 'follow')));
      const p = id === 'battle' ? g.body : list[0] ?? g.body;
      const before = list.length;
      for (const u of g.undead) {
        if (u.hp > 0 && u.deadT <= 0 && (u.x - p.x) ** 2 + (u.y - p.y) ** 2 <= (v.radius ?? 120) ** 2) list.push(actorPoint(g, u, time, 'follow'));
      }
      if (id === 'enemies' && list.length === before) lost.push(id);
    } else if (ACTOR.test(id)) {
      const a = actor(g, id);
      if (a) list.push(actorPoint(g, a, time, 'follow'));
      else lost.push(id);
    } else if (id.startsWith('building:') || BUILT.test(id)) {
      // 木門が石門に建て替わると、元の建物は一覧から消える。
      const b = sceneBuilding(g, id);
      if (b) list.push({ x: b.x, y: b.y, z: 0, half: 0 });
      else lost.push(id);
    } else {
      list.push({ ...place(g, id), z: 0, half: 0 });
      if (v.fit && (id === 'home' || id === 'holy' || id.startsWith('village:'))) {
        const s = id === 'home' ? g.home : id === 'holy' ? g.settlements.find(s => s.holy) : g.settlement(Number(id.split(':')[1]));
        if (s) for (const b of g.bOf(s)) list.push({ x: b.x, y: b.y, z: 12, half: Math.max(25, Math.hypot(b.w, b.d) / 2) });
      }
    }
  }
  return list;
}

/** 省略した項目は前のキーフレームから引き継ぐ。固定座標を指定すると追従を解除する。 */
function span(spec: CameraSpec, time: number): [CameraKey, CameraKey, number] {
  let a: CameraKey = { ...spec, time: 0 };
  for (const key of spec.keys ?? []) {
    const b = { ...a, ...key };
    if (key.x != null) delete b.target;
    if (key.target != null) { delete b.x; delete b.y; }
    // 350°→10° は最短方向に回転する。一周以上回す場合は 360° 以上か負の角度を指定する。
    if (b.angle != null && key.angle != null && key.angle >= 0 && key.angle < 360 && key.time > 0) {
      const from = a.angle ?? CAM_BASE / DEG;
      b.angle += 360 * Math.round((from - b.angle) / 360);
    }
    if (time < key.time) return [a, b, smoothstep(a.time, key.time, time)];
    a = b;
  }
  return [a, a, 0];
}

function aim(g: Game, cam: Camera, key: CameraKey, lost: string[], time: number): Focus | undefined {
  const points = subjects(g, key, lost, time);
  if (!points.length) return;
  let x = 0, y = 0, z = 0;
  for (const p of points) { x += p.x; y += p.y; z += p.z + cam.groundAt(p.x, p.y); }
  x = x / points.length + (key.dx ?? 0);
  y = y / points.length + (key.dy ?? 0);
  const gz = cam.groundAt(x, y);
  z = z / points.length - gz;
  const [u, v] = key.anchor ?? [0.5, 0.5];
  cam.lift = 0;
  cam.frame = key.frame ?? FRAME_STD;
  cam.fit(cam.h);
  if (key.fit) {
    // 高さ・角度・アスペクト比を反映した画面座標から、上下左右に必要な余白を求める。
    cam.jump(x, y);
    let k = 1;
    for (const p of points) {
      const q = cam.toScreen(p.x, p.y, p.z), r = (p.extent ?? p.half) * cam.zoom;
      const dx = q.x - cam.w / 2, dy = q.y + z * cam.zoom - cam.h / 2;
      if (r > dx) k = Math.min(k, u * cam.w * 0.9 / (r - dx));
      if (r > -dx) k = Math.min(k, (1 - u) * cam.w * 0.9 / (r + dx));
      if (r > dy) k = Math.min(k, v * cam.h * 0.9 / (r - dy));
      if (r > -dy) k = Math.min(k, (1 - v) * cam.h * 0.9 / (r + dy));
    }
    cam.frame = Math.max(MIN_FRAME, cam.frame * k);
  }
  return { keyTime: key.time, x, y, z, u, v, gz, frame: cam.frame };
}

/** 追従の遅延が描画頻度に依存しないよう 1/60 秒ごとに更新する。撮影ページの DPR は 1 に固定する。 */
export function applyCamera(g: Game, cam: Camera, spec: CameraSpec, time: number, previous?: CameraState): CameraState {
  const [a, b, t] = span(spec, time);
  const angle = lerp(a.angle ?? CAM_BASE / DEG, b.angle ?? CAM_BASE / DEG, t);
  cam.angle = angle * DEG;
  cam.rotIndex = (Math.round((angle - CAM_BASE / DEG) / 45) % 8 + 8) % 8;
  const lost: string[] = [];
  // 補間済みの位置を毎回始点に使うと、追従先が消えた瞬間に移動が加速する。
  // キーフレームをまたぐ時は前の区間の終点を次の始点にする。
  const focus = (key: CameraKey) => aim(g, cam, key, lost, time) ??
    (previous?.from?.keyTime === key.time ? previous.from : previous?.to?.keyTime === key.time ? previous.to : undefined);
  const start = focus(a) ?? (previous && {
    keyTime: a.time, x: previous.x, y: previous.y, gz: previous.gz, frame: previous.frame, z: 0, u: 0.5, v: 0.5,
  });
  const to = t ? focus(b) : undefined;
  if (!start || (!previous && lost.length)) {
    throw new MissingSubject(`camera.target に「${lost.join('、')}」が見つかりません。inspect で ID や radius を確認してください。途中で出現する対象は、出現時刻にキーを置き、次のキーで target を指定します。`);
  }
  const end = to ?? start;
  const lag = cameraLag(spec);
  // 復元した tick で追従を二重に更新しない。
  const k = previous?.time === time ? 0 : lag && previous && time > previous.time ? 1 - Math.exp(-(time - previous.time) / lag) : 1;
  const between = (q: 'x' | 'y' | 'z' | 'u' | 'v' | 'gz' | 'frame') => lerp(start[q], end[q], t);
  const follow = (q: 'x' | 'y' | 'gz' | 'frame', d = 0) => {
    const to = between(q) + d;
    return !previous || k === 1 ? to : lerp(previous[q], to, k);
  };
  cam.frame = follow('frame');
  cam.fit(cam.h);
  // ズームや回転中も被写体の画面座標を保つため、俯角による縦の圧縮を補正する。
  const d = cam.screenDirToWorld((0.5 - between('u')) * cam.w / cam.zoom, ((0.5 - between('v')) * cam.h / cam.zoom - between('z')) / SQ);
  const x = follow('x', d.x), y = follow('y', d.y);
  cam.x = x;
  cam.y = y;
  cam.gz = follow('gz');
  clampCam(cam);
  return {
    time, x: cam.x, y: cam.y, gz: cam.gz, angle, frame: cam.frame,
    from: a !== b && a.target ? start : undefined, to: b.target ? to : undefined,
    target: a.x != null ? undefined : a.target ?? 'hero',
    lost: lost.length ? [...new Set(lost)] : undefined,
    clamped: cam.x !== x || cam.y !== y || (k === 0 && !!previous?.clamped),
  };
}
