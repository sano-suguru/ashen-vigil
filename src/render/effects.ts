// 出来事（Game の Fx）を、粒・光・地面の跡・数字にする。乱数は見た目だけに使う Math.random。
import type { Fx, Tell, Wound } from '../game/types';
import type { Game } from '../game/game';
import type { Camera } from './camera';
import type { Scene } from './scene';
import type { Emission } from './layers';
import { arcPts, circlePts, fillPoly, linePts, project, strokePoly, type Color } from './brush';

export const TYPE_RGB: Record<Wound, Color> = { cut: [236, 230, 214], pierce: [222, 226, 214], blunt: [226, 206, 168], fire: [255, 150, 60], holy: [255, 226, 150], taint: [158, 196, 104] };
const rnd = (a: number, b: number): number => a + Math.random() * (b - a);
const typeRgb = (t: string | undefined): Color => TYPE_RGB[(t ?? 'cut') as Wound] ?? TYPE_RGB.cut;

/** 粒。glow は光る強さ、drag は空気の重さ、g は落ちる速さ。 */
interface Mote { x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number; life: number; s: number; r: number; g: number; b: number; a: number; glow: number; grav: number; drag: number }
/** 地面や宙に短く出る形。 */
interface Mark { k: 'arc' | 'ring' | 'line' | 'disc' | 'pillar'; x: number; y: number; dir: number; r: number; r0: number; w: number; t: number; life: number; rgb: Color; a: number; glow: number; grow: number; pts?: number[]; z: number }
/** 地面に残る染み。 */
interface Stain { x: number; y: number; r: number; t: number; life: number; rgb: Color; seed: number; a: number }
interface Num { x: number; y: number; z: number; t: number; text: string; rgb: Color; big: boolean; vx: number }

export class Effects {
  motes: Mote[] = [];
  marks: Mark[] = [];
  stains: Stain[] = [];
  nums: Num[] = [];
  shake = 0;
  shakeA = 0;
  flash = 0;
  /** 動きを抑える設定（揺れ・閃きを弱める）。 */
  calm = false;
  numbers = true;
  private hold = new Map<number, Num>();

  clear(): void { this.motes.length = this.marks.length = this.stains.length = this.nums.length = 0; this.shake = 0; this.hold.clear(); }

  private puff(x: number, y: number, z: number, n: number, rgb: Color, o: { v?: number; up?: number; s?: number; life?: number; glow?: number; grav?: number; a?: number; dir?: number; spread?: number; drag?: number; r?: number } = {}): void {
    if (this.motes.length > 900) n = Math.ceil(n / 4);
    for (let i = 0; i < n; i++) {
      const d = o.dir === undefined ? rnd(0, 6.283) : o.dir + rnd(-1, 1) * (o.spread ?? 0.6), v = (o.v ?? 40) * rnd(0.3, 1), q = o.r ?? 3, k = rnd(0.82, 1.12), l = o.life ?? 0.5;
      this.motes.push({ x: x + rnd(-q, q), y: y + rnd(-q, q), z: z + rnd(-2, 3), vx: Math.cos(d) * v, vy: Math.sin(d) * v, vz: rnd(0.2, 1) * (o.up ?? 30), t: 0, life: l * rnd(0.6, 1.2), s: Math.max(1, Math.round((o.s ?? 1) * rnd(0.7, 1.4))), r: Math.min(255, rgb[0] * k), g: Math.min(255, rgb[1] * k), b: Math.min(255, rgb[2] * k), a: o.a ?? 1, glow: o.glow ?? 0, grav: o.grav ?? 90, drag: o.drag ?? 2 });
    }
  }
  private mark(k: Mark['k'], x: number, y: number, rgb: Color, o: Partial<Mark> = {}): void { if (this.marks.length < 160) this.marks.push({ k, x, y, dir: 0, r: 30, r0: 0, w: 1, t: 0, life: 0.2, rgb, a: 0.6, glow: 0.4, grow: 0, z: 0, ...o }); }
  private stain(x: number, y: number, r: number, rgb: Color, life = 30, a = 0.45): void { this.stains.push({ x, y, r, t: 0, life, rgb, seed: Math.random() * 1000, a }); if (this.stains.length > 90) this.stains.shift(); }
  quake(n: number, a = 0): void { const k = this.calm ? 0.35 : 1; if (n * k > this.shake) { this.shake = n * k; this.shakeA = a; } }

