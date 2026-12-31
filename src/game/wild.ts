// 旅先で出会うもの。固有の隙は敵を崩しても消えないよう、攻撃の待ち時間とは分けて持つ。
import { snuffLamp } from './siege';
import { beforeCover, runOn } from './ground-path';
import type { Game } from './game';
import type { Foe, Tell } from './types';
import { arc, circle, foeStrike, handReach, hurtHero, line, ring } from './combat';
import { blow, face, pose, type FoeDef } from './foes';
import { hypot } from '../core/math';
import type { Shape } from './combat';

/** 三つの音は別々の列を通る。予兆を出した後で盾打ちの石壁が間に合う。
 * 先の一音で柵が壊れても、まだ鳴っていない音を予告より遠くへは飛ばさない。 */
function stopPipe(g: Game, s: Shape): void {
  s.r = runOn(g, s.x, s.y, s.dir, s.r);
  if (!g.relics.walls.length) return;
  const c = Math.cos(s.dir), v = Math.sin(s.dir);
  for (let m = 0; m < s.r; m += 4) {
    const n = Math.min(s.r, m + 4);
    const wall = g.relics.across(s.x + m * c, s.y + m * v, s.x + n * c, s.y + n * v);
    if (wall?.kind === 'stone') { s.r = m; break; }
  }
}

// 届く所まで縄を張る。構えの後に出た石壁は効く。逆に壊れても、見せた長さを越えて伸ばさない。
function taut(g: Game, f: Foe, lane: Tell): void {
  lane.x = f.x; lane.y = f.y;
  lane.reaches = handReach(g, f);
  lane.r = beforeCover(lane.reaches, f.x, f.y, lane.dir, lane.r);
}

function retreat(g: Game, f: Foe, d: number, speed: number): void {
  if (g.zone.fits(f.x + Math.cos(d) * 14, f.y + Math.sin(d) * 14, Math.min(f.r, 7))) {
    f.vx += Math.cos(d) * speed;
    f.vy += Math.sin(d) * speed;
  }
}

function lift(g: Game, f: Foe, dt: number) {
  if (f.state === 'rise') return;
  if (f.state === 'stagger') {
    // 翼を折られたら足元の罠や地割れにも当たる。迷い火は重さがない。
    if (f.kind === 'kite' && f.z > 0) {
      f.z = Math.max(0, f.z - (28 + f.poseT * 590) * dt);
      if (!f.z) g.fx({ k: 'dirt', x: f.x, y: f.y, a: f.heading, text: f.kind });
    }
    return;
  }
  // 起き抜けの一投でも、爪を開くまでには上がり切る。落下中と次の礫を拾う間は浮かさない。
  if (f.state !== 'act' || f.kind === 'kite' && f.pose === 'heave' && f.poseT < 0.92) {
    f.z = Math.min(24, f.z + (f.kind === 'kite' ? 75 : 60) * dt);
  }
}

export const PENITENT_REACH = 88;

