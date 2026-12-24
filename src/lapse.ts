// タイムラプス：冒頭の滅び、土地の主を倒した後の再生、結末。遊びとは別の Game を舞台に使い、本人の世界には触れない。
import { Game } from './game/game';
import { REGROW_R } from './game/spots';
import { leafed, regrow, seedlings } from './world/regrow';
import type { Prop, Spot, Zone } from './world/zone';
import type { LightSource } from './game/light';
import type { Effects } from './render/effects';

export type LapseKind = 'fall' | 'rider' | 'lampkeeper' | 'manor' | 'sleep' | 'keep';
export interface Lapse {
  g: Game;
  secs: number;
  /** 見る所（0〜1 の時で動く）。 */
  at(t: number): { x: number; y: number };
  dark(t: number): number;
  /** 言葉：出る時と文。短く、出来事だけを置く。 */
  lines: readonly (readonly [number, string])[];
  step(t: number, dt: number, fx: Effects): void;
  /** 門に立つ主人公を描くか。 */
  hero?: boolean;
}

const C = 2048;
const lerp = (a: number, b: number, k: number): number => a + (b - a) * k;
const ramp = (t: number, a: number, b: number): number => { const k = Math.min(1, Math.max(0, (t - a) / (b - a))); return k * k * (3 - 2 * k); };
/** 日が何度か巡る暗さ。まぶしく点滅しないよう、ゆっくり数回だけにする。 */
const days = (t: number, n: number, deep: number): number => deep * Math.max(0, Math.sin(t * n * 6.283 - 1.57)) ** 1.5;

function stage(seed: number, zone: string): Game {
  const g = new Game({ seed }); g.enter('home'); if (zone !== 'home') g.enter(zone);
  g.foes = []; g.takeFx(); g.notes.length = 0; g.asks.length = 0;
  return g;
}
const put = (z: Zone, kind: string, variant: number, x: number, y: number, rot = 0, hidden = false): Prop => { const p: Prop = { kind, variant, x, y, r: 0, rot, hidden }; z.props.push(p); return p; };
const fire = (z: Zone, x: number, y: number, r: number): LightSource => { const l: LightSource = { x, y, r, z: 14, rgb: [1, 0.55, 0.24], k: 0, flicker: 1.2, fire: true }; z.lights.push(l); return l; };
const person = (z: Zone, id: string, x: number, y: number): Spot => { const s: Spot = { id, kind: 'npc', data: id, x, y, r: 0, label: '' }; z.spots.push(s); return s; };
const trees = (z: Zone, r: number): Prop[] => z.props.filter((p) => p.kind === 'tree' && (p.variant <= 2 || p.variant >= 5) && Math.hypot(p.x - C, p.y - C) < r);

