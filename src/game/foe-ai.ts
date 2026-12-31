import { count } from './duel';
import { TOKENS } from './orders';
import { towardRoom, TETHER, ROOM_EDGE } from './return-path';
import { aroundCorner } from './ground-route';
import { footing, standApart } from './formation';
import type { Rng } from '../core/rng';
import { GIANTS, footfall, crossing, stride, tread } from './giants';
import { followEel } from './eel';
import { answer } from './champions';
import { awaken } from './awaken';
import { pushed, wallAt } from './impact';
// 敵の動き：気づく・近づく・間を計る・打つ・よろめく。一打そのものは foes.ts と bosses.ts。
import type { Game } from './game';
import type { Foe, Structure } from './types';
import { FOES, TRAIT_IDS, type FoeDef, type Move } from './foes';
import { BOSSES } from './deep-bosses';
import { canStrikePost, kill } from './combat';
import { foeHp, foeDmg, HARDNESS, DEPTH, depthFactor, BOSS_HP } from './scale';
import { hypot as hypot_ } from '../core/math';

const hypot = hypot_;
const NAMES = ['歯のないオスヴァルト', '三度埋めたヘルガ', '井戸番ルッツ', '片靴のグレーテ', '数え役ヨスト', '泣き女イーダ', '舌抜きのベルント', '借り主クンツ', '夜回りのヴェンデル', '縄屋のメヒティルト', '灰かぶりのディルク', '戻り嫁アグネス', '耳削ぎのロルフ', '種籾のエッダ', '最後尾のハンネス', '名無しの従者'];

const sight = (f: Foe) => f.boss ? 230 : f.giant ? 274 : 215;

// 攻撃に使う技は一体あたり数種類。使ったものだけを記録し、同じ技の欄を再利用する。
// 待ちが明けた後も、主の「初めの一度」の判定に使う。打撃で動きが止まっている間は進めない。
export class MoveDelays {
  recover = 0;
  readonly used: { id: string; left: number }[] = [];

  get(id: string): number | undefined {
    const a = this.used;
    for (let i = 0; i < a.length; i++) if (a[i].id === id) return a[i].left;
  }

  set(id: string, left: number): void {
    for (const q of this.used) if (q.id === id) { q.left = left; return; }
    this.used.push({ id, left });
  }

  tick(dt: number): void {
    if (this.recover > 0) this.recover -= dt;
    const a = this.used;
    for (let i = 0; i < a.length; i++) if (a[i].left > 0) a[i].left -= dt;
  }
}

export function makeFoe(g: Game, kind: string, x: number, y: number, level: number, o: { rank?: number; boss?: string; traits?: string[]; horde?: boolean; rng?: Rng; spread?: boolean; caller?: Foe } = {}): Foe {
  const rng = o.rng ?? g.rng;
  const def = FOES[kind], rank = o.boss ? 3 : (o.rank ?? 0), hard = HARDNESS[g.hard];
  const hpK = [1, 2.4, 6, BOSS_HP][rank], big = [1, 1.12, 1.24, 1][rank];
  // 根を張って動かない相手に足の速さも、止められない呼び声も付けない。
  const traits = o.traits ?? (rank === 1 || rank === 2 ? rng.shuffle([...TRAIT_IDS])
    .filter(t => !def.rooted || !['swift','calling','burning'].includes(t)).slice(0, rank) : []);
  // 大聖堂は続けて二人と戦う。夜の深さで増える体力を二人で分け、最初の旅の強さはそのままにする。
  const extra = o.boss === 'bishop' || o.boss === 'firstkeeper' ? DEPTH.hp / 2 : DEPTH.hp;
  // 探索中の巨体は二手目までに懐へ回れるだけの体力を持たせる。
  // 大群では周囲に手を取られるので、単独時の上乗せをしない。
  const load = GIANTS[kind] && !o.horde ? (g.depth ? 1.84 : 1.56) : 1;
  const max = def.hp * load * foeHp(level) * hpK * hard.hp * (1 + depthFactor(g.depth) * extra) * (o.horde ? 0.75 : 1);
  const f: Foe = {
    id: g.nextId(), kind, def, giant: GIANTS[kind], x, y, vx: 0, vy: 0, r: def.r * big, heading: rng.range(-3.14, 3.14), hp: max, max, level, rank, traits, phase: 0, pace: 1,
    state: 'sleep', pose: 'idle', poseT: 0, poseDur: 1, poseHit: 1, script: null, wait: 0, stateT: 0,
    poise: 0, poiseMax: def.poise * [1, 1.7, 2.6, 1][rank], stop: 0, hitT: 0, hitDir: 0, deadT: 0, delays: new MoveDelays(), cds: {}, think: rng.range(0, 0.3), tx: x, ty: y, moving: false, walk: rng.range(0, 1),
    speed: def.speed * rng.range(0.92, 1.08) * (traits.includes('swift') ? 1.35 : 1), burn: 0, burnT: 0, burnKit: undefined, bleed: 0, bleedT: 0, bleedKit: undefined, rot: 0, rotT: 0, rotKit: undefined, oil: 0, slow: 0, root: 0, mark: 0, guard: 0,
    pack: 0, homeX: x, homeY: y, k: 0, z: def.ai === 'fly' && kind === 'crow' ? 26 : 0, hidden: false, dmgK: foeDmg(level) * [1, 1.2, 1.4, 0.8][rank], moveDir: 0, scale: (def.scale ?? 1) * big, tint: rng.int(0, 5), immune: 0, leash: 700, away: 0, tgt: null,
    // 列に加わるたびに手荷物や迂回先などの欄を増減させると、周囲の敵を探す処理まで重くなる。
    burial: undefined, name: undefined, noLoot: undefined, horde: o.horde || undefined, boss: o.boss,
    detour: undefined, checkTurn: false, reroute: 0, spotted: 0, inSight: 0, driven: 0,
  };
  f.poise = f.poiseMax;
  if (rank === 2) {
    // 「石の耳削ぎの…」のように修飾を重ねず、獣や遺された道具に人名を付けない。
    const beast = ['rat', 'hand', 'leech', 'stilt', 'kite', 'boglight', 'organ', 'dog', 'crow', 'worm', 'eel', 'beetle', 'bell', 'horse', 'tree'];
    const name = beast.includes(kind) ? def.name : rng.pick(NAMES);
    f.name = kind === 'cart' ? '最後の荷車' : kind === 'armor' ? '首のない近衛' : name;
  }
  if (o.boss) { f.name = BOSSES[o.boss].title; f.traits = []; }
  // 待ち伏せや呼び出しも、実際に一歩目を踏み出せる体の幅で置く。
  if (g.zone && !f.giant) {
    if (o.spread || o.caller) standApart(g, f, o.caller);
    const z = g.zone, r = Math.min(f.r, 7);
    const fits = def.walls === 'through' ? z.flies(f.x, f.y, f.x, f.y)
      : def.walls === 'over' ? z.free(f.x, f.y) || z.nav[z.cellOf(f.x, f.y)] >= 4 : z.fits(f.x, f.y, r);
    if (!fits) {
      const p = footing(z, f.x, f.y, r, g.hero, sight(f));
      f.x = f.homeX = f.tx = p.x; f.y = f.homeY = f.ty = p.y;
    }
    if (kind === 'zombie') f.burial = z.terrain.biomeAt(f.x, f.y);
  }
  return f;
}

