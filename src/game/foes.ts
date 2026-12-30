// 敵の種類。姿（src/art/stack）の数だけ違う動きを持たせ、どの一打にも予兆を出す（設計書「戦い」）。
// 動きは generator で書く。yield した秒だけ待ち、よろめきや死で途中から捨てられる。
import { staggerFrame } from '../core/ticks';
import { chargeLength, committed } from './return-path';
import { mudEel } from './eel';
import { greatFoes } from './giants';
import { wildFoes } from './wild';
import { arrive } from './calls/common';
import type { Game } from './game';
import type { Foe, Omen, Structure, Wound } from './types';
import { beforeCover } from './ground-path';
import { arc, circle, line, foeStrike, handReach, type Shape } from './combat';
import { hypot } from '../core/math';

/** 大技が地に見せる兆し。何者の技かが、足元を見ただけで分かるように、敵ごとに違える。 */
export const OMENS: Readonly<Record<string, Omen>> = {
  bloated: 'rot', tree: 'root', crow: 'shadow', wraith: 'rot', werewolf: 'shadow', boneflag: 'bone',
  headsman: 'blood', rider: 'ember', plague: 'rot', root: 'root', lampkeeper: 'holy', bones: 'bone', stargazer: 'star', manor: 'blood', reliquary: 'holy', bishop: 'holy', firstkeeper: 'crack', turnkey: 'chain', undersong: 'water', ferryman: 'water', broodmother: 'root', fallenstar: 'star', nurse: 'ember', ropewife: 'rope', pierman: 'crack', wickman: 'ember', heartward: 'bone', nameless: 'crack',
};

export type Script = Generator<number, void, void>;
export interface Move { id: string; min: number; max: number; cd: number; w?: number; when?(g: Game, f: Foe): boolean; run(g: Game, f: Foe): Script }
export interface FoeDef {
  name: string;
  hp: number;
  dmg: number;
  speed: number;
  r: number;
  poise: number;
  weak?: Partial<Record<Wound, number>>;
  /** 近づく距離（ここまで寄って、技の間を待つ）。 */
  near: number;
  ai: 'melee' | 'ranged' | 'fly' | 'rooted' | 'pack' | 'support';
  rooted?: boolean;
  /** 壁の扱い：越える・通り抜ける・よく壊す。 */
  walls?: 'over' | 'through' | 'break';
  scale?: number;
  xp?: number;
  /** 骸の残らない敵。 */
  nobody?: boolean;
  sound: 'flesh' | 'bone' | 'armor' | 'ghost' | 'wood' | 'metal' | 'shell';
  moves: readonly Move[];
  onDeath?(g: Game, f: Foe): void;
  onUpdate?(g: Game, f: Foe, dt: number): void;
}

export const pose = (f: Foe, name: string, dur: number, hit = dur): void => { f.pose = name; f.poseT = 0; f.poseDur = dur; f.poseHit = hit; };
export const face = (g: Game, f: Foe): number => { const t = g.targetOf(f); return (f.heading = Math.atan2(t.y - f.y, t.x - f.x)); };
export const reachOf = (g: Game, f: Foe): number => { const t = g.targetOf(f); return hypot(t.x - f.x, t.y - f.y) - t.r; };

interface Blow { wind: number; rec: number; dmg?: number; type?: Wound; reach: number; w?: number; shape?: 'arc' | 'circle' | 'line'; ahead?: number; lunge?: number; push?: number; heavy?: boolean; pose?: string; slow?: number; burn?: number; rot?: number; root?: number; dir?: number; walls?: number; fx?: string; /** 地に出す兆し。書けばふつうの一打でも出し、null なら大技でも出さない。 */ omen?: Omen | null }
/** 予兆を出し、間を置いて打つ。ほとんどの敵の攻撃がこの形。 */
export function* blow(g: Game, f: Foe, o: Blow): Script {
  const k = f.scale, dir = o.dir ?? face(g, f);
  // 踏み込んだ先で剣が当たる。地面に出す時点から踏み込みの距離を含める。
  const ahead = o.shape === 'circle' ? (o.ahead ?? 0) * k : (o.lunge ?? 0) * 0.03;
  const dx = Math.cos(dir) * ahead, dy = Math.sin(dir) * ahead;
  const shape = (): Shape => o.shape === 'circle' ? circle(f.x + dx, f.y + dy, o.reach * k)
    : o.shape === 'line' ? line(f.x + dx, f.y + dy, dir, o.reach * k, (o.w ?? 10) * k)
    : arc(f.x + dx, f.y + dy, dir, o.reach * k, o.w ?? 1.6);
  pose(f, o.pose ?? 'attack', o.wind + o.rec, o.wind);
  // ふつうの一打は、構えと刃の光で読ませる。地に兆しを描くのは、まわりを丸ごと打つ技と、重い一撃だけ。
  const t = g.held(f, shape(), o.wind, o.omen !== undefined ? o.omen : o.heavy || o.shape === 'circle' ? undefined : null);
  if (o.type !== 'holy' && o.type !== 'fire' && o.type !== 'taint') t.reaches = handReach(g, f);
  yield o.wind;
  if (o.lunge) { f.vx += Math.cos(dir) * o.lunge; f.vy += Math.sin(dir) * o.lunge; }
  const s = shape(), reaches = t.reaches;
  // この一撃で砕ける柵にも、刃はそこで当たる。横の開いた方への当たりは元の扇で調べる。
  const reach = reaches && s.shape !== 'circle' ? beforeCover(reaches, f.x, f.y, dir, ahead + s.r) : ahead + s.r;
  foeStrike(g, f, s, (o.dmg ?? 1) * dmgOf(f), o.type ?? 'blunt', {
    reaches,
    push: o.push ?? 90, ...(o.heavy ? { heavy: true } : {}), ...(o.slow ? { slow: o.slow } : {}), ...(o.burn ? { burn: o.burn * dmgOf(f) } : {}), ...(o.rot ? { rot: o.rot * dmgOf(f) } : {}), ...(o.root ? { root: o.root } : {}), ...(o.walls ? { walls: o.walls } : {}) });
  const stopped = reach < ahead + s.r;
  if (stopped) g.fx({ k: 'stir', text: 'iron', x: f.x + Math.cos(dir) * reach, y: f.y + Math.sin(dir) * reach, z: 10 });
  g.fx({ k: o.fx ?? (o.shape === 'circle' ? 'thud' : 'foeswing'), x: s.x, y: s.y, a: dir, r: stopped ? Math.max(0, reach - ahead - 2) : s.r, n: s.shape === 'arc' ? s.w : 0, type: o.type ?? 'blunt', text: f.kind });
  yield o.rec;
}
export const dmgOf = (f: Foe): number => FOES[f.kind].dmg;

