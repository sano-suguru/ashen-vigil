// 寄り道では先に人や物の動線を引く。丸い広場に統一すると、行列と屋内の作業台で立ち位置が変わらなくなる。
import { type Build, type Pt, type SiteDef, RELICS, G_OLDROAD, G_PAVE, G_ROAD } from '../site';
import type { SpotLook } from '../../zone';
import { G_FORD } from '../../surface';
import { REMNANT } from '../../land/remnantset';
import { FIELDSET as F } from '../../land/fieldset';
import { MARSHSET as M } from '../../land/marshset';
import { HIGHSET as H } from '../../land/highset';
import { CITYSET as C } from '../../land/cityset';

export type ObjectAt = readonly [kind: string, v: number];
type Action = {
  when?: string; unless?: string; r?: number; dir?: number; again?: boolean;
  /** true の場合は、使う前と同じ姿のままその場に残す。 */
  before?: ObjectAt | true; after?: ObjectAt | true; other?: ObjectAt | true;
};
export const remnant = (k: keyof typeof REMNANT): ObjectAt => ['remnantset', REMNANT[k]];
export const field = (k: keyof typeof F): ObjectAt => ['fieldset', F[k]];
export const marsh = (k: keyof typeof M): ObjectAt => ['marshset', M[k]];
export const high = (k: keyof typeof H): ObjectAt => ['highset', H[k]];
export const city = (k: keyof typeof C): ObjectAt => ['cityset', C[k]];
export const relic = (k: keyof typeof RELICS): ObjectAt => ['relic', RELICS[k]];
export type Room = readonly [x: number, y: number, radius: number, width?: number, depth?: number, direction?: number];
type Band = readonly [room: string, group: number, rank?: number, guard?: string];

type Place = string | ((s: Scene) => Pt);

export interface Plan {
  rooms: Readonly<Record<string, Room>>;
  links: SiteDef['links'];
  /** 残っている群れだけ。待ち伏せや、物を動かすと来るものは set に置く。 */
  bands: readonly Band[];
  /** 櫃を見つける場所。怪しい物を動かした後だけ見える物もある。 */
  coffers: readonly (readonly [where: Place, tier: 1 | 2 | 3, when?: string, id?: string])[];
  /** 部屋の一角、または墓標の列の空席など決まった位置を持つ読み物。 */
  notes: readonly [Place, Place?];
  /** わざわざ道を塞ぐのは、何かを閉じ込めた所だけ。 */
  seal?: string;
  /** 下への階段。倒す相手がいない場合は通行に必要な印か、初めから開通なら空文字。 */
  stair?: string;
  /** 別の部屋で会う、あるいは呼ばれるまで出てこない持ち主。 */
  holder?: string;
  wake?: string;
  /** 部屋の中心の作業を見せる間。汎用の家具は入れない。 */
  spare?: readonly string[];
  dark?: number;
  set(s: Scene): void;
}

/** 建物内の箱型の部屋、崖の張り出しなど。丸い間と組み合わせて使う。 */
export function cut(b: Build, plan: Plan, id: string): boolean {
  const [, , , w, h, angle] = plan.rooms[id];
  if (w === undefined || h === undefined) return false;
  const p = b.stage(id);
  b.c.box(p.x, p.y, w, h, angle === undefined ? 0 : b.dir(id, 'in') + angle, b.z.indoor ? 1.7 : 11);
  return true;
}