/** 冒頭：村に人がいた頃から、棺が一つ残るまで。誰が置いたかは語らない。 */
function fall(seed: number): Lapse {
  const g = stage(seed, 'home'), z = g.zone;
  z.spots.length = 0;
  for (const p of z.props) if ((p.kind === 'house' && p.ruin) || p.kind === 'camp' || p.kind === 'stall') p.hidden = true;
  z.lights.splice(0, z.lights.length, ...z.lights.filter((l) => l.r === 230));
  const plots = [[-215, -60, 1], [-330, 70, 0], [-140, 90, 2], [250, -50, 3], [180, 110, 0], [350, 90, 2]] as const;
  const houses = plots.map(([x, y, v], i) => ({ x: C + x, y: C + y, a: put(z, 'house', v, C + x, C + y, i * 0.13 - 0.3), b: put(z, 'burnthouse', i % 3, C + x, C + y, i * 0.13 - 0.3, true), l: fire(z, C + x, C + y + 20, 170), at: 0.44 + i * 0.045 }));
  const farms = [[-250, 190], [250, 200]].map(([x, y]) => put(z, 'farm', 0, C + x, C + y));
  const folk = ['v-adel', 'v-bruno', 'v-cilla', 'v-dirk', 'v-emme', 'v-falk', 'v-gerda', 'v-hugo', 'v-ilse', 'v-jorn'].map((id, i) => ({ s: person(z, id, C, C), i, gone: 0.42 + i * 0.024 }));
  const graves = Array.from({ length: 14 }, (_, i) => ({ p: put(z, 'gravestone', i % 7, C - 150 + (i % 7) * 50 + (i === 3 || i === 10 ? 26 : 0), C + 210 + Math.floor(i / 7) * 34 + (i % 3) * 5, 0, true), at: 0.36 + i * 0.03 }));
  const leaves = trees(z, 1100);
  return {
    g, secs: 30,
    at: (t) => ({ x: C + lerp(-70, 0, ramp(t, 0, 0.9)), y: lerp(C + 30, C + 300, ramp(t, 0.55, 0.95)) }),
    dark: (t) => (t < 0.36 ? days(t / 0.36, 2, 0.45) : t < 0.8 ? ramp(t, 0.36, 0.42) * 0.94 : lerp(0.94, 0.55, ramp(t, 0.8, 1))),
    lines: [[0.03, '鐘は、日に三度鳴った。'], [0.24, '秋に、墓の土が動いた。'], [0.42, '夜のうちに、戸を叩く音が増えた。'], [0.62, '生きている者は、聖堂に入って戸を閉めた。'], [0.82, '門に、棺が一つ残された。']],
    step(t, dt, fx) {
      const season = t < 0.12 ? 0 : t < 0.24 ? 1 : t < 0.5 ? 2 : 3;
      leaves.forEach((p, i) => { p.variant = t > 0.66 + (i % 9) * 0.02 ? 5 + (i % 2) : leafed(i, season); });
      farms.forEach((p) => { p.variant = t < 0.08 ? 0 : t < 0.16 ? 1 : t < 0.23 ? 2 : t < 0.3 ? 3 : 4; });
      for (const h of houses) {
        const k = ramp(t, h.at, h.at + 0.03) * (1 - ramp(t, h.at + 0.16, h.at + 0.26));
        h.l.k = k * 1.3; if (k > 0.1 && Math.random() < dt * 24 * k) fx.ember(h.x + (Math.random() - 0.5) * 50, h.y + (Math.random() - 0.5) * 30, 20 + Math.random() * 30, 2);
        if (t > h.at + 0.09) { h.a.hidden = true; h.b.hidden = false; }
      }
      for (const q of graves) q.p.hidden = t < q.at;
      for (const f of folk) {
        // 昼は畑と家を行き来し、夜が来ると聖堂へ走る。間に合わない者もいる。
        const h = houses[f.i % houses.length], w = Math.sin(t * 40 + f.i * 2.1) * 0.5 + 0.5, run = ramp(t, 0.42 + (f.i % 5) * 0.02, 0.6), e = farms[f.i % 2];
        const x = lerp(h.x, e.x, w), y = lerp(h.y + 46, e.y, w); f.s.x = lerp(x, C, run); f.s.y = lerp(y, C + 40, run);
        if (t > (f.i % 3 === 0 ? f.gone + 0.05 : 0.6)) f.s.x = -900;
      }
    },
  };
}

/** 土地の主の後：同じ所に、季節が巡るだけ。 */
function land(real: Game, lord: string): Lapse {
  const g = stage(real.seed, real.zone.id), z = g.zone, p = z.packs.find((q) => q.boss === lord) ?? z.mark('in'), good = !!real.flags[`buried:${lord}`];
  z.spots.length = 0; seedlings(z, p.x, p.y, REGROW_R);
  const last = good ? 1 : 0.5, words: Record<string, [string, string]> = {
    rider: good ? ['土をかけた所から、先に草が出た。', '橋を、鹿が渡った。'] : ['騎手の倒れた所には、何も生えなかった。', 'それでも、橋を鹿が渡った。'],
    lampkeeper: good ? ['灯が消えて、森に夜が戻った。', '朝になると、鳥が鳴いた。'] : ['灯が消えて、森に夜が戻った。', '水の下で、まだ何かが光っている。'],
    manor: good ? ['焼け跡に、最初の雨が降った。', '灰の下に、根が残っていた。'] : ['焼け跡に、最初の雨が降った。', '灰は、まだ温かい。'],
  };
  let at = -1;
  return {
    g, secs: 15, at: (t) => ({ x: p.x + lerp(-60, 60, t), y: p.y + lerp(30, -20, t) }), dark: (t) => days(t, 3, 0.4),
    lines: [[0.06, words[lord][0]], [0.55, words[lord][1]]],
    // 地面の焼き直しは重いので、木や草より粗い刻みで進める。
    step(t) { const n = Math.floor(ramp(t, 0.05, 0.95) * 24); if (n !== at) { at = n; regrow(z, p.x, p.y, REGROW_R, (n / 24) * last, t < 0.5 ? 0 : 1, n % 6 === 0); } },
  };
}

