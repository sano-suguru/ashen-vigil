// 出来事（Game の Fx）を、コマごとの絵・粒・地面の跡・数字にする。乱数は見た目だけに使う Math.random。
import { SHED } from './stagger';
import { crownHeight } from './badges';
import { DamageNumbers } from './numbers';
import { collapse } from './collapse';
import type { Material } from '../game/breakage';
import type { ModelName } from '../art/models';
import type { Fx, Wound } from '../game/types';
import { loosened, struck } from '../game/foes';
import type { Game } from '../game/game';
import { runOn } from '../game/ground-path';
import { SKILLS } from '../game/skills';
import type { Camera } from './camera';
import type { Scene } from './scene';
import type { Emission } from './layers';
import type { Color } from './brush';
import { GLOW, Sheet, cel, dith, noise, rand, sizeOf, turnOf, type Cel } from './cels';
import { put } from './omens';
import { FOE_STRIKES } from './foestrikes';
import { TRAIL_OF } from './foecuts';
import { TRAILS } from './swing-paths';
import { BLOOD, FIRE, HOLY, ROT, STEEL, STONE, STRIKES, SWINGS, type Strike } from './strikes';
import { QUIET, type Signal } from '../game/awaken';
import { drawThread, type Thread } from './threads';
import { lamplight, LAMP_TIME } from '../game/calls/marsh';
import { holds } from '../game/holds';
import { BOONS } from './boons';

const rnd = (a: number, b: number): number => a + Math.random() * (b - a);

/** 粒。glow は光る強さ、drag は空気の重さ、grav は落ちる速さ。 */
interface Mote { x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number; life: number; s: number; r: number; g: number; b: number; a: number; glow: number; grav: number; drag: number }
/** いま動いている一つの絵。 */
// 小さな獣を斬った時は、火花や切っ先で獲物ごと塗り潰さない。
const impactSize: Readonly<Record<string, number>> = {
  rat: 0.54, beetle: 0.51, worm: 0.56, leech: 0.57, hand: 0.61, crow: 0.59, dog: 0.73, eel: 0.73,
};
interface Play { id: string; s: Strike; x: number; y: number; z: number; a: number; r: number; t: number; q: number; dye: string; k: number }
/** 地面に残る染み。 */
interface Stain { x: number; y: number; r: number; t: number; life: number; look: 'blood' | 'soot' | 'ichor' | 'crater'; q: number }

/** 力の宿った武器の技。形はそのまま、鋼と血の色だけを力の色へ置き換える。 */
const DYES: Record<string, ReadonlyMap<number, number>> = Object.fromEntries(([['fire', FIRE], ['holy', HOLY], ['taint', ROT], ['ghost', [0xe8f2ff, 0xb4cdf0, 0x7c98c4, 0x46608e, 0x243250]]] as [string, readonly number[]][]).map(([k, to]) => {
  const m = new Map<number, number>();
  STEEL.forEach((c, i) => m.set(c, to[Math.min(to.length - 1, i)] + (i < 3 ? GLOW : 0)));
  BLOOD.forEach((c, i) => m.set(c, to[Math.min(to.length - 1, i + 1)])); STONE.forEach((c, i) => m.set(c, to[Math.min(to.length - 1, i + 1)]));
  return [k, m];
}));

/** 合図の名から絵へ。技の絵（Fx.art）がない物だけに使う。 */
const ART: Record<string, string> = {
  armorSpin: 'armorSpin', armorReap: 'armorReap',
  ...Object.fromEntries(Object.keys(FOE_STRIKES).map((k) => [k, k])), // 主の力の技は、合図の名がそのまま絵の名
  bough: 'bough', hang: 'hang', kick: 'foekick', clutch: 'foeclutch', foeswing: 'foeswing', foechop: 'foechop', slam: 'slam', thud: 'slam', quake: 'slam', stomp: 'slam', crack: 'slam', rock: 'rock', ring: 'ring', bell: 'bell', gore: 'gore', execute: 'break', chain: 'chain', whip: 'cordwhip', rope: 'rope', beam: 'beam', starline: 'beam', ray: 'ray', gouge: 'gouge', bonerise: 'bonerise', roots: 'roots', rootring: 'rootring', crackline: 'crackline', star: 'starfall', ribrise: 'ribrise', starnova: 'starnova', coldray: 'coldray', discharge: 'discharge',
  horn: 'horn', howl: 'horn', rally: 'roused', phase: 'horn', smoke: 'soot', snuff: 'soot', hordelost: 'soot', dodge: 'dodge', parry: 'spark', clang: 'spark', guard: 'spark', kill: 'kill', vanish: 'vanish', allygone: 'vanish', fizzle: 'vanish', arrive: 'vanish', summon: 'rise', rise: 'rise', dirt: 'puffs', burrow: 'rise',
  hurt: 'hurt', levelup: 'crown', landopen: 'crown', bury: 'crown', revive: 'crown', heal: 'heal', takeflask: 'heal', wardup: 'aegis', bloodpay: 'bloodpay', splash: 'water', douse: 'water', potbreak: 'shards', cratebreak: 'debris', structfell: 'debris', postfell: 'debris', doorbreak: 'debris', gateopen: 'debris', scrap: 'debris', post: 'flare', hordewon: 'flare', bind: 'grab', wallhands: 'wallhands', lull: 'crown', starburst: 'beam',
};
const CLAWED = new Set(['zombie', 'bloated', 'werewolf', 'plague', 'wraith', 'archer', 'broodmother']);
/** 薙ぎの跡を得物で選ぶ。 */
const CUTS: Record<string, string> = { ...TRAIL_OF, banner: 'pole', boneflag: 'pole', headsman: 'axe', armor: 'iron', foreman: 'iron', warden: 'iron' };
const cutOf = (kind: string, wide: boolean): string => `${CUTS[kind] ?? 'foe'}${wide ? 'wide' : 'swing'}`;
const DUSTY = new Set(['slam', 'thud', 'quake', 'stomp', 'rock', 'foechop']);

