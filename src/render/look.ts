// 規則の中の動作（Act・Foe の pose）から、描く姿を選ぶ。規則は姿の枚数を知らない。
import { bonesFigure, famishedFigure, giantFigure, headsmanFigure, heroFigure, knightFigure, ossuaryFigure, plagueFigure, residentFigure, riderFigure, rootFigure, tollerFigure, undeadFigure, viewStep, wardenFigure, worldStep, type GiantKind } from '../art/figures';
import { EMERGE_KINDS, EMERGE_ENDS, type Job, type ResidentLook, type Sprite, type UndeadKind, type UndeadVariant } from '../art/kinds';
import type { Ally, Body, Foe } from '../game/types';
import type { Game } from '../game/game';
import type { OriginId } from '../game/origins';

export interface Shown { sp: Sprite; scale: number; sink?: number }

const look = (job: Job, o: Partial<ResidentLook> = {}): ResidentLook => ({ sex: 'm', age: 'adult', job, hair: 1, skin: 1, cloth: 1, ...o });
/** 主人公は一度死んだ者なので、どの出自でも髪から色が抜けている。 */
export const HERO_LOOKS: Record<OriginId, ResidentLook> = {
  knight: look('knight', { grey: true, skin: 3 }), watch: look('watchman', { grey: true, skin: 3, cloth: 3 }), cleanser: look('exorcist', { grey: true, skin: 3, sex: 'f' }),
  sexton: look('gravekeeper', { grey: true, skin: 3, cloth: 4 }), herbalist: look('herbalist', { grey: true, skin: 3, sex: 'f', cloth: 2 }), hunter: look('hunter', { grey: true, skin: 3, cloth: 5 }),
};
export const NPC_LOOKS: Record<string, ResidentLook> = {
  smith: look('blacksmith', { age: 'elder', grey: true }), herbalist: look('herbalist', { sex: 'f', hair: 3, cloth: 2 }), lookout: look('watchman', { sex: 'f', hair: 2, cloth: 3 }), priest: look('priest', { hair: 0, cloth: 0 }),
  ferry: look('hunter', { hair: 4, cloth: 5 }), miner: look('carpenter', { sex: 'f', hair: 0, cloth: 4 }), child: look('none', { age: 'child', hair: 5, cloth: 1 }),
  toll: look('peddler', { hair: 2, cloth: 2 }), butcher: look('farmer', { sex: 'f', age: 'elder', grey: true }), drowner: look('bellringer', { hair: 1, cloth: 4 }), reed: look('gatherer', { sex: 'f', hair: 3 }),
  foreman: look('blacksmith', { hair: 5 }), candle: look('gatherer', { sex: 'f', hair: 0, cloth: 3 }), watcher: look('watchman', { hair: 3, cloth: 1 }), widow: look('none', { sex: 'f', hair: 4, cloth: 0 }),
};
const townJobs: Job[] = ['farmer', 'gatherer', 'none', 'peddler', 'carpenter', 'none'];
export function townLook(seed: number): ResidentLook { return look(townJobs[seed % 6], { sex: seed & 1 ? 'f' : 'm', hair: seed % 5, cloth: seed % 6, skin: seed % 3, ...(seed % 7 === 3 ? { age: 'elder' as const, grey: true } : {}) }); }

const armorTier = (g: Game): number => { const b = g.gear.body; return !b ? 0 : b.level >= 20 || b.rank === 3 ? 2 : b.level >= 7 || b.rank >= 2 ? 1 : 0; };