export function* bolt(g: Game, f: Foe, o: { wind: number; rec: number; dmg?: number; speed: number; look: string; type?: Wound; n?: number; spread?: number; pose?: string; lead?: boolean; home?: number; slow?: number; rot?: number; burn?: number; r?: number; /** 口に溜めてから吐き分ける：玉は真ん中に一つだけ、この高さで育つ。 */ mouth?: number }): Script {
  const dir = face(g, f);
  pose(f, o.pose ?? 'attack', o.wind + o.rec, o.wind);
  const n = o.n ?? 1, brew = o.look === 'foearrow' ? undefined : { look: o.look, type: o.type ?? 'pierce', r: f.r * f.scale, big: !!f.boss, mouth: o.mouth }; // 矢は、引いた弓が向きを見せる
  for (let i = 0; i < n; i++) g.held(f, line(f.x, f.y, dir + (i - (n - 1) / 2) * (o.spread ?? 0.2), 90, 4), o.wind, null).brew = o.mouth && i !== n >> 1 ? undefined : brew;
  yield o.wind;
  for (let i = 0; i < n; i++) g.foeShot(f, dir + (i - (n - 1) / 2) * (o.spread ?? 0.2), o.speed, (o.dmg ?? 1) * dmgOf(f), o.type ?? 'pierce', o.look, { ...(o.home ? { home: o.home } : {}), ...(o.slow ? { slow: o.slow } : {}), ...(o.rot ? { rot: o.rot * dmgOf(f) } : {}), ...(o.burn ? { burn: o.burn * dmgOf(f) } : {}), r: o.r ?? 5 });
  yield o.rec;
}