export class Effects {
  // 霊の最期は絵だけ。蘇生や死体を使う技の対象を増やさない。
  fading: { kind: string; x: number; y: number; heading: number; t: number; life: number }[] = [];
  private threads: Thread[] = [];
  motes: Mote[] = [];
  plays: Play[] = [];
  stains: Stain[] = [];
  readonly damage = new DamageNumbers();
  shake = 0;
  shakeA = 0;
  flash = 0;
  /** 動きを抑える設定（揺れ・閃きを弱める）。 */
  calm = false;
  /** 傷の数字。効き目は敵の反応で伝えるので、初めは出さない（設計書「戦い」）。 */
  numbers = false;
  /** 自分で光る画素と添えた光を出すか（見分けの確かめに切れるようにする）。 */
  glow = true;
  /** 敵が最後に受けた傷の種類（印の絵を選ぶ）。 */
  readonly wounds = new Map<number, string>();

  clear(): void { this.fading.length = this.threads.length = this.motes.length = this.plays.length = this.stains.length = 0; this.shake = 0; this.damage.clear(); this.wounds.clear(); }

  private puff(x: number, y: number, z: number, n: number, rgb: Color, o: { v?: number; up?: number; s?: number; life?: number; glow?: number; grav?: number; a?: number; dir?: number; spread?: number; drag?: number; r?: number } = {}): void {
    if (this.motes.length > 500) n = Math.ceil(n / 4);
    for (let i = 0; i < n; i++) {
      const d = o.dir === undefined ? rnd(0, 6.283) : o.dir + rnd(-1, 1) * (o.spread ?? 0.6), v = (o.v ?? 40) * rnd(0.3, 1), q = o.r ?? 3, k = rnd(0.82, 1.12), l = o.life ?? 0.5;
      this.motes.push({ x: x + rnd(-q, q), y: y + rnd(-q, q), z: z + rnd(-2, 3), vx: Math.cos(d) * v, vy: Math.sin(d) * v, vz: rnd(0.2, 1) * (o.up ?? 30), t: 0, life: l * rnd(0.6, 1.2), s: Math.max(1, Math.round((o.s ?? 1) * rnd(0.7, 1.4))), r: Math.min(255, rgb[0] * k), g: Math.min(255, rgb[1] * k), b: Math.min(255, rgb[2] * k), a: o.a ?? 1, glow: o.glow ?? 0, grav: o.grav ?? 90, drag: o.drag ?? 2 });
    }
  }
  private stain(x: number, y: number, r: number, look: Stain['look'], life = 30): void { this.stains.push({ x, y, r, t: 0, life, look, q: Math.floor(Math.random() * 5) }); if (this.stains.length > 90) this.stains.shift(); }
  quake(n: number, a = 0): void { const k = this.calm ? 0.35 : 1; if (n * k > this.shake) { this.shake = n * k; this.shakeA = a; } }

  /** 絵を一つ動かし始める。同じ所に同じ絵が重なる時は、古い方を止める。 */
  play(id: string, x: number, y: number, a: number, r: number, o: { z?: number; dye?: string; s?: Strike; k?: number } = {}): void {
    const s = o.s ?? STRIKES[id] ?? BOONS[id]; if (!s) return;
    if (id === 'panes') this.play('panesBack', x, y, a, r, o);
    if (id === 'aegis') this.play('aegisBack', x, y, a, r, o); // 枠の奥の半分。体を挟む
    if (this.plays.length > 110) { if (id.startsWith('hit:')) return; this.plays.shift(); }
    this.plays.push({ id, s, x, y, z: o.z ?? 0, a, r: Math.max(8, sizeOf(r)), t: 0, q: Math.floor(Math.random() * (s.seeds ?? 1)), dye: o.dye ?? '', k: o.k ?? 1 });
  }