/** 主人公の姿。 */
export function heroShown(g: Game, cam: number, time: number): Sprite {
  const h = g.hero, a = h.act, fam = g.family(), base = HERO_LOOKS[g.origin], tier = armorTier(g), flick = Math.floor(time * 9) % 4;
  let dir = h.heading, pose = h.moving ? 'walk' : 'idle', f = h.moving ? Math.floor(h.walk * 4) : Math.floor(time * 1.6);
  if (h.dead > 0) { pose = 'down'; f = 0; } else if (a) {
    dir = a.dir;
    const swung = a.fired ? (a.t < a.hitAt + 0.085 ? 1 : a.t < a.hitAt + 0.2 ? 2 : 3) : 0;
    switch (a.kind) {
      case 'dodge': pose = 'dodge'; f = 2 + (a.t < a.dur * 0.5 ? 0 : 1); break;
      case 'stagger': pose = 'hurt'; f = 0; dir = a.dir + Math.PI; break;
      case 'rise': pose = a.t < 0.55 ? 'down' : 'block'; f = 0; break;
      case 'drink': case 'use': pose = 'block'; f = 0; break;
      default: {
        const p = a.pose;
        pose = p === 'attack' || p === 'attack2' || p === 'attack3' ? p : p === 'bash' || p === 'block' ? 'block' : p === 'cast2' || p === 'spin' || p === 'chop' ? 'attack3' : p === 'shoot' ? 'shoot' : p === 'cast' ? 'attack' : p === 'dodge' ? 'dodge' : 'attack';
        f = pose === 'dodge' ? 2 : pose === 'block' ? 0 : swung;
        if (p === 'spin' && a.fired) { dir += a.t * 22; f = 1; }
      }
    }
  } else if (h.hurtT > 0.12) { pose = 'hurt'; f = 0; }
  const step = viewStep(worldStep(dir), cam);
  if (fam === 'bow') {
    if (pose === 'shoot' || pose.startsWith('attack')) return residentFigure(base, step, 'attack', Math.min(3, f), false, 'bow', undefined, {}, tier);
    if (pose === 'idle' || pose === 'walk') return residentFigure(base, step, pose, f, false, 'bow', undefined, {}, tier);
    return heroFigure(base, 'shield', 'stick', step, pose as never, f, tier);
  }
  if (pose === 'shoot') pose = 'attack';
  const p = pose as Parameters<typeof knightFigure>[2];
  if (g.origin === 'knight' && (fam === 'sword' || fam === 'great')) return knightFigure(fam === 'great' ? 'both' : 'shield', step, p, Math.min(f, pose.startsWith('attack') ? 2 : 3), { sword: Math.min(2, 1 + (g.level >= 15 ? 1 : 0)), armor: tier });
  const weapon = fam === 'sword' || fam === 'great' ? 'sword' : fam === 'spear' ? 'spear' : fam === 'mace' ? 'mace' : 'staff', off = fam === 'great' ? 'both' : fam === 'rite' ? 'torch' : 'shield';
  return heroFigure(base, off, weapon, step, p, f, tier, false, undefined, {}, flick);
}

/** 土地（terrain.ts の B_*）ごとの屍者の変わり種。 */
const VARIANTS: (UndeadVariant | undefined)[] = [undefined, 'thorn', 'drowned', 'ashen', 'ashen'];
/** 主と名のある者の、大きく作り直した体。 */
const GIANTS: Record<string, readonly [GiantKind, number]> = { swordheap: ['armor', 2.1], root: ['tree', 3], lampkeeper: ['wraith', 2.1], quarry: ['worm', 3], bones: ['skeleton', 2.4], stargazer: ['sourcelord', 1.7], bishop: ['sourcelord', 2], firstkeeper: ['deadknight', 1.8],
  turnkey: ['deadknight', 2.2], undersong: ['wraith', 2.6], ferryman: ['skeleton', 2.1], broodmother: ['beetle', 3], foreman: ['armor', 2.5], fallenstar: ['sourcelord', 1.9], nurse: ['wraith', 1.8], nameless: ['deadknight', 1.8], ropewife: ['tree', 1.8], swordchild: ['skeleton', 1.4], pierman: ['armor', 2.8], wickman: ['sourcelord', 1.5], heartward: ['skeleton', 2.8] };
