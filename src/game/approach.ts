// 建築中に辿れる、灯を傷つけた敵の足取り。来た街道から逆算すると、壁を迂回した列や地下の虫を取り違える。
import type { Foe } from './types';

export interface Footfall {
  x: number;
  y: number;
  /** 爪が地面から離れていた所や、地中に潜っていた間。 */
  air?: boolean;
  below?: boolean;
}
/** 曲がらない矢だけ。射手も灯も中心を狙うとは限らないので、実際に届いた一射の両端を残す。 */
export interface ArrowFlight {
  from: { x: number; y: number };
  to: { x: number; y: number };
}
export interface Incursion {
  kind: string;
  bout: number;
  damage: number;
  path: Footfall[];
  shot?: boolean;
  arrow?: ArrowFlight;
}

function step(f: Foe): Footfall {
  const p: Footfall = { x: Math.round(f.x), y: Math.round(f.y) };
  if (f.hidden) p.below = true;
  else if (f.z >= 5) p.air = true;
  return p;
}

const extent = 500;
export class Approaches {
  private tracks = new Map<number, Footfall[]>();
  private bites = new Map<number, Incursion>();

  constructor(private x: number, private y: number) {}

  // 大群の最中だけ。立ち止まった相手の古い足跡を押し流さない。
  watch(foes: Foe[]): void {
    for (const f of foes) {
      if (!f.horde || f.state === 'dead' || this.bites.has(f.id)) continue;
      const dx = this.x - f.x, dy = this.y - f.y;
      if (dx * dx + dy * dy > extent * extent) { this.tracks.delete(f.id); continue; }
      const path = this.tracks.get(f.id);
      if (!path) { this.tracks.set(f.id, [step(f)]); continue; }
      const q = path[path.length - 1], u = f.x - q.x, v = f.y - q.y;
      if (u * u + v * v < 100 && !!q.air === (!f.hidden && f.z >= 5) && !!q.below === !!f.hidden) continue;
      if (path.length >= 48) path.shift();
      path.push(step(f));
    }
  }

  /** 矢や投石が届く前に敵を押し返しても、放ったのは押される前の位置。 */
  release(f: Foe): Footfall[] | undefined {
    if (!f.horde || this.bites.has(f.id)) return;
    const path = this.tracks.get(f.id)?.slice() ?? [];
    const end = step(f), q = path[path.length - 1];
    if (q && Math.hypot(q.x - end.x, q.y - end.y) < 3) path.pop();
    path.push(end);
    return path;
  }

  harm(f: Foe, bout: number, amount: number, flight?: Footfall[], arrow?: ArrowFlight): void {
    const before = this.bites.get(f.id);
    if (before) { before.damage += amount; return; }
    const path = flight ?? this.release(f);
    if (!path) return;
    this.bites.set(f.id, { kind: f.kind, bout, path, damage: amount, ...(flight && { shot: true }), ...(arrow && { arrow }) });
    this.tracks.delete(f.id);
  }

  // 最初の一打までの道と、同じ一体が与えた被害の計。似た道を歩いた同じ敵ばかりを残さない。
  traces(bout?: number): Incursion[] {
    const picked: Incursion[] = [];
    const used = new Set<string>();
    for (const q of [...this.bites.values()].sort((a, b) => b.damage - a.damage)) {
      if (bout !== undefined && q.bout !== bout) continue;
      const at = q.path[Math.max(0, q.path.length - 14)];
      const sector = Math.round(Math.atan2(at.y - this.y, at.x - this.x) * 4 / Math.PI);
      const key = q.kind + '/' + (sector + 8) % 8;
      if (used.has(key)) continue;
      used.add(key);
      picked.push(q);
      if (picked.length === 4) break;
    }
    return picked;
  }
}