/** 動けるか。敵は塞がったマスに入らない。壁を越える者と通り抜ける者は種類ごとに違う。 */
function canMove(z: Game['zone'], f: Foe, walls: FoeDef['walls'], x: number, y: number, r: number) {
  if (walls === 'through') return z.flies(f.x, f.y, x, y); // 霊と鴉も封じた戸は抜けない。
  if (walls === 'over') return z.vaults(f.x, f.y, x, y);
  return z.fits(x, y, r);
}

function go(g: Game, f: Foe, dx: number, dy: number, watchWall = false): boolean {
  if (f.giant) { tread(g, f, dx, dy); return false; }
  const z = g.zone, w = f.def.walls, r = Math.min(f.r, 7);
  if (g.relics.walls.length && w !== 'through' && f.z < 16 && f.rank < 3 && f.r < 20 && g.relics.across(f.x, f.y, f.x + dx, f.y + dy, r)) return true;
  const tx = f.x + dx, ty = f.y + dy;
  if (canMove(z, f, w, tx, ty, r)) { f.x = tx; f.y = ty; return false; }
  if (dx && canMove(z, f, w, f.x + dx, f.y, r)) f.x += dx;
  else if (dy && canMove(z, f, w, f.x, f.y + dy, r)) f.y += dy;
  else if (!canMove(z, f, w, f.x, f.y, r)) { const p = z.near(f.x, f.y, r, 80); f.x += (p.x - f.x) * 0.2; f.y += (p.y - f.y) * 0.2; }
  return watchWall && wallAt(g, tx, ty, w === 'through' || w === 'over' ? 0 : r);
}

export function wakePack(g: Game, f: Foe): void {
  if (f.state !== 'sleep') return;
  delete f.waiting;
  f.state = 'chase'; f.think = 0;
  // 主は討伐した時に初めて、その持ち物を鍛冶場で再現できる。
  if (!f.boss) g.flags[`known:${f.kind}`] = 1;
  g.fx({ k: 'notice', x: f.x, y: f.y, id: f.id });
  if (f.boss) awaken(g, f);
  if (f.pack) for (const q of g.foes) if (q.pack === f.pack && !q.waiting && q.state === 'sleep') {
    q.state = 'chase'; q.think = g.rng.range(0, 0.35);
    if (q.boss) awaken(g, q); else g.flags[`known:${q.kind}`] = 1;
  }
}