  /** 出来事を一つ受け取る。 */
  on(e: Fx, g: Game): void {
    const { x, y } = e, a = e.a ?? 0, rgb = typeRgb(e.type), r = e.r ?? 30;
    switch (e.k) {
      case 'hit': {
        const big = !!e.r, z = e.z ?? 14, wound = e.type as Wound;
        const f = g.foes.find((q) => q.id === e.id), kind = f?.kind ?? '';
        const dry = kind === 'skeleton' || kind === 'archer' || kind === 'banner' || kind === 'bones' || kind === 'reliquary' || kind === 'horse' || kind === 'ferryman' || kind === 'swordchild' || kind === 'heartward', metal = kind === 'armor' || kind === 'bell' || kind === 'deadknight' || kind === 'swordheap' || kind === 'foreman' || kind === 'pierman' || kind === 'turnkey', wood = kind === 'tree' || kind === 'cart' || kind === 'root', ghost = kind === 'wraith' || kind === 'lampkeeper' || kind === 'undersong' || kind === 'nurse' || kind === 'fallenstar';
        const body: Color = dry ? [206, 196, 168] : metal ? [255, 214, 140] : wood ? [130, 98, 62] : ghost ? [150, 176, 196] : [98, 26, 24];
        this.puff(x, y, z, big ? 12 : 6, body, { dir: a, spread: 0.7, v: big ? 170 : 110, up: 55, s: big ? 1.6 : 1.1, life: 0.42, glow: metal ? 0.6 : 0 });
        if (wound === 'fire' || wound === 'holy' || wound === 'taint') this.puff(x, y, z, 5, rgb, { v: 60, up: 60, life: 0.4, glow: 0.8, grav: -10 });
        // 当たった所に、刃の走った向きの短い白い筋。
        this.mark('line', x - Math.cos(a) * 9, y - Math.sin(a) * 9, [255, 248, 226], { dir: a, r: big ? 30 : 20, w: big ? 2.4 : 1.4, life: 0.07, a: 0.95, glow: 0.8, z });
        if (!dry && !metal && !wood && !ghost && Math.random() < 0.3) this.stain(x + Math.cos(a) * 12, y + Math.sin(a) * 12, rnd(3, 6), [58, 18, 18], 26);
        if (big) this.quake(0.32, a);
        this.number(e, big, rgb);
        break;
      }
      case 'dot': break;
      case 'swing': this.swing(e, x, y, a, r, g); break;
      case 'foeswing': this.mark('arc', x, y, [226, 190, 170], { dir: a, r, r0: r * 0.45, w: 1.7, life: 0.13, a: 0.4, glow: 0.12 }); break;
      case 'whip': this.mark('line', x, y, [210, 190, 150], { dir: a, r, w: 2, life: 0.16, a: 0.7, z: 10 }); break;
      case 'slam': case 'thud': case 'quake': case 'stomp': case 'bellfall':
        this.puff(x, y, 1, Math.min(26, 8 + r * 0.3), [124, 108, 86], { v: r * 2.4, up: 46, s: 1.5, life: 0.6, r: r * 0.3, a: 0.8 });
        this.mark('ring', x, y, [216, 196, 160], { r, r0: r * 0.55, life: 0.18, a: 0.35, grow: r * 0.6, glow: 0.1 }); this.quake(Math.min(0.75, 0.18 + r * 0.006)); this.stain(x, y, r * 0.45, [30, 26, 22], 12, 0.3); break;
      case 'crack': this.mark('ring', x, y, [90, 74, 58], { r, r0: r * 0.8, life: 0.4, a: 0.5, glow: 0 }); break;
      case 'blast': case 'nova': case 'gore': case 'burst': case 'execute': {
        const taint = e.type === 'taint' || e.k === 'gore', c = e.type === 'fire' ? ([255, 158, 66] as Color) : taint ? ([146, 176, 90] as Color) : rgb;
        this.mark('disc', x, y, c, { r, life: 0.12, a: 0.5, glow: 0.6 }); this.mark('ring', x, y, c, { r: r * 0.6, r0: r * 0.42, life: 0.26, a: 0.6, grow: r * 1.7, glow: 0.7 });
        this.puff(x, y, 6, Math.min(40, 10 + r * 0.3), c, { v: r * 3, up: 80, s: 1.6, life: 0.55, glow: taint ? 0.25 : 0.8 });
        if (e.type === 'fire') { this.puff(x, y, 4, 10, [60, 52, 46], { v: r, up: 60, s: 2.4, life: 1.1, grav: -20, a: 0.55 }); this.stain(x, y, r * 0.5, [20, 17, 15], 24, 0.5); }
        if (taint) this.stain(x, y, r * 0.4, [48, 44, 22], 20, 0.45);
        this.quake(Math.min(0.7, r * 0.006)); break;
      }
      case 'ring': this.mark('ring', x, y, rgb, { r, r0: Math.max(0, r - 14), life: 0.22, a: 0.55, glow: 0.4 }); break;
      case 'whirl': this.mark('ring', x, y, rgb, { r, r0: r * 0.5, life: 0.16, a: 0.42, glow: 0.3 }); this.puff(x, y, 6, 5, [150, 136, 110], { v: r * 1.6, up: 20, life: 0.35, a: 0.7 }); break;
      case 'cone': case 'sweep': this.mark('arc', x, y, rgb, { dir: a, r, r0: r * 0.2, w: e.n ?? 1.6, life: 0.2, a: 0.5, glow: 0.4, grow: r * 0.6 }); this.puff(x, y, 8, 12, rgb, { dir: a, spread: 0.8, v: r * 3, up: 20, life: 0.35, glow: 0.4 }); break;
      case 'thrust': case 'dash': case 'chain': case 'rope': case 'ray': case 'hound': this.mark('line', x, y, rgb, { dir: a, r: e.r ?? 70, w: e.k === 'ray' ? 5 : 3, life: 0.16, a: 0.7, glow: 0.5, z: 10 }); break;
      case 'beam': case 'starline': this.mark('line', x, y, [200, 220, 255], { dir: a, r: e.r ?? 240, w: 7, life: 0.24, a: 0.8, glow: 0.9 }); break;
      case 'wave': this.mark('arc', x, y, rgb, { dir: a, r, r0: r * 0.6, w: 1.4, life: 0.22, a: 0.5, glow: 0.4, grow: 80 }); break;
      case 'roots': case 'rootring': this.puff(x, y, 1, 14, [92, 70, 46], { v: r * 1.4, up: 90, s: 1.7, life: 0.6, r: r * 0.5 }); this.stain(x, y, r * 0.6, [32, 25, 18], 10, 0.5); break;
      case 'rainmark': break;
      case 'rain': this.puff(x, y, 2, 3, [214, 210, 190], { v: 40, up: 40, life: 0.25 }); break;
      case 'bell': this.mark('ring', x, y, [222, 210, 170], { r: r * 0.4, r0: r * 0.34, life: 0.5, a: 0.5, grow: r * 1.3, glow: 0.3 }); this.quake(0.25); break;
      case 'horn': case 'howl': case 'rally': this.mark('ring', x, y, [196, 84, 66], { r: 16, r0: 11, life: 0.4, a: 0.5, grow: 90, glow: 0.2 }); break;
      case 'smoke': this.puff(x, y, 6, 16, [140, 138, 130], { v: 60, up: 20, s: 2.6, life: 1.2, grav: -6, a: 0.5 }); break;
      case 'dodge': this.puff(x, y, 1, 7, [140, 124, 100], { dir: a + 3.14, spread: 0.6, v: 80, up: 20, life: 0.35, a: 0.75 }); break;
      case 'dodged': this.mark('ring', x, y, [226, 230, 240], { r: 14, r0: 11, life: 0.2, a: 0.5, grow: 60, glow: 0.3 }); break;
      case 'parry': case 'clang': case 'guard': this.puff(x, y, 14, 10, [255, 226, 160], { v: 170, up: 60, life: 0.3, glow: 1 }); if (e.k === 'parry') { this.quake(0.4); this.mark('ring', x, y, [255, 236, 180], { r: 20, r0: 15, life: 0.2, a: 0.7, grow: 130, glow: 0.8 }); } break;
      case 'stagger': this.mark('ring', x, y, [255, 230, 170], { r: 12, r0: 8, life: 0.25, a: 0.7, grow: 90, glow: 0.5 }); this.puff(x, y, 18, 8, [255, 232, 180], { v: 90, up: 70, life: 0.45, glow: 0.8 }); break;
      case 'kill': this.puff(x, y, 10, 12, [70, 62, 56], { v: 90, up: 60, s: 1.7, life: 0.7, a: 0.8 }); break;
      case 'vanish': case 'allygone': case 'fizzle': this.puff(x, y, 10, 14, [116, 128, 150], { v: 50, up: 60, s: 1.7, life: 0.7, grav: -30, a: 0.7 }); break;
      case 'summon': this.puff(x, y, 2, 14, [150, 180, 110], { v: 50, up: 90, life: 0.6, glow: 0.4 }); break;
      case 'hurt': this.puff(x, y, 14, 9, [120, 22, 22], { dir: a, spread: 0.8, v: 130, up: 50, s: 1.4, life: 0.5 }); this.quake(0.3 + Math.min(0.5, (e.n ?? 0) / Math.max(1, g.stats.hp) * 2), a); if (Math.random() < 0.5) this.stain(x, y, 5, [70, 18, 18], 30); break;
      case 'laststand': case 'levelup': case 'landopen': this.mark('pillar', x, y, [255, 226, 160], { r: 26, life: 0.9, a: 0.6, glow: 0.9 }); this.puff(x, y, 2, 34, [255, 220, 150], { v: 40, up: 130, life: 1.1, glow: 1, grav: -10, r: 14 }); break;
      case 'heal': case 'takeflask': this.puff(x, y, 4, 12, [196, 220, 150], { v: 16, up: 60, life: 0.7, glow: 0.6, grav: -20, r: 7 }); break;
      case 'ward': case 'wardup': this.mark('ring', x, y, [255, 232, 170], { r: 18, r0: 14, life: 0.35, a: 0.6, grow: 14, glow: 0.8 }); break;
      case 'bloodpay': this.puff(x, y, 12, 8, [150, 24, 24], { v: 40, up: 50, life: 0.5 }); break;
      case 'cast': if (e.type === 'holy' || e.type === 'fire' || e.type === 'taint') this.puff(x, y, 14, 6, rgb, { v: 30, up: 40, life: 0.35, glow: 0.8, grav: -20 }); break;
      case 'shothit': this.puff(x, y, e.z ?? 10, 5, [170, 156, 126], { dir: a + 3.14, v: 70, up: 30, life: 0.3 }); break;
      case 'dirt': case 'rise': this.puff(x, y, 1, e.k === 'rise' ? 16 : 5, [86, 70, 52], { v: 50, up: 90, s: 1.6, life: 0.6 }); if (e.k === 'rise') this.stain(x, y, 11, [34, 27, 21], 14, 0.55); break;
      case 'splash': this.puff(x, y, 1, 10, [150, 176, 180], { v: 50, up: 80, life: 0.5 }); break;
      case 'potbreak': this.puff(x, y, 5, 12, [150, 108, 76], { v: 90, up: 70, s: 1.6, life: 0.55 }); break;
      case 'cratebreak': case 'structfell': case 'doorbreak': case 'wallhit': this.puff(x, y, 7, e.k === 'wallhit' ? 6 : 20, [122, 92, 58], { v: 100, up: 80, s: 1.8, life: 0.65 }); if (e.k !== 'wallhit') this.quake(0.2); break;
      case 'chest': case 'build': case 'deposit': case 'mech': this.puff(x, y, 6, 14, [200, 180, 130], { v: 40, up: 60, life: 0.6, glow: e.k === 'chest' ? 0.5 : 0 }); break;
      case 'gateopen': this.quake(0.5); this.puff(x, y, 6, 30, [122, 104, 80], { v: 70, up: 60, s: 2, life: 1, r: 30 }); break;
      case 'itemdrop': this.puff(x, y, 3, 5 + (e.n ?? 0) * 6, RANK_RGB[e.n ?? 0], { v: 30, up: 90, life: 0.6, glow: 1, grav: 60 }); break;
      case 'post': case 'hordewon': this.mark('pillar', x, y, [255, 196, 110], { r: 44, life: 1.3, a: 0.6, glow: 1 }); this.puff(x, y, 2, 44, [255, 196, 110], { v: 90, up: 150, life: 1.4, glow: 1, grav: -6 }); this.flash = this.calm ? 0.1 : 0.35; break;
      case 'bossdead': this.flash = this.calm ? 0.15 : 0.6; this.quake(1); this.puff(x, y, 14, 60, [220, 210, 180], { v: 160, up: 140, s: 1.8, life: 1.6, glow: 0.7, grav: 10 }); break;
      case 'lull': this.mark('ring', x, y, [255, 196, 110], { r: 30, r0: 22, life: 1.6, a: 0.5, grow: 90, glow: 0.6 }); break;
      case 'snuff': this.puff(x, y, 10, 10, [120, 116, 112], { v: 16, up: 70, s: 1.8, life: 1.4, grav: -20 }); break;
      case 'bossstart': this.quake(0.5); break;
      case 'phase': this.quake(0.8); this.mark('ring', x, y, [220, 90, 66], { r: 24, r0: 14, life: 0.6, a: 0.7, grow: 260, glow: 0.5 }); break;
      case 'lamphit': this.puff(x, y, 14, 8, [255, 180, 90], { v: 80, up: 60, life: 0.5, glow: 1 }); break;
      case 'hordelost': this.puff(x, y, 14, 50, [70, 66, 66], { v: 60, up: 90, s: 2.6, life: 2, grav: -20 }); this.quake(0.8); break;
      case 'bury': this.puff(x, y, 2, 40, [220, 224, 232], { v: 20, up: 70, life: 1.8, glow: 0.6, grav: -16, r: 16 }); break;
      case 'bind': this.puff(x, y, 2, 46, [128, 150, 70], { v: 70, up: 60, life: 1.3, glow: 0.4, grav: -30 }); this.flash = 0; this.quake(0.6); break;
      case 'revive': this.puff(x, y, 2, 34, [196, 206, 226], { v: 26, up: 80, life: 1.5, glow: 0.6, grav: -16, r: 10 }); break;
      case 'chargeup': this.puff(x, y, 10, 5, rgb, { v: 50, up: 20, life: 0.4, glow: 0.7 }); break;
      case 'herodown': this.puff(x, y, 8, 24, [70, 70, 80], { v: 60, up: 40, s: 2, life: 1.4 }); this.quake(0.7); break;
      default:
    }
  }