  /** 出来事を一つ受け取る。 */
  on(e: Fx, g: Game): void {
    const { x, y } = e, a = e.a ?? 0, r = e.r ?? 30;
    if (e.k === 'stagger') {
      const shed = loosened(e.text);
      if (shed === 'metal') this.play('stagger', x, y, a, 20, { z: e.z });
      else this.play('stagger:' + shed, x, y, a, 20, { z: e.z, s: SHED[shed], k: e.text === 'worm' ? 0.57 : 1 });
      return;
    }
    if (e.art === 'scourge') {
      this.threads.push({ at:e, t:0, life:0.43 });
      return;
    }
    if (e.art === 'mourningLink') {
      this.threads.push({ at:e, t:0, life:0.39 });
      return;
    }
    if (e.art === 'filament') {
      this.threads.push({ at:e, t:0, life:0.32 });
      return;
    }
    if (e.k === 'stir') {
      if (e.art === 'lamplight') this.threads.push({ at: { ...e }, t: 0, life: LAMP_TIME });
      else if (e.r) {
        let life = e.text === 'iron' ? 0.72 : 0.54;
        if (e.art === 'castRope') life = 0.81;
        if (e.art === 'dropRope') life = 0.9;
        if (e.art === 'sill') life = 0.96;
        if (e.art === 'vigilStep') life = e.n!;
        this.threads.push({ at: e, t: 0, life });
      }
      this.stir(e.text as Signal, x, y, e.z ?? 0);
      return;
    }
    if (e.k === 'hit') { this.hit(e, g); return; }
    if (e.k === 'stain') { this.stain(x, y, 7, 'ichor', 6); return; }
    if (e.k === 'pinhole') {
      for (const dir of [a, a + Math.PI]) this.puff(x, y, e.z ?? 13, 5, [168, 209, 238],
        { dir, spread: 0.21, v: 75, up: 12, grav: 197, glow: 0.26, s: 1.7, life: 0.33 });
      return;
    }
    if (e.k === 'sanctuary') {
      this.puff(x, y, 22, 8, [244, 220, 161], { v: 110, up: 18, drag: 2.1, grav: 156, glow: 0.35, life: 0.5 });
      return;
    }
    if (e.k === 'ballista' || e.k === 'watchshot') {
      const watch = e.k === 'watchshot';
      this.puff(x, y, watch ? 91 : 13, watch ? 3 : 5, watch ? [206, 195, 153] : [177, 139, 92], { dir: a, spread: 1.4, up: 32,
        v: watch ? 48 : 106, grav: 193, life: 0.26, s: 1.1 });
      return;
    }
    if (e.k === 'ensnare') {
      this.puff(x, y, 1, 7, [190, 166, 122], { up: 59, v: 27, grav: 243, life: 0.37 }); return;
    }
    if (e.k === 'gust') {
      this.puff(x, y, 15, this.calm ? 3 : 7, [211, 204, 176], { dir: a, spread: 0.05, r: 14, up: 14, v: r, drag: 0.3, grav: 26, s: 1.22, life: 0.84 });
      return;
    }
    if (e.k === 'unfasten') {
      this.puff(x,y,e.z ?? 12,7,e.text === 'kiln' ? [197,118,53] : [176,148,89],{dir:a, v:71, up:51, life:0.46, grav:320, s:2.3});
      this.quake(0.24,a); return;
    }
    if (e.k === 'fallingBlade' || e.k === 'netCastOff' || e.k === 'draught' || e.k === 'cofferFall') {
      this.play(e.k,x,y,a,r); return;
    }
    if (e.k === 'joint') {
      this.puff(x, y, e.z ?? 12, 6, [248, 202, 122], { dir: a, up: 66, grav: 224, v: 43, glow: 0.32, life: 0.28 });
      this.play('spark', x, y, a, 24, { z: e.z }); return;
    }
    if (e.k === 'footfall') {
      if (e.text === 'keel') this.play('water', x, y, a, 20);
      else this.puff(x, y, 1, 7, e.text === 'kiln' ? [144, 126, 106] : [132, 115, 91], { dir: a + Math.PI, v: 49, up: 24, grav: 127, life: 0.34, s: 1.6 });
      return;
    }
    if (e.k === 'gleam') {
      this.ember(x,y,e.text==='stand'?91:68,14,[248,207,137],17);
      return;
    }
    if (e.k === 'soak') {
      this.play('water',x,y,0,29);
      for (let i=0;i<9;i++) {
        const a=i*2.4, d=r*(0.28+0.068*i);
        this.fume(x+Math.cos(a)*d,y+Math.sin(a)*d,4,2,[185,196,186],6);
      }
      return;
    }
    if (e.k === 'splash') { this.play(e.art === 'splash' ? 'splash' : 'water', x, y, a, r); return; }
    // 手を離れない錘は、命中の停止や鈍足を受ける腕の姿と一緒に描く。
    if (e.k === 'chain' && e.text === 'penitent') return;
    if (e.k === 'kilnstrike') {
      this.play(e.k, x, y, a, r);
      this.quake(0.38, a);
      return;
    }
    if (e.k === 'bellows' || e.k === 'sickle' || e.k === 'towline' || e.k === 'censer' || e.k === 'pipes') {
      this.play(e.k, x, y, a, r); return;
    }
    if (e.k === 'vow') { this.play('candles', x, y, 0, r); return; }
    if (e.k === 'shield') {
      this.play('spark', x - 8 * Math.cos(a), y - 8 * Math.sin(a), a, 24);
      this.puff(x, y, 15, e.n ? 9 : 4, e.n ? [160, 207, 238] : [246, 199, 113], { v: e.n ? 155 : 86, up: 62, grav: 250, dir: a, life: 0.25, glow: 0.36 });
      this.quake(e.n ? 0.16 : 0.09, a); return;
    }
    if (e.k === 'shothit') {
      this.puff(x, y, e.z ?? 11, e.n ? 6 : 2, e.n ? [244, 218, 166] : [150, 134, 106], { dir: a + Math.PI, spread: 1.3, v: 87, up: 35, life: 0.19, glow: e.n ? 0.4 : 0 }); return;
    }
    if (e.k === 'latch') {
      this.puff(x, y, 8, 5, [207, 161, 80], { dir: a, spread: 1.9, v: 60, up: 46, grav: 188, life: 0.23 });
      return;
    }
    if (e.k === 'wallrise') {
      const thorns = e.text === 'thorns';
      for (let i = -r; i <= r; i += 14) this.puff(x - Math.sin(a) * i, y + Math.cos(a) * i, 2, 3, thorns ? [130, 124, 56] : [155, 142, 121], { v: 42, up: 80, grav: 228, life: 0.35, s: 2 });
      if (e.text === 'stone') this.quake(0.25, a); return;
    }
    if (e.k === 'plant') { this.puff(x, y, 2, 4, [200, 187, 164], { up: 54, grav: 176, life: 0.3 }); return; }
    if (e.k === 'crows') { this.puff(x, y, 12, 11, [35, 30, 43], { up: 66, grav: 120, life: 0.69, s: 2 }); return; }
    if (e.k === 'talons') {
      this.puff(x, y, e.z ?? 12, 5, [39, 36, 54], { dir: a, spread: 1.42, v: 42, up: 27, grav: 148, s: 2, life: 0.48 });
      this.puff(x, y, e.z ?? 12, 3, [167, 48, 32], { dir: a, spread: 0.86, v: 78, up: 12, grav: 206, s: 1.5, life: 0.24 });
      return;
    }
    if (e.k === 'ferry') {
      this.play('riverCoin', x, y, 0, 14);
      this.play('riverCoin', x + Math.cos(a) * r, y + Math.sin(a) * r, 0, 18);
      for (let d = 9; d < r; d += 12) this.puff(x + Math.cos(a) * d, y + Math.sin(a) * d, 1, 2, [145, 188, 204], { dir: a, life: 0.31, up: 55, s: 2, grav: 214 });
      return;
    }
    if (e.k === 'snap' && !e.art) {
      if (e.n === 3) for (const side of [-1, 0, 1]) {
        const d = r * 0.5 * side;
        this.puff(x + Math.cos(a) * d, y + Math.sin(a) * d, 8, 3, [242, 192, 92], { v: 43, up: 55, life: 0.23, grav: 303 });
      }
      for (let d = -r / 2; d < r / 2; d += 12) this.puff(x + Math.cos(a) * d, y + Math.sin(a) * d, 6, 1, [190, 153, 110], { v: 36, up: 28, life: 0.26 });
      return;
    }
    if (e.k === 'swing') {
      const set = SWINGS[e.type ?? 'sword'] ?? SWINGS.sword, i = Math.min(set.length - 1, e.n ?? 0);
      const art = e.art as keyof typeof TRAILS | undefined;
      const trail = art && TRAILS[art];
      const ground = i === 2 && (!trail && (e.type === 'great' || e.type === 'mace') || art === 'starfall');
      this.play(`swing:${e.type}:${i}:${trail ? art : ''}`, x, y, a, r, { s: trail || set[i], dye: e.text ?? '', z: g.hero.z });
      if (ground) { this.quake(0.34); this.stain(x, y, r * 0.4, 'crater', 3.6); }
      return;
    }
    if (e.art === 'tremorDust') {
      this.quake(0.09);
      // 震源ごとに同じ割れ目が開く。走る向きに沿って柵と塀の手前で止める。
      for (const [i, offset] of [0.24,1.18,2.93,4.13,5.23].entries()) {
        const d = a + offset, length = runOn(g,x,y,d,r * (i === 1 || i === 4 ? 0.66 : 1));
        if (length >= 10) this.play(e.art,x,y,d,length);
      }
      return;
    }
    if (e.art) {
      const s = STRIKES[e.art] ?? BOONS[e.art]; if (s) { const own = SKILLS[e.art.replace(/(Blow|Burst|Bell|Bloom|Break|land|fall)$/, '')]?.type, t = e.type ?? own, dye = own && t !== own && t && DYES[t] ? t : ''; this.play(e.art, x, y, a, r, { dye, z: e.z ?? 0 }); if (dye) this.play(`dress${dye}`, x + (s.turn > 1 ? Math.cos(a) * r * 0.5 : 0), y + (s.turn > 1 ? Math.sin(a) * r * 0.5 : 0), 0, r * 0.6); }
      if (e.art === 'bodyCheck') this.quake(0.09);
      else if (e.art === 'chips') this.quake(0.045);
      else if (e.art === 'wallPin') this.quake(0.16);
      else if (e.art === 'cleaver') this.quake(0.18);
      else if (DUSTY.has(e.k) || e.k === 'blast' || e.k === 'gore' || e.k === 'burst') { this.quake(Math.min(0.85, 0.16 + r * 0.006)); this.stain(x, y, r * 0.5, e.type === 'fire' ? 'soot' : e.type === 'taint' ? 'ichor' : 'crater', 3.6); }
      return;
    }
    // 爆ぜる物は、傷の種類で絵が違う
    if (e.k === 'blast' || e.k === 'nova' || e.k === 'burst') { const id = e.type === 'fire' ? (r > 80 ? 'keg' : 'foeblast') : e.type === 'taint' ? 'shadowBurst' : e.type === 'holy' ? 'nova' : 'breakBurst'; this.play(id, x, y, a, r); this.quake(Math.min(0.75, r * 0.006)); this.stain(x, y, r * 0.5, e.type === 'fire' ? 'soot' : e.type === 'taint' ? 'ichor' : 'crater', 3.6); return; }
    if (e.k === 'foeswing') { // 得物と体で決まる：爪・牙・枝・刃（突く・割る・薙ぐ）
      if (r < 8) return; // 得物が目前の壁で止まった。火花だけ残す。
      const kind = e.text ?? '', wide = e.n ?? 0, id = wide && kind in TRAIL_OF ? cutOf(kind, wide > 2.7) : CLAWED.has(kind) ? 'claws' : kind === 'beetle' ? 'pincers' : kind === 'tree' || kind === 'rootheart' || kind === 'root' ? 'lash' : wide ? cutOf(kind, wide > 2.7) : e.type === 'pierce' ? 'pierce' : 'foechop';
      this.play(id, x, y, a, r, { dye: e.type && DYES[e.type] ? e.type : id === 'pierce' ? 'foe' : '' }); if (id === 'foechop') { this.quake(Math.min(0.7, 0.12 + r * 0.004)); this.stain(x + Math.cos(a) * r * 0.6, y + Math.sin(a) * r * 0.6, r * 0.22, 'crater', 3.6); } return;
    }
    if (e.k === 'thrust' || e.k === 'dash') { this.play('pierce', x, y, a, e.r ?? 80, { dye: e.type && DYES[e.type] ? e.type : 'foe' }); return; }
    if (e.k === 'sweep' || e.k === 'cone') { this.play(cutOf(e.text ?? '', false), x, y, a, r, { dye: e.type && DYES[e.type] ? e.type : '' }); return; }
    if (e.k === 'summon' && e.text === 'shade') return; // 影は土の下から出ない。墓石と霧の絵（warden）が受け持つ
    // 主が落ちた時は、その体から出る物が跳ねる。主ごとの絵がある技も、ここで選ぶ
    const mine = `${e.k === 'thud' ? 'slam' : e.k}:${e.text}`, own = mine in STRIKES ? mine : null;
    // 据えた鐘が鳴らす輪は、鐘の魔物の土の波と分けて、金の波紋にする
    const id = e.k === 'bell' && g.patches.some((p) => p.kind === 'bell' && p.team !== 'foe' && Math.hypot(p.x - x, p.y - y) < 2) ? 'knell' : own ?? ART[e.k];
    if (id) this.play(id, x, y, a, e.r ?? (id === 'slam' ? 34 : 30), { dye: !own && (e.k === 'slam' || e.k === 'ring') && e.type && DYES[e.type] ? e.type : '' });
    switch (e.k) {
      case 'slam': case 'thud': case 'quake': case 'stomp': case 'rock': case 'crack': case 'foechop': this.quake(Math.min(0.8, 0.14 + r * 0.006)); this.stain(x, y, r * 0.45, 'crater', 3.6); break;
      case 'bough': case 'gouge': case 'bonerise': this.quake(0.3); break;
      case 'starnova': case 'star': case 'ribrise': case 'crackline': this.quake(Math.min(0.7, 0.12 + r * 0.004)); break;
      case 'gore': this.quake(0.4); this.stain(x, y, r * 0.6, 'ichor', 6); break;
      case 'parry': this.quake(0.4); break;
      case 'kill': { const f = g.foeById(e.id), st = struck(f?.kind ?? e.text); if (st === 'flesh') this.stain(x, y, 11 + Math.random() * 6, 'blood', 40); break; }
      case 'hurt': this.quake(0.3 + Math.min(0.5, (e.n ?? 0) / Math.max(1, g.stats.hp) * 2), a); this.stain(x, y, 6, 'blood', 30); break;
      case 'ward': this.puff(x, y, 14, 6, [255, 240, 200], { v: 70, up: 40, life: 0.35, glow: 0.8 }); break;
      case 'cast': if (e.text === 'tremor') this.play('tremor', x, y, a, 40); break; // 震え足は歩くまで何も起きないので、始まりを足元の地割れで知らせる
      case 'millroll': this.puff(x, y, 1, 2, [128, 114, 90], { v: 18, up: 22, life: 0.19 }); break;
      case 'millbank': this.puff(x, y, 3, 6, [163, 145, 112], { v: 48, up: 58, life: 0.36 }); break;
      case 'milltap': this.play('hit:blunt:metal:0', x, y, a, 19, { z: 10 }); break;
      case 'millsink': this.puff(x, y, 2, 11, [145, 174, 186], { v: 32, up: 84, life: 0.46 }); break;
      case 'drinkBlood': this.puff(x, y, e.z ?? 12, 6, [155, 26, 23], { v: 38, up: 77, life: 0.39 }); break;
      case 'honey': this.puff(x, y, 9, 7, [218, 151, 32], { v: 39, up: 32, life: 0.34 }); break;
      case 'shothit': this.play('hit:pierce:wood:0', x, y, a, 20, { z: e.z ?? 10 }); break;
      case 'wallhit': this.play('hit:blunt:wood:0', x, y, a, 20, { z: 10 }); break;
      case 'postfell': {
        if (e.type && e.n !== undefined) {
          const s = collapse(e.type as ModelName,e.n,e.text as Material);
          if (s) this.play(`fall:${e.type}:${e.n}`,x,y,a,r,{s});
        }
        if (e.text === 'stone' || e.text === 'soil' || e.text === 'bell' || e.text === 'timber') {
          this.quake(e.text === 'stone' || e.text === 'bell' ? 0.44 : 0.22);
          this.stain(x,y,r*0.5,'crater',3.6);
        }
        break;
      }
      case 'structfell': case 'cratebreak': case 'doorbreak': this.quake(0.2); break;
      case 'gateopen': this.quake(0.5); break;
      case 'chest': case 'build': case 'deposit': case 'mech': this.puff(x, y, 6, 10, [200, 180, 130], { v: 40, up: 60, life: 0.6 }); break;
      case 'itemdrop': {
        // 同じ所に何個も落ちると、金の粒が重なって主の崩れ方も品の色も隠してしまう。
        const rank = e.n ?? 0;
        if (rank) this.puff(x, y, 3, rank + 1, RANK_RGB[rank], { v: 33, up: 53, life: 0.5, glow: 0.57, grav: 107 });
        break;
      }
      case 'post': case 'hordewon': this.puff(x, y, 2, 30, [255, 196, 110], { v: 90, up: 150, life: 1.4, glow: 1, grav: -6 }); this.flash = this.calm ? 0.1 : 0.3; break;
      case 'bossdead': {
        if (e.type === 'spirit') this.fading.push({ kind: e.text!, x, y, heading: a, t: 0, life: 0.95 });
        this.stir(QUIET[e.text!][0], x, y, 11);
        this.stain(x, y, 19, 'soot', 30);
        this.puff(x, y, 6, 12, [174, 164, 147], { v: 72, up: 28, s: 1.9, life: 1.4, a: 0.75, grav: -6 });
        break;
      }
      case 'phase': this.quake(0.8); break;
      case 'lastfire':
        this.puff(x, y, 28, 9, [243, 189, 100], { v: 47, up: 79, drag: 1.2, grav: 117, glow: 0.55, life: 0.78 });
        break;
      case 'lamphit': this.puff(x, y, 14, 8, [255, 180, 90], { v: 80, up: 60, life: 0.5, glow: 1 }); break;
      case 'hordelost': this.quake(0.8); break;
      case 'bind': this.flash = 0; this.quake(0.6); break;
      case 'chargeup': this.puff(x, y, 10, 4, [220, 214, 196], { v: 50, up: 20, life: 0.4, glow: 0.4 }); break;
      case 'herodown': this.play('soot', x, y, 0, 30); this.quake(0.7); break;
      default:
    }
  }

