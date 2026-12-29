// 鈍器は一打目を当てた体、三打目を落とした足元、照準の先で打ち分ける。
import type { Game } from './game';
import type { Foe, Hit } from './types';
import type { Swing } from './weapons';
import { circle, strike } from './combat';
import { clamp, hypot } from '../core/math';
import { runOn } from './ground-path';

function distance(g: Game, f: Foe): number {
  return hypot(f.x - g.hero.x, f.y - g.hero.y);
}

// 印を付けてから人数を切り捨てると、鳴らせる敵を見分けられない。先に近い五人に絞る。
function chimes(g: Game, i: number, front: Foe[], base: number, supply: Hit['supply']): void {
  if (i === 1) return;
  const marked = g.foes.filter(f => f.cds.gong > 0 && (f.hp > 0 || i === 2 && front.includes(f)));
  if (i === 0) {
    marked.sort((a, b) => distance(g, a) - distance(g, b) || a.id - b.id);
    for (const f of marked.slice(5)) f.cds.gong = 0;
    const sounded = marked.find(f => !f.hidden && f.cds.gong > 0 && front.includes(f));
    if (sounded) g.fx({ k: 'tune', x: sounded.x, y: sounded.y });
    return;
  }
  // 三打目自体で倒した相手の鈴も鳴る。音の重なる所は一度だけ。
  const seen = new Set<number>();
  // 先に全員の印を外し、敵の処理順で隣の鈴にだけ印の加算が乗るのを防ぐ。
  for (const f of marked) f.cds.gong = 0;
  for (const f of marked) {
    if (f.hidden) continue;
    strike(g, circle(f.x, f.y, 54), { supply, type: 'blunt', dmg: base * 0.6, poise: 38, far: true }, { seen });
    g.fx({ k: 'bell', art: 'resound', x: f.x, y: f.y, r: 54 });
  }
}

/** 尖った嘴は最初に当たった所、すくう柄は振り抜く途中、鉄球は落ちた所を起点にする。 */
export function maceStroke(g: Game, s: Swing, i: number, dir: number, base: number, reach: number, front: Foe[], supply?: Hit['supply']): void {
  if (g.flag('v.gong')) chimes(g, i, front, base, supply);
  if (i !== 2 || !g.flag('v.quake') && !g.flag('v.rubble')) return;
  const { x, y } = g.hero, a = dir + (s.bias ?? 0), u = Math.cos(a), v = Math.sin(a), kit = g.kit;
  const tip = s.shape === 'circle' ? s.w : s.shape === 'arc' ? reach * 0.65 : reach;
  const f = s.shape === 'line' ? front[0] : undefined;
  const d = runOn(g, x, y, a, f ? clamp((f.x-x)*u + (f.y-y)*v, 0, tip) : tip);
  const bx = x + u*d, by = y + v*d;
  if (g.flag('v.quake')) {
    const seen = new Set<number>();
    for (const delay of [0.22, 0.55, 0.9]) g.after(delay, () => {
      strike(g, circle(bx, by, 58), { kit, supply, type: 'blunt', dmg: base * 0.42, ground: true, poise: 55, far: true },
        { seen, alongGround: true });
      g.fx({ k: 'thud', art: 'tremorDust', x: bx, y: by, a, r: 58, type: 'blunt' });
    });
  }
  if (g.flag('v.rubble')) {
    // 角度は振り始めに、距離は打ち下ろす時に決まる。壁ごしに狙い、真ん中だけ少し奥へ飛ばす。
    const aim = clamp((g.lastIntent.ax - x)*u + (g.lastIntent.ay - y)*v, 76, 156);
    const seen = new Set<number>();
    for (const j of [-1, 0, 1]) {
      const r = aim - (j ? 9 : 0), tx = x + u*r - v*42*j, ty = y + v*r + u*42*j;
      if (g.zone.blocksShot(tx, ty)) continue;
      g.lob(bx, by, tx, ty, 'stone', () => {
        strike(g, circle(tx, ty, 27), { kit, supply, type: 'blunt', dmg: base * 0.32, ground: true, poise: 30, far: true }, { seen });
        g.fx({ k: 'thud', art: 'chips', x: tx, y: ty, r: 27, type: 'blunt' });
      });
    }
  }
}