  private swing(e: Fx, x: number, y: number, a: number, r: number, g: Game): void {
    const fam = e.type, n = e.n ?? 0, last = n === 2, white: Color = [244, 238, 220];
    if (fam === 'spear') this.mark('line', x, y, white, { dir: a, r, w: last ? 4 : 2.4, life: last ? 0.15 : 0.1, a: 0.75, glow: 0.25, z: 11 });
    else if (fam === 'bow') this.mark('line', x, y, white, { dir: a, r: 26, w: 1.4, life: 0.07, a: 0.7, glow: 0.2, z: 12 });
    else if (fam === 'rite') { if (last) this.mark('ring', x, y, TYPE_RGB.holy, { r, r0: r * 0.6, life: 0.2, a: 0.5, glow: 0.7 }); }
    else if (last && (fam === 'great' || fam === 'mace')) { const d = fam === 'great' ? 32 : 20, px = x + Math.cos(a) * d, py = y + Math.sin(a) * d; this.on({ k: 'slam', x: px, y: py, r }, g); this.mark('arc', x, y, white, { dir: a, r: r + d, r0: r * 0.7, w: 1.1, life: 0.12, a: 0.65, glow: 0.3, z: 8 }); }
    else this.mark('arc', x, y, white, { dir: a + (n === 1 ? -0.1 : 0.1), r, r0: r * (last ? 0.42 : 0.6), w: last ? 2.8 : 2.1, life: last ? 0.16 : 0.11, a: last ? 0.72 : 0.55, glow: 0.28, z: 9 });
  }