function pickTarget(g: Game, f: Foe): void {
  const h = g.hero;
  if (f.bait && f.cds.bait > 0 && !f.boss && (h.dead > 0 || hypot(h.x - f.x, h.y - f.y) > 49)) { f.tgt = f.bait; return; }
  let best: Foe['tgt'] = null, bd = 1e9;
  if (h.dead <= 0) { best = h; bd = hypot(h.x - f.x, h.y - f.y); }
  for (const a of g.allies) {
    const d = hypot(a.x - f.x, a.y - f.y) * (a.kind === 'decoy' || a.kind === 'shade' ? 0.45 : 1.1);
    if (d < bd && d < 260) { bd = d; best = a; }
  }
  if (f.horde && g.horde) {
    // 大群は灯を目指す。近くに生きた者がいれば、そちらへ寄る（壁を壊す者は気を取られない）。
    // 月の獣は生者の匂いを追う。灯の周囲で引き回せるが、遠くへ逃げ続けると灯へ戻る。
    const hunt = g.horde.kind === 'hunt' && (f.kind === 'werewolf' || f.kind === 'dog')
      && h.dead <= 0 && hypot(h.x - g.horde.x, h.y - g.horde.y) < 300;
    // 灯の外から射る者には、矢の届く弓兵が応じる。遮蔽物へ退いた相手に釣られて列を外れない。
    const def = f.def;
    const fire = best === h && bd > 150 && bd <= 330 && def.ai === 'ranged' &&
      hypot(h.x - g.horde.x, h.y - g.horde.y) < 356 && def.moves.some(m => m.max >= bd - h.r && m.min <= bd) &&
      g.zone.sees(f.x, f.y, h.x, h.y);
    const see = hunt ? 440 : def.walls === 'break' ? 60 : 150;
    if (bd > see && !fire) best = g.horde;
    // 壁を越せる者は建物を狙わない。残りの敵だけ、行く手を塞ぐ一番近い壁を探す。
    if (def.walls !== 'through' && def.walls !== 'over' && g.zone === g.homeZone) {
      let near: Structure | null = null, nd = 14;
      for (const b of g.structs) {
        if (b.hp <= 0 || b.kind === 'spikes') continue;
        const dx = b.x - f.x, dy = b.y - f.y;
        if (Math.abs(dx) >= 60 + b.r || Math.abs(dy) >= 60 + b.r) continue;
        const d = hypot(dx, dy) - b.r - f.r;
        if (d < nd && canStrikePost(g, f, b)) { nd = d; near = b; }
      }
      if (near && (bd > 60 || f.k > 0.5 || !g.zone.sees(f.x, f.y, h.x, h.y))) best = near;
    }
  }
  f.tgt = best;
}

// 死霊と鴉は壁を越えて近道する。間合いを開ける時は、姿を現した側で撃てる空間を取る。
// 木立や狭い廊下で真後ろへ下がると、すぐ壁へ潜り直し、近くにいるのに互いに攻撃が届かない。
function peelAway(g: Game, f: Foe, t: { x:number; y:number }, a:number): number {
  const z=g.zone;
  const nx=f.x+Math.cos(a)*22, ny=f.y+Math.sin(a)*22;
  if (!z.blocksShot(nx,ny) && z.sees(nx,ny,t.x,t.y)) return a;
  const dir=Math.atan2(f.y-t.y,f.x-t.x), turn=(f.id%2?1:-1)*Math.PI/8;
  for(let i=0;i<16;i++){
    const b=dir+(i%2 ? (i+1)/2 : -i/2)*turn;
    const x=t.x+Math.cos(b)*58,y=t.y+Math.sin(b)*58;
    if(!z.blocksShot(x,y) && z.sees(x,y,t.x,t.y) && z.sees(f.x,f.y,x,y))
      return Math.atan2(y-f.y,x-f.x);
  }
  return a;
}

const ROPE_STEP = [0, 0.8, -0.8, 1.5, -1.5], PACK_STEP = [0.98, -0.98, 0, 1.5, -1.5];
// 吊られ屍は縄を張るために退き、犬は次の跳び出しへ斜めに回る。密着したまま
// 固まらず、踏み込まれた一瞬は反撃できない。縄を持ったまま相手に背を向けない。
function makeSpace(g: Game, f: Foe, dx: number, dy: number, gap: number, post: boolean, dt: number): boolean {
  const dog = f.kind === 'dog';
  const min = insideReach(f.def.moves[0]);
  // 施設から大きく離れると、柱に掛ける直前に別の相手へ向き直ってしまう。
  const reach = post ? min + 2 : dog ? 29 : 32;
  if (gap >= reach) { if (f.cds.backstep > 0) f.cds.backstep = 0; return false; }
  if (gap < min) f.cds.backstep = 0.52;
  else if (!(f.cds.backstep > 0)) return false;
  const side = f.id % 2 ? 1 : -1, out = Math.atan2(-dy, -dx);
  const step = f.speed * (f.slow > 0 ? 0.55 : 1) * (f.oil > 0 ? 0.8 : 1) * dt * (dog ? 0.91 : 0.69);
  const x = f.x, y = f.y;
  // 角に押し込まれたら、開いている側へずれる。飛び越えるのは跳躍の時だけ。
  for (const offset of dog ? PACK_STEP : ROPE_STEP) {
    const a = out + offset * side, u = Math.cos(a), v = Math.sin(a);
    if (!g.zone.fits(x + u * step, y + v * step, Math.min(f.r, 7))) continue;
    go(g, f, u * step, v * step);
    const moved = hypot(f.x - x, f.y - y);
    if (moved < 0.01) continue;
    f.moveDir = a;
    f.heading = dog ? a : Math.atan2(dy, dx);
    f.walk += moved / (dog ? 19 : 26);
    f.moving = true; f.pose = 'walk';
    return true;
  }
  return false;
}

