// 撮影カメラ。座標指定と追従を同じ「その時点の焦点」に直してから、次の焦点まで補間する。
// 画面の高さに対する騎士の背丈を frame とする（通常の Camera.fit と同じ）。角度指定だけは度。
import { lerp, smoothstep } from '../core/math';
import { WORLD_H, WORLD_W } from '../game/constants';
import type { Game } from '../game/game';
import { undeadZ } from '../game/height';
import type { Body, NpcKnight, Resident, Undead } from '../game/types';
import { BEAST } from '../game/undead';
import { heroPose, poseOf } from '../game/watch';
import { brokenBridgeOf, deckLift } from '../render/bridges';
import { CAM_BASE, FRAME_STD, type Camera } from '../render/camera';
import { clampCam } from '../render/renderer';
import { SQ } from '../render/stack';
import { MissingSubject, place, PLACE_ID } from './survey';

interface View {
  target?: string | string[];
  x?: number;
  y?: number;
  dx?: number;
  dy?: number;
  angle?: number;
  frame?: number;
  /** 画面内で焦点を置く位置。左上が [0,0]、右下が [1,1]。 */
  anchor?: [number, number];
  /** frame を上限として、指定した全員が収まるまで引く。 */
  fit?: boolean;
  /** enemies と battle で追う範囲（ワールド座標）。 */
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
  /** 追跡中に姿を消した対象。 */
  lost?: string[];
  clamped: boolean;
  /** 移動中の両端のうち、追従先が消えた時に使う補間前の焦点だけを残す。 */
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
      if (!targets.length || targets.length > 256 || !targets.every(t => typeof t === 'string' && (ACTOR.test(t) || PLACE_ID.test(t)))) {
        throw new Error(`${name} は hero, battle, enemies, enemy:番号, resident:番号, npc:番号, survey の ID またはその配列です。`);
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

/** 角度などを一つ上書きしたら、既存のキーでもその項目を固定する。ほかの動きは残す。 */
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

/** 集団を含む移動では、出入りで焦点が跳ねないよう、最初から少し遅れて追う。 */
export function cameraLag(spec: CameraSpec): number {
  if (spec.lag != null) return spec.lag;
  const group = (name?: string) => name === 'enemies' || name === 'battle';
  const follows = ({ target }: View) => Array.isArray(target) ? target.some(group) : group(target);
  return follows(spec) || spec.keys?.some(follows) ? 0.13 : 0;
}

export type Actor = Body | Resident | NpcKnight | Undead;
type Point = { x: number; y: number; z: number };
type Subject = Point & { half: number };

/** 見張り台・橋・空中では足元の高さを足す。姿勢による背丈は目安。 */
export function actorPoint(g: Game, a: Actor, time: number): Subject {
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
      // 戦闘は主人公を重くして、倒れた敵が群れから抜けても焦点が飛びにくくする。
      if (id === 'battle') list.push(...Array<Subject>(4).fill(actorPoint(g, g.body, time)));
      const p = id === 'battle' ? g.body : list[0] ?? g.body;
      const before = list.length;
      for (const u of g.undead) {
        if (u.hp > 0 && u.deadT <= 0 && (u.x - p.x) ** 2 + (u.y - p.y) ** 2 <= (v.radius ?? 120) ** 2) list.push(actorPoint(g, u, time));
      }
      if (id === 'enemies' && list.length === before) lost.push(id);
    } else if (ACTOR.test(id)) {
      const a = actor(g, id);
      if (a) list.push(actorPoint(g, a, time));
      else lost.push(id);
    } else if (id.startsWith('building:')) {
      // 木門が石門に建て替わると、元の建物は一覧から消える。
      const b = g.building(Number(id.split(':')[1]));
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

/** 次のキーで指定しなかった項目を引き継ぐ。位置を座標で指定したらそれまでの追従を切る。 */
function span(spec: CameraSpec, time: number): [CameraKey, CameraKey, number] {
  let a: CameraKey = { ...spec, time: 0 };
  for (const key of spec.keys ?? []) {
    const b = { ...a, ...key };
    if (key.x != null) delete b.target;
    if (key.target != null) { delete b.x; delete b.y; }
    // 350°→10° は短い向きに回す。一周以上回す時は 360° 以降（逆回しなら負の角度）を直接指定する。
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
    // 投影してから、左右・上下それぞれに必要な余白を調べる。高さ、角度、画面の縦横比を含める。
    cam.jump(x, y);
    let k = 1;
    for (const p of points) {
      const q = cam.toScreen(p.x, p.y, p.z), r = p.half * cam.zoom;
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

/** 1/60 秒の進行ごとに呼ぶ。描画の有無で追従の遅れは変わらない。撮影ページでは DPR=1。 */
export function applyCamera(g: Game, cam: Camera, spec: CameraSpec, time: number, previous?: CameraState): CameraState {
  const [a, b, t] = span(spec, time);
  const angle = lerp(a.angle ?? CAM_BASE / DEG, b.angle ?? CAM_BASE / DEG, t);
  cam.angle = angle * DEG;
  cam.rotIndex = (Math.round((angle - CAM_BASE / DEG) / 45) % 8 + 8) % 8;
  const lost: string[] = [];
  // 補間済みの位置を毎回始点に使うと、追従先が消えた瞬間に移動が加速する。
  // キーをまたぐ時は前の終点が次の始点になる。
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
  // 復元したコマで追従の遅れを二度進めない。
  const k = previous?.time === time ? 0 : lag && previous && time > previous.time ? 1 - Math.exp(-(time - previous.time) / lag) : 1;
  const between = (q: 'x' | 'y' | 'z' | 'u' | 'v' | 'gz' | 'frame') => lerp(start[q], end[q], t);
  const follow = (q: 'x' | 'y' | 'gz' | 'frame', d = 0) => {
    const to = between(q) + d;
    return !previous || k === 1 ? to : lerp(previous[q], to, k);
  };
  cam.frame = follow('frame');
  cam.fit(cam.h);
  // 寄せながら回っても、体を置く画面内の割合を保つ。縦方向は見下ろす角度で短くなっている。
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