  /** 傷の数字。続けて当たった分は一つの数にまとめる（数字で敵が見えなくならないように）。 */
  private number(e: Fx, big: boolean, rgb: Color): void {
    if (!this.numbers) return;
    const n = e.n ?? 0, id = e.id ?? 0, old = this.hold.get(id);
    if (old && old.t < 0.22 && !big) { const v = parseInt(old.text, 10) + Math.round(n); old.text = String(v); old.t = Math.min(old.t, 0.1); return; }
    if (this.nums.length > 40) this.nums.shift();
    const q: Num = { x: e.x + rnd(-5, 5), y: e.y, z: (e.z ?? 14) + 12, t: 0, text: String(Math.max(1, Math.round(n))), rgb, big, vx: rnd(-8, 8) };
    this.nums.push(q); this.hold.set(id, q);
    if (this.hold.size > 120) this.hold.clear();
  }

  step(dt: number): void {
    if (dt <= 0) return;
    const keep = <T extends { t: number; life: number }>(l: T[]): void => { let j = 0; for (const q of l) { q.t += dt; if (q.t < q.life) l[j++] = q; } l.length = j; };
    keep(this.motes); keep(this.marks); keep(this.stains);
    for (const m of this.motes) {
      const d = Math.exp(-m.drag * dt);
      m.vx *= d; m.vy *= d; m.vz -= m.grav * dt; if (m.grav < 0) m.vz *= d;
      m.x += m.vx * dt; m.y += m.vy * dt; m.z += m.vz * dt;
      if (m.z < 0) { m.z = 0; m.vz = 0; m.vx *= 0.6; m.vy *= 0.6; }
    }
    let j = 0; for (const n of this.nums) { n.t += dt; n.x += n.vx * dt; if (n.t < (n.big ? 0.8 : 0.6)) this.nums[j++] = n; } this.nums.length = j;
    this.shake = Math.max(0, this.shake - dt * (2.2 + this.shake * 3));
    this.flash = Math.max(0, this.flash - dt * 2.4);
  }