const insideReach = (m: Move): number => m.min - 4;
const usable = (g: Game, f: Foe, m: Move, d: number): boolean => d >= insideReach(m) && d <= m.max * (f.def.rooted ? 1 : f.scale) && (f.delays.get(m.id) ?? 0) <= 0 && (!m.when || m.when(g, f));

function choose(g: Game, f: Foe, d: number): Move | null {
  const job = f.hunt && g.errands.get(f.hunt)?.rule;
  if (job && usable(g,f,job,d)) return job;
  const list = f.def.moves.filter((m) => usable(g, f, m, d));
  if (!list.length) return null;
  // 死に際の形は、初めの一度を必ず見せる。
  if (f.boss && f.delays.get('last') === undefined) { const m = list.find((q) => q.id === 'last'); if (m) return m; }
  // 上の階から持ち込まれた品を一度だけ咎める。崩されてもやり直さない。
  if (f.recognized) {
    const response = TOKENS[g.zone.id]?.move, m = list.find(q => q.id === response);
    if (m) return m;
  }
  let sum = 0;
  for (const m of list) sum += m.w ?? 1;
  let r = g.rng.next() * sum;
  for (const m of list) { r -= m.w ?? 1; if (r <= 0) return m; }
  return list[0];
}

function patrol(g: Game, f: Foe, dt: number): void {
  const { zone, hero: h } = g;
  if (f.post) {
    const p = f.post, a = Math.atan2(p.y - f.y, p.x - f.x), len = hypot(f.x - p.x, f.y - p.y);
    const step = Math.min(len, dt * (len > 70 ? 67 : 42));
    const x = f.x, y = f.y;
    if (step > 0.01 && f.root <= 0) go(g, f, Math.cos(a) * step, Math.sin(a) * step);
    const walk = hypot(f.x - x, f.y - y);
    f.walk += walk / 26; f.heading = f.moveDir = len > 5 ? a : p.heading;
    f.moving = walk > 0.02; f.pose = f.moving ? 'walk' : 'idle';
    const d = hypot(h.x - f.x, h.y - f.y);
    // 葬列の後ろは死角。名を消した番兵は背後からでも触れれば振り向く。
    const notice = f.cds.unseen > 0 ? d < 37 : d < 203 && (d < 49 || Math.cos(p.heading - Math.atan2(h.y - f.y, h.x - f.x)) > 0.22);
    if (!f.waiting && h.dead <= 0 && notice && zone.sees(f.x, f.y, h.x, h.y)) wakePack(g, f);
    return;
  }
  if (f.waiting || (f.think -= dt) > 0) return;
  f.think = 0.2;
  const d = hypot(h.x - f.x, h.y - f.y);
  if (h.dead <= 0 && (!(f.cds.unseen > 0) || d < 37) && d < sight(f) && zone.sees(f.x, f.y, h.x, h.y)) wakePack(g, f);
}

function perform(g: Game, f: Foe, dt: number, def: FoeDef): void {
  const quick = (f.traits.includes('swift') ? 1.2 : 1) * (f.k > 0 && !f.boss ? 1.15 : 1) * (f.slow > 0 ? 0.75 : 1);
  f.pace = quick; f.poseT += dt * quick; f.wait -= dt * quick;
  let guard = 0;
  while (f.wait <= 0 && f.script && guard++ < 8) {
    const r = f.script.next();
    // 選んだまま中断された手や、標的がなく構えず終わった技は伏せる。
    if (f.preparing) {
      const moves = g.duel?.moves;
      if (!r.done && moves && g.boss === f && !moves.includes(f.preparing)) moves.push(f.preparing);
      f.preparing = undefined;
    }
    if ((f.state as string) !== 'act') break; // 技の途中で自分から崩れた（折った物の下敷きなど）。崩れた姿のまま残す
    if (r.done) {
      g.stopScript(f);
      f.state = 'chase'; f.pose = 'idle'; f.think = 0;
      f.delays.recover = def.rooted || f.boss ? Math.max(0.12, (f.boss ? 0.5 : 0.4) - f.phase * 0.12) : g.rng.range(0.15, 0.6);
    } else {
      // 技が始まったコマで既に進んだ時間を、待ち時間と姿の両方に含める。
      // 打撃で時間が止まっても、武器をまだ振り上げたままにしない。
      if (f.poseT === 0) f.poseT = -f.wait;
      f.wait += r.value;
    }
  }
}