const ATTACK_N: Record<string, number> = { werewolf: 4, warden: 4, stargazer: 4, bishop: 4, fallenstar: 4 };
/** 予兆・打つ瞬間・打ち終わりに分けて、攻撃の絵の番号を決める（n 枚）。 */
function strikeFrame(f: Foe, n: number): number {
  if (n <= 1) return 0;
  if (n === 2) return f.poseT < f.poseHit ? 0 : 1;
  if (f.poseT < f.poseHit) return n > 3 ? Math.min(n - 3, Math.floor((f.poseT / Math.max(0.01, f.poseHit)) * (n - 2))) : 0;
  return f.poseT < f.poseHit + 0.12 ? n - 2 : n - 1;
}

function bossSprite(kind: string, step: number, pose: string, f: Foe | null, walk: number): Sprite | null {
  const fr = (n: number): number => (f ? strikeFrame(f, n) : 0);
  const base = pose === 'down' || pose === 'stagger' || pose === 'guard' || pose === 'walk' ? pose : null;
  const wf = pose === 'stagger' ? Math.min(1, Math.floor((f?.poseT ?? 0) * 6)) : pose === 'walk' ? walk : 0;
  switch (kind) {
    case 'headsman': return headsmanFigure(step, base ?? (pose === 'chop' || pose === 'slam' ? 'chop' : pose === 'kneel' ? 'kneel' : 'sweep'), base ? wf : fr(3));
    case 'warden': return pose === 'horn' ? wardenFigure(step, 'horn', fr(2)) : wardenFigure(step, base ?? 'attack', base ? wf : fr(4));
    case 'rider': { const p = base ?? (pose === 'rear' || pose === 'stomp' ? pose : pose === 'run' ? 'walk' : 'attack'); return riderFigure(step, p, base || pose === 'run' ? (pose === 'run' ? Math.floor((f?.poseT ?? 0) * 14) : wf) : fr(p === 'attack' ? 2 : 3)); }
    case 'toller': { const p = base ?? (pose === 'bash' || pose === 'heave' ? pose : 'attack'); return tollerFigure(step, p, base ? (p === 'walk' ? walk * 2 : wf) : fr(p === 'bash' ? 2 : p === 'heave' ? 4 : 3)); }
    case 'plague': { const p = base ?? (pose === 'grab' || pose === 'slam' ? pose : 'attack'); return plagueFigure(step, p, base ? wf : fr(p === 'grab' ? 2 : 3)); }
    case 'manor': { const p = base ?? (pose === 'crouch' || pose === 'chain' ? pose : pose === 'run' ? 'walk' : 'attack'); return famishedFigure(step, p, base || pose === 'run' ? (pose === 'run' ? Math.floor((f?.poseT ?? 0) * 16) : wf) : fr(p === 'crouch' ? 2 : 3), 1); }
    case 'reliquary': { const p = base ?? (pose === 'slam' || pose === 'spill' || pose === 'rise' ? pose : 'attack'); return ossuaryFigure(step, p, base ? wf : fr(p === 'spill' ? 2 : 3)); }
    default: {
      const gi = GIANTS[kind];
      if (!gi) return null;
      const p = base ?? 'attack';
      return giantFigure(gi[0], step, p === 'stagger' && gi[0] === 'deadknight' ? 'stagger' : p, base ? wf : fr(ATTACK_N[kind] ?? 3), gi[1]);
    }
  }
}

const kindOf = (kind: string): UndeadKind => (kind === 'archer' ? 'skeleton' : kind === 'rootheart' ? 'tree' : kind === 'boneflag' ? 'banner' : (kind as UndeadKind));