  private hit(e: Fx, g: Game): void {
    const a = e.a ?? 0, big = !!e.r, z = e.z ?? 14, f = g.foeById(e.id), stuff = struck(f?.kind ?? e.text), w = e.type as Wound;
    if (e.id) { if (this.wounds.size > 300) this.wounds.clear(); this.wounds.set(e.id, w); }
    const size = impactSize[f?.kind ?? e.text ?? ''] ?? 1;
    // 油壺と火壺はどちらも火の技。濡れただけの敵を炎で包まない。
    const wet = e.art === 'oildrop';
    let k = size;
    if (!wet && w === 'fire') {
      // 同じ時に隣り合って焼けた時は、先に出た炎も細くする。一体で何度も火柱を立てない。
      for (const p of this.plays) {
        if (p.t > 0.12 || !p.id.startsWith('hit:fire:')) continue;
        const dx = p.x - e.x, dy = p.y - e.y;
        if (dx * dx + dy * dy > 42 * 42) continue;
        p.k = Math.min(p.k, 0.44);
        k = Math.min(k, dx * dx + dy * dy < 9 * 9 ? 0.29 : 0.44);
      }
    }
    this.play(wet ? 'hit:oildrop' : `hit:${w}:${stuff}:${big ? 1 : 0}`, e.x, e.y, a, 30, { z, k });
    if (!wet && stuff === 'flesh' && Math.random() < (big ? 0.7 : 0.25)) this.stain(e.x + Math.cos(a) * 14, e.y + Math.sin(a) * 14, rnd(3, big ? 9 : 6), 'blood', 26);
    if (big) this.quake(0.32, a);
    if (this.numbers) this.damage.add(e, f?.rank ?? 0, f ? crownHeight(f) : z + 18);
  }