function returnToRoom(g: Game, f: Foe, dt: number, def: FoeDef, dx: number, dy: number): void {
  const { zone } = g;
  const bx = f.homeX - f.x, by = f.homeY - f.y, b = hypot(bx, by);
  f.heading = Math.atan2(dy, dx); f.moving = b > 30 && f.root <= 0; f.pose = f.moving ? 'walk' : 'idle';
  if (f.moving) {
    const v = f.speed * 1.5 * (f.slow > 0 ? 0.7 : 1) * dt, ox = f.x, oy = f.y;
    const r = Math.min(f.r, 7);
    const p = def.walls === 'through' || def.walls === 'over' ? { x: f.homeX, y: f.homeY } : towardRoom(zone, f, r);
    if (!p) { f.moving = false; f.pose = 'idle'; return; }
    f.heading = f.moveDir = Math.atan2(p.y - f.y, p.x - f.x);
    const length = Math.min(v, hypot(p.x - f.x, p.y - f.y));
    go(g, f, Math.cos(f.moveDir) * length, Math.sin(f.moveDir) * length);
    // 追跡範囲の外の曲がり角では、部屋に戻る一歩だけが外へ膨らむ。
    // 縁に押し戻すと同じ角へ戻り続ける。次の追撃や吹き飛ばしは許さない。
    if (f.homeward?.route?.length) f.out = hypot(f.x - f.homeX, f.y - f.homeY);
    const moved = hypot(f.x - ox, f.y - oy);
    f.walk += moved / 26;
    if (moved < 0.01) { f.pose = 'idle'; f.moving = false; }
  }
}

/** 同時に打ってくる数の上限。囲まれても、どの一打も見てからよけられるようにする。 */
const MELEE_TOKENS = 4, RANGED_TOKENS = 3;