export function wildFoes(): Record<string, FoeDef> {
  return {
    rat: { name: '墓鼠', hp: 13, dmg: 6, speed: 133, r: 4, poise: 9, weak: { cut: 0.32 }, near: 10, ai: 'pack', sound: 'flesh', xp: 0.3,
      moves: [
        { id: 'gnaw', min: 0, max: 15, cd: 1.44, *run(g, f) {
          const d = face(g, f), greedy = f.cds.fed > 0;
          pose(f, 'attack', 0.54, 0.32);
          yield 0.32;
          const got = foeStrike(g, f, arc(f.x, f.y, d, 18, 2), greedy ? 10 : 6, 'cut', { reaches: handReach(g, f), rot: greedy ? 1.1 : undefined });
          if (got) f.cds.fed = 0;
          g.fx({ k: 'gnaw', x: f.x, y: f.y, a: d });
          retreat(g, f, d + (f.id % 2 ? 2.3 : -2.3), 340);
          yield 0.34;
        } },
        { id: 'scavenge', min: 30, max: 225, cd: 14,
          when: (g, f) => !(f.cds.fed > 0) && g.bodies.some((b) => !b.used && b.kind !== 'rat' && b.t > 0.4 && hypot(f.x - b.x, f.y - b.y) < 34),
          *run(g, f) {
            const b = g.corpses(f.x, f.y, 34).find((q) => q.kind !== 'rat'); if (!b) return;
            f.heading = Math.atan2(b.y - f.y, b.x - f.x);
            pose(f, 'crouch', 0.81, 0.6);
            yield 0.6;
            if (!b.used && g.bodies.includes(b)) {
              // 同じ骸を二度食べない。離れた敵の骸にも使い道があるため、群れ全体で一つまで。
              g.takeCorpse(b);
              for (const q of g.foesNear(f.x, f.y, 91)) if (q.kind === 'rat' && q.state !== 'dead' && q.pack === f.pack) { q.cds.fed = 8; q.hp = q.max; }
              g.fx({ k: 'gnaw', x: b.x, y: b.y });
            }
            yield 0.21;
          } },
      ] },
    gleaner: { name: '落穂拾い', hp: 40, dmg: 12, speed: 69, r: 7, poise: 20, near: 21, ai: 'melee', sound: 'flesh', weak: { fire: 0.24 },
      moves: [
        { id: 'sheaf', min: 0, max: 66, cd: 2.1, *run(g, f) {
          // 退きながら引いた鎌で、さっきまでの足元を薙ぐ。追い越して背中を取れる。
          const d = face(g, f), s = g.held(f, line(f.x, f.y, d, 69, 8), 0.52, 'rope');
          pose(f, 'grab', 0.87, 0.52);
          taut(g, f, s); yield 0.52; taut(g, f, s);
          const caught = foeStrike(g, f, s, 7, 'cut', { push: -355, slow: 0.45, reaches: handReach(g, f) });
          g.fx({ k: 'towline', x: s.x, y: s.y, a: d, r: s.r });
          yield 0.14;
          if (caught) {
            const sweep = g.held(f, arc(f.x, f.y, d, 40, 2.7), 0.42, null);
            pose(f, 'sweep', 0.92, 0.42);
            yield 0.42;
            sweep.x = f.x; sweep.y = f.y;
            foeStrike(g, f, sweep, 13, 'cut', { push: 82, reaches: handReach(g, f) });
            g.fx({ k: 'foeswing', x: sweep.x, y: sweep.y, a: d, r: 40, n: 2.7, type: 'cut' });
          }
          retreat(g, f, d + Math.PI, 210); yield 0.53;
        } },
      ] },
    pavise: { name: '大盾の弩兵', hp: 61, dmg: 18, speed: 37, r: 8, poise: 36, near: 147, ai: 'ranged', sound: 'armor', weak: { blunt: 0.25 },
      moves: [
        { id: 'crossbow', min: 0, max: 320, cd: 3.6, *run(g, f) {
          if (f.cds.unstrung) {
            delete f.cds.unstrung;
            face(g,f);
            pose(f,'kneel',1.38,0.84);
            yield 0.25;
            g.fx({ k:'wind_bolt', x:f.x, y:f.y });
            yield 0.57;
            g.fx({ k:'wind_bolt', x:f.x, y:f.y });
            yield 0.56;
          }
          const d = face(g, f);
          pose(f, 'attack', 2.65, 1.02);
          g.held(f, line(f.x, f.y, d, 330, 5), 1.02, 'track');
          f.guard = 0.8;
          yield 1.02;
          f.guard = 0;
          if (g.company?.leader===f) g.company.rule?.loose?.(g,f);
          g.foeShot(f, d, 356, 18, 'pierce', 'foearrow', { r: 4 });
          g.fx({ k: 'bolt_release', x: f.x, y: f.y });
          yield 0.2;
          pose(f, 'kneel', 1.47, 0.91);
          yield 1.47;
        } },
      ] },
    leech: { name: '沼蛭', hp: 19, dmg: 5, speed: 88, r: 4, poise: 9, near: 8, ai: 'pack', sound: 'flesh', xp: 0.46, weak: { fire: 0.5, cut: 0.23 },
      moves: [
        { id: 'latch', min: 0, max: 29, cd: 3.6, *run(g, f) {
          const d = face(g, f), h = g.hero;
          pose(f, 'attack', 0.65, 0.44);
          yield 0.44;
          const before = h.hp + h.ward;
          foeStrike(g, f, arc(f.x, f.y, d, 33, 1.32), 5, 'pierce', { slow: 0.3, reaches: handReach(g, f) });
          if (h.hp + h.ward < before) {
            const side = f.id % 2 ? 1.25 : -1.25;
            f.cds.hold = 1.53;
            pose(f, 'grab', 1.55, 0.68);
            for (let i = 1; i <= 44; i++) {
              yield 1 / 30;
              if (h.dead > 0 || h.act?.kind === 'dodge' || h.ghost > 0 || hypot(f.x - h.x, f.y - h.y) > 43) break;
              const a = h.heading + side, x = h.x + Math.cos(a) * 9, y = h.y + Math.sin(a) * 9;
              if (g.zone.fits(x, y, 3)) { f.x = x; f.y = y; f.heading = a + Math.PI; }
              if (i % 20 === 0) {
                hurtHero(g, 3.7 * f.dmgK, 'cut', f.x, f.y, { dot: true, foe: f });
                f.hp = Math.min(f.max, f.hp + f.max * 0.15);
                g.fx({ k: 'gnaw', x: f.x, y: f.y });
              }
            }
            f.cds.hold = 0;
          }
          retreat(g, f, d + Math.PI, 300); yield 0.56;
        } },
      ] },
    stilt: { name: '葦鷺', hp: 57, dmg: 16, speed: 82, r: 8, poise: 24, near: 54, ai: 'ranged', sound: 'bone', weak: { cut: 0.25, blunt: 0.18 },
      moves: [
        { id: 'spearbill', min: 0, max: 95, cd: 2.5, *run(g, f) {
          // 長い脚をたたみ、高い嘴を伸ばす。足元に潜れば当たらない。
          const d = face(g, f), t = g.targetOf(f);
          const r = Math.max(51, Math.min(91, hypot(t.x - f.x, t.y - f.y)));
          const x = f.x + Math.cos(d) * r, y = f.y + Math.sin(d) * r;
          pose(f, 'attack', 1.36, 0.67);
          const bill = circle(x, y, 22);
          g.tell(f, bill, 0.67, false, false, 'water'); yield 0.47;
          const step = (r - 32) / 12;
          for (let i = 0; i < 12; i++) {
            const nx = f.x + Math.cos(d) * step, ny = f.y + Math.sin(d) * step;
            if (g.zone.fits(nx, ny, 6)) { f.x = nx; f.y = ny; }
            f.z = Math.sin((i + 1) / 12 * Math.PI) * 7;
            yield 1 / 60;
          }
          f.z = 0;
          if (hypot(x - f.x, y - f.y) > 44) { yield 0.7; return; }
          foeStrike(g, f, bill, 17, 'pierce', { root: 0.42, reaches: handReach(g, f), incoming: d + Math.PI });
          g.fx({ k: 'splash', x, y, r: 19 });
          yield 0.24;
          retreat(g, f, d + (f.id % 2 ? 1.8 : -1.8), 490);
          yield 0.47;
        } },
      ] },
    boglight: { name: '迷い火', hp: 35, dmg: 13, speed: 67, r: 6, poise: 15, near: 103, ai: 'fly', sound: 'ghost', nobody: true, walls: 'through', xp: 1.25, onUpdate: lift, weak: { holy: 0.55, taint: -0.35 },
      moves: [
        { id: 'backwash', min: 0, max: 225, cd: 4.3, *run(g, f) {
          // 同じ所に留まれば一つ。走り回るほど、戻れない道が長くなる。
          face(g, f); pose(f, 'call', 2.2, 1.31);
          const points: Tell[] = [];
          for (let i = 0; i < 3; i++) {
            const { x, y } = g.targetOf(f);
            if (points.every((p) => hypot(p.x - x, p.y - y) > 28)) {
              const t = g.tell(f, circle(x, y, 22), 1.32 - i * 0.32, false, false, 'rot');
              const h = g.horde;
              if (f.horde && h && hypot(x-h.x,y-h.y) <= h.r+t.r) {
                t.snuff = 'primed';
                g.fx({ k: 'drawLamp', x, y });
              }
              points.push(t);
            }
            yield 0.32;
          }
          yield 0.36;
          for (const p of points) {
            if (p.snuff === 'cut') continue;
            if (p.snuff === 'primed') {
              p.snuff = 'spent';
              snuffLamp(g,f);
            }
            g.fx({ k: 'snuff', x: p.x, y: p.y });
            g.foePatch('rot', p.x, p.y, 22, 3.4, 6 * f.dmgK, f.id);
          }
          yield 0.88;
        } },
      ] },
    kite: { name: '石落とし', hp: 46, dmg: 14, speed: 83, r: 7, poise: 21, near: 94, ai: 'fly', sound: 'bone', walls: 'over', onUpdate: lift, weak: { pierce: 0.4 },
      moves: [
        { id: 'scree', min: 0, max: 188, cd: 3.8, *run(g, f) {
          const d = face(g, f), t = g.targetOf(f);
          const x = t.x, y = t.y, s = circle(x, y, 27);
          pose(f, 'heave', 1.22, 0.5);
          const mark = g.tell(f, s, 0.96, false, false, 'shadow');
          yield 0.5;
          // 爪を開くまでは怯ませて止められる。離れた後の石は鳥が死んでも影まで飛ぶ。
          const flight = 0.46;
          mark.foe = 0;
          mark.t = mark.dur - flight;
          g.foeLob(f, x, y, 'scree', flight, approach => {
            g.breakPots(s);
            foeStrike(g, f, s, 16, 'blunt', { push: 145, incoming: d + Math.PI, approach });
            g.fx({ k: 'rock', x, y, r: 25 });
          }, { x: f.x + 6 * Math.cos(d), y: f.y + 6 * Math.sin(d), z: f.z + 5 });
          yield flight;
          for (let i = 0; i < 13; i++) { f.z = Math.max(0, f.z - 2); yield 1 / 60; }
          // 次の石を拾う間は飛ばない。
          pose(f, 'crouch', 1.28, 0.83);
          yield 1.28;
        } },
      ] },
    coal: { name: '火掻き', hp: 64, dmg: 16, speed: 59, r: 8, poise: 31, near: 43, ai: 'support', sound: 'flesh', weak: { fire: -0.35, blunt: 0.26 },
      moves: [
        { id: 'stokefire', min: 0, max: 170, cd: 5, w: 2, *run(g, f) {
          const d = face(g, f);
          pose(f, 'heave', 1.75, 0.92);
          const end = g.targetOf(f), s = line(f.x, f.y, d, Math.max(70, hypot(end.x - f.x, end.y - f.y) + 16), 12);
          g.held(f, s, 0.92, 'ember'); yield 0.92;
          for (let u = 18; u < s.r; u += 26) {
            const x = f.x + Math.cos(d) * u, y = f.y + Math.sin(d) * u;
            if (g.zone.blocksShot(x, y)) break;
            g.foePatch('fire', x, y, 14, 4, 4 * f.dmgK, f.id);
          }
          g.fx({ k: 'foeswing', x: f.x, y: f.y, a: d, r: 46, n: 1.55, type: 'fire' });
          yield 0.84;
        } },
        { id: 'shovel', min: 0, max: 50, cd: 2, run: (g, f) => blow(g, f, { pose: 'bash', shape: 'line', reach: 59, w: 12, wind: 0.54, rec: 0.6, push: 275, type: 'blunt' }) },
      ],
      onDeath(g, f) {
        // 焦げた籠の持ち主が死ねば、逃げ道を作れる。
        for (const p of g.patches) if (p.team === 'foe' && p.kind === 'fire' && hypot(p.x - f.x, p.y - f.y) < 148) {
          p.life = p.t; g.fx({ k: 'snuff', x: p.x, y: p.y });
        }
      } },
    climber: { name: '鎖鉤の坑夫', hp: 92, dmg: 18, speed: 52, r: 8, poise: 46, near: 24, ai: 'melee', sound: 'armor', weak: { pierce: 0.16, holy: 0.22 },
      moves: [
        { id: 'winch', min: 60, max: 212, cd: 3.9, *run(g, f) {
          const d = face(g, f), t = g.targetOf(f), aim = Math.min(204, hypot(t.x - f.x, t.y - f.y));
          const lane = g.held(f, line(f.x, f.y, d, aim, 6), 0.59, 'chain');
          pose(f, 'chain', 1.2, 0.59);
          taut(g, f, lane); yield 0.59; taut(g, f, lane);
          const { x, y, r } = lane, c = Math.cos(d), s = Math.sin(d);
          g.fx({ k: 'towline', x, y, a: d, r });
          if (r < aim) g.fx({ k: 'stir', text: 'iron', x: x + c * r, y: y + s * r, z: 8 });
          foeStrike(g, f, lane, 8, 'pierce', { slow: 0.42, reaches: handReach(g, f) });
          for (let u = 5; u < r - 6; u += 5) {
            const a = x + c * u, b = y + s * u;
            if (f.root > 0 || !g.zone.fits(a, b, 6) || g.relics.across(f.x, f.y, a, b, 6)) break;
            f.x = a; f.y = b; yield 1 / 60;
          }
          yield* blow(g, f, { pose: 'chop', reach: 49, w: 1.8, wind: 0.46, rec: 0.9, push: 140, type: 'pierce', heavy: true });
        } },
        { id: 'pick', min: 0, max: 43, cd: 1.75, run: (g, f) => blow(g, f, { pose: 'chop', reach: 48, w: 1.66, wind: 0.64, rec: 0.5, type: 'pierce', push: 95 }) },
      ] },
    hand: { name: '奉納された手', hp: 24, dmg: 11, speed: 116, r: 5, poise: 12, near: 18, ai: 'pack', sound: 'bone', xp: 0.53, weak: { blunt: 0.44 },
      moves: [
        { id: 'seal', min: 0, max: 86, cd: 2.7, *run(g, f) {
          const d = face(g, f);
          pose(f, 'grab', 1.62, 0.75);
          // 足元を狙わず、前後の逃げ道を塞ぐ。輪の内側なら攻撃を続けられる。
          const s = ring(f.x, f.y, 91, 51);
          g.tell(f, s, 0.75, false, false, 'holy'); yield 0.75;
          foeStrike(g, f, s, 10, 'holy', { root: 0.48 });
          g.fx({ k: 'vow', x: s.x, y: s.y, a: d, r: s.r });
          yield 0.87;
        } },
      ] },
    penitent: { name: '苦行僧', hp: 98, dmg: 18, speed: 49, r: 9, poise: 53, near: 53, ai: 'support', sound: 'armor', weak: { taint: 0.24, blunt: 0.14 },
      onUpdate(g, f) {
        if (f.state !== 'act' || !(f.cds.vow > 0) || f.cds.vowTick > 0) return;
        f.cds.vowTick = 0.12;
        for (const q of g.foesNear(f.x, f.y, 103)) if (q.kind !== f.kind && q.rank < 3 && q.state !== 'dead' && hypot(q.x - f.x, q.y - f.y) <= 103 && g.zone.sees(f.x, f.y, q.x, q.y)) q.cds.shelter = 0.16;
      },
      moves: [
        { id: 'penance', min: 0, max: 233, cd: 5.7, w: 3, when: (g, f) => g.foesNear(f.x, f.y, 103).some((q) => q !== f && q.state === 'chase'),
          *run(g, f) {
            face(g, f);
            pose(f, 'kneel', 3.36, 0.7);
            yield 0.7;
            f.cds.vow = 2.62; f.guard = 0.46;
            g.fx({ k: 'vow', x: f.x, y: f.y, r: 103 });
            yield 2.66;
          } },
        { id: 'lashes', min: 0, max: 72, cd: 2.3, run: (g, f) => blow(g, f, { pose: 'chain', shape: 'line', reach: PENITENT_REACH, w: 13, wind: 0.61, rec: 0.7, type: 'cut', push: 88, omen: 'chain', fx: 'chain' }) },
      ] },
    organ: { name: '葬列のオルガン', hp: 109, dmg: 19, speed: 33, r: 11, poise: 64, near: 136, ai: 'ranged', sound: 'wood', weak: { fire: 0.3, pierce: -0.15 }, xp: 1.9,
      moves: [
        { id: 'fugue', min: 0, max: 262, cd: 4.7, *run(g, f) {
          // 最初の一音を左右どちらから鳴らすかで順番が変わる。列の通り過ぎた側へ抜ける。
          const d = face(g, f), start = f.id % 2 ? 1 : -1;
          pose(f, 'call', 2.75, 0.86);
          const pipes = [start, 0, -start].map((i) => line(f.x - Math.sin(d) * i * 43, f.y + Math.cos(d) * i * 43, d, 262, 13));
          for (let j = 0; j < 3; j++) {
            stopPipe(g, pipes[j]);
            g.tell(f, pipes[j], 0.86 + j * 0.4, false, false, 'holy');
          }
          yield 0.86;
          for (let j = 0; j < 3; j++) {
            const s = pipes[j];
            stopPipe(g, s);
            g.fx({ k: 'pipes', x: s.x, y: s.y, a: d, n: j, r: s.r });
            foeStrike(g, f, s, 17, 'holy', { push: 125, incoming: d + Math.PI });
            yield 0.4;
          }
          yield 0.69;
        } },
      ] },
  };
}
