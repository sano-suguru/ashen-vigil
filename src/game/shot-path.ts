// 矢が一度の更新で通る線分。建築中の見通しにも同じ交差位置・面を使う。
import { STEP } from '../core/ticks';
import { handling } from './handling';
import type { ArrowFlight } from './approach';
import type { Game } from './game';
import type { Structure } from './types';
import { WALLED } from '../world/zone';
import { footprint, WALK_THROUGH } from './footprint';
import { structureCells } from './structure-cells';
import { BOLT_REACH, BUILDS } from './builds';

type Post = Pick<Structure, 'x' | 'y' | 'rot' | 'kind'>;
type Position = { x: number; y: number };
type Proposal = { wall: Post; moving?: Structure; cells?: Set<number> };
export type Contact = Position & { plane: number | null; wall?: Post; station?: Structure };

export const rebound = (direction: number, wall: number): number => 2 * wall - direction;

// 斜めの壁を通行用のマスで跳ね返すと、階段状の同じ縁に続けて当たる。
// 壁に沿った座標で幅・厚さの二つの区間に入る時刻を比べ、端から入るときは木口で返す。
function cut(b: Post, x: number, y: number, dx: number, dy: number, pad = 0) {
  const wx = x - b.x, wy = y - b.y;
  if (Math.abs(wx) > 44 + pad + Math.abs(dx) || Math.abs(wy) > 44 + pad + Math.abs(dy)) return;
  const d = BUILDS[b.kind];
  if (!d.walls) return;
  const fp = footprint(`${d.model}:${d.variant}`);
  if (!fp) return;
  const hw = fp.w * fp.s / 2 + pad, hd = fp.d * fp.s / 2 + pad;
  const c = Math.cos(b.rot), s = Math.sin(b.rot);
  const u = wx*c + wy*s, v = wy*c - wx*s;
  const du = dx*c + dy*s, dv = dy*c - dx*s;
  if (Math.abs(u) > hw + Math.abs(du) + 1e-8 || Math.abs(v) > hd + Math.abs(dv) + 1e-8) return;
  let along = -Infinity, across = -Infinity, end = 1;
  if (Math.abs(du) > 1e-9) {
    along = (-Math.sign(du)*hw-u)/du;
    end = Math.min(end, (Math.sign(du)*hw-u)/du);
  }
  if (Math.abs(dv) > 1e-9) {
    across = (-Math.sign(dv)*hd-v)/dv;
    end = Math.min(end, (Math.sign(dv)*hd-v)/dv);
  }
  const enter = Math.max(along, across);
  if (enter > end || end <= 0) return;
  let edge = along > across;
  if (enter < 0) {
    // 石に体を寄せた時、すでに面の内側なら外へ向かう弾だけを通す。
    edge = hw-Math.abs(u) < hd-Math.abs(v);
    if ((edge ? u*du : v*dv) >= 0) return;
  }
  return { t: Math.max(0,enter), plane: edge ? b.rot + Math.PI/2 : b.rot, wall: b };
}

function parapet(g: Game, x: number, y: number, dx: number, dy: number, plan?: Proposal, pad = 0, gates = false) {
  let first = plan && (gates || BUILDS[plan.wall.kind].walls === 'wall') ? cut(plan.wall,x,y,dx,dy,pad) : undefined;
  for (const b of g.structs) {
    if (b.hp <= 0 || b === plan?.moving || b === plan?.wall || (b.kind !== 'wall' && b.kind !== 'palisade' && !(gates && b.kind === 'gate'))) continue;
    const at = cut(b,x,y,dx,dy,pad);
    if (at && (!first || at.t < first.t)) first = at;
  }
  return first;
}

// 弩は頭上から落ちる矢と違い、門を抜いて撃つ。照準、巻き上げ中の筋、太矢の三つを揃える。
export function boltLane(g: Game, b: Position, dir: number, range = BOLT_REACH): number {
  const at = parapet(g,b.x,b.y,Math.cos(dir)*range,Math.sin(dir)*range);
  return at ? Math.max(0,at.t*range - 0.001) : range;
}

// 丸め誤差で面の反対に出ないよう、入射側にごくわずかに戻す。
function touch(stone: {t:number; plane:number; wall:Post}, px:number, py:number, dx:number, dy:number): Contact {
  const t = Math.max(0,stone.t - 0.001 / Math.max(1,Math.hypot(dx,dy)));
  return { x:px+dx*t, y:py+dy*t, plane:stone.plane, wall:stone.wall };
}