export function updateFoes(g: Game, dt: number): void {
  const { hero: h, zone } = g;
  let melee = 0, ranged = 0, drewPath = false;
  for (const f of g.foes) if (f.state === 'act' && f.rank < 3 && f.tgt === h) {
    if (f.def.ai === 'ranged' || f.def.ai === 'fly') ranged++; else melee++;
  }
  for (const f of g.foes) {
    if (f.state === 'dead') continue;
    const def = f.def;
    f.pace = 1;
    if (g.relics.keeps.still && g.relics.keeps.held(f)) { f.pace = 0; continue; }
    // 印はプレイヤーが追撃できる時間。矢を連続して当てた硬直の分まで延ばさない。
    if (f.mark > 0 && (f.mark -= dt) <= 1e-6) f.mark = 0;
    if (f.stop > 0) { f.stop--; f.pace = 0; continue; }
    if (f.hitT > 0) f.hitT -= dt;
    dots(g, f, dt);
    if ((f.state as string) === 'dead') continue;
    if (f.state !== 'act') f.poseT += dt;
    f.delays.tick(dt);
    // 頻繁に付く短い印と道案内は個別の欄に置いて、効いている間だけ進める。
    if (f.reroute > 0) f.reroute -= dt;
    if (f.detour && f.detour.left > 0) f.detour.left -= dt;
    if (f.spotted > 0) f.spotted -= dt;
    if (f.inSight > 0) f.inSight -= dt;
    if (f.driven > 0) f.driven -= dt;
    const clocks=f.cds;
    for (const k in clocks) {
      const t=clocks[k];
      if (t>0) {
        clocks[k]=t-dt;
        if (t <= dt) {
          if (k === 'calling') answer(g, f);
          else if (k === 'toss') delete f.thrown;
          else if (k === 'impact') delete f.wallHit;
        }
      }
    }
    if (f.immune > 0) f.immune -= dt;
    if (f.k > 0) f.k -= dt;
    // 押された速さ。
    if (!def.rooted && Math.abs(f.vx) + Math.abs(f.vy) > 2) {
      const { x, y } = f;
      const n = Math.max(1, Math.ceil(Math.max(Math.abs(f.vx), Math.abs(f.vy)) * dt / 5));
      const watch = f.cds.impact > 0;
      let blocked = false;
      for (let j = 0; j < n; j++) if (go(g, f, f.vx * dt / n, f.vy * dt / n, watch)) blocked = true;
      if (watch || f.cds.toss > 0) pushed(g, f, x, y, dt, blocked);
      if (f.hp <= 0) continue;
      const e = Math.exp(-dt * 8); f.vx *= e; f.vy *= e;
    } else f.vx = f.vy = 0;
    f.moving = false;
    def.onUpdate?.(g, f, dt);
    if (f.state === 'sleep') { patrol(g, f, dt); continue; }
    if (f.state === 'rise') { if ((f.stateT -= dt) <= 0) { f.state = 'chase'; f.immune = 0; f.pose = 'idle'; if (f.boss) awaken(g, f); } continue; }
    if (f.state === 'stagger') { if ((f.stateT -= dt) <= 0) { f.state = 'chase'; f.pose = 'idle'; f.delays.recover = 0.15; } continue; }
    if (f.poise < f.poiseMax) f.poise = Math.min(f.poiseMax, f.poise + f.poiseMax * 0.12 * dt);
    if (f.state === 'act') { perform(g, f, dt, def); continue; }
    // 近づく。
    let caught = false;
    if ((f.think -= dt) <= 0) {
      // 群れでは一歩ずつ押し合う。同じ所を行き来する時だけ角を調べる。
      caught = f.tgt !== null && Math.abs(f.x - f.tx) + Math.abs(f.y - f.ty) < 5;
      f.tx = f.x; f.ty = f.y;
      f.think = 0.22; pickTarget(g, f);
      if (f.boss) phase(g, f);
    }
    const t = f.tgt;
    if (!t) { f.pose = 'idle'; continue; }
    const dx = t.x - f.x, dy = t.y - f.y, d = hypot(dx, dy), gap = Math.max(0, d - t.r);
    if (t !== f.bait && !f.horde && !f.boss && d > f.leash && !def.rooted) {
      f.state = 'sleep';
      f.crossing = undefined;
      if (!f.accident) f.hp = Math.min(f.max, f.hp + f.max * 0.3);
      continue;
    }
    if (f.accident && t === h) f.accident = false;
    // 主人公が間の外へ出たら、主は追わずに真ん中へ引き返す。縁で待たせると、外から安全に撃ち続けられ、そのまま5秒で癒えてしまう。
    if (f.boss && f.rank === 3 && !def.rooted && hypot(h.x - f.homeX, h.y - f.homeY) > TETHER + 40 &&
      (gap > DUEL_GAP || !zone.sees(f.x, f.y, t.x, t.y))) {
      returnToRoom(g, f, dt, def, dx, dy);
      continue;
    }
    if (f.homeward) f.homeward = undefined;
    // 鍛冶場などの中心までの見通しは、その建物自身で塞がる。外壁に触れた者はそこで殴れる。
    const against = !!f.horde && d < t.r + f.r + 16 && g.structs.includes(t as Structure);
    const flying = def.walls==='through';
    const sees = t === g.horde || against || (flying
      ? !zone.blocksShot(f.x,f.y) && zone.sees(f.x,f.y,t.x,t.y)
      : zone.sees(f.x, f.y, t.x, t.y));
    const far = def.ai === 'ranged' || def.ai === 'fly', free = f.rank === 3 || t !== h || (far ? ranged < RANGED_TOKENS : melee < MELEE_TOKENS);
    if (sees && f.root <= 0 && (f.kind === 'dog' || f.kind === 'hanged') && makeSpace(g, f, dx, dy, gap, against, dt)) continue;
    if (sees && free && f.delays.recover <= 0) {
      // 壁際で後ろにも横にも動けない吊られ屍は、門柱に巻き付けられる長さがあれば縄を振る。
      // 人の懐へ同じ手を使えない。壁の裏に届くかどうかも通常の打撃と同じ。
      const reach = against && f.kind === 'hanged' && gap < insideReach(def.moves[0]) ? d : gap;
      const m = choose(g, f, reach);
      if (m) {
        if (f.boss) f.preparing = m.id;
        f.delays.set(m.id, m.cd * g.rng.range(0.85, 1.2)); f.state = 'act'; f.script = m.run(g, f); f.wait = 0; f.heading = Math.atan2(dy, dx);
        g.relics.prayers.attack(g, f);
        if (t === h && f.rank < 3) { if (far) ranged++; else melee++; }
        continue;
      }
    }
    if (def.rooted || f.root > 0) { f.heading = Math.atan2(dy, dx); f.pose = 'idle'; continue; }
    let sp = f.speed * (f.slow > 0 ? 0.55 : 1) * (f.oil > 0 ? 0.8 : 1) * (f.k > 0 && !f.boss ? 1.3 : 1);
    // 弓と霊は間合いを取る。ほかの敵も、打つ番でない間は輪になって待つ。
    let a: number | null;
    const want = far || def.ai === 'support' ? def.near : def.near * f.scale;
    if (sees && gap < want) {
      if (far && gap < want * 0.6) a = Math.atan2(-dy, -dx);
      else if (!free || far) { a = Math.atan2(dy, dx) + (f.id % 2 ? 1.5 : -1.5); sp *= 0.35; } else { f.heading = Math.atan2(dy, dx); f.pose = 'idle'; if (gap < want * 0.6) continue; a = Math.atan2(dy, dx); sp *= 0.5; }
    } else if (!free && sees && gap < want + 46) { a = Math.atan2(dy, dx) + (f.id % 2 ? 1.35 : -1.35); sp *= 0.5; }
    else if (sees && d < 260 && t !== g.horde || def.walls === 'through') a = Math.atan2(dy, dx);
    else if (t === f.bait) {
      const trail = f.bait?.trail;
      a = (trail !== undefined ? g.baitFlow.get(trail)?.dir(f.x, f.y) : null) ?? Math.atan2(dy, dx);
    }
    else a = (t === g.horde ? g.hordeFlow : g.heroFlow).dir(f.x, f.y) ?? Math.atan2(dy, dx);
    // 向きは急には変わらない（列の先頭が震えないように）。
    const giant = f.giant;
    let corner: ReturnType<typeof crossing> = false;
    if (giant && t === h && !f.horde && d < 690 && (d > 68 || !sees)) {
      corner = crossing(g, f, t, sees, free);
      if (corner === null) { f.pose = 'idle'; continue; }
    } else if (f.crossing) f.crossing = undefined;
    if (corner) a = Math.atan2(corner.y - f.y, corner.x - f.x);
    else if (giant && (t === g.horde || t === h) && gap > 68) a = stride(g, f, a, t.x, t.y, t === g.horde);
    if (!giant && (caught || f.detour || f.checkTurn) && !flying && def.walls !== 'over' && (t === h || t === g.horde) && !(sees && gap < want)) {
      // 水の向こうに姿が見えたり、一マスの道が地図に載ったりしても、自分の幅で渡れるとは限らない。
      const flow = t === h ? g.heroFlow : g.hordeFlow, r = Math.min(f.r, 7);
      const mayStart = !drewPath || !!f.boss, waiting = f.reroute > 0;
      a = aroundCorner(zone, f, a, t.x, t.y, (x, y) => zone.fits(x, y, r), flow, mayStart);
      if (!waiting && f.reroute > 0) drewPath = true;
      if (f.detour) flow.asked = true;
    }
    if (flying && sees && gap < want && t!==g.horde) a=peelAway(g,f,t,a);
    let q = a - f.moveDir; q -= Math.round(q / 6.283185) * 6.283185;
    f.moveDir += q * Math.min(1, dt * (giant ? corner || f.detour ? 6.1 : 3.2 : f.detour || flying && gap < want ? 18 : 9));
    const ox = f.x, oy = f.y;
    if (corner) {
      // 真後ろへ滑らない。踏み出す前に肩を回し、角を回り終えたら歩幅を戻す。
      const step = Math.min(hypot(corner.x - ox, corner.y - oy), sp * dt * Math.max(0, Math.min(1, 2 * Math.cos(a - f.moveDir))));
      go(g, f, Math.cos(a) * step, Math.sin(a) * step);
    } else go(g, f, Math.cos(f.moveDir) * sp * dt, Math.sin(f.moveDir) * sp * dt);
    const moved = hypot(f.x - ox, f.y - oy);
    f.moving = moved > sp * dt * 0.2;
    const before = f.walk;
    f.walk += moved / (giant?.step ?? (f.r < 6 ? 15 : 26));
    if (giant) footfall(g, f, before);
    f.pose = f.moving ? 'walk' : 'idle';
    f.heading = far && sees ? Math.atan2(dy, dx) : f.moveDir;
  }
  separate(g, dt);
  for (const f of g.foes) {
    if (f.boss && f.rank === 3 && f.state !== 'dead' && f.state !== 'sleep') tether(g,f,dt);
    if (f.kind==='eel') followEel(g,f);
  }
}
const DUEL_GAP = 90;
const RETURN_TIME = 5;
/** 一歩外へ出るたび点滅させず、そのまま離れている時だけ残り秒数を知らせる。 */
export const returnIn = (f: Foe, reaction = 0): number => f.away > 0.3 + reaction ? Math.ceil(RETURN_TIME - f.away) : 0;
/**
 * 主は、間の外へ逃げた主人公を追いきらない。どこまでも付いて来ると、打ち合っている最中に
 * 「離れた」と数えられて全快し、それまでの戦いが無になる。間の中での突進は妨げない。
 */
