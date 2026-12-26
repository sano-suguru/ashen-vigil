// 場面：何を仕込み、どう操作するか。並び・長さ・字幕は edit.mjs に置く。
// t は映像の頭からの秒。動きの合図は、時刻か、画面で起きたこと（敵の数・残った物）で出す。
import type { Cut, Scene } from './stage';
import { HORDE_AT } from '../../src/game/clock';
import { wallHalf } from '../../src/game/snap';

const alive = (s: Scene): number => s.g.foes.filter((f) => f.state !== 'dead').length;
const byText = (sel: string, text: string): HTMLElement | undefined => [...document.querySelectorAll<HTMLElement>(sel)].find((e) => e.textContent?.includes(text));
/** 重い鎧の騎士。冒頭と山場を通して、同じ人だと分かるようにする。 */
function knight(s: Scene, level = 12, weapon: Record<string, unknown> = { base: 'great', rank: 2 }): void {
  s.level(level); s.wear('weapon', weapon); s.wear('body', { base: 'mail', rank: 2 }); s.wear('head', { base: 'helm', rank: 2 }); s.wear('hands', { base: 'gauntlets', rank: 1 }); s.wear('feet', { base: 'boots', rank: 1 }); s.full();
}
/** 主人公の、画面の右下がわへ群れを置く。 */
function pack(s: Scene, kinds: string, n: number, dx: number, dy: number, o: { w?: number; h?: number; level?: number; hp?: number } = {}): void {
  const ks = kinds.split(','), rnd = s.g.rng;
  for (let i = 0; i < n; i++) { const p = s.rel(dx + rnd.range(-1, 1) * (o.w ?? 30), dy + rnd.range(-1, 1) * (o.h ?? 30)); s.foe(ks[i % ks.length], p.x, p.y, { level: o.level ?? Math.max(1, s.g.level - 3), ...(o.hp ? { hp: o.hp } : {}) }); }
}
function field(s: Scene, x: number, y: number, time: number): void { s.g.zone.packs.length = 0; s.clear(); s.g.time = time; s.place(x, y); }

/** 西の道をふさぐ守り。備える場面と大群の場面で、同じ物が建っている。 */
const LINE = { x: 1842, y: 2136 };
function wallLine(s: Scene, from = 0, to = 5): void { const h = wallHalf('wall') * 2 - 2; for (let i = from; i < to; i++) s.struct('wall', LINE.x + (i - 2) * 6, LINE.y + (i - 2) * h, Math.PI / 2 - 0.08, 2); }