  /** 常に出続ける粒（火・松明・灯・骸の瘴気）。 */
  ember(x: number, y: number, z: number, n: number, rgb: Color = [255, 160, 70], r = 5): void { this.puff(x, y, z, n, rgb, { v: 9, up: 40, life: 0.8, glow: 1, grav: -22, r, drag: 0.6 }); }
  fume(x: number, y: number, z: number, n: number, rgb: Color, r = 10): void { this.puff(x, y, z, n, rgb, { v: 10, up: 16, s: 2.2, life: 1.4, grav: -8, r, a: 0.35, drag: 0.6 }); }

  drawGround(ctx: Scene, cam: Camera, px: number): void {
    for (const s of this.stains) {
      const p = cam.toScreen(s.x, s.y), W = ctx.canvas.width, H = ctx.canvas.height, R = s.r * cam.zoom;
      if (p.x < -R || p.y < -R || p.x > W + R || p.y > H + R) continue;
      const pts: number[] = [], n = 11, k = s.a * Math.min(1, (s.life - s.t) / 5) * Math.min(1, s.t * 6 + 0.3);
      for (let i = 0; i < n; i++) { const q = (i / n) * 6.283, w = 0.7 + 0.45 * Math.abs(Math.sin(s.seed + i * 2.3)); pts.push(p.x + Math.cos(q) * R * w, p.y + Math.sin(q) * R * w * 0.5); }
      fillPoly(ctx, pts, px, s.rgb[0], s.rgb[1], s.rgb[2], k);
    }
  }