  private stir(s: Signal, x: number, y: number, z: number) {
    switch (s) {
      case 'iron': case 'chisel': case 'shackle':
        this.play('spark', x, y, Math.PI * 0.36, 18, { z });
        break;
      case 'stone': case 'gravel': case 'panel': case 'rope':
        this.puff(x, y, z, 11, s === 'rope' || s === 'panel' ? [184, 138, 85] : [179, 171, 153], { v: 24, up: 20, s: 1.6, grav: 183, life: 1, r: 9 });
        if (s === 'stone') this.quake(0.17);
        break;
      case 'water':
        this.play('water', x, y, 0, 20, { z });
        break;
      case 'lamp': case 'glass': case 'powder': case 'ember':
        this.ember(x, y, z, 10, s === 'glass' ? [182, 216, 255] : s === 'lamp' ? [251, 219, 141] : [255, 132, 54]);
        if (s === 'powder') this.fume(x, y, z, 4, [174, 155, 119]);
        break;
      case 'snarl': case 'breath': case 'cradle':
        this.fume(x, y, z, 7, [186, 190, 171], 5);
        break;
      case 'chime': case 'pulse': case 'hoof':
        if (s === 'hoof') this.quake(0.28);
        this.puff(x, y, 2, 18, [191, 174, 136], { v: 102, up: 21, s: 1.4, drag: 0.45, grav: 108, r: 14, life: 0.45 });
        break;
      case 'vermin':
        this.puff(x, y, z, 7, [64, 54, 31], { v: 58, up: 18, s: 1.6, grav: 113 });
        break;
      case 'bone': case 'coin': case 'paper':
        this.puff(x, y, z, 8, s === 'coin' ? [221, 154, 83] : [217, 204, 167],
          { v: 56, up: 50, s: s === 'paper' ? 2.6 : 1.6, grav: s === 'paper' ? 96 : 219, life: 1.23, drag: 1 });
        break;
    }
  }

