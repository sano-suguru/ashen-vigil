// 規則の中の動作（Act・Foe の pose）から、描く姿を選ぶ。規則は姿の枚数を知らない。
import { TECHNIQUES, techniqueFrame } from '../art/stack/techniques';
import { strideFrame } from '../game/gait';
import { BACKSWING } from '../art/stack/backswing';
import { heroFacing, strokeStep, fellStep, leverStep } from '../game/handling';
import { STROKES } from '../art/stack/strokes';
import { bonesFigure, bossFigure, bossFrames, heroFigure, residentFigure, shadeFigureOf, undeadFigure, undeadFrames, viewStep, warriorFigure, worldStep } from '../art/figures';
import { EMERGE_KINDS, EMERGE_ENDS, type Job, type ResidentLook, type Sprite, type UndeadKind, type UndeadVariant } from '../art/kinds';
import type { Ally, Body, Foe, Item, Structure } from '../game/types';
import type { Game } from '../game/game';
import { sentinelArt } from '../art/stack/standards';
import { BOSS_ART } from '../art/stack/boss';
import { ARMS } from '../art/stack/arms';
import { POSE_N, type Gear, type Pose } from '../art/stack/warrior';
import { familyOf, gradeOf } from '../game/gear';

export interface Shown { sp: Sprite; scale: number; sink?: number }

const look = (job: Job, o: Partial<ResidentLook> = {}): ResidentLook => ({ sex: 'm', age: 'adult', job, hair: 1, skin: 1, cloth: 1, ...o });
export const NPC_LOOKS: Record<string, ResidentLook> = {
  smith: look('blacksmith', { age: 'elder', grey: true }), herbalist: look('herbalist', { sex: 'f', hair: 3, cloth: 2 }), lookout: look('watchman', { sex: 'f', hair: 2, cloth: 3 }), priest: look('priest', { hair: 0, cloth: 0 }),
  ferry: look('hunter', { hair: 4, cloth: 5 }), miner: look('carpenter', { sex: 'f', hair: 0, cloth: 4 }), child: look('none', { age: 'child', hair: 5, cloth: 1 }),
  toll: look('peddler', { hair: 2, cloth: 2 }), butcher: look('farmer', { sex: 'f', age: 'elder', grey: true }), drowner: look('bellringer', { hair: 1, cloth: 4 }), reed: look('gatherer', { sex: 'f', hair: 3 }),
  foreman: look('blacksmith', { hair: 5 }), candle: look('gatherer', { sex: 'f', hair: 0, cloth: 3 }), watcher: look('watchman', { hair: 3, cloth: 1 }), widow: look('none', { sex: 'f', hair: 4, cloth: 0 }),
};
const townJobs: Job[] = ['farmer', 'gatherer', 'none', 'peddler', 'carpenter', 'none'];
export function townLook(seed: number): ResidentLook { return look(townJobs[seed % 6], { sex: seed & 1 ? 'f' : 'm', hair: seed % 5, cloth: seed % 6, skin: seed % 3, ...(seed % 7 === 3 ? { age: 'elder' as const, grey: true } : {}) }); }

/** 身に着けた物の見た目。名前、袋の絵、手にする実物には同じ造りを使う。 */
export const armOf = (it: Item | undefined): string => (it?.unique && ARMS[it.unique] ? it.unique : `${familyOf(it)}${it ? gradeOf(it) : 0}`);
export function gearOf(g: Game,q=g.gear): Gear {
  const t = (k: 'head' | 'body' | 'hands' | 'feet'): number => (q[k] ? gradeOf(q[k]) : 0);
  return { arm: armOf(q.weapon), fam: familyOf(q.weapon), tier: t2(q.weapon), head: (q.head?.base ?? 'none') as Gear['head'], headTier: t('head'), body: (q.body?.base ?? 'none') as Gear['body'], bodyTier: t('body'), hands: t('hands'), feet: t('feet'), helm: q.head?.unique, coat: q.body?.unique, gloves: q.hands?.unique, boots: q.feet?.unique };
}
const t2 = (it: Item | undefined): number => (it ? gradeOf(it) : 0);

