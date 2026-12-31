// 主の間に立つ物（柱・浮き床・灯台など）を、主の技が読む。物のない所で戦う時（大群を率いて来た時など）は、どれも空になる。
import { soothe } from './ailments';
import { heroFacing } from './handling';
import type { Game } from './game';
import type { Foe, Tell } from './types';
import type { Prop } from '../world/zone';
import { MARSHHOLD, type Marshhold } from '../world/land/marshhold';
import { circle, line, inShape, foeStrike, hurtHero, type Shape } from './combat';
import { dmgOf, pose, face, type Script } from './foes';

export type Hold = Marshhold;
/** 型 v の、まだ折れていない物。 */
export const holds = (g: Game, v: Hold): Prop[] => g.zone.posts.filter((p) => p.kind === 'marshhold' && p.variant === MARSHHOLD[v]);
/** (x, y) から見た、物の陰。陰は物の根元から len だけ伸びる。 */
export const lee = (x: number, y: number, p: Prop, len = 96): Shape => { const a = Math.atan2(p.y - y, p.x - x); return line(p.x, p.y, a, len, p.r + 7); };
/** 立っている物の陰。dur の間、青い印で見せる（0 なら見せない）。reach より遠い物は数えない。 */
export function lees(g: Game, f: Foe, v: Hold, dur: number, reach = 330): Shape[] {
  const ls = holds(g, v).filter((p) => Math.hypot(p.x - f.x, p.y - f.y) < reach).map((p) => lee(f.x, f.y, p));
  if (dur > 0) for (const l of ls) g.tell(f, l, dur, true, true);
  return ls;
}
/** 主人公が、いま立っている物の陰か、印の内にいるか。陰を作った物が途中で折れたら、陰も消える。 */
export const sheltered = (g: Game, f: { x: number; y: number }, v: Hold): boolean => holds(g, v).some((p) => inShape(lee(f.x, f.y, p), g.hero.x, g.hero.y, -2));
/** s に入っている型 v の物だけを折る。折った物を返す。 */
export function fell(g: Game, v: Hold, s: Shape): Prop[] { const l = holds(g, v).filter((p) => inShape(s, p.x, p.y, p.r)); for (const p of l) g.smash(circle(p.x, p.y, 1)); return l; }
/** 主の炎が油の大壺に触れると、割れて油が広がり、一拍おいて燃え上がる。主人公は、わざと壺のそばへ炎を呼ばないようにも、炎の壁を先に使わせるようにも立てる。 */
export function kindle(g: Game, f: Foe, s: Shape): void {
  for (const p of fell(g, 'jar', s)) {
    const c = circle(p.x,p.y,60), pool = g.tell(f,c,0.75,true,false,'ember');
    pool.fuel = 'jar';
    g.foeAfter(f, 0.75, () => {
      if (f.state === 'dead' || f.state === 'sleep' || !g.tells.includes(pool)) return;
      foeStrike(g, f, c, dmgOf(f) * 0.9, 'fire', { push: 160 });
      g.fx({ k: 'blast', x: c.x, y: c.y, r: 60, type: 'fire' });
      g.foePatch('fire', c.x, c.y, 46, 6, dmgOf(f) * 0.25, f.id);
    });
  }
}

/** 桶は一度きり。零れた油は、予兆を消すと後で発火する予約も消える。 */
export function douse(g: Game, s: Shape): boolean {
  const vats = fell(g,'vat',s);
  for (const p of vats) {
    const splash = circle(p.x,p.y,112);
    g.fx({ k:'soak', x:p.x, y:p.y, r:112 });
    g.patches = g.patches.filter(q => q.kind !== 'fire' || !inShape(splash,q.x,q.y,0));
    g.tells = g.tells.filter(t => t.fuel !== 'jar' || !inShape(splash,t.x,t.y,0));
    if (inShape(splash,g.hero.x,g.hero.y,0)) soothe(g.hero, 'burn');
  }
  return !!vats.length;
}