export class Scene {
  constructor(readonly b: Build, readonly o: { foes: readonly (readonly string[])[] }) {}
  coffer(place: Place, tier: number, when?: string, id?: string): void {
    if (typeof place === 'string') this.b.chest(place, tier, { when, id });
    else {
      const p = place(this);
      this.b.chest(this.b.z.near(p.x, p.y, 13), tier, { when, id });
    }
  }
  note(place: Place, id: string): void {
    this.b.note(typeof place === 'string' ? place : place(this), id);
  }
  at(id: string, x = 0, y = 0): Pt {
    const s = this.b.stage(id);
    return { x: s.x + x, y: s.y + y };
  }
  /** a から d に向き、先へ u、右へ v。道を反転しても出入口や狙う方向が揃う。 */
  across(a: string, d: string, u: number, v = 0): Pt {
    const p = this.b.stage(a), t = this.b.dir(a, d), c = Math.cos(t), s = Math.sin(t);
    return { x: p.x + c * u - s * v, y: p.y + s * u + c * v };
  }
  between(a: string, d: string, t: number): Pt {
    const seq = this.b.link(a, d);
    return seq[Math.round((seq.length - 1) * t)];
  }
  mark(id: string, at: Pt): Pt {
    const p = this.b.z.near(at.x, at.y, 5);
    this.b.z.marks.set(id, p);
    return p;
  }
  earth(room: string, ground: number, r?: number): void {
    const p = this.b.stage(room);
    this.b.c.patch(p.x, p.y, r ?? p.r, ground, [G_ROAD, G_OLDROAD, G_PAVE]);
  }
  /** 地下や土手の浅瀬。既に通路を掘ったセルだけで水面・岸・足の沈みを一致させる。 */
  ford(p: Pt, halfWidth: number, halfHeight: number, depth: number, fray = 3) {
    const { z, c } = this.b, w = z.water;
    const x = halfWidth + 30, y = halfHeight + 30;
    c.cells(p.x - x, p.y - y, p.x + x, p.y + y, (px, py, k) => {
      if (!c.open[k]) return;
      const dx = Math.abs(px - p.x) - halfWidth, dy = Math.abs(py - p.y) - halfHeight;
      const edge = Math.max(-depth, Math.max(dx, dy) + (Math.sin(px * 0.034 + py * 0.12) + 0.61 * Math.cos(py * 0.068 - px * 0.16)) * fray);
      if (edge < w.edge[k]) w.edge[k] = edge;
      if (edge < 16) w.dry[k] = 0;
      if (edge < 0) { z.ground[k] = G_FORD; w.shoal[k] = 1; }
    });
  }
  /** 遠くの灯から部屋の大きさが分かるように、火と天井の穴とを分ける。 */
  light(p: Pt, r = 196, rgb: readonly [number, number, number] = [1, 0.58, 0.28], height = 18): void {
    this.b.light(p.x, p.y, r, height, rgb, { k: 1.08, fire: height < 46, flicker: height < 46 ? 0.5 : 0, soft: height >= 46 });
  }
  well(p: Pt, r = 226): void { this.light(p, r, [0.61, 0.77, 0.85], 80); }
  set(o: ObjectAt, p: Pt, a = 0): void {
    const b = this.b;
    if (!b.z.fits(p.x, p.y, 5)) return;
    b.put(o[0], o[1], p.x, p.y, a);
    b.clear.push({ ...p, r: 38 });
  }
  /** 足を取らない物。 */
  scatter(o: ObjectAt, p: Pt, a?: number): void {
    this.b.decor(o[0], o[1], p.x, p.y, a);
  }
  /** 壁際の列。中央に通り道を空ける。 */
  rows(room: string, to: string, item: ObjectAt, n: number, pitch: number, gap: number, across = false): void {
    const a = this.b.dir(room, to) + (across ? 0 : -Math.PI / 2);
    for (const side of [-1, 1]) for (let i = 0; i < n; i++) {
      const at = this.across(room, to, (i - (n - 1) / 2) * pitch, gap * side);
      this.set(item, at, a + (side === 1 ? Math.PI : 0));
    }
  }
  action(id: string, at: string | Pt, label: string, item: ObjectAt, o: Action = {}): Pt {
    const b = this.b, q = typeof at === 'string' ? b.stage(at) : at, p = b.z.near(q.x, q.y, 9);
    const look = (model?: ObjectAt | true): SpotLook | undefined =>
      model ? [...(model === true ? item : model), o.dir ?? 0] : undefined;
    b.spot(o.again ? 'handle' : 'work', p, label, {
      id, r: o.r ?? 31, when: o.when, unless: o.unless,
      look: look(item), before: look(o.before), after: look(o.after), other: look(o.other),
    });
    b.clear.push({ ...p, r: 44 });
    return p;
  }
  wake(room: string | Pt, key: string, band: number | readonly string[], rank = 0): void {
    this.b.pack(room, typeof band === 'number' ? this.o.foes[band] : band, { wake: key, rank, r: 48 });
  }
}
