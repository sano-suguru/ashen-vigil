// 各細工の固有の結果を確かめる。見出しや台帳を数えて終わりにしない。
import { arena, foe, learn, run, wear } from './game';
import { circle, foeStrike, hitFoe, hurtHero, kill } from '../../src/game/combat';
import { armShot, fireWeapon, tickWires } from '../../src/game/ballistics';
import { beginCast, bloodCost, wornTick } from '../../src/game/accessories';
import { VIRTUES } from '../../src/game/properties';
import { SKILLS } from '../../src/game/skills';
import { SLOTS, BY_KIND } from '../../src/game/gear';
import type { Foe, Hit, Shot } from '../../src/game/types';
import type { Game } from '../../src/game/game';
import { SOLID } from '../../src/world/zone';

function gear(id: string): Game {
  const g = arena(), v = VIRTUES[id];
  g.level = 20;
  const kind = v.kinds[0], slot = SLOTS.find(s => s.kind === kind)!.slot;
  wear(g, v.weapon?.[0] ?? BY_KIND[kind][0], slot, { virtues: [id] });
  g.hero.hp = g.stats.hp; g.hero.spirit = g.stats.spirit; g.hero.dodges = 1;
  return g;
}
const target = (g: Game, x: number, y = 0) => foe(g, 'zombie', x, y, { still: true, hp: 9999 });
const hit = (step = 0): Hit => ({ type: 'cut', dmg: 10, push: 40, basic: true, step });
const blow = (g: Game, f: Foe, h: Hit = hit()) => hitFoe(g, f, h, g.hero.x, g.hero.y);
const magic: Hit = { type: 'holy', skill: 'smite', dmg: 12 };
const attack = (g: Game, step = 0, ticks = 19) => {
  g.hero.combo = step; g.hero.comboT = 1; run(g, ticks, i => ({ attack: i === 0 }));
};
const arrow = (g: Game, team: Shot['team'] = 'hero') => {
  const x = g.hero.x + (team === 'foe' ? 31 : 8), y = g.hero.y;
  const s = g.shoot({ team, x, y, z: 12, vx: team === 'foe' ? -350 : 480, vy: 0, r: 5, hit: hit(), life: 1, chain: 0, home: 0, pierce: 0, ret: false, look: 'arrow' });
  return team === 'hero' ? armShot(g, s, true) : s;
};
function wall(g: Game, dx: number): void {
  for (let i = -12; i < 12; i++) g.zone.nav[g.zone.cellOf(g.hero.x + dx, g.hero.y + i * 8)] = SOLID;
}
const light = (g: Game) => {
  const f = target(g, 150);
  g.summon('shade', f.x, f.y, 5, { type: 'taint', dmg: 10 }, 10);
  return f;
};