  step(dt: number): void {
    if (dt <= 0) return;
    const keep = <T extends { t: number; life: number }>(l: T[]): void => { let j = 0; for (const q of l) { q.t += dt; if (q.t < q.life) l[j++] = q; } l.length = j; };
    keep(this.motes); keep(this.stains); keep(this.threads); keep(this.fading);
    let i = 0; for (const p of this.plays) { p.t += dt; if (p.t * p.s.fps < p.s.n) this.plays[i++] = p; } this.plays.length = i;
    for (const m of this.motes) {
      const d = Math.exp(-m.drag * dt);
      m.vx *= d; m.vy *= d; m.vz -= m.grav * dt; if (m.grav < 0) m.vz *= d;
      m.x += m.vx * dt; m.y += m.vy * dt; m.z += m.vz * dt;
      if (m.z < 0) { m.z = 0; m.vz = 0; m.vx *= 0.6; m.vy *= 0.6; }
    }
    this.damage.step(dt);
    this.shake = Math.max(0, this.shake - dt * (2.2 + this.shake * 3));
    this.flash = Math.max(0, this.flash - dt * 2.4);
  }

  /** 常に出続ける粒（火・松明・灯・骸の瘴気）。 */
  ember(x: number, y: number, z: number, n: number, rgb: Color = [255, 160, 70], r = 5): void { this.puff(x, y, z, n, rgb, { v: 9, up: 40, life: 0.8, glow: 1, grav: -22, r, drag: 0.6 }); }
  fume(x: number, y: number, z: number, n: number, rgb: Color, r = 10): void { this.puff(x, y, z, n, rgb, { v: 10, up: 16, s: 2.2, life: 1.4, grav: -8, r, a: 0.35, drag: 0.6 }); }

