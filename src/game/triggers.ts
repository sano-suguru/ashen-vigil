// 能力・固有装備・宿した穢れの、当てた時・倒した時・打たれた時の効き。
import { rekindle } from './kindling';
import type { Game } from './game';
import type { Foe, Hit, Wound } from './types';
import { circle, strike, hitFoe } from './combat';
import { relicKill, relicWound } from './relics';
import { virtueOnHit, virtueOnHurt, virtueOnKill } from './virtues';
import { hypot } from '../core/math';

export function onHeroHit(g: Game, f: Foe, h: Hit, dmg: number, crit: boolean): void {
  if (g.horde) {
    rekindle(g, f, h);
    if ((h.basic || h.skill) && Math.abs(h.push ?? 0) > 60) f.cds.driven = 0.5;
    if (!h.quiet && (h.type === 'fire' || h.burn)) f.cds.flare = 1.2;
  }
  g.tally.dealt += dmg; g.probe?.(f, h, dmg);
  if (!h.far) { g.focus = f.id; g.focusT = 5; }
  if (h.basic) g.gainSpirit(4 + g.stats.spiritHit);
  virtueOnHit(g, f, h); relicWound(g, f, h);
  if (h.type === 'holy' && g.flag('holymark')) f.mark = Math.max(f.mark, 2.5);
  if (f.traits.includes('calling') && f.hp > 0 && f.hp < f.max * 0.5 && !f.cds.called) { f.cds.called = 999; g.fx({ k: 'horn', x: f.x, y: f.y }); for (let i = 0; i < 3; i++) g.rise('zombie', f.x + g.rng.range(-60, 60), f.y + g.rng.range(-60, 60), f.level, f); }
  if (g.flag('execute') && f.rank === 0 && f.hp > 0 && f.hp < f.max * 0.2 && !h.far) { f.hp = 0; g.fx({ k: 'execute', x: f.x, y: f.y }); }
  if (f.state === 'stagger' && !f.cds.waved) {
    f.cds.waved = 1.5;
    if (g.flag('staggerwave')) { const { x, y } = f; g.after(0.08, () => { strike(g, circle(x, y, 60), { dmg: g.stats.wpn * 1.2, type: 'blunt', far: true, push: 140, poise: 24 }); g.fx({ k: 'ring', x, y, r: 60, type: 'blunt' }); }); }
    if (g.flag('staggercd')) for (const k in g.hero.cds) g.hero.cds[k] = Math.max(0, g.hero.cds[k] - 1);
  }
  void crit;
}

export function onHeroKill(g: Game, f: Foe, h: Hit): void {
  virtueOnKill(g, f, h); relicKill(g, f, h);
  if (g.flag('killrush')) g.buff('rush', 4);
  const near = (r: number) => g.foesNear(f.x, f.y, r).filter((q) => q !== f && q.state !== 'dead');
  if (g.flag('firespread') && f.burnT > 0) for (const q of near(80)) { q.burn = Math.max(q.burn, f.burn * 0.8); q.burnT = 4; }
  if (g.flag('rotspread') && f.rotT > 0) for (const q of near(80)) { q.rot = Math.max(q.rot, f.rot * 0.7); q.rotT = 6; }
  if (g.flag('holyorb') && h.type === 'holy' && g.rng.chance(0.4)) g.dropOrb(f.x, f.y);
}

/** 主人公が受ける傷を、能力などで書き換える。0 を返せば受けなかった。 */
export function onHeroHurt(g: Game, d: number, _type: Wound, o: { foe?: Foe | null; dot?: boolean }): number {
  const h = g.hero, st = g.stats;
  if (!o.dot && g.parry && g.parry.t > 0) {
    const p = g.parry;
    g.gainSpirit(22); p.f(); p.t = Math.min(p.t, 0.12); h.ghost = Math.max(h.ghost, 0.25);
    g.fx({ k: 'parry', x: h.x, y: h.y });
    if (o.foe) { o.foe.poise -= 45; }
    return 0;
  }
  if (!o.dot && d > 0) d = g.relics.iron.absorb(g, d);
  if (g.flag('lowguard') && h.hp < st.hp * 0.3) d *= 0.7;
  if (g.buffed('warcry')) d *= 0.8;
  if (!o.dot && o.foe && o.foe.state !== 'dead') {
    const f = o.foe;
    if (st.thorns > 0 && hypot(f.x - h.x, f.y - h.y) < 120) hitFoe(g, f, { dmg: st.thorns, type: 'pierce', far: true }, h.x, h.y);
    if (g.flag('thornward') && h.ward > 0) hitFoe(g, f, { dmg: d * 3, type: 'holy', far: true }, h.x, h.y);
    if (f.traits.includes('drinking')) f.hp = Math.min(f.max, f.hp + f.max * Math.min(0.2, (d / st.hp) * 0.8));
    if (f.traits.includes('rotting')) { h.statuses.rot = 4; h.statuses.rotDps = Math.max(h.statuses.rotDps, d * 0.12); }
  }
  if (g.flag('spite') && !o.dot) g.buff('spite', 3);
  if (!o.dot && o.foe) virtueOnHurt(g, d, o.foe.x, o.foe.y);
  if (d >= h.hp + h.ward && g.flag('laststand') && !g.lastStandUsed) {
    g.lastStandUsed = true; h.hp = Math.max(h.hp, st.hp * 0.25); h.ghost = 1.5;
    for (const f of g.foesNear(h.x, h.y, 260)) { f.stop = Math.max(f.stop, 90); }
    g.fx({ k: 'laststand', x: h.x, y: h.y });
    return 0;
  }
  return d;
}