export function foeShown(g: Game, f: Foe, cam: number, time: number): Shown {
  const step = viewStep(worldStep(f.heading), cam), walk = Math.floor(f.walk * 4);
  let pose: string, fr = 0;
  if (f.state === 'stagger') { pose = 'stagger'; fr = Math.min(1, Math.floor(f.poseT * 6)); } else if (f.state === 'act') pose = f.pose === 'idle' ? 'walk' : f.pose; else pose = 'walk';
  const boss = bossSprite(f.kind, step, pose, f, f.moving ? walk : f.pose === 'run' ? walk : 0);
  if (boss) return { sp: boss, scale: 1 };
  const kind = kindOf(f.kind), scale = f.scale;
  if (f.state === 'rise') {
    const p = Math.min(1, f.poseT / Math.max(0.01, f.poseDur));
    if (EMERGE_KINDS.has(kind)) { let i = 0; while (i < 5 && p > EMERGE_ENDS[i]) i++; return { sp: undeadFigure(kind, step, 'emerge', i), scale }; }
    return { sp: undeadFigure(kind, step, 'walk', 0), scale, sink: (1 - p) * 26 };
  }
  if (pose === 'run') { pose = 'walk'; fr = Math.floor(f.poseT * 14); } else if (pose === 'walk') fr = f.moving ? walk : f.kind === 'crow' || f.kind === 'wraith' ? Math.floor(time * 8 + f.id) : f.kind === 'bell' || f.kind === 'tree' ? Math.floor(time * 2 + f.id) : 0; else if (pose !== 'stagger' && pose !== 'guard' && pose !== 'down') { pose = 'attack'; fr = strikeFrame(f, f.kind === 'werewolf' ? 4 : 3); }
  return { sp: undeadFigure(kind, step, pose, fr, variantOf(g, f)), scale };
}
function variantOf(g: Game, f: { kind: string; tint: number }): UndeadVariant | undefined {
  if (f.kind !== 'zombie' || f.tint % 3 === 0) return undefined;
  const t = g.zone.terrain.biome[g.zone.cellOf(g.hero.x, g.hero.y)];
  return g.zone.snow ? 'frost' : VARIANTS[t];
}

export function bodyShown(g: Game, b: Body, cam: number): Shown {
  const step = viewStep(worldStep(b.heading), cam);
  if (b.used) return { sp: bonesFigure(step), scale: 1 };
  if (b.kind === 'root') return { sp: rootFigure(true, step), scale: 1 };
  const boss = bossSprite(b.kind, step, 'down', null, 0);
  if (boss) return { sp: boss, scale: 1 };
  return { sp: undeadFigure(kindOf(b.kind), step, 'down', 0, variantOf(g, b)), scale: b.scale };
}

export function allyShown(g: Game, a: Ally, cam: number, time: number): Shown {
  const step = viewStep(worldStep(a.heading), cam), fr = a.pose === 'attack' ? (a.poseT < 0.2 ? 0 : a.poseT < 0.32 ? 1 : 2) : a.moving ? Math.floor(a.walk * 4) : 0;
  if (a.kind === 'decoy') return { sp: heroShown(g, cam, time), scale: 1 };
  if (a.kind === 'thrall') return { sp: undeadFigure('skeleton', step, a.poseT < a.poseDur && a.pose === 'emerge' ? 'emerge' : a.pose === 'attack' ? 'attack' : 'walk', a.pose === 'emerge' ? Math.floor((a.poseT / a.poseDur) * 6) : fr), scale: 1 };
  if (a.kind === 'shade') return { sp: undeadFigure('deadknight', step, a.pose === 'attack' ? 'attack' : 'walk', fr), scale: 1 };
  return { sp: heroFigure(NPC_LOOKS[a.kind] ?? NPC_LOOKS.lookout, 'shield', 'spear', step, a.pose === 'attack' ? 'attack' : a.moving ? 'walk' : 'idle', a.pose === 'attack' ? fr : a.moving ? fr : Math.floor(time * 1.4)), scale: 1 };
}

export function npcShown(id: string, heading: number, cam: number, time: number): Sprite {
  const l = NPC_LOOKS[id] ?? townLook([...id].reduce((s, c) => s + c.charCodeAt(0), 0)), step = viewStep(worldStep(heading), cam);
  const work = id === 'smith' || id === 'herbalist' || id === 'butcher';
  return work && Math.sin(time * 0.35 + id.length) > 0.2 ? residentFigure(l, step, 'work', Math.floor(time * 2.4)) : residentFigure(l, step, 'idle', Math.floor(time * 1.1 + id.length));
}