export const CUTS: Record<string, Cut> = {
  // 一撃の重さ。三打で群れを崩し、跳んで割り、静まる。落ちた物を拾いに行く。
  cleave: {
    set(s) {
      field(s, 1450, 3030, 120); knight(s); s.skills(['leap'], ['sweep']); s.zoom(0.112);
      pack(s, 'zombie', 5, 74, 0, { w: 16, h: 34, level: 6 }); pack(s, 'zombie,skeleton', 5, 170, 24, { w: 24, h: 34 });
      s.loot(s.g.foes[7], s.item('weapon', { unique: 'headsman' }));
    },
    play(s, t) {
      const h = s.h; if (t < -0.13) { s.aimAt(s.rel(80, 0)); return; }
      if (t < 1.05) { s.aimAt(s.rel(80, 0)); s.attack(); return; }
      const f = s.near(300); if (f && t < 1.35) { s.aimAt(s.rel(95, 12)); if (!h.act || h.act.kind !== 'skill') s.skill(0); } else if (t > 1.85) { const d = s.g.drops.find((q) => q.item?.unique); if (d) { s.aimAt(d); s.walkTo(d.x, d.y); } }
    },
  },
  equip: {
    set(s) {
      field(s, 1500, 2916, 120); knight(s); s.skills(['leap'], ['sweep']); s.zoom(0.112);
      s.g.items = [s.item('weapon', { unique: 'headsman' }), s.item('weapon', { base: 'great', rank: 1 }), s.item('weapon', { base: 'spear', rank: 2 }), s.item('weapon', { base: 'bow', rank: 1 })]; s.cursor();
    },
    play(s, t) {
      if (s.once('open', -0.3)) s.ui.book('gear');
      if (t > 0.5 && t < 1.6) s.reach(byText('.acts .opt', '装備する'), 0.7, true, 'wear');
    },
  },
  circle: {
    set(s) {
      field(s, 1450, 3030, 150); knight(s, 12, { unique: 'headsman' }); s.skills(['leap'], ['sweep']); s.zoom(0.112);
      for (let i = 0; i < 14; i++) { const a = i / 14 * 6.283, p = s.rel(Math.cos(a) * (72 + (i % 3) * 14), Math.sin(a) * (72 + (i % 3) * 14)); s.foe(i % 3 ? 'zombie' : 'skeleton', p.x, p.y, { level: 8 }); }
    },
    play(s, t) { s.aimAt(s.rel(80, -20)); if (s.in(0.35, 0.45)) s.skill(1); if (t > 1) s.fight({ reach: 48 }); },
  },

  snow: { set(s) { field(s, 2700, 1200, 230); knight(s); s.skills(['leap']); s.zoom(0.078); }, play(s) { s.walkTo(2436, 1376); s.aim(2436, 1376); } },
  bridge: { set(s) { field(s, 1700, 2060, 130); knight(s); s.skills(['leap']); s.zoom(0.078); }, play(s) { s.walk(0); s.aimAt(s.rel(150, 0)); } },

  // 主の突進を引き付けてかわし、門柱に激突させて、よろめいた所を打つ。
  boss: {
    set(s) {
      const boss = s.g.foes.find((f) => f.boss)!; s.clear(); s.g.zone.packs.length = 0; s.g.foes = [boss]; s.g.time = 200;
      const post = s.g.zone.posts.filter((p) => p.breaks !== undefined).sort((a, b) => Math.hypot(a.x - boss.x, a.y - boss.y) - Math.hypot(b.x - boss.x, b.y - boss.y))[0], a = Math.atan2(post.y - boss.y, post.x - boss.x);
      knight(s, 14, { base: 'great', rank: 2 }); s.skills(['leap'], ['sweep'], ['wave']); s.zoom(0.108);
      s.place(post.x - Math.cos(a) * 60, post.y - Math.sin(a) * 60, a + Math.PI); boss.state = 'chase'; s.run(0.1); // 主の名乗りは、映る前に済ませる
      boss.x = post.x - Math.cos(a) * 250; boss.y = post.y - Math.sin(a) * 250; boss.poseDur = 0; boss.hp = boss.max * 0.62;
      for (const m of ['bash', 'gate', 'horn', 'fury', 'cross']) boss.cds[m] = 12; boss.cds.any = 2.05; boss.cds.ram = 0; s.full();
    },
    play(s) {
      const f = s.g.foes[0], tell = s.g.tells.find((q) => !q.safe); s.aimAt(f); if (!f || f.state === 'dead') return;
      if (f.state === 'stagger') { const c = s.h.cds; if (!(c.leap > 0)) s.skill(0); else if (!(c.wave > 0)) s.skill(2); else if (!(c.sweep > 0)) s.skill(1); else s.fight({ reach: 48, at: f }); } else if (tell && tell.dur - tell.t < 0.12 && s.once('dodge')) s.press('dodge');
      if (tell && tell.dur - tell.t < 0.3) s.walk(Math.atan2(s.h.y - f.y, s.h.x - f.x) + Math.PI / 2);
    },
  },
  // 同じ場所・同じ相手で、変化を付ける前と後。
  wave: {
    set(s) { field(s, 1240, 1975, 170); knight(s); s.skills(['wave'], ['leap'], ['sweep']); s.zoom(0.1);
      for (let i = 0; i < 20; i++) { const a = i / 20 * 6.283 + 0.1, r = 70 + (i % 4) * 26, p = s.rel(Math.cos(a) * r, Math.sin(a) * r); s.foe(i % 4 ? 'zombie' : 'skeleton', p.x, p.y, { level: 11 }); }
    },
    play(s) { s.aimAt(s.rel(90, 20)); if (s.in(0.1, 0.2)) s.skill(0); },
  },
  mods: {
    set(s) { field(s, 1240, 1975, 170); knight(s); s.skills(['wave'], ['leap'], ['sweep']); for (const m of ['around', 'split', 'echo', 'embers']) s.g.mods.add(m); s.zoom(0.1); s.cursor();
      for (let i = 0; i < 20; i++) { const a = i / 20 * 6.283 + 0.1, r = 70 + (i % 4) * 26, p = s.rel(Math.cos(a) * r, Math.sin(a) * r); s.foe(i % 4 ? 'zombie' : 'skeleton', p.x, p.y, { level: 11 }); }
    },
    play(s, t) { if (s.once('open', -0.3)) s.ui.book('skills'); if (t < 0.8) s.reach(byText('.mods .opt', '四方'), 0.6, true, 'm1'); else s.reach(byText('.mods .opt', '裂け'), 0.3, true, 'm2'); },
  },
  waves: {
    set(s) { field(s, 1240, 1975, 170); knight(s); s.skills(['wave', 'around', 'split'], ['leap'], ['sweep']); s.zoom(0.1);
      for (let i = 0; i < 20; i++) { const a = i / 20 * 6.283 + 0.1, r = 70 + (i % 4) * 26, p = s.rel(Math.cos(a) * r, Math.sin(a) * r); s.foe(i % 4 ? 'zombie' : 'skeleton', p.x, p.y, { level: 11 }); }
    },
    play(s) { s.aimAt(s.rel(90, 20)); if (s.in(0.1, 0.2) || s.in(0.8, 0.9)) s.skill(0); },
  },
  hammers: {
    set(s) {
      field(s, 1690, 2850, 250); s.level(16); s.wear('weapon', { base: 'mace', rank: 2 }); s.wear('body', { base: 'robe', rank: 2 }); s.wear('head', { base: 'hood', rank: 2 }); s.wear('hands', { unique: 'ringer' }); s.skills(['hammers', 'split', 'hallow'], ['nova'], ['smite']); s.zoom(0.095);
      pack(s, 'zombie,skeleton', 14, 120, 0, { w: 70, h: 60, level: 16 });
    },
    play(s, t) { s.aimAt(s.rel(100, 0)); if (s.in(0.1, 0.2)) s.skill(0); if (t > 1.3) s.skill(1); },
  },
  // 倒れている骸を一度に爆ぜさせる。
  burst: {
    set(s) {
      field(s, 2020, 1000, 262); s.level(16); s.wear('weapon', { base: 'rite', rank: 2 }); s.wear('body', { unique: 'pall' }); s.wear('head', { unique: 'crown' }); s.wear('ring1', { unique: 'charnel' }); s.skills(['raise', 'split'], ['corpseburst', 'wide'], ['lance']); s.zoom(0.1);
      pack(s, 'zombie,skeleton', 12, 120, 10, { w: 70, h: 60, level: 12 }); for (const f of s.g.foes) { f.hp = 1; f.burnT = 1; f.burn = 1e4; } s.run(1.5); pack(s, 'zombie,skeleton', 14, 200, 0, { w: 60, h: 70, level: 12 });
    },
    play(s) { s.aimAt(s.rel(120, 5)); if (s.in(0.1, 0.2)) s.skill(0); if (s.in(0.95, 1.05)) s.skill(1); },
  },
  oil: {
    set(s) {
      field(s, 1016, 3196, 268); s.level(12); s.wear('weapon', { base: 'bow', rank: 2 }); s.wear('body', { base: 'leather', rank: 2 }); s.wear('head', { base: 'hood', rank: 1 }); s.skills(['oil', 'wide', 'split'], ['torch', 'split'], ['keg', 'split']); s.zoom(0.095);
      pack(s, 'zombie', 14, 130, 0, { w: 50, h: 50, level: 9 });
    },
    play(s, t) { s.aimAt(s.rel(118, 0)); if (s.in(-0.7, -0.6)) s.skill(0); if (s.in(0.1, 0.2)) s.skill(1); if (t > 0.9) s.walk(null); },
  },
  build: {
    set(s) {
      field(s, 1938, 2168, 306); knight(s, 12, { unique: 'headsman' }); s.skills(['leap'], ['sweep']); s.g.store = { wood: 400, stone: 400, iron: 200, dust: 200 } as never; s.g.plan = { day: s.g.day, kind: 'herd', roads: [1], lead: null, big: false };
      wallLine(s, 0, 2); s.cursor(); s.zoom(0.094);
    },
    play(s, t) {
      const h = wallHalf('wall') * 2 - 2; if (s.once('b', -0.4)) { s.ui.building = { kind: 'wall', rot: Math.PI / 2 - 0.08 }; }
      if (t < 1.3) { const k = Math.max(0, Math.min(1, t / 1.2)); s.aim(LINE.x - 6 + k * 24, LINE.y - h + 40 + k * h * 3); if (t > 0) s.attack(); return; }
      const list: [string, number, number, number][] = [['spikes', -57, 58, 1.5], ['spikes', -62, 0, 1.85], ['firepot', 40, 60, 2.35], ['firepot', 34, -74, 2.7], ['ballista', 52, -10, 3.3]];
      const i = list.findIndex((e) => t < e[3] + 0.12), n = i < 0 ? list.length - 1 : i, e = list[n], [, px, py, pt] = list[n - 1] ?? ['', 18, h * 2 + 40, 1.18], u = Math.min(1, (t - pt - 0.12) / (e[3] - pt - 0.17)), k = u * u * (3 - 2 * u);
      if (s.ui.building) s.ui.building.kind = e[0] as never; s.aim(LINE.x + px + (e[1] - px) * k, LINE.y + py + (e[2] - py) * k); if (t > e[3] && t < e[3] + 0.08) s.attack();
    },
  },
  // 明かりの中へ大群が出てくる。弩と油火と杭が、先頭から削る。
  arrive: {
    set(s) { night(s, 1905, 2150, () => s.g.foes.filter((f) => f.state !== 'dead' && f.x > LINE.x - 260).length > 14); },
    play(s) { s.aim(LINE.x - 60, LINE.y); },
  },
  // 冒頭で一度だけ見せる夜。壁に詰まった群れと、燃える門。
  siege: {
    set(s) { night(s, 1926, 2140, () => gate(s) < 0.9); s.zoom(0.105); },
    play(s) { s.aim(LINE.x - 60, LINE.y); if (s.in(0.7, 0.8)) s.skill(1); },
  },
  // 夜が来て、角笛が鳴る。
  horn: {
    set(s) { ready(s, 1905, 2150); s.g.time = HORDE_AT - 1.3; },
    play(s) { s.aim(LINE.x - 60, LINE.y); },
  },
  // 壁に詰まった群れを、壁の内から地走りで裂く。
  hold: {
    set(s) { night(s, 1918, 2140, () => gate(s) < 0.6); },
    play(s) { s.aim(LINE.x - 60, LINE.y); if (s.in(0.3, 0.4) || s.in(1.2, 1.3)) s.skill(2); },
  },
  // 門が破れる。主人公が隙間へ跳び込む。
  breach: {
    at: 0,
    set(s) { night(s, 1965, 2140, () => gate(s) < 0.6); s.zoom(0.095); const b = s.g.structs.find((q) => q.kind === 'gate')!; b.hp = b.max * 0.2; },
    play(s, t) {
      const f = s.near(300); s.aim(LINE.x + 30, LINE.y); if (gate(s) > 0) return;
      if (s.once('fell')) this.at = t;
      const u = t - this.at!; if (u < 1.6) return;
      if (u < 1.8) s.skill(0); else { s.aimAt(f); if (u > 2.4 && !s.h.act) { if (!s.h.cds.sweep) s.skill(1); else if (!s.h.cds.leap) s.skill(0); } s.fight({ reach: 48 }); }
    },
  },
  // 灯の前の最後の一振り。大群が絶え、夜が明ける。
  last: {
    set(s) {
      night(s, 1968, 2126, () => gate(s) < 0.6); s.zoom(0.1); const g = s.g, h = g.horde!; g.foes = []; h.left = []; h.coming = 0; h.wave = 3; h.led = true; g.time = 372;
      aftermath(s); g.horde = h; h.hp = h.max * 0.55; s.full(); s.h.hp *= 0.45;
      for (let i = 0; i < 18; i++) { const a = i / 18 * 6.283, r = 74 + (i % 3) * 12, p = s.rel(Math.cos(a) * r, Math.sin(a) * r); s.foe(i % 4 ? 'zombie' : 'skeleton', p.x, p.y, { level: 8, horde: true }); }
    },
    play(s, t) { s.aimAt(s.rel(-80, 10)); if (s.in(0.5, 0.6)) s.skill(1); if (t > 1.05 && alive(s)) s.fight({ reach: 48 }); },
  },
  // 明けた朝。亡骸と、消えなかった灯。操作の表示を引いて、題字を重ねる。
  dawn: {
    set(s) { night(s, 1968, 2126, () => gate(s) < 0.6); aftermath(s); s.g.horde = null; s.g.plan = null; s.g.foes = []; s.g.time = 10; s.full(); s.zoom(0.085); },
    play(s, t) { s.aim(2048, 2152); if (t > 0.6) s.walkTo(2010, 2140); if (s.once('card', 2.6)) s.card('ウィッシュリスト受付中'); },
  },
};
/** 門が破れ、群れが倒れた後の地面。大群は死んだ所に残る。 */
function aftermath(s: Scene): void {
  const g = s.g, h = g.horde; g.foes = []; g.horde = null; s.h.x = 1968; s.h.y = 2126;
  for (const b of g.structs) if (b.kind === 'gate' || b.kind === 'spikes') { b.hp = 0; g.unpaint(b); }
  for (let i = 0; i < 60; i++) { const p = s.rel(-60 + g.rng.range(-150, 90), g.rng.range(-70, 80)); Object.assign(s.foe(i % 4 ? 'zombie' : 'skeleton', p.x, p.y, { hp: 1, horde: true }), { burnT: 1, burn: 1e4 }); }
  s.run(2.5); g.horde = h;
}
const gate = (s: Scene): number => { const b = s.g.structs.find((q) => q.kind === 'gate'); return b ? b.hp / b.max : 0; };
/** 日暮れまでに建てた守り。 */
function fort(s: Scene, level: number): void {
  const h = wallHalf('wall') * 2 - 2; for (let i = -2; i < 6; i++) s.struct(i === 2 ? 'gate' : 'wall', LINE.x + (i - 2) * 6, LINE.y + (i - 2) * h, Math.PI / 2 - 0.08, level);
  for (const [k, x, y] of [['spikes', -62, -60], ['spikes', -62, 0], ['spikes', -58, 62], ['firepot', 34, -74], ['firepot', 40, 60], ['ballista', 52, -40], ['ballista', 56, -110], ['brazier', 80, 60], ['brazier', -110, -70], ['brazier', -100, 80], ['brazier', -210, 0]] as const) s.struct(k, LINE.x + x, LINE.y + y, Math.PI, level);
}
/** 最後の寄せの、いちばん大きい波。until まで、ゲームをそのまま進めておく。 */
function night(s: Scene, x: number, y: number, until: () => boolean): void {
  ready(s, x, y); const g = s.g; g.beginHorde();
  const h = g.horde!; h.bout = h.bouts.length - 1; h.left = h.bouts[h.bout]; h.total = h.left.length; h.wave = 2; h.spawnT = 0;
  s.run(70, until); s.full();
}
/** 守りを固め、主人公を立たせる。 */
function ready(s: Scene, x: number, y: number): void {
  const g = s.g; field(s, x, y, HORDE_AT); knight(s, 16, { unique: 'headsman' }); s.skills(['leap', 'echo'], ['sweep', 'wide'], ['wave', 'around']); s.zoom(0.085); fort(s, 2);
  g.plan = { day: g.day, kind: 'herd', roads: [1], lead: null, big: false };
}