/** 突進。足の下の罠は一度ずつ踏み抜く。人に当たると門破りは止まり、荷車は走り抜ける。 */
export function* charge(g: Game, f: Foe, o: { wind: number; dist: number; speed: number; dmg?: number; w?: number; rec: number; heavy?: boolean; push?: number; pose?: string; type?: Wound; trail?: 'fire' | 'rot'; walls?: number }): Script {
  const dir = face(g, f), w = o.w ?? f.r + 5;
  pose(f, o.pose ?? 'attack', o.wind, o.wind);
  // 印は走り抜けるまで残し、もう通った分だけ縮める。走り出しで消すと、見えない道ではねられる。
  const dist = chargeLength(f, dir, o.dist);
  if (dist < 1) { pose(f, 'idle', o.rec); yield o.rec; return; }
  const t = dist / o.speed, lane = g.held(f, line(f.x, f.y, dir, dist, w), o.wind);
  lane.stay = t; lane.omen = o.trail === 'fire' ? 'ember' : 'track';
  yield o.wind;
  const cart = f.kind === 'cart', ram = f.kind === 'rammer';
  const tread = f.horde || o.walls ? new Set<Structure>() : undefined;
  let struck = false, moved = 0;
  pose(f, 'run', t);
  for (let s = 0; s < t; s += 1 / 60) {
    if (f.rank < 3 && f.root > 0) {
      g.fx({ k: 'snap', x: f.x, y: f.y });
      break;
    }
    // 転がり出すまでの重さ。終わりに一歩分の端数があっても轅は轍の先へ出ない。
    const u = Math.min(1, (s + 1 / 60) / t);
    const step = cart ? dist * u * (1 + u) / 2 - moved : Math.min(o.speed / 60, dist - moved);
    if (step < 1e-6) break;
    const nx = f.x + Math.cos(dir) * step, ny = f.y + Math.sin(dir) * step;
    if (FOES[f.kind].walls !== 'over' && (!g.zone.fits(nx,ny,Math.min(f.r,8)) ||
        g.relics.walls.length && g.relics.across(f.x,f.y,nx,ny,Math.min(f.r,8))?.kind==='stone')) {
      g.fx({ k:'thud', x:f.x, y:f.y, r:24 });
      if (f.rank>=2) f.poise=0;
      if (f===g.company?.leader) g.company.rule?.crash?.(g,f);
      if (f.state !== 'act') return;
      break;
    }
    f.x = nx; f.y = ny; f.heading = dir; moved += step;
    committed(f);
    if (cart) f.walk += step / 26;
    lane.x = nx; lane.y = ny; lane.r = Math.max(w, dist - moved);
    if (!struck) {
      struck = foeStrike(g, f, circle(nx, ny, w), (o.dmg ?? 1.3) * dmgOf(f), o.type ?? 'blunt',
        { reaches: handReach(g, f), push: o.push ?? 240, heavy: o.heavy, walls: o.walls, tread });
      if (f.state === 'stagger' || f.state === 'dead') return; // 盾の反撃で崩れた姿を上書きしない。
      if (struck && ram) break;
    }
    if (o.trail && Math.round(s * 60) % 7 === 0) g.foePatch(o.trail, f.x, f.y, 20, 3, dmgOf(f) * 0.35, f.id);
    yield 1 / 60;
  }
  g.tells = g.tells.filter((q) => q !== lane);
  pose(f, o.pose==='brace' ? 'brake' : 'idle', o.rec);
  yield o.rec;
}

const FLESH = { cut: 0.1, fire: 0.25 }, BONE = { blunt: 0.4, pierce: -0.3, holy: 0.15 }, ARMOR = { blunt: 0.3, cut: -0.25, pierce: -0.1 }, GHOST = { holy: 0.5, cut: -0.3, pierce: -0.3, blunt: -0.3, taint: -0.4 }, WOOD = { fire: 0.6, cut: 0.2, pierce: -0.4 };