function tether(g: Game, f: Foe, dt: number): void {
  const h = g.hero, far = hypot(h.x - f.homeX, h.y - f.homeY);
  // 飛び込んだ主とまだ打ち合える間は、部屋の外でも退いた扱いにしない。
  // 逆に、遠くを狙う技は途中も数える。さらに走っても画面に出した猶予は縮めない。
  if (h.dead <= 0) {
    // 廊下が壁一枚を挟んで折り返す所では、足元の距離だけでは打ち合えない。
    const apart = far > ROOM_EDGE && (hypot(h.x - f.x, h.y - f.y) - h.r > DUEL_GAP || !g.zone.sees(f.x, f.y, h.x, h.y));
    f.away = apart ? f.away + dt : 0;
    if (f.away >= RETURN_TIME) { g.bossReset(f); return; }
  }
  const o = hypot(f.x - f.homeX, f.y - f.homeY), lim = Math.max(TETHER, f.out ?? 0);
  if (o > lim && far > TETHER + 40) {
    const x = f.homeX + ((f.x - f.homeX) * lim) / o, y = f.homeY + ((f.y - f.homeY) * lim) / o;
    // 歩く時と同じ足幅で、縁の内側に置く。点や体の半径の半分だと、壁際から一歩も動けなくなる。
    const p = g.zone.near(x, y, Math.min(f.r, 7), 240, (a, b) => hypot(a - f.homeX, b - f.homeY) <= lim + 0.01);
    f.x = p.x; f.y = p.y; f.out = lim;
  } else f.out = o;
}