// 逃げる者の跡へ蝋を垂らす。戻れば火に追い付かれ、油の脇を選べば退路を焼く。
// 静止中は同じ所に重ねない。回避で壁を回り込んだ足跡を壁の向こうまで繋げない。
export function* layWick(g: Game, f: Foe): Script {
  const trail: Tell[] = [], h = g.hero;
  const n = f.phase ? 9 : 7, pace = 0.23, light = (n-1)*pace + 0.62, spread = 0.15;
  let x = h.x, y = h.y;
  face(g,f);
  pose(f,'pour',light+0.8,light);
  g.fx({k:'tallow',x,y});
  for (let i=0;i<n;i++) {
    const dx=h.x-x, dy=h.y-y, d=Math.hypot(dx,dy);
    if (!i || d>=15) {
      const s = !i || d>72 || !g.zone.sees(x,y,h.x,h.y)
        ? circle(h.x,h.y,21)
        : line(x,y,Math.atan2(dy,dx),d,16);
      const t = g.tell(f,s,light-i*pace+trail.length*spread,false,false,'ember');
      t.fuel='wax';
      trail.push(t);
      x=h.x; y=h.y;
    }
    if (i+1<n) yield pace;
  }
  yield 0.62;
  let hit=false;
  for (let i=0;i<trail.length;i++) {
    const s=trail[i];
    if (douse(g,s)) {
      g.tells=g.tells.filter(t=>!trail.includes(t));
      break;
    }
    kindle(g,f,s);
    const crossed = inShape(s,h.x,h.y,h.r-1);
    if (!hit) hit = foeStrike(g,f,s,dmgOf(f)*0.88,'fire',{burn:0.21,push:90}) || crossed;
    const steps = s.shape==='line' ? Math.ceil(s.r/22) : 1;
    for (let j=0;j<steps;j++) {
      const d=s.shape==='line'?s.r*(j+0.5)/steps:0;
      g.foePatch('fire',s.x+Math.cos(s.dir)*d,s.y+Math.sin(s.dir)*d,s.shape==='line'?19:22,2.75,dmgOf(f)*0.28, f.id);
    }
    if (!i) g.fx({k:'catchfire',x:s.x,y:s.y});
    if (i+1<trail.length) yield spread;
  }
  yield 0.94;
}

// 主と主人公の間にある灯台の足は光を遮らない。石の衝立の陰なら正面を向いて戦い続けられる。
export function seesFlame(g: Game, t: Tell): boolean {
  const h=g.hero, dx=h.x-t.x, dy=h.y-t.y, d=Math.hypot(dx,dy);
  if (d>t.r || d<8 || Math.cos(Math.atan2(-dy,-dx)-heroFacing(h))<0.14) return false;
  for (const p of g.zone.posts) {
    if (p.kind!=='marshhold' || p.variant!==MARSHHOLD.screen) continue;
    const x=p.x-t.x, y=p.y-t.y, along=(x*dx+y*dy)/d;
    if (along>0 && along<d && Math.abs(x*dy-y*dx)<d*p.r) return false;
  }
  return true;
}

export function* uncover(g: Game, f: Foe): Script {
  if (f.cds.unveiled === undefined) {
    f.cds.unveiled=0;
    g.note('灯を直視するな。背を向けるか、石の衝立の陰へ。','warn');
  }
  const h=g.hero;
  const stands=f.phase && !f.horde ? holds(g,'stand').filter(p=>Math.hypot(p.x-h.x,p.y-h.y)<286) : [];
  // 次の灯は主人公を挟んで反対側にある物を優先。初めから一枚の衝立に頼り続けると背後から照らされる。
  const angle=(p:Prop)=>Math.cos(Math.atan2(p.y-h.y,p.x-h.x)-f.heading);
  face(g,f);
  const second=stands.sort((a,b)=>angle(b)-angle(a))[0];
  for (const p of second ? [f,second] : [f]) {
    if (p!==f && !g.zone.posts.includes(second)) break;
    const wind=p===f?1.48:1.13;
    face(g,f);
    pose(f,p===f?'unveil':'heave',wind+0.52,wind);
    const t=g.tell(f,circle(p.x,p.y,514),wind,false,false,'holy');
    t.glare=p===f?'crown':'stand';
    g.fx({ k:'blindfold', x:t.x, y:t.y });
    yield wind;
    if (p!==f && !g.zone.posts.includes(second)) break;
    if (p===f) { t.x=f.x; t.y=f.y; }
    const lit=seesFlame(g,t);
    if (lit) hurtHero(g,dmgOf(f)*f.dmgK*1.23,'holy',t.x,t.y,{foe:f,push:173});
    g.fx({ k:'gleam', x:t.x, y:t.y, r:40, text:t.glare });
    if (lit) g.fx({ k:'waxfall', x:h.x, y:h.y, r:24, text:f.kind });
    yield 0.29;
  }
  yield 0.84;
}