// 転がる石臼は外周で接触する。進行方向だけを延ばすと斜めの入射で壁に食い込む。
// 施設は壁の面を広げ、岩と閉じた戸は通行マスに沿った外周で見る。水際では跳ね返さない。
export function millContact(g: Game, x: number, y: number, dx: number, dy: number, r: number): Contact | undefined {
  const z = g.zone;
  if (z === g.homeZone) {
    const at = parapet(g, x, y, dx, dy, undefined, r);
    if (at) return touch(at, x, y, dx, dy);
  }
  const wall = g.relics.across(x, y, x + dx, y + dy, r);
  if (wall) return { x, y, plane: wall.dir + Math.PI/2 };
  const blocked = (u: number, v: number) => z.blocksShot(u, v) || (!g.structs.length && z.nav[z.cellOf(u,v)] === WALLED);
  const u = x + dx + Math.sign(dx)*r, v = y + dy + Math.sign(dy)*r;
  const across = !!dx && (blocked(u,y) || blocked(u,y-r) || blocked(u,y+r));
  const along = !!dy && (blocked(x,v) || blocked(x-r,v) || blocked(x+r,v));
  if (across || along || blocked(u,v)) return { x, y, plane: across === along ? null : across ? Math.PI/2 : 0 };
}

// 柵と門は面で止め、工房や塔は建てた時に塞いだマスで止める。
// 石垣や木に当たった矢を、近くの施設への被害に数えない。
function stationAt(g: Game, x: number, y: number): Structure | undefined {
  const cell = g.zone.cellOf(x,y);
  for (const b of g.structs) {
    if (b.hp <= 0 || Math.abs(b.x-x)>96 || Math.abs(b.y-y)>96) continue;
    const d = BUILDS[b.kind];
    if (d.walls || WALK_THROUGH.has(d.model)) continue;
    let found = false;
    structureCells(b.kind,b.x,b.y,b.rot,k => { if (cell === k) found = true; });
    if (found) return b;
  }
}

type Path = 'foe' | 'review' | 'hero' | 'bolt' | 'bank';
export function contact(g: Game, path: Path, px: number, py: number, dx: number, dy: number, plan?: Proposal): Contact | undefined {
  const z = g.zone, bank = path === 'bank', bolt = path === 'bolt', foe = path === 'foe' || path === 'review';
  const built = z === g.homeZone && (bank || bolt || foe);
  const stone = built ? parapet(g,px,py,dx,dy,plan,0,foe) : undefined;
  if (bolt) {
    if (stone) return touch(stone,px,py,dx,dy);
    return;
  }
  const spectral = g.relics.walls.length && (path === 'foe' || bank);
  const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / 4));
  for (let i=1;i<=steps;i++) {
    if (stone && stone.t <= i / steps) return touch(stone,px,py,dx,dy);
    const x = px + dx*i/steps, y = py + dy*i/steps;
    const barrier = spectral ? g.relics.across(px,py,x,y) : undefined;
    // 施設を持たない区画では壁マス自体を使う。
    const wall = built && !g.structs.length && z.nav[z.cellOf(x,y)] === WALLED;
    if (plan?.cells?.has(z.cellOf(x,y))) return {x,y,plane:null};
    if (!wall && !barrier && !z.blocksShot(x,y)) continue;
    const ox = x - dx/steps, oy = y - dy/steps;
    if (barrier) return { x:ox, y:oy, plane:barrier.dir+Math.PI/2 };
    const hitX = z.blocksShot(x,oy), hitY = z.blocksShot(ox,y);
    const at: Contact = { x:ox, y:oy, plane:hitX === hitY ? null : hitX ? Math.PI/2 : 0 };
    if (foe && built) {
      at.station = stationAt(g,x,y);
      if (at.station && at.station === plan?.moving) continue;
    }
    return at;
  }
  return;
}