/** 運河に残る一撃の像。持ち替える前の得物を、記憶した方角に向ける。 */
export function reflectionShown(g: Game,cam:number,dir:number,r:{gear:Game['gear'];pose:string;progress:number}) {
  const pose=(r.pose in POSE_N?r.pose:'attack') as Pose,n=POSE_N[pose];
  // 返す直前まで構えを保つ。六枚の斬撃は三枚目、四枚の射撃は二枚目が命中。
  const impact=n>=6?2:1;
  const frame=r.progress<0.5?Math.floor(impact*r.progress*2):
    Math.min(n-1,impact+Math.floor((n-impact)*(r.progress-0.5)*2));
  return warriorFigure(g.origin,viewStep(worldStep(dir),cam),pose,frame,gearOf(g,r.gear),true);
}

/** 主人公の姿。 */
export function heroShown(g: Game, cam: number, time: number): Sprite {
  const h = g.hero, a = h.act;
  const dir = heroFacing(h);
  let pose: Pose = h.moving ? 'walk' : 'idle', f = h.moving ? strideFrame(h.walk) : Math.floor(time * 1.6);
  if (h.moving && g.family() === 'sword') {
    const d = Math.round((Math.atan2(h.wy, h.wx) - dir) * 2 / Math.PI);
    pose = (['walk', 'left', 'back', 'right'] as const)[(d + 4) % 4];
  }
  if (h.dead > 0) { pose = 'down'; f = 0; } else if (a) {
    const swung = a.fired ? (a.t < a.hitAt + 0.07 ? 1 : a.t < a.hitAt + 0.19 ? 2 : 3) : 0;
    switch (a.kind) {
      case 'dodge':
        if (a.pose === 'charge') { pose = 'charge'; f = Math.min(5, Math.floor(a.t * 6 / a.dur)); }
        else { pose = 'dodge'; f = a.t < a.dur * 0.6 ? 0 : 1; }
        break;
      case 'stagger': pose = 'hurt'; f = 0; break;
      case 'rise': pose = a.t < 0.55 ? 'down' : 'kneel'; f = 0; break;
      case 'drink': pose = 'drink'; f = 0; break;
      case 'use': pose = 'kneel'; f = 0; break;
      default:
        pose = (a.pose in POSE_N ? a.pose : 'attack') as Pose;
        f = pose === 'dodge' ? (a.fired ? 1 : 0) : pose === 'block' ? 0 : swung;
        if (pose in TECHNIQUES) f = techniqueFrame(a);
        if (pose in STROKES || pose in BACKSWING) f = strokeStep(a);
        if (a.lever && leverStep(a) >= 0) {
          pose = 'lever';
          f = leverStep(a);
        }
        if (a.felling && fellStep(a) >= 0) {
          pose = a.step === 1 ? 'fellRight' : 'fellLeft';
          f = fellStep(a);
        }
    }
  } else if (h.buffs.block > 0) { pose = 'block'; f = 0; } else if (h.hurtT > 0.12) { pose = 'hurt'; f = 0; }
  return warriorFigure(g.origin, viewStep(worldStep(dir), cam), pose, f, gearOf(g));
}

/** 土地（terrain.ts の B_*）ごとの屍者の変わり種。 */
const VARIANTS: (UndeadVariant | undefined)[] = [undefined, 'thorn', 'drowned', 'ashen', 'ashen'];
/** 予兆・打つ瞬間・打ち終わりに分けて、攻撃の絵の番号を決める（n 枚）。 */
function strikeFrame(f: Foe, n: number): number {
  if (n <= 1) return 0;
  if (f.pose === 'beckon') {
    const t = Math.floor(f.poseT * 12);
    return t < 2 ? t : 5 - Math.abs((t-2)%6 - 3);
  }
  if (f.kind === 'eel' && f.pose !== 'attack' || f.pose === 'scent' || f.pose === 'lap' || f.pose === 'swear' || f.pose === 'flail' || f.pose === 'rollcall' || f.pose === 'brace' || f.pose === 'brake' || f.kind === 'pavise' && f.pose === 'kneel' || f.kind === 'werewolf' && f.pose === 'crouch') return Math.min(n-1,Math.floor(f.poseT*n/Math.max(0.01,f.poseDur)));
  if (n === 2) return f.poseT < f.poseHit ? 0 : 1;
  if (f.poseT < f.poseHit) return n > 3 ? Math.min(n - 3, Math.floor((f.poseT / Math.max(0.01, f.poseHit)) * (n - 2))) : 0;
  // 次の打撃がすぐ続く時も、当たったまま固まらず、二拍目を振り出す位置まで動かす。
  const contact = Math.min(0.12,Math.max(0.05,(f.poseDur-f.poseHit)*0.55));
  return f.poseT < f.poseHit + contact ? n - 2 : n - 1;
}

