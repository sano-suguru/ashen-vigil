import { WARCRY_HURT, spiritPerHit, PARRY_SPIRIT } from './skill-measures';
// 能力・固有装備・宿した穢れの、当てた時・倒した時・打たれた時の効き。
import { afflict } from './ailments';
import { hastenSkills } from './skills';
import { callForHelp } from './champions';
import { lastStandReady } from './keepsakes';
import { rekindle } from './kindling';
import type { Game } from './game';
import type { Foe, Hit, Wound } from './types';
import { circle, strike, hitFoe, pressPoise } from './combat';
import { relicKill, relicWound } from './relics';
import { virtueOnHit, virtueOnKill } from './virtues';
import { rankAndFile } from './weapon-tech';
import { hypot } from '../core/math';

export function onHeroHit(g: Game, f: Foe, h: Hit, dmg: number, broke: boolean, incoming: number): void {
  const kit = h.kit ?? g.kit;
  if (g.horde) {
    rekindle(g, f, h);
    if (!h.quiet && (h.basic || h.skill || h.supply) && Math.abs(h.push ?? 0) > 60) f.driven = 0.5;
    if (!h.quiet && (h.type === 'fire' || h.burn)) f.cds.flare = 1.2;
  }
  g.tally.dealt += dmg; g.probe?.(f, h, dmg);
  if (!h.far) { g.focus = f.id; g.focusT = 5; }
  if (h.basic) g.gainSpirit(spiritPerHit(kit.stats));
  virtueOnHit(g, f, h, incoming); relicWound(g, f, h);
  if (h.type === 'holy' && kit.statFlags['holymark']) f.mark = Math.max(f.mark, 2.5);
  if (f.traits.includes('calling')) callForHelp(g, f);
  if (kit.statFlags['execute'] && rankAndFile(f) && f.hp > 0 && f.hp < f.max * 0.2 && !h.far) { f.hp = 0; g.fx({ k: 'execute', x: f.x, y: f.y }); }
  // すでに崩れた敵に追い打ちしても、波の届いた敵が倒れても、二重には起こさない。
  if (broke && !h.far) {
    if (kit.statFlags['staggerwave']) shock(g, f, kit);
    if (kit.statFlags['staggercd']) hastenSkills(g, 1);
  }
}

function shock(g: Game, f: Foe, kit = g.kit): void {
  const queue = g.shocks;
  queue.push({ x: f.x, y: f.y });
  if (queue.length !== 1) return;
  // 同時に崩した人数で届く範囲は広がる。重なった所で同じ相手を二度打たない。
  const dmg = kit.stats.wpn * 1.2;
  g.after(0.08, () => {
    g.shocks = [];
    const seen = new Set<number>(), waves: typeof queue = [];
    const hit: Hit = { kit, dmg, type: 'blunt', far: true, push: 140, poise: 24 };
    for (const { x, y } of queue) {
      strike(g, circle(x, y, 60), hit, { seen });
      if (waves.some(p => hypot(p.x - x, p.y - y) < 44 && g.zone.sees(x, y, p.x, p.y))) continue;
      waves.push({ x, y });
      g.fx({ k: 'ring', x, y, r: 60, type: 'blunt' });
    }
  });
}

export function onHeroKill(g: Game, f: Foe, h: Hit): void {
  const kit = h.kit ?? g.kit;
  virtueOnKill(g, f, h); relicKill(g, f, h);
  if (kit.statFlags['killrush']) g.buff('rush', 4);
  const fire = kit.statFlags.firespread && f.burnT > 0 ? f.burn * 0.8 : 0;
  const rot = kit.statFlags.rotspread && f.rotT > 0 ? f.rot * 0.7 : 0;
  // 燃え移るたびに弱まる。倒した敵の数だけ強い火の寿命を延ばさない。
  if (fire || rot) for (const q of g.foesNear(f.x, f.y, 80)) {
    if (q === f || q.hp <= 0 || q.hidden || q.immune > 0 || q.state === 'sleep' || q.state === 'rise' || q.state === 'dead') continue;
    if (!g.zone.sees(f.x, f.y, q.x, q.y)) continue;
    if (fire && (q.burnT <= 0 || fire > q.burn)) { q.burn = fire; q.burnT = 4; q.burnKit = kit; }
    if (rot && (q.rotT <= 0 || rot > q.rot)) { q.rot = rot; q.rotT = 6; q.rotKit = kit; }
  }
  if (kit.statFlags['holyorb'] && h.type === 'holy' && g.rng.chance(0.4)) g.dropOrb(f.x, f.y);
}

/** 主人公が受ける傷を、能力などで書き換える。0 を返せば受けなかった。 */
export function onHeroHurt(g: Game, d: number, _type: Wound, o: { foe?: Foe | null; dot?: boolean }): number {
  const h = g.hero, st = g.stats;
  if (!o.dot && g.parry && g.parry.t > 0) {
    const p = g.parry;
    g.gainSpirit(PARRY_SPIRIT); p.f(); p.t = Math.min(p.t, 0.12); h.ghost = Math.max(h.ghost, 0.25);
    g.fx({ k: 'parry', x: h.x, y: h.y });
    if (o.foe && !o.foe.hidden && o.foe.state !== 'stagger') pressPoise(g, o.foe, 45);
    return 0;
  }
  if (!o.dot && d > 0) d = g.relics.iron.absorb(g, d);
  if (g.flag('lowguard') && h.hp < st.hp * 0.3) d *= 0.7;
  if (g.buffed('warcry')) d *= WARCRY_HURT;
  if (!o.dot && o.foe && o.foe.state !== 'dead') {
    const f = o.foe;
    if (st.thorns > 0 && hypot(f.x - h.x, f.y - h.y) < 120) hitFoe(g, f, { dmg: st.thorns, type: 'pierce', far: true }, h.x, h.y);
    if (f.traits.includes('rotting')) afflict(h, 'rot', d * 0.12, 4);
  }
  if (g.flag('spite') && !o.dot) g.buff('spite', 3);
  if (d >= h.hp + h.ward && g.flag('laststand') && lastStandReady(g)) {
    g.relics.keeps.freeze(g);
    return 0;
  }
  return d;
}