// 前夜に灯へ届いた実際の矢だけを再現する。射手が動き出す位置や灯の中心で代用しない。
// 移す予定の施設の足跡は今の位置から除く。建築を取り消せるよう、通行マスは書き換えない。
export function shieldPoint(g: Game, arrow: ArrowFlight, ghost?: Post & { moving?: Structure; ok: boolean } | null): Position | undefined {
  const {from,to} = arrow;
  const wall = ghost?.ok ? ghost : undefined;
  const plan: Proposal | undefined = wall && {wall, moving:wall.moving};
  if (plan && wall && !BUILDS[wall.kind].walls && !WALK_THROUGH.has(BUILDS[wall.kind].model)) {
    const cells = plan.cells = new Set<number>();
    structureCells(wall.kind,wall.x,wall.y,wall.rot,k => cells.add(k));
  }
  return contact(g,'review',from.x,from.y,to.x-from.x,to.y-from.y,plan);
}

export const BANK_LIMIT = 2, BANK_TIME = 0.4;
export const SPLINTER = { angle: 0.6, speed: 410, life: 0.4 } as const;
export const HEAVY_SPEED = 0.81, GUIDED_SPEED = 0.85;
export const releaseSpeed = (bow: boolean, pose?: string): number => pose === 'longdraw' ? 808 : bow ? 620 : 380;

export interface Guide {
  from: Position;
  to: Position;
  end: 'bounce' | 'stop' | 'tip' | 'split';
}

export function sight(g: Game, kind: Structure['kind']): 'bank' | 'stake' | 'drill' | undefined {
  if (!BUILDS[kind].walls || (g.family() !== 'bow' && g.family() !== 'rite')) return;
  if (g.flag('v.bank')) return 'bank';
  if (g.flag('v.stake')) return 'stake';
  if (g.flag('v.drill')) return 'drill';
}

/** 通常攻撃の初弾。敵がいない状態なので、分岐は最初の反射だけ。照準は壁の中央。
 * 物を置いたり一時的に消したりせず、置く予定の一枚だけを線分との交差に加える。 */
export function bankPath(g: Game, wall: Post, moving?: Structure): Guide[] {
  const h = g.hero, family = g.family();
  const mode = sight(g,wall.kind);
  if (!mode) return [];
  const flight = mode === 'bank' ? 'bank' : 'hero';
  const plan = { wall, moving };
  const path: Guide[] = [];
  let a = Math.atan2(wall.y-h.y,wall.x-h.x);
  const first = handling(family,g.gear.weapon).swings[0];
  const speed = releaseSpeed(family === 'bow', first.pose) * (g.flag('v.hound') ? GUIDED_SPEED : 1) * (g.flag('v.stake') ? HEAVY_SPEED : 1);
  const ox = Math.cos(a)*8, oy = Math.sin(a)*8;
  let from: Position = { x:h.x, y:h.y };
  let x = h.x, y = h.y;
  if (!contact(g,flight,x,y,ox,oy,plan)) { x += ox; y += oy; }
  let banks = mode === 'bank' ? BANK_LIMIT : 0, life = first.reach/speed;
  for (let t=STEP;t<=life+STEP;t+=STEP) {
    const dx = Math.cos(a)*speed*STEP, dy = Math.sin(a)*speed*STEP;
    const hit = contact(g,flight,x,y,dx,dy,plan);
    if (!hit) {
      x += dx; y += dy;
      if (t >= life) { path.push({ from, to:{x,y}, end:'tip' }); break; }
      continue;
    }
    x = hit.x; y = hit.y;
    const to = { x, y };
    // 実弾は射程の最後の一歩でも、接触を判定してから残り時間を延ばす。
    if (!banks) { path.push({from,to,end:'stop'}); break; }
    path.push({from,to,end:'bounce'});
    from = to;
    a = hit.plane === null ? a + Math.PI : rebound(a, hit.plane);
    if (banks === BANK_LIMIT && g.flag('v.fork')) {
      for (const side of [-1,1]) {
        const dir = a + side*SPLINTER.angle;
        const u = Math.cos(dir)*SPLINTER.speed*STEP, v = Math.sin(dir)*SPLINTER.speed*STEP;
        let tip: Position = from;
        for (let age=0;age<SPLINTER.life;age+=STEP) {
          const stop = contact(g,'hero',tip.x,tip.y,u,v);
          if (stop) { tip = stop; break; }
          tip = { x:tip.x+u, y:tip.y+v };
        }
        path.push({from,to:tip,end:'split'});
      }
    }
    banks--;
    life = Math.max(life,t+BANK_TIME);
  }
  return path;
}