function bossSprite(kind: string, step: number, pose: string, f: Foe | null, walk: number): Sprite | null {
  // guard は旗持ちや屍騎士も取る。主の姿を引く前にどちらの表を使うか決める。
  if (!(kind in BOSS_ART)) return null;
  if (kind === 'stargazer' && pose === 'chart' && f) {
    const dt = f.poseT - f.poseHit;
    const frame = dt < 0 ? Math.floor(3*f.poseT/f.poseHit) : 3 + Math.min(7, Math.floor(8*dt/(f.poseDur-f.poseHit)));
    return bossFigure(kind, step, 'chart', frame);
  }
  if (kind === 'wickman' && pose === 'stagger' && f && f.cds.doused > 0) return bossFigure(kind, step, 'doused', f.poseT < 0.22 ? 0 : f.cds.doused > 0.38 ? 1 : 2);
  const fr = (n: number): number => (f ? strikeFrame(f, n) : 0);
  // 形態が進んで得物や体が変わる主は、id:1 の姿に替える。死に際は必ず変わった後なので、骸も同じ姿で横たわる。
  const id = (!f || f.phase > 0) && `${kind}:1` in BOSS_ART ? `${kind}:1` : kind;
  const frame = pose === 'down' || pose === 'walk' ? walk
    : pose === 'stagger' ? Math.min(1, Math.floor((f?.poseT ?? 0) * 6))
    : pose === 'run' ? Math.floor((f?.poseT ?? 0) * 14)
    : fr(bossFrames(id, pose));
  return bossFigure(id, step, pose, frame);
}

// 支柱や木の根は地面から生えている。内部の攻撃方向に連れて台座ごと回さない。
const fixed = (kind: string) => kind === 'rootheart' || kind === 'boneflag';