export const PROOFS: Record<string, () => boolean> = {
  fan() { const g = gear('fan'); attack(g); return g.shots.length === 3 && g.shots[0].vy < 0 && g.shots[2].vy > 0; },
  drill() {
    const g = gear('drill'), group = [44, 87, 128, 164].map(x => target(g, x));
    arrow(g); run(g, 24);
    return group.slice(0, 3).every(f => f.hp < f.max) && group[3].hp === group[3].max;
  },
  bank() { const g = gear('bank'); wall(g, 64); const s = arrow(g); run(g, 10); return s.vx < 0 && s.banks === 1 && !!s.hit.bypass; },
  fork() { const g = gear('fork'); target(g, 37); arrow(g); run(g, 5); return g.shots.length === 2 && g.shots.every(s => s.hit.far && !s.split && s.hit.dmg === 5); },
  hound() { const g = gear('hound'); target(g, 80, 63); const s = arrow(g); run(g, 4); return s.vy > 100 && s.home === 6; },
  relay() { const g = gear('relay'), a = target(g, 50), b = target(g, 52, 52), c = target(g, 96, 56); arrow(g); run(g, 24); return [a, b, c].every(f => f.hp < f.max); },
  return() { const g = gear('return'); const s = arrow(g); wall(g, 56); run(g, 9); return s.back && s.vx < 0 && s.pierce > 2; },
  stake() { const g = gear('stake'); wall(g, 72); const f = target(g, 42); arrow(g); run(g, 22); return f.root > 0 && f.x < g.hero.x + 72; },
  salvo() { const g = gear('salvo'); attack(g, 0, 9); const first = g.shots.length; run(g, 9, { my: 1 }); return first === 1 && g.shots.length === 2 && g.shots[1].y === g.shots[0].y; },
  tripwire() {
    const g = gear('tripwire');
    fireWeapon(g, 1, 0, hit(1), 90, 1, 0); run(g, 14);
    fireWeapon(g, 2, 1.5, hit(2), 90, 1, 0); run(g, 14);
    if (!g.wires.length) return false;
    const f = target(g, 51, 51); run(g, 1); tickWires(g, 0.1);
    return !g.wires.length && f.root > 0 && f.bleed > 0;
  },
  plunge() { const g = gear('plunge'); wall(g, 56); const f = target(g, 100); attack(g, 2, 32); return f.hp < f.max; },
  satellites() { const g = gear('satellites'); attack(g, 2, 22); return g.orbs.some(o => o.satellite && o.n === 2) && !g.lit(); },
  conduit() { const g = gear('conduit'), a = target(g, 90, -60), b = target(g, 90, 60), middle = target(g, 90); run(g, 1); blow(g, a); blow(g, b); run(g, 5); return middle.hp < middle.max; },
  beacon() { const g = gear('beacon'); attack(g, 2, 26); return g.allies.some(a => a.kind === 'decoy' && a.x > g.hero.x + 50); },
  ferry() {
    const g = gear('ferry'); kill(g, target(g, 70), hit(), 0); run(g, 23); arrow(g); run(g, 13);
    return g.allies.some(a => a.kind === 'thrall') && !g.bodies.length;
  },
  reflect() { const g = gear('reflect'), s = arrow(g, 'foe'); run(g, 6); return s.team === 'hero' && s.vx > 0 && g.hero.hp === g.stats.hp; },
  retort() {
    const g = gear('retort'), f = target(g, 25);
    run(g, 1);
    hurtHero(g, 20, 'cut', f.x, f.y, { foe: f }); const ready = g.buffed('retort');
    attack(g); return ready && !g.buffed('retort') && g.takeFx().filter(e => e.k === 'hit').length >= 2;
  },
  scissor() { const g = gear('scissor'), f = target(g, -32); attack(g, 1); return f.hp < f.max && f.vx < 0; },
  disarm() { const g = gear('disarm'), f = foe(g, 'zombie', 32); f.state = 'act'; f.poseHit = 0.56; blow(g, f); return String(f.state) === 'stagger' && f.cds.disarm > 0; },
  pursuit() {
    const g = gear('pursuit'); kill(g, target(g, 30), hit(), 0); target(g, 90); const x = g.hero.x;
    attack(g, 0, 6); return g.hero.x > x + 22 && !g.buffed('pursuit');
  },
  hook() { const g = gear('hook'), f = target(g, 72, 24); attack(g, 1, 21); return f.x < g.hero.x + 55 && f.y < g.hero.y + 18; },
  hew() { const g = gear('hew'), f = target(g, -36); target(g, 26, 19); target(g, 26, -19); attack(g, 0, 31); return f.hp < f.max; },
  trail() { const g = gear('trail'); attack(g, 0, 40); g.hero.y += 82; attack(g, 1); return g.patches.filter(p => p.kind === 'fire').length >= 3; },
  cleave() { const g = gear('cleave'), f = target(g, 35); blow(g, f, hit(2)); return f.state === 'dead'; },
  toss() { const g = gear('toss'), f = target(g, 40), other = target(g, 84); blow(g, f, hit(2)); run(g, 23); return other.hp < other.max; },
  spit() { const g = gear('spit'), f = target(g, 162); attack(g, 2); return f.hp < f.max && f.vx > 0; },
  brace() { const g = gear('brace'); attack(g); const f = target(g, 66); run(g, 5); return f.root > 0 && f.hp < f.max; },
  butt() { const g = gear('butt'), f = target(g, 15), x = g.hero.x; attack(g, 1); return g.hero.x < x && f.x > x + 20; },
  harpoon() { const g = gear('harpoon'), far = target(g, 62), near = target(g, 26); blow(g, far); blow(g, near); return far.vx < 0 && near.bleed > 0; },
  javelin() { const g = gear('javelin'); attack(g, 2, 45); return g.stuck.length === 1 && g.stuck[0].x > g.hero.x + 180; },
  quarry() { const g = gear('quarry'), f = foe(g, 'deadknight', 30); f.guard = 0.95; f.heading = Math.PI; return blow(g, f) > 7 && f.cds.shatter > 2.9; },
  quake() { const g = gear('quake'); attack(g, 2, 20); const f = target(g, 60); run(g, 47); return f.hp < f.max && g.takeFx().filter(e => e.k === 'thud').length >= 3; },
  gong() { const g = gear('gong'), a = target(g, 155), b = target(g, 162, 36); blow(g, a); attack(g, 2); return a.cds.gong === 0 && b.hp < b.max; },
  rubble() { const g = gear('rubble'), f = target(g, 93); wall(g, 48); attack(g, 2, 40); return f.hp < f.max; },
  batter() { const g = gear('batter'), f = target(g, 34, 10); run(g, 9, { attack: true, mx: 1 }); return Math.abs(f.vy) > Math.abs(f.vx); },
  giant() { const g = gear('giant'), f = foe(g, 'zombie', 38, 0, { rank: 3 }); f.heading = 0; blow(g, f); return f.slow > 0 && f.state === 'stagger'; },
  wallop() { const g = gear('wallop'); wall(g, 56); const f = target(g, 35); blow(g, f); run(g, 16); return f.cds.impactLock > 0 && f.hp < f.max - 16; },
  setpiece() { const g = gear('setpiece'); learn(g, 'smite'); run(g, 16, { skills: 1 }); const armed = !!g.traps.length; const f = target(g, 100); run(g, 28); return armed && f.hp < f.max; },
  load() { const g = gear('load'); arrow(g, 'foe').x += 48; attack(g, 0, 6); return !g.shots.length && g.takeFx().some(e => e.k === 'clang'); },
  switch() { const g = gear('switch'), f = target(g, 24); f.heading = Math.PI; blow(g, f); g.hero.x += 52; g.hero.spirit = 0; blow(g, f); return g.hero.spirit > 15 && f.bleed > 0; },
  snatch() { const g = gear('snatch'), f = target(g, 145); blow(g, f, magic); return f.vx < -100; },
  double() { const g = gear('double'); run(g, 12, { dodge: true }); return g.allies.some(a => a.kind === 'decoy' && a.x < g.hero.x - 25); },
  razor() { const g = gear('razor'), f = target(g, 40); run(g, 16, { dodge: true }); return f.slow > 0 && f.bleed > 0; },
  slip() { const g = gear('slip'), f = target(g, 36); g.hero.statuses.root = 2; run(g, 4, { dodge: true }); return g.hero.act?.kind === 'dodge' && f.root > 0 && g.hero.statuses.root <= 0; },
  rewind() { const g = gear('rewind'), x = g.hero.x; run(g, 78, i => ({ dodge: i === 0 || i === 56 })); return Math.abs(g.hero.x - x) < 5 && !g.buffed('rewind'); },
  lining() { const g = gear('lining'); hurtHero(g, 18, 'cut', 20, 40); const oil = g.patches.some(p => p.kind === 'oil'); attack(g); return oil && g.patches.some(p => p.kind === 'fire'); },
  anchored() { const g = gear('anchored'); hurtHero(g, 14, 'cut', 25, 55, { push: 240 }); const held = !g.hero.vx; run(g, 3, { mx: 1 }); return held && g.hero.vx > 80; },
  stitch() { const g = gear('stitch'), f = target(g, 26); hurtHero(g, 35, 'cut', f.x, f.y, { foe: f }); const hp = g.hero.hp; blow(g, f); return g.hero.hp > hp; },
  molt() { const g = gear('molt'); g.hero.statuses.rot = 3; run(g, 1, { dodge: true }); return g.hero.statuses.rot === 0 && g.patches.some(p => p.kind === 'rot' && p.hit.rot); },
  watcher() { const g = gear('watcher'), f = target(g, 92); f.hidden = true; run(g, 2); return !f.hidden && f.root > 0 && f.mark > 0; },
  cross() {
    const g = gear('cross'); target(g, 30); target(g, -35); target(g, 0, 26); learn(g, 'bash'); run(g, 1);
    return beginCast(g, SKILLS.bash, g.params[0]!).ring === 3;
  },
  drummer() { const g = gear('drummer'), f = light(g), a = g.allies[0]; a.x -= 185; attack(g, 2, 31); return Math.abs(a.x - f.x) < 32 && f.hp < f.max; },
  gravewax() { const g = gear('gravewax'); kill(g, target(g, 16), hit(), 0); run(g, 18); run(g, 2, { skills: 1 }); return g.hero.ward > 0 && !g.bodies.length; },
  contagion() { const g = gear('contagion'), f = target(g, 28), b = target(g, 78); run(g, 1); blow(g, f, { ...hit(), bleed: 4 }); return b.bleed > 0 && b.bleed < f.bleed; },
  bite() { const g = gear('bite'), f = target(g, 30); g.hero.hp = 40; blow(g, f, magic); blow(g, f); return g.hero.hp > 45 && !f.cds.bite; },
  echo() { const g = gear('echo'); learn(g, 'bash'); learn(g, 'smite', 1); beginCast(g, SKILLS.bash, g.params[0]!); return beginCast(g, SKILLS.smite, g.params[1]!).echo > 0; },
  radius() { const g = gear('radius'); learn(g, 'nova'); const a = beginCast(g, SKILLS.nova, g.params[0]!), b = beginCast(g, SKILLS.nova, g.params[0]!); return a.area > b.area * 1.4; },
  exchange() { const g = gear('exchange'); light(g); const a = g.allies[0]; a.hp = 1; g.hero.hp = 45; run(g, 27, { flask: true }); return a.hp > 1 && g.hero.hp > 45; },
  mourner() { const g = gear('mourner'), f = light(g); run(g, 1); foeStrike(g, f, circle(f.x, f.y, 30), 30, 'cut'); run(g, 2); return f.root > 0 && !g.allies.length; },
  brand() { const g = gear('brand'); learn(g, 'smite'); const f = target(g, 100); run(g, 29, i => ({ skills: i ? 0 : 1 })); if (!g.buffed('kindled')) return false; blow(g, f); return g.patches.some(p => p.kind === 'fire'); },
  martyr() {
    const g = gear('martyr');
    learn(g, 'smite');
    if (!bloodCost(g, SKILLS.smite, g.params[0]!)) return false;
    const f = target(g, 100); g.hero.spirit = 0;
    run(g, 26, { skills: 1 });
    const hp = f.hp, first = g.takeFx();
    if (hp >= f.max || g.hero.hp >= g.stats.hp || !first.some(q => q.k === 'clot') || first.some(q => q.k === 'ray')) return false;
    // 主人公が横へ動く猶予を置いて、同じ敵を戻りの刃が切る。
    run(g, 18);
    return f.hp < hp && g.takeFx().filter(q => q.k === 'ray' && q.text === 'martyr').length === 1;
  },
  bellrope() { const g = gear('bellrope'); learn(g, 'nova'); beginCast(g, SKILLS.nova, g.params[0]!); g.hero.cds.nova = 4; g.hero.x += 62; wornTick(g, 0.1); g.hero.x -= 62; wornTick(g, 0.1); return g.hero.cds.nova === 2; },
};
