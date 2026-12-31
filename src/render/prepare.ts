// 区画に足を踏み入れたら、出会う相手と今の装備に絞って立体を作る。
// 読み込みに失敗した場合や間に合わなかった一枚は、従来通り描画する時に組む。
import type { Game } from '../game/game';
import { handling } from '../game/handling';
import { hordeKind } from '../game/hordes';
import { SKILLS } from '../game/skills';
import { BOSS_ART, type BossPose } from '../art/stack/boss';
import { POSE_N, gearKey, type Gear, type Pose } from '../art/stack/warrior';
import { heroKey, foeKey, posesFor, type Carved, type Carving } from '../art/actors';
import { sentinelArt } from '../art/stack/standards';
import { gearOf } from './look';

function raid(g: Game) {
  return g.zone.id === 'home' ? g.horde ?? g.plan : null;
}

/** 立ち姿・足運び・一撃目を先に。遠い群れの倒れる姿が、目の前の一歩を待たせない。 */
export function carvings(g: Game, gear: Gear): Carving[] {
  const fast: Carving[] = [], next: Carving[] = [], rest: Carving[] = [];
  const origin = g.origin, poses = new Set<Pose>(['idle','walk','dodge']);
  for (const a of handling(gear.fam,g.gear.weapon).swings) poses.add(a.pose as Pose);
  if (gear.fam === 'sword') for (const p of ['block','left','right','back'] as const) poses.add(p);
  if (g.flag('v.retort')) poses.add('retort');
  for (const s of g.skillBar) if (s) poses.add(SKILLS[s.id].pose as Pose);
  for (const p of ['hurt','regrip','drink','kneel','down'] as const) poses.add(p);
  for (const pose of poses) for (let frame=0; frame<POSE_N[pose]; frame++) {
    const list = pose==='walk' || pose==='idle' || pose==='dodge' ? fast : next;
    list.push({ key:heroKey(origin,pose,frame,gear), origin, gear, pose, frame });
  }

  const near = new Map<string,number>(), {x,y} = g.hero;
  const meet = (kind: string, dist: number) => {
    if (kind in BOSS_ART && dist < (near.get(kind) ?? Infinity)) near.set(kind,dist);
  };
  for (const f of g.foes) meet(sentinelArt(f.kind, f.tint), Math.hypot(f.x-x, f.y-y));
  for (const p of g.zone.packs) {
    if (p.boss && g.flags['slain:'+p.boss]) continue;
    const d = Math.hypot(p.x-x,p.y-y);
    if (p.boss) meet(p.boss,d);
    for (const id of p.foes) meet(id,d);
  }
  const h = raid(g);
  if (h) {
    const company = hordeKind(h.kind);
    for (const [id] of company.mix) meet(id,800);
    if (company.front) meet(company.front.giant,900);
    if (h.lead) meet(h.lead,1200);
  }
  for (const [kind,d] of [...near].sort((a,b) => a[1]-b[1])) {
    const shapes = [kind,kind+':1'];
    if (d < 700 && kind+':loose' in BOSS_ART) shapes.push(kind+':loose');
    for (const id of shapes) {
      if (!(id in BOSS_ART)) continue;
      const n = BOSS_ART[id].n;
      for (const pose of Object.keys(n) as BossPose[]) for (let frame=0; frame<n[pose]!; frame++) {
        const list = id!==kind || pose==='down' ? rest : pose==='idle' || pose==='walk' ? (d<1000 ? fast : next) : d<700 ? next : rest;
        list.push({ key:foeKey(id,pose,frame), id, pose, frame });
      }
    }
  }
  return fast.concat(next,rest);
}

export class Preparation {
  private worker: Worker | null = null;
  private failed = false;
  private pending: Carving[] = [];
  private busy: Carving | null = null;
  private signature = '';

  refresh(g: Game, entered = false): void {
    if (this.failed || typeof Worker === 'undefined') return;
    const gear = gearOf(g), h = raid(g);
    const signature = `${g.origin}:${gearKey(gear)}:${g.skillBar.map(s=>s?.id).join(',')}:${h?.kind}:${h?.lead}`;
    if (!entered && signature === this.signature) return;
    this.signature = signature;
    if (!this.worker) {
      try {
        const worker = new Worker(new URL('../art/carver.ts',import.meta.url), {type:'module'});
        this.worker = worker;
        worker.onerror = worker.onmessageerror = () => this.stop();
        worker.onmessage = ({data}:MessageEvent<Carved>) => {
          const item = this.busy;
          if (item && data.key===item.key) posesFor(item).put(item.key,data.f);
          this.busy = null;
          this.send();
        };
      } catch { this.stop(); return; }
    }
    this.pending = carvings(g,gear);
    this.send();
  }

  /** 送るのは一度に一枚。移動や持ち替えで残りを捨てられ、先に描いた姿も二度作らずに済む。 */
  private send(): void {
    if (this.busy || !this.worker) return;
    while (this.pending.length) {
      const item = this.pending.shift()!;
      if (posesFor(item).has(item.key)) continue;
      this.busy = item;
      try { this.worker.postMessage(item); }
      catch { this.stop(); }
      return;
    }
  }

  private stop(): void {
    this.failed = true;
    this.worker?.terminate();
    this.worker = this.busy = null;
    this.pending.length = 0;
  }
}