  /** 敵の予兆。縁は最初から全部見せ、内側が満ちた時に当たる。 */
  drawTells(ctx: Scene, cam: Camera, px: number, tells: readonly Tell[], time: number): void {
    // 立っていてよい所は、危険な所の上に描く。色のほかに、二重の縁でも見分けられるようにする。
    for (const t of [...tells.filter((q) => !q.safe), ...tells.filter((q) => q.safe)]) {
      const k = Math.min(1, t.t / Math.max(0.01, t.dur)), c: Color = t.safe ? [44, 120, 190] : [226, 62, 44], late = !t.safe && t.dur - t.t < 0.13;
      const e = k * (2 - k);
      let out: number[], inn: number[];
      if (t.shape === 'arc') { out = project(cam, arcPts(t.x, t.y, t.dir, t.r, t.w)); inn = project(cam, arcPts(t.x, t.y, t.dir, t.r * e, t.w)); } else if (t.shape === 'line') { out = project(cam, linePts(t.x, t.y, t.dir, t.r, t.w)); inn = project(cam, linePts(t.x, t.y, t.dir, t.r * e, t.w)); } else if (t.shape === 'ring') {
        out = project(cam, arcPts(t.x, t.y, 0, t.r, 6.2831, t.w)); inn = project(cam, arcPts(t.x, t.y, 0, t.w + (t.r - t.w) * e, 6.2831, t.w));
      } else { out = project(cam, circlePts(t.x, t.y, t.r)); inn = project(cam, circlePts(t.x, t.y, t.r * e)); }
      if (offscreen(out, ctx)) continue;
      fillPoly(ctx, out, px, c[0], c[1], c[2], t.safe ? 0.5 : 0.12);
      fillPoly(ctx, inn, px, late ? 255 : c[0], late ? 150 : c[1], late ? 110 : c[2], late ? 0.42 : 0.2);
      strokePoly(ctx, out, px, Math.min(255, c[0] + 26), c[1] + 40, c[2] + 34, 0.75 + 0.2 * Math.sin(time * 18));
      if (t.safe) { strokePoly(ctx, project(cam, circlePts(t.x, t.y, t.r * 1.08)), px * 2, 8, 26, 52, 0.95); strokePoly(ctx, project(cam, circlePts(t.x, t.y, t.r * 0.86)), px * 2, 190, 232, 255, 0.95); } // 雪の上でも闇の中でも、どちらかの縁が見える
    }
  }