  // ───── 描く

  private celOf(p: Play, air: boolean, angle: number): Cel | null {
    const { s } = p, draw = air ? s.air : s.ground; if (!draw) return null;
    const f = Math.min(s.n - 1, Math.floor(p.t * s.fps)), n = s.turn, a = n > 1 ? turnOf(p.a + angle, n) : 0;
    return cel(`${p.id}|${air ? 1 : 0}|${f}|${a}|${p.r}|${p.q}|${p.dye}`, () => { const h = new Sheet((a / n) * 6.283185, s.reach(p.r), s.up, s.down ?? 0); if (p.dye) h.dye = p.dye === 'foe' ? FOE_DYE : DYES[p.dye]; draw(h, f, p.r, p.q + 1); return h; });
  }

  /** 地面の層：染みと、割れ・窪み。 */
  drawGround(ctx: Scene, e: Emission, cam: Camera, sc: number, night: number): void {
    const W = ctx.canvas.width, H = ctx.canvas.height, k = cam.zoom, gl = this.glow ? 0.2 + 0.8 * night : 0;
    for (const s of this.stains) {
      const p = cam.toScreen(s.x, s.y), R = s.r * 1.4 * k; if (p.x < -R || p.y < -R || p.x > W + R || p.y > H + R) continue;
      const left = Math.min(1, (s.life - s.t) / (s.look === 'blood' ? 5 : 2.4)), step = Math.ceil(left * 4), c = cel(`stain|${s.look}|${s.q}|${sizeOf(s.r)}|${step}`, () => stainSheet(s.look, sizeOf(s.r), s.q, step / 4)); if (c) put(ctx, e, c, p.x, p.y, k, sc, 0.86, 0);
    }
    for (const p of this.plays) { const c = p.s.ground ? this.celOf(p, false, cam.angle) : null; if (!c) continue; const at = cam.toScreen(p.x, p.y); put(ctx, e, c, at.x, at.y, k, sc, 1, gl); }
  }
  /** 立つ層の一つ。奥行きの順に、人物や物と一緒に並べて描く。 */
  drawAir(p: Play, ctx: Scene, e: Emission, cam: Camera, sc: number, night: number): void {
    const c = this.celOf(p, true, cam.angle), at = cam.toScreen(p.x, p.y, p.z); if (c) put(ctx, e, c, at.x, at.y, cam.zoom * p.k, sc, 1, this.glow ? 0.2 + 0.8 * night : 0);
  }
  /** 添える光。絵を隠さない薄さに留める。 */
  drawLights(e: Emission, cam: Camera, sc: number, night: number): void {
    if (!this.glow) return;
    for (const p of this.plays) { const l = p.s.light; if (!l) continue; const at = cam.toScreen(p.x, p.y, p.z + 10), k = 1 - (p.t * p.s.fps) / p.s.n; e.halo(at.x * sc, at.y * sc, Math.min(150, p.r * 1.1 + 24) * cam.zoom * sc, l[0] as unknown as number[], l[1] * k * (0.25 + 0.75 * night), [0, 0, 0], l[1] * k * 0.3 * (0.25 + 0.75 * night)); }
  }
  drawMotes(ctx: Scene, e: Emission, cam: Camera, px: number, sc: number, g: Game): void {
    const W = ctx.canvas.width, H = ctx.canvas.height;
    for (const t of this.threads) {
      const v = t.at;
      if (v.art === 'lamplight') {
        const f = g.foes.find(q => q.id === v.id);
        if (!f || f.state !== 'act' || f.pose !== 'heave') continue;
        if (!f.horde && !holds(g, 'stand').some(p => p.x === v.x && p.y === v.y)) continue;
        const { a, r, screen } = lamplight(g, v);
        if (r < 1) continue;
        v.a = a; v.r = r; v.n = screen ? 20 : 9;
      }
      drawThread(ctx, cam, px, t);
    }
    for (const m of this.motes) {
      const p = cam.toScreen(m.x, m.y, m.z), s = m.s * px;
      if (p.x < -s || p.y < -s || p.x > W || p.y > H) continue;
      const a = m.a * Math.min(1, (1 - m.t / m.life) * 2.2), x = Math.round(p.x / px) * px, y = Math.round(p.y / px) * px;
      ctx.dot(x, y, s, m.r / 255, m.g / 255, m.b / 255, a);
      if (m.glow > 0 && this.glow) e.rect((x) * sc, (y) * sc, s * sc, s * sc, [m.r, m.g, m.b], a * m.glow * 0.9);
    }
  }
}
/** 敵の突き：主人公の鋼から青みと光を抜いた、鈍い鉄。 */
const FOE_DYE: ReadonlyMap<number, number> = new Map<number, number>([[STEEL[0], 0xcfcabc], [STEEL[1], 0x9a9488], [STEEL[2], 0x67615a], [STEEL[3], 0x413c39], [STEEL[4], 0x25211f]]);
export const RANK_RGB: Color[] = [[206, 200, 186], [122, 176, 214], [232, 196, 92], [226, 118, 60]];