export const FOES: Record<string, FoeDef> = {
  ...wildFoes(), ...greatFoes(),
  zombie: { name: '屍者', hp: 42, dmg: 10, speed: 52, r: 7, poise: 20, weak: FLESH, near: 20, ai: 'melee', sound: 'flesh', moves: [
    { id: 'claw', min: 0, max: 26, cd: 1.1, run: (g, f) => blow(g, f, { wind: 0.5, rec: 0.45, reach: 32, w: 1.5, lunge: 60, type: 'blunt' }) },
    { id: 'grab', min: 20, max: 60, cd: 5, w: 0.5, run: (g, f) => blow(g, f, { wind: 0.65, rec: 0.7, reach: 26, w: 1.3, lunge: 330, dmg: 1.3, slow: 1.2, pose: 'grab', fx: 'clutch' }) },
  ] },
  skeleton: { name: '骸骨', hp: 34, dmg: 12, speed: 74, r: 6, poise: 16, weak: BONE, near: 26, ai: 'melee', sound: 'bone', moves: [
    { id: 'slash', min: 0, max: 32, cd: 0.9, run: (g, f) => blow(g, f, { wind: 0.42, rec: 0.36, reach: 38, w: 1.7, lunge: 70, type: 'cut' }) },
    { id: 'two', min: 0, max: 34, cd: 4, w: 0.7, *run(g, f) { yield* blow(g, f, { wind: 0.45, rec: 0.12, reach: 38, w: 1.7, lunge: 120, type: 'cut', pose: 'sweep' }); yield* blow(g, f, { wind: 0.3, rec: 0.6, reach: 40, w: 2, lunge: 150, type: 'cut', dmg: 1.2 }); } },
  ] },
  archer: { name: '骸の射手', hp: 28, dmg: 11, speed: 64, r: 6, poise: 12, weak: BONE, near: 210, ai: 'ranged', sound: 'bone', moves: [
    { id: 'shot', min: 40, max: 330, cd: 1.7, run: (g, f) => bolt(g, f, { wind: 0.62, rec: 0.4, speed: 290, look: 'foearrow', pose: 'shoot' }) },
    { id: 'kick', min: 0, max: 30, cd: 2.5, run: (g, f) => blow(g, f, { wind: 0.35, rec: 0.4, reach: 28, w: 1.4, dmg: 0.6, push: 260, pose: 'kick', fx: 'kick' }) },
  ] },
  wraith: { name: '死霊', hp: 36, dmg: 13, speed: 62, r: 6, poise: 26, weak: GHOST, near: 110, ai: 'fly', walls: 'through', nobody: true, sound: 'ghost', moves: [
    { id: 'wail', min: 30, max: 220, cd: 2.4, run: (g, f) => bolt(g, f, { wind: 0.6, rec: 0.5, speed: 150, look: 'wisp', type: 'taint', home: 1.6, slow: 1 }) },
    { id: 'pass', min: 40, max: 170, cd: 5, w: 0.7,
      when(g,f) {
        const t=g.targetOf(f), d=Math.atan2(t.y-f.y,t.x-f.x);
        return g.zone.flies(f.x,f.y,f.x+Math.cos(d)*9.4*18,f.y+Math.sin(d)*9.4*18);
      },
      *run(g, f) {
      const d = face(g,f), vx = Math.cos(d)*9.4, vy = Math.sin(d)*9.4;
      pose(f,'pass',0.85,0.55);
      // 通る筋すべてには当たらない。手を開く二箇所だけに冷気を溜める。
      const hits = [9,16].map(tick => {
        const s = circle(f.x+vx*tick,f.y+vy*tick,24);
        g.tell(f,s,0.55+(tick-1)/60);
        return {s,tick};
      });
      yield 0.55;
      // 構えの間に押されても、今いる所から最初の印へ滑り込む。
      const dx = f.x-hits[0].s.x+vx*9, dy = f.y-hits[0].s.y+vy*9;
      for (let i=1; i<=18; i++) {
        const slide = Math.max(0,1-i/9);
        const x=hits[0].s.x+vx*(i-9)+dx*slide, y=hits[0].s.y+vy*(i-9)+dy*slide;
        if (!g.zone.flies(f.x,f.y,x,y)) return;
        f.x=x; f.y=y;
        for (const q of hits) if (q.tick===i) foeStrike(g, f, q.s, dmgOf(f), 'taint', {slow:1.5});
        yield 1/60;
      }
      pose(f,'guard',0.6);
      yield 0.6;
    } },
  ] },
  deadknight: { name: '屍騎士', hp: 92, dmg: 17, speed: 58, r: 8, poise: 52, weak: ARMOR, near: 28, ai: 'melee', sound: 'armor', xp: 2, moves: [
    { id: 'cleave', min: 0, max: 36, cd: 1.2, run: (g, f) => blow(g, f, { wind: 0.62, rec: 0.5, reach: 46, w: 2.2, lunge: 90, type: 'cut', push: 160 }) },
    { id: 'thrust', min: 24, max: 90, cd: 3.2, run: (g, f) => blow(g, f, { wind: 0.7, rec: 0.6, shape: 'line', reach: 84, w: 9, lunge: 260, type: 'pierce', dmg: 1.25, heavy: true, pose: 'thrust' }) },
    { id: 'raise', min: 0, max: 130, cd: 7, w: 0.6, *run(g, f) {
      // 盾を押し付ける間だけ追う。肩を引く時の足音から刃が来るまで、脇に出られる。
      pose(f, 'guard', 1.3, 1.62);
      f.guard = 0.8;
      for (let i = 0; i < 9; i++) { face(g, f); yield 0.1; }
      const dir = face(g, f);
      g.fx({ k: 'shieldShift', x: f.x, y: f.y });
      yield 0.4;
      f.guard = 0;
      yield* blow(g, f, { dir, wind: 0.32, rec: 0.7, reach: 52, w: 2.6, lunge: 240, type: 'cut', dmg: 1.3, pose: 'sweep' });
    } },
  ] },
  bloated: { name: '膨れ屍', hp: 80, dmg: 15, speed: 36, r: 9, poise: 40, weak: { pierce: 0.3, fire: 0.3, blunt: -0.2 }, near: 22, ai: 'melee', sound: 'flesh', moves: [
    { id: 'slam', min: 0, max: 30, cd: 1.8, run: (g, f) => blow(g, f, { wind: 0.7, rec: 0.6, shape: 'circle', ahead: 16, reach: 32, push: 180 }) },
    { id: 'spew', min: 40, max: 150, cd: 4.5, *run(g, f) {
      const {x,y} = g.targetOf(f);
      face(g,f); pose(f,'spew',1.2,0.7);
      const s = circle(x,y,34), mark = g.tell(f,s,0.95);
      yield 0.7;
      // 口を離れた後は、吐いた主を倒しても胆汁とその落下点は消えない。
      mark.foe = 0; mark.t = mark.dur-0.25;
      g.foeLob(f,x,y,'bile',0.25,approach=>{
        foeStrike(g,f,s,dmgOf(f)*0.8,'taint',{rot:0.3*dmgOf(f), approach});
        g.foePatch('rot',x,y,32,4,dmgOf(f)*0.3, f.id);
      });
      yield 0.5;
    } },
  ], onDeath(g, f) {
    const { x, y } = f;
    g.tell(null, circle(x, y, 54), 0.75, false, false, 'rot');
    g.after(0.75, g.pendingStrike(f, () => {
      foeStrike(g, f, circle(x, y, 54), dmgOf(f) * 1.4, 'taint', { push: 200, rot: 0.3 * dmgOf(f) });
      g.fx({ k: 'gore', x, y, r: 54, type: 'taint' });
      g.foePatch('rot', x, y, 40, 4, dmgOf(f) * 0.3, f.id);
    }));
  } },
  banner: { name: '旗持ち', hp: 58, dmg: 10, speed: 56, r: 7, poise: 30, weak: BONE, near: 130, ai: 'support', sound: 'bone', xp: 1.8, moves: [
    { id: 'call', min: 0, max: 320, cd: 6, *run(g, f) { pose(f, 'guard', 1.4, 0.8); g.fx({ k: 'horn', x: f.x, y: f.y }); yield 0.8; for (const q of g.foesNear(f.x, f.y, 190)) if (q !== f && q.state !== 'dead') { q.k = Math.max(q.k, 6); g.fx({ k: 'rally', x: q.x, y: q.y }); } yield 0.6; } },
    { id: 'pole', min: 0, max: 40, cd: 1.6, run: (g, f) => blow(g, f, { wind: 0.5, rec: 0.5, reach: 48, w: 1.4, push: 170 }) },
  ] },
  hanged: { name: '吊られ屍', hp: 38, dmg: 12, speed: 70, r: 6, poise: 18, weak: FLESH, near: 60, ai: 'melee', sound: 'flesh', moves: [
    { id: 'whip', min: 20, max: 96, cd: 1.8, run: (g, f) => blow(g, f, { wind: 0.52, rec: 0.45, shape: 'line', reach: 104, w: 7, type: 'cut', slow: 0.8, fx: 'whip', pose: 'whip' }) },
    { id: 'choke', min: 50, max: 130, cd: 6, run: (g, f) => blow(g, f, { wind: 0.75, rec: 0.7, shape: 'line', reach: 130, w: 9, dmg: 0.7, root: 0.9, push: -300, fx: 'rope', pose: 'choke' }) },
  ] },
  horse: { name: '骸の馬', hp: 74, dmg: 18, speed: 96, r: 10, poise: 44, weak: BONE, near: 120, ai: 'melee', sound: 'bone', xp: 1.7, moves: [
    { id: 'charge', min: 60, max: 280, cd: 2.6, run: (g, f) => charge(g, f, { wind: 0.7, dist: 270, speed: 420, pose: 'brace', rec: 0.7, heavy: true, w: 15 }) },
    { id: 'stomp', min: 0, max: 34, cd: 2, run: (g, f) => blow(g, f, { wind: 0.55, rec: 0.5, shape: 'circle', ahead: 16, reach: 30, pose: 'rear', push: 220 }) },
  ] },
  dog: { name: '骸の犬', hp: 20, dmg: 8, speed: 128, r: 6, poise: 8, weak: FLESH, near: 44, ai: 'pack', walls: 'over', sound: 'flesh', xp: 0.7, moves: [
    { id: 'leap', min: 16, max: 84, cd: 1.9, when: (_g, f) => f.root <= 0, *run(g, f) {
      const d = face(g, f), dx = 6.4 * Math.cos(d), dy = 6.4 * Math.sin(d);
      const reaches = (x: number, y: number, target?: ReadonlySet<number>) => g.zone.vaults(f.x, f.y, x, y, target) &&
        (!g.relics.walls.length || !g.relics.across(f.x, f.y, x, y));
      const wind = 0.38, flight = 13 / 60;
      pose(f, 'attack', wind + flight, wind);
      const lane = g.held(f, line(f.x, f.y, d, 13 * 6.4, 14), wind, null);
      lane.stay = flight; lane.reaches = reaches;
      yield wind;
      let hit = false;
      for (let i = 0; i < 13; i++) {
        const x = f.x + dx, y = f.y + dy;
        // 飛び立つ直前や着地際に網・狩り罠に掛かった足を、そのまま運んでしまわない。
        if (f.root > 0 || !reaches(x, y)) break;
        f.x = lane.x = x; f.y = lane.y = y; lane.r = (12 - i) * 6.4;
        f.z = Math.sin((i / 13) * Math.PI) * 14;
        if (!hit) hit = foeStrike(g, f, circle(x, y, 14), dmgOf(f), 'cut', { push: 60, reaches, vault: true });
        yield 1 / 60;
      }
      f.z = 0;
      g.tells = g.tells.filter(t => t !== lane);
      pose(f, 'land', 0.45);
      yield 0.45;
    } },
  ] },
  crow: { name: '屍喰い鴉', hp: 13, dmg: 7, speed: 118, r: 5, poise: 4, weak: { pierce: 0.4 }, near: 90, ai: 'fly', walls: 'through', sound: 'flesh', xp: 0.6, moves: [
    { id: 'dive', min: 30, max: 150, cd: 2.4, *run(g, f) {
      const {x,y} = g.targetOf(f);
      face(g,f); pose(f,'attack',0.85,0.5);
      g.tell(f,circle(x,y,17),0.62);
      yield 0.42;
      const sx=f.x,sy=f.y;
      for(let i=1;i<=12;i++){
        const nx=sx+(x-sx)*i/12, ny=sy+(y-sy)*i/12;
        if (!g.zone.flies(f.x,f.y,nx,ny)) return;
        f.x=nx;f.y=ny;f.z=26*(1-i/12);
        yield 1/60;
      }
      foeStrike(g,f,circle(x,y,17),dmgOf(f),'pierce');
      yield 0.5;
    } },
  ], onUpdate(_g, f, dt) { if (f.state === 'chase') f.z += (26 - f.z) * Math.min(1, dt * 3); } },
  cart: { name: '骸の荷車', hp: 150, dmg: 22, speed: 40, r: 13, poise: 90, weak: WOOD, near: 40, ai: 'melee', walls: 'break', sound: 'wood', xp: 2.2, moves: [
    { id: 'ram', min: 30, max: 200, cd: 3.5, run: (g, f) => charge(g, f, { wind: 0.9, dist: 180, speed: 260, pose: 'brace', rec: 1, heavy: true, w: 19, walls: 3 }) },
    { id: 'crush', min: 0, max: 40, cd: 2, run: (g, f) => blow(g, f, { wind: 0.8, rec: 0.6, shape: 'circle', ahead: 18, reach: 38, push: 240, heavy: true, walls: 2 }) },
  ] },
  // 門破り：人には目もくれず、丸太で壁と門を突く。突く前に大きく引くので、その間に崩せば丸太を取り落とす。
  rammer: { name: '門破り', hp: 140, dmg: 17, speed: 66, r: 10, poise: 62, weak: { ...FLESH, pierce: 0.15 }, near: 26, ai: 'melee', walls: 'break', sound: 'flesh', xp: 2.2, moves: [
    { id: 'batter', min: 0, max: 40, cd: 1.6, run: (g, f) => blow(g, f, { wind: 0.85, rec: 0.75, shape: 'line', reach: 58, w: 12, lunge: 170, push: 300, heavy: true, walls: 4 }) },
    { id: 'charge', min: 60, max: 190, cd: 5, run: (g, f) => charge(g, f, { wind: 0.9, dist: 200, speed: 270, pose: 'brace', rec: 1.1, heavy: true, w: 14, walls: 5 }) },
  ] },
  bell: { name: '鳴る鐘', hp: 86, dmg: 13, speed: 30, r: 10, poise: 70, weak: { blunt: 0.4, cut: -0.4, pierce: -0.4 }, near: 150, ai: 'support', sound: 'metal', xp: 2, moves: [
    { id: 'toll', min: 0, max: 260, cd: 4, *run(g, f) { pose(f, 'attack', 1.5, 0.9); g.held(f, circle(f.x, f.y, 96), 0.9); yield 0.9; g.fx({ k: 'bell', x: f.x, y: f.y, r: 96 }); foeStrike(g, f, circle(f.x, f.y, 96), dmgOf(f), 'blunt', { slow: 1.4, push: 60 }); if (f.hunt !== 'caller' && g.inBattle(f, 260) < 10) for (let i = 0; i < 2; i++) arrive(g, f, 'zombie', { x: f.x + g.rng.range(-70, 70), y: f.y + g.rng.range(-70, 70) }); yield 0.8; } },
  ] },
  eel: mudEel(),
  worm: { name: '墓蟲', hp: 60, dmg: 16, speed: 90, r: 9, poise: 30, weak: { cut: 0.3, fire: 0.2 }, near: 0, ai: 'melee', sound: 'bone', xp: 1.5, moves: [
    { id: 'burrow', min: 0, max: 400, cd: 1.6, *run(g, f) {
      face(g, f);
      pose(f, 'dig', 0.35);
      yield 0.35;
      f.hidden = true;
      f.vx = f.vy = 0;
      for (let i = 0; i < 48; i++) {
        const q = g.targetOf(f), dx = q.x - f.x, dy = q.y - f.y, d = hypot(dx, dy);
        if (d < 14) break;
        // 土を掘り返した所で体が出られるようにする。石積みの下に半身を残さない。
        const nx = f.x + dx * 4.6 / d, ny = f.y + dy * 4.6 / d;
        if (g.zone.fits(nx, ny, f.r)) { f.x = nx; f.y = ny; }
        if (i % 4 === 0) g.fx({ k: 'dirt', x: f.x, y: f.y });
        yield 1 / 30;
      }
      face(g, f);
      const hole = circle(f.x, f.y, 34);
      g.tell(f, hole, 0.6);
      yield 0.6;
      // 掘った後は追わない。泥を抜く穴も、突き上げも、同じ位置に残す。
      f.x = hole.x; f.y = hole.y; f.hidden = false;
      pose(f, 'attack', 1.5, 0);
      foeStrike(g, f, hole, dmgOf(f), 'pierce', { push: 200, heavy: true });
      g.fx({ k: 'thud', text: 'worm', x: f.x, y: f.y, r: hole.r });
      yield 1.5;
    } },
  ] },
  tree: { name: '枝絡み', hp: 88, dmg: 14, speed: 0, r: 9, poise: 999, weak: WOOD, near: 0, ai: 'rooted', rooted: true, sound: 'wood', xp: 1.6, moves: [
    { id: 'lash', min: 0, max: 76, cd: 1.5, run: (g, f) => blow(g, f, { wind: 0.6, rec: 0.5, reach: 84, w: 1.6, type: 'cut', push: 140, omen: 'root' /* 根付いて向きが変わらず、枝の構えだけでは薙ぐ側が読めない */ }) },
    { id: 'roots', min: 50, max: 260, cd: 3.4, *run(g, f) { const t = g.targetOf(f), x = t.x, y = t.y; pose(f, 'roots', 1.3, 0.8); g.tell(f, circle(x, y, 26), 0.8); yield 0.8; foeStrike(g, f, circle(x, y, 26), dmgOf(f), 'pierce', { root: 1 }); g.fx({ k: 'roots', x, y, r: 26 }); yield 0.5; } },
  ] },
  beetle: { name: '骸喰い虫', hp: 30, dmg: 10, speed: 84, r: 8, poise: 34, weak: { blunt: 0.35, pierce: 0.1, cut: -0.4 }, near: 22, ai: 'pack', sound: 'shell', moves: [
    { id: 'bite', min: 0, max: 24, cd: 1.3, run: (g, f) => blow(g, f, { wind: 0.42, rec: 0.4, reach: 28, w: 1.5, lunge: 90, type: 'cut' }) },
    { id: 'roll', min: 60, max: 200, cd: 4.5, run: (g, f) => charge(g, f, { wind: 0.55, dist: 190, speed: 300, pose: 'brace', rec: 0.7, dmg: 1.1 }) },
  ] },
  // 仕掛けの番：巨木へ通う根の心と、骨を起こし続ける呼び旗。動かず、まわりの者に守られている。
  rootheart: { name: '根の心', hp: 230, dmg: 14, speed: 0, r: 11, poise: 999, weak: { ...WOOD, fire: 0.6 }, near: 0, ai: 'rooted', rooted: true, sound: 'wood', xp: 3, moves: [
    { id: 'lash', min: 0, max: 92, cd: 1.7, run: (g, f) => blow(g, f, { wind: 0.65, rec: 0.5, reach: 98, w: 2, type: 'cut', push: 200, omen: 'root' }) },
  ] },
  boneflag: { name: '呼び旗', hp: 210, dmg: 13, speed: 0, r: 9, poise: 999, weak: BONE, near: 0, ai: 'rooted', rooted: true, sound: 'bone', xp: 3, moves: [
    { id: 'pole', min: 0, max: 56, cd: 1.8, run: (g, f) => blow(g, f, { wind: 0.55, rec: 0.5, shape: 'circle', reach: 62, push: 240 }) },
  ] },
  armor: { name: '空の鎧', hp: 120, dmg: 20, speed: 46, r: 9, poise: 80, weak: { ...ARMOR, holy: 0.2, taint: -0.4 }, near: 30, ai: 'melee', nobody: true, walls: 'break', sound: 'armor', xp: 2.2, moves: [
    { id: 'spin', min: 0, max: 50, cd: 3.6, *run(g, f) {
      yield* blow(g, f, { wind: 0.75, rec: 0.16, pose: 'spin', shape: 'circle', reach: 56, type: 'cut', push: 190, fx: 'armorSpin' });
      yield* blow(g, f, { wind: 0.42, rec: 0.8, pose: 'reap', shape: 'circle', reach: 56, type: 'cut', push: 190, heavy: true, fx: 'armorReap' });
    } },
    { id: 'chop', min: 0, max: 44, cd: 1.5, run: (g, f) => blow(g, f, { wind: 0.66, rec: 0.5, shape: 'line', reach: 64, w: 13, type: 'cut', dmg: 1.2, heavy: true }) },
  ] },
  werewolf: { name: '人狼', hp: 130, dmg: 18, speed: 118, r: 9, poise: 60, weak: { fire: 0.2, holy: 0.2 }, near: 34, ai: 'melee', walls: 'over', sound: 'flesh', xp: 3, moves: [
    { id: 'rend', min: 0, max: 40, cd: 1.6, *run(g, f) {
      for (const strike of ['attack', 'return', 'bite']) {
        const bite = strike === 'bite';
        yield* blow(g, f, { pose: strike, wind: strike === 'attack' ? 0.45 : 0.24, rec: bite ? 0.7 : 0.08,
          reach: bite ? 48 : 44, w: bite ? 1.15 : 1.9, lunge: 190, type: bite ? 'pierce' : 'cut', dmg: 0.75, fx: bite ? 'clutch' : undefined });
      }
    } },
    { id: 'pounce', min: 60, max: 230, cd: 3.4, when: (g, f) => {
      const t = g.targetOf(f);
      return f.root <= 0 && g.zone.vaults(f.x, f.y, t.x, t.y) && !g.relics.across(f.x, f.y, t.x, t.y);
    }, *run(g, f) {
      const t = g.targetOf(f), { x, y } = g.zone.near(t.x, t.y, 7, 32);
      const mark = circle(x, y, 40);
      let clear = true;
      face(g, f); pose(f, 'crouch', 0.45); g.tell(f, mark, 0.8).active = () => clear;
      yield 0.45;
      const sx = f.x, sy = f.y;
      pose(f, 'pounce', 1.05, 0.35);
      for (let i = 1; i <= 21; i++) {
        const nx = sx + (x - sx) * i / 21, ny = sy + (y - sy) * i / 21;
        // 造り付けの柵や門は跳び越す。途中に立つ盾の石壁・岩盤・閉じた扉は飛び越せない。
        // 一度ぶつかった後はその場へ降りる。予告した所への瞬間移動も、手前での爪もない。
        if (clear && (f.root > 0 || !g.zone.vaults(f.x, f.y, nx, ny) || g.relics.across(f.x, f.y, nx, ny))) {
          clear = false;
          g.fx({ k: 'stir', text: 'iron', x: f.x, y: f.y, z: f.z });
        }
        if (clear) { f.x = nx; f.y = ny; }
        f.z = Math.sin(i * Math.PI / 21) * 34;
        yield 1 / 60;
      }
      // 跳んだ後で建物が立ったら、不意に別の場所を打たずに着地だけする。
      f.z = 0;
      if (clear && g.zone.free(x, y)) {
        f.x = x; f.y = y;
        foeStrike(g, f, mark, dmgOf(f) * 1.3, 'cut', { push: 220, heavy: true, reaches: handReach(g, f) });
        g.fx({ k: 'thud', x: f.x, y: f.y, r: 40 });
      } else g.fx({ k: 'stir', text: 'gravel', x: f.x, y: f.y });
      yield 0.7;
    } },
    { id: 'howl', min: 80, max: 400, cd: 13, w: 0.5, *run(g, f) { pose(f, 'howl', 1.1, 0.7); g.fx({ k: 'howl', x: f.x, y: f.y }); yield 0.7; if (g.inBattle(f, 320) < 9) for (let i = 0; i < 3; i++) arrive(g, f, 'dog', { x: f.x + g.rng.range(-60, 60), y: f.y + g.rng.range(-60, 60) }); yield 0.4; } },
  ] },
};