  drawMarks(ctx: Scene, e: Emission, cam: Camera, px: number, sc: number): void {
    for (const m of this.marks) {
      const k = m.t / m.life, a = m.a * (1 - k), r = m.r + m.grow * k * (2 - k), z = m.z * cam.zoom;
      if (m.k === 'pillar') { const p = cam.toScreen(m.x, m.y), w = r * cam.zoom * (1 - k * 0.7) * 0.5, h = 150 * cam.zoom; ctx.fillStyle = `rgba(${m.rgb.join(',')},${(a * 0.35).toFixed(3)})`; ctx.fillRect(p.x - w, p.y - h, w * 2, h); e.halo(p.x * sc, p.y * sc, r * cam.zoom * 1.6 * sc, m.rgb as unknown as number[], a * m.glow, [0, 0, 0], a * m.glow * 0.3); continue; }
      let pts: number[];
      if (m.k === 'arc') {
        // 振りの跡：先へ行くほど濃く、尾は細い。
        const s = m.w * (0.35 + 0.65 * Math.min(1, k * 3)); pts = project(cam, arcPts(m.x, m.y, m.dir, r, s, m.r0 + (r - m.r0) * k * 0.6));
      } else if (m.k === 'line') pts = project(cam, linePts(m.x + Math.cos(m.dir) * r * k * 0.3, m.y + Math.sin(m.dir) * r * k * 0.3, m.dir, r * (1 - k * 0.3), m.w * (1 - k * 0.7)));
      else if (m.k === 'ring') pts = project(cam, arcPts(m.x, m.y, 0, r, 6.2831, r - (m.r - m.r0) * (1 - k)));
      else pts = project(cam, circlePts(m.x, m.y, r));
      if (z) for (let i = 1; i < pts.length; i += 2) pts[i] -= z;
      if (offscreen(pts, ctx)) continue;
      fillPoly(ctx, pts, px, m.rgb[0], m.rgb[1], m.rgb[2], a);
      if (m.glow > 0 && m.k !== 'line') { const p = cam.toScreen(m.x, m.y, m.z); e.halo(p.x * sc, p.y * sc, r * cam.zoom * 0.8 * sc, m.rgb as unknown as number[], a * m.glow * 0.5, [0, 0, 0], a * m.glow * 0.2); }
    }
  }

  drawMotes(ctx: Scene, e: Emission, cam: Camera, px: number, sc: number): void {
    const W = ctx.canvas.width, H = ctx.canvas.height;
    for (const m of this.motes) {
      const p = cam.toScreen(m.x, m.y, m.z), s = m.s * px;
      if (p.x < -s || p.y < -s || p.x > W || p.y > H) continue;
      const a = m.a * Math.min(1, (1 - m.t / m.life) * 2.2), x = Math.round(p.x / px) * px, y = Math.round(p.y / px) * px;
      ctx.dot(x, y, s, m.r / 255, m.g / 255, m.b / 255, a);
      if (m.glow > 0) e.rect((x) * sc, (y) * sc, s * sc, s * sc, [m.r, m.g, m.b], a * m.glow * 0.9);
    }
  }
}
export const RANK_RGB: Color[] = [[206, 200, 186], [122, 176, 214], [232, 196, 92], [226, 118, 60]];

function offscreen(p: readonly number[], ctx: Scene): boolean {
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (let i = 0; i < p.length; i += 2) { if (p[i] < x0) x0 = p[i]; if (p[i] > x1) x1 = p[i]; if (p[i + 1] < y0) y0 = p[i + 1]; if (p[i + 1] > y1) y1 = p[i + 1]; }
  return x1 < 0 || y1 < 0 || x0 > ctx.canvas.width || y0 > ctx.canvas.height;
}