export function foeShown(g: Game, f: Foe, cam: number, time: number): Shown {
  const step = viewStep(worldStep(fixed(f.kind) ? Math.PI / 2 : f.heading), cam), walk = Math.floor(f.walk * 4);
  let pose: string, fr = 0;
  if (f.state === 'stagger') { pose = 'stagger'; fr = Math.min(1, Math.floor(f.poseT * 6)); } else if (f.state === 'act') pose = f.pose === 'idle' ? 'walk' : f.pose; else pose = 'walk';
  if (!f.moving && pose === 'walk' && BOSS_ART[f.kind]?.n.idle) pose = 'idle';
  if (fixed(f.kind)) {
    const id = sentinelArt(f.kind, f.tint);
    if (pose === 'walk' && f.cds.signal > 0)
      return { sp: bossFigure(id, step, 'call', Math.min(3, 4 - Math.ceil(f.cds.signal * 4))), scale: f.scale };
    if (pose === 'walk') fr = Math.floor(time * (f.kind === 'rootheart' ? 3.6 : 5) + f.id);
    else fr = strikeFrame(f, bossFrames(id, pose));
    return { sp: bossFigure(id, step, pose, fr), scale: f.scale };
  }
  const boss = bossSprite(f.kind, step, pose, f, f.moving || f.pose === 'run' ? walk : f.kind === 'kite' || f.kind === 'boglight' ? Math.floor(time * 7 + f.id) : 0);
  if (boss) return { sp: boss, scale: BOSS_ART[f.kind].display ?? (f.rank < 3 ? f.scale : 1),
    ...(f.state === 'rise' ? { sink: 25 * (1 - Math.min(1, f.poseT / f.poseDur)) } : {}) };
  const kind = enemyArt(f), scale = f.scale;
  if (f.state === 'rise') {
    const p = Math.min(1, f.poseT / Math.max(0.01, f.poseDur));
    if (EMERGE_KINDS.has(kind)) { let i = 0; while (i < 5 && p > EMERGE_ENDS[i]) i++; return { sp: undeadFigure(kind, step, 'emerge', i), scale }; }
    return { sp: undeadFigure(kind, step, 'walk', 0), scale, sink: (1 - p) * 26 };
  }
  if (pose === 'run') {
    if (!undeadFrames(kind,'run')) pose = 'walk';
    fr = Math.floor(f.poseT * (kind==='werewolf'?25:kind==='beetle'?24:kind==='horse'?19:14));
  } else if (pose === 'walk') fr = f.moving ? walk : f.kind === 'crow' || f.kind === 'wraith' ? Math.floor(time * 8 + f.id) : f.kind === 'bell' || f.kind === 'tree' ? Math.floor(time * 2 + f.id) : 0; else if (pose !== 'stagger' && pose !== 'guard' && pose !== 'down') { if (!undeadFrames(kind, pose)) pose = 'attack'; fr = strikeFrame(f, undeadFrames(kind, pose)); }
  return { sp: undeadFigure(kind, step, pose, fr, variantOf(g, f)), scale };
}
function enemyArt(f:{kind:string;hunt?:string}):UndeadKind {
  if(f.hunt==='hammerer')return 'hammerer';
  if(f.hunt==='twentieth')return 'miner';
  if(f.hunt==='baker')return 'baker';
  return f.kind as UndeadKind;
}
function variantOf(g: Game, f: { kind: string; tint: number }): UndeadVariant | undefined {
  if (f.kind !== 'zombie' || f.tint % 3 === 0) return undefined;
  const t = g.zone.terrain.biome[g.zone.cellOf(g.hero.x, g.hero.y)];
  return g.zone.snow ? 'frost' : VARIANTS[t];
}

// 最初の姿と、足が外れ始める時刻、沈みきる時刻。重心が低い獣や首だけの蟲は手前へ、
// 人の形をした者は鎧の重みで後ろへ倒れる。殻に返る母を仰向けのよろめきから始めない。
const FALL: Record<string, [string, number, number, number]> = {
  headsman: ['kneel', 0.24, 0.39, 0.5], warden: ['crouch', 0.15, 0.28, 0.41],
  swordheap: ['stagger', 0.12, 0.28, 0.44], rider: ['stagger', 0.12, 0.33, 0.46],
  toller: ['stagger', 0.08, 0.21, 0.32], plague: ['stagger', 0.15, 0.36, 0.5],
  root: ['stagger', 0.23, 0.44, 0.63], lampkeeper: ['guard', 0.13, 0.32, 0.47],
  quarry: ['stagger', 0.14, 0.31, 0.5], bones: ['stagger', 0.23, 0.44, 0.58],
  stargazer: ['guard', 0.12, 0.28, 0.4], manor: ['stagger', 0.13, 0.23, 0.33],
  reliquary: ['stagger', 0.14, 0.32, 0.5], bishop: ['kneel', 0.23, 0.4, 0.54],
  ropewife: ['stagger', 0.16, 0.32, 0.41], swordchild: ['stagger', 0.09, 0.21, 0.31],
  pierman: ['stagger', 0.24, 0.41, 0.6], wickman: ['stagger', 0.08, 0.28, 0.48],
  heartward: ['stagger', 0.16, 0.28, 0.47], turnkey: ['stagger', 0.18, 0.33, 0.43],
  undersong: ['stagger', 0.12, 0.34, 0.53], ferryman: ['stagger', 0.14, 0.34, 0.51],
  broodmother: ['guard', 0.13, 0.32, 0.46], foreman: ['kneel', 0.23, 0.36, 0.48],
  fallenstar: ['stagger', 0.09, 0.25, 0.39], nurse: ['guard', 0.23, 0.36, 0.51],
  nameless: ['kneel', 0.31, 0.47, 0.58], firstkeeper: ['kneel', 0.38, 0.54, 0.68],
};
export function fallen(kind: string, heading: number, t: number, cam: number): Shown {
  const [start, knee, side, ground] = FALL[kind];
  const id = BOSS_ART[kind + ':1'] ? kind + ':1' : kind;
  const pose = t < knee ? start : 'down', fr = t < knee ? 0 : t < side ? 0 : t < ground ? 1 : 2;
  return { sp: bossFigure(id, viewStep(worldStep(heading), cam), pose, fr), scale: BOSS_ART[id].display ?? 1 };
}