/** 地面に残る染みの絵。keep が減ると、点が抜けて消える。 */
function stainSheet(look: Stain['look'], r: number, q: number, keep: number): Sheet {
  const s = new Sheet(0, r * 1.4, 2), C = look === 'blood' ? [0x6a1c1a, 0x4a1214, 0x2e0c0e] : look === 'soot' ? [0x6b655c, 0x827b70, 0x57514a] : look === 'ichor' ? [0x5c6432, 0x6e7640, 0x474d28] : [0x7d6d54, 0x8f7e62, 0x67583f];
  s.plane(0, 0, 0, r * 1.35, (x, y, X, Y) => {
    const a = Math.atan2(y, x), d = Math.hypot(x, y) / (r * (0.62 + 0.62 * noise(Math.cos(a) * 2.2 + 9, Math.sin(a) * 2.2 + 9, q)));
    if (d > 1) return 0;
    if (look === 'blood') return dith(X, Y, keep * 1.3) ? (d > 0.8 ? C[0] : d > 0.45 ? C[1] : C[2]) : 0;
    // 打たれた跡は、掘り返された明るい土か灰。黒い網点は、上から来る物の影（予兆）だけに使う。薄れる時は、塊のまま欠けていく
    const v = noise(X * 0.34 + 40, Y * 0.55 + 40, q); return v < 0.3 + d * 0.34 + (1 - keep) * 0.5 ? 0 : v > 0.68 ? C[1] : v > 0.5 ? C[0] : C[2];
  });
  if (look === 'blood') for (let i = 0; i < 5; i++) { const a = rand(i, q, 7) * 6.283, d = r * (0.9 + 0.45 * rand(i, q, 8)); s.put([Math.cos(a) * d, Math.sin(a) * d, 0], C[1], 0, 2, 1); }
  return s;
}