/** 強い敵に付く性質。頭上の印と、狙ったときの説明に使う。 */
export const TRAITS: Record<string, { name: string; desc: string }> = {
  hard: { name: '硬化', desc: '打撃以外を軽減' },
  swift: { name: '俊足', desc: '移動と攻撃が速い' },
  burning: { name: '火炎', desc: '足跡が燃え、死ぬと爆発' },
  rotting: { name: '腐敗', desc: '一撃と死に際に穢れ' },
  warded: { name: '護衛', desc: '仲間のそばで被害軽減' },
  calling: { name: '援軍', desc: '呼び声はよろめきで止まる' },
  drinking: { name: '吸血', desc: '体力を奪って三度まで回復' },
  unquiet: { name: '再起', desc: '一度蘇る。聖に弱い' },
};
export const TRAIT_IDS = Object.keys(TRAITS);

// 胴の中心。数字の高さや角・翼の上端を使うと、背の低い獣の頭上に傷が浮く。
const chest: Readonly<Record<string,number>> = {
  rat: 4, leech: 5, hand: 6, crow: 6, dog: 7, worm: 4, beetle: 3, eel: 7,
  kite: 12, boglight: 10, stilt: 26, bell: 20, armor: 22, horse: 12,
  harrow: 41, kiln: 42, shrinebearer: 44, keel: 34, rider: 33, reliquary: 32, quarry: 35,
};
// 足を折った時、歩行中の胸を狙うと矢先も破片も翼の上を通ってしまう。
const kneeling: Readonly<Record<string, readonly number[]>> = {
  stilt: [21, 14, 8], kite: [12, 7, 4], horse: [6, 6], crow: [2, 2], armor: [8, 8],
  // 渡し守が舟を傾ける時、奈落の蟲が胴を折る時は、元の高さが空洞になる。
  ferryman: [19, 19], quarry: [65, 27],
};
export function woundHeight(f: Foe): number {
  const heights = f.state === 'stagger' ? kneeling[f.kind] : undefined;
  const z = heights?.[staggerFrame(f.poseT, heights.length)] ?? chest[f.kind] ?? (f.rank === 3 ? 26 : 14);
  return f.z + z * f.scale;
}

/** 命中音と飛び散る欠片を、打った相手の同じ材質から選ぶ。 */
export function struck(kind?: string): Exclude<FoeDef['sound'], 'armor'> {
  const s = kind && FOES[kind]?.sound;
  return s === 'armor' ? 'metal' : s || 'flesh';
}

/** 崩れた時に散るもの。普段の打音は骨でも、生き残った風切羽を落とす鳥がいる。 */
export function loosened(kind?: string) {
  if (kind === 'rat' || kind === 'dog' || kind === 'werewolf') return 'fur';
  if (kind === 'kite' || kind === 'stilt' || kind === 'crow') return 'feather';
  if (kind === 'hand') return 'ring';
  if (kind === 'eel' || kind === 'leech') return 'mud';
  return kind ? struck(kind) : 'metal';
}