function dots(g: Game, f: Foe, dt: number): void {
  if (f.oil > 0) f.oil -= dt;
  if (f.slow > 0) f.slow -= dt;
  if (f.root > 0) f.root -= dt;
  if (f.burnT > 0 || f.bleedT > 0 || f.rotT > 0) wounds(g, f, dt);
  if (f.traits.includes('burning') && f.moving && !(f.cds.trail > 0)) { f.cds.trail = 0.6; g.foePatch('fire', f.x, f.y, 18, 2.5, f.def.dmg * f.dmgK * 0.3, f.id); }
}

function phase(g: Game, f: Foe): void {
  const def = BOSSES[f.boss!], n = def.phases.filter((p) => f.hp <= f.max * p).length;
  if (n <= f.phase) return;
  const from = f.phase; f.phase = n; f.poise = f.poiseMax;
  for (let k = from + 1; k <= n; k++) def.onPhase?.(g, f, k); // 一度に二つ割れても、間の変化を飛ばさない
  g.fx({ k: 'phase', x: f.x, y: f.y, id: f.id, n });
}

/** 重なった体を押し分ける。 */
function separate(g: Game, dt: number): void {
  const k = Math.min(1, dt * 14);
  g.eachPair((a, b) => {
    const min = (a.r + b.r) * 0.92, dx = b.x - a.x;
    if (dx >= min || dx <= -min) return;
    const dy = b.y - a.y, d2 = dx*dx + dy*dy;
    if (d2 >= min * min || d2 < 1e-6) return;
    const d = Math.sqrt(d2), p = ((min - d) / d) * 0.5 * k, wa = a.rank === 3 || a.def.rooted ? 0 : a.giant ? 0.15 : 1, wb = b.rank === 3 || b.def.rooted ? 0 : b.giant ? 0.15 : 1;
    if (wa) go(g, a, -dx * p * wa * (wb ? 1 : 2), -dy * p * wa * (wb ? 1 : 2));
    if (wb) go(g, b, dx * p * wb * (wa ? 1 : 2), dy * p * wb * (wa ? 1 : 2));
  });
}

// 複数の傷で同時に倒れても討伐は一度。この瞬間に一番削った傷を使う。
// 最後の一瞬で倒れた時にも、火や腐敗を隣へ移してから時計を止める。
function wounds(g: Game, f: Foe, dt: number): void {
  const fire = f.burnT > 0 ? f.burn * Math.min(dt, f.burnT) * (f.oil > 0 ? 1.4 : 1) * (1 + (f.def.weak?.fire ?? 0) * 0.5) : 0;
  const cut = f.bleedT > 0 ? f.bleed * Math.min(dt, f.bleedT) * (f.moving ? 1.5 : 1) : 0;
  const rot = f.rotT > 0 ? f.rot * Math.min(dt, f.rotT) : 0;
  const d = fire + cut + rot;
  if (d > 0 && f.immune <= 0 && !f.hidden) {
    if (g.duel && f === g.boss) {
      // 傷を付けた時の装備で出所を分ける。地形だけで付いた火や腐りは除外。
      if (fire && f.burnKit) {
        count(g.duel.strikes, 'fire', fire);
        if ((f.def.weak?.fire ?? 0) < 0) count(g.duel.resisted, 'fire', fire);
      }
      if (cut && f.bleedKit) count(g.duel.strikes, 'cut', cut);
      if (rot && f.rotKit) count(g.duel.strikes, 'taint', rot);
      g.duel.ailments += (f.burnKit ? fire : 0) + (f.bleedKit ? cut : 0) + (f.rotKit ? rot : 0);
    }
    f.hp -= d; g.tally.dealt += d; g.probe?.(f, null, d); f.hitDir = f.heading + Math.PI;
    if (f.hp <= 0) {
      const type = fire >= cut && fire >= rot ? 'fire' : cut >= rot ? 'cut' : 'taint';
      const kit = type === 'fire' ? f.burnKit : type === 'cut' ? f.bleedKit : f.rotKit;
      kill(g, f, { dmg: 0, type, kit, hazard: !kit, far: true }, f.hitDir);
    }
  }
  if (f.burnT > 0 && (f.burnT -= dt) < 1e-9) { f.burn = f.burnT = 0; f.burnKit = undefined; }
  if (f.bleedT > 0 && (f.bleedT -= dt) < 1e-9) { f.bleed = f.bleedT = 0; f.bleedKit = undefined; }
  if (f.rotT > 0 && (f.rotT -= dt) < 1e-9) { f.rot = f.rotT = 0; f.rotKit = undefined; }
}