export function bodyShown(g: Game, b: Body, cam: number): Shown {
  if (!b.used && FALL[b.kind]) return fallen(b.kind, b.heading, b.t, cam);
  const step = viewStep(worldStep(fixed(b.kind) ? Math.PI / 2 : b.heading), cam);
  if (b.used) return { sp: bonesFigure(step), scale: 1 };
  const art = BOSS_ART[b.kind], collapse = Math.min((art?.n.down ?? 1) - 1, Math.floor(b.t / 0.19));
  const boss = bossSprite(sentinelArt(b.kind, b.tint), step, 'down', null, collapse);
  if (boss) return { sp: boss, scale: art.display ?? (b.rank < 3 ? b.scale : 1) };
  return { sp: undeadFigure(enemyArt(b), step, 'down', 0, variantOf(g, b)), scale: b.scale };
}

export function allyShown(g: Game, a: Ally, cam: number, time: number): Shown {
  const step = viewStep(worldStep(a.heading), cam), fr = a.pose === 'attack' ? (a.poseT < 0.2 ? 0 : a.poseT < 0.32 ? 1 : 2) : a.moving ? Math.floor(a.walk * 4) : 0;
  if (a.kind === 'decoy') return { sp: warriorFigure(g.origin, step, 'idle', Math.floor(time * 1.6), gearOf(g)), scale: 1 };
  if (a.kind === 'thrall') return { sp: undeadFigure('skeleton', step, a.poseT < a.poseDur && a.pose === 'emerge' ? 'emerge' : a.pose === 'attack' ? 'attack' : 'walk', a.pose === 'emerge' ? Math.floor((a.poseT / a.poseDur) * 6) : fr), scale: 1 };
  if (a.kind === 'shade') return { sp: shadeFigureOf(NPC_LOOKS.lookout, step, a.pose === 'attack' ? 'attack' : a.moving ? 'walk' : 'idle', a.pose === 'attack' || a.moving ? fr : Math.floor(time * 1.4)), scale: 1 };
  return { sp: heroFigure(NPC_LOOKS[a.kind] ?? NPC_LOOKS.lookout, 'shield', 'spear', step, a.pose === 'attack' ? 'attack' : a.moving ? 'walk' : 'idle', a.pose === 'attack' ? fr : a.moving ? fr : Math.floor(time * 1.4)), scale: 1 };
}

const WATCH_GEAR: Gear = { arm: 'bow0', fam: 'bow', tier: 0, head: 'helm', headTier: 0, body: 'leather', bodyTier: 0, hands: 0, feet: 0 };

/** 床は動かさず、胸壁の内側で射手だけが狙いを移す。 */
export function watchman(b: Structure, cam: number, time: number): Sprite {
  const step = viewStep(worldStep(b.heading ?? b.rot), cam);
  const frame = b.aim ? 0 : b.heading === undefined ? -1 : b.cd > 0.89 ? 1 : b.cd > 0.72 ? 2 : b.cd > 0.55 ? 3 : -1;
  return warriorFigure('watch', step, frame < 0 ? 'idle' : 'attack', frame < 0 ? Math.floor(time * 1.6) : frame, WATCH_GEAR);
}

export function npcShown(id: string, heading: number, cam: number, time: number): Sprite {
  const l = NPC_LOOKS[id] ?? townLook([...id].reduce((s, c) => s + c.charCodeAt(0), 0)), step = viewStep(worldStep(heading), cam);
  const work = id === 'smith' || id === 'herbalist' || id === 'butcher';
  return work && Math.sin(time * 0.35 + id.length) > 0.2 ? residentFigure(l, step, 'work', Math.floor(time * 2.4)) : residentFigure(l, step, 'idle', Math.floor(time * 1.1 + id.length));
}