/** 結末：眠る／門の番を続ける。どちらも正しいとは言わない。 */
function end(real: Game, keep: boolean): Lapse {
  const g = stage(real.seed, 'home'), z = g.zone; Object.assign(g.flags, Object.fromEntries(Object.entries(real.flags).filter(([k]) => k.startsWith('join:'))));
  g.structs = real.structs.map((b) => ({ ...b }));
  const gone = z.spots.filter((s) => s.kind === 'npc' && (!s.when || g.flags[s.when])); z.spots.splice(0, z.spots.length, ...gone);
  const m = z.mark('gate'), leaves = trees(z, 1200), lamp = z.lights.find((l) => l.r === 230)!, k0 = lamp.k; seedlings(z, C, C + 160, 560);
  const graves = Array.from({ length: 72 }, (_, i) => { const c = i % 12, row = Math.floor(i / 12); return { p: put(z, 'gravestone', (i * 5) % 7, C + (c < 6 ? -62 - c * 34 : 118 + (c - 6) * 34) + ((i * 7) % 5) * 2, C + 392 + row * 34 + ((i * 3) % 4) * 2, 0, true), at: 0.16 + i * 0.01 }; });
  g.hero.x = m.x + 46; g.hero.y = m.y + 26; g.hero.heading = 1.2; g.gear = { ...real.gear }; g.hero.dead = 0;
  let at = -1;
  return {
    g, secs: 32, hero: keep,
    at: (t) => ({ x: C + (keep ? 10 : 0), y: lerp(C + 170, C + 310, ramp(t, 0.1, 0.9)) }),
    dark: (t) => (keep ? lerp(days(t, 5, 0.6), 0.85, ramp(t, 0.86, 0.97)) : lerp(0.7, 0, ramp(t, 0, 0.2)) + days(ramp(t, 0.2, 1), 3, 0.35)),
    lines: keep
      ? [[0.04, '棺の蓋を閉めて、門の脇に立った。'], [0.24, '春に一人、冬に二人、運ばれてきた。'], [0.46, '名は木の札に書いた。知らない者は、着ていた物を書いた。'], [0.68, '助祭が死んだ時も、同じようにした。'], [0.86, '灯は、まだ点いている。']]
      : [[0.04, '蓋は、内から閉めた。'], [0.24, '次の朝、死者は起きなかった。その次の朝も。'], [0.46, '助祭は、門の前を通る時だけ足を速めた。'], [0.66, 'やがて、通る者もいなくなった。'], [0.86, '草が、門を塞いだ。']],
    step(t) {
      const n = Math.floor(t * 40); if (n === at) return; at = n;
      const s = Math.floor(t * (keep ? 12 : 5.9)) % 4;
      leaves.forEach((p, i) => { p.variant = leafed(i, s); });
      gone.forEach((q, i) => { if (t > (keep ? 0.3 : 0.34) + i * (keep ? 0.09 : 0.05)) q.x = -900; });
      if (keep) { for (const q of graves) q.p.hidden = t < q.at; return; }
      regrow(z, C, C + 160, 560, ramp(t, 0.2, 0.95), s, n % 8 === 0); lamp.k = k0 * (1 - ramp(t, 0.6, 0.68)); if (t > 0.68) z.marks.delete('lamp');
      // 人の手が離れた物は、朽ちていく。
      for (const p of z.props) if (p.kind === 'house' || p.kind === 'stall' || p.kind === 'camp') p.ruin = Math.min(0.95, 0.35 + ramp(t, 0.5, 1) * 0.6);
      if (t > 0.66) g.structs = g.structs.filter((_, i) => i % 7 > (t - 0.66) * 24);
    },
  };
}

export function makeLapse(kind: LapseKind, real: Game): Lapse {
  return kind === 'fall' ? fall(real.seed) : kind === 'sleep' || kind === 'keep' ? end(real, kind === 'keep') : land(real, kind);
}
