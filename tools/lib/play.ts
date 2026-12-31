// 自動プレイの進め方：場所を順に巡り、仕掛けを動かして主を倒し、大群の夜は本拠地で守る。
import { Game } from '../../src/game/game';
import { Bot, NEW, USED, type Plan } from './bot';
import { Flow } from '../../src/game/flow';
import { WORLD, LANDS } from '../../src/game/places';
import { AIMS, canAim, orders, inlay, inlays, commission, commissions, forge, forgeCost, temper, temperCost, engrave, affixRoom, buy, wares } from '../../src/game/craft';
import { comingCompany, nextRoads } from '../../src/game/hordes';
import { afford, build, cannotBuild, moveStructure, repairAll } from '../../src/game/base';
import { BUILDS } from '../../src/game/builds';
import { buryBoss, settleNamed, talk, choose, usablePortal } from '../../src/game/spots';
import { SLOTS, overlaps, workedPlain } from '../../src/game/gear';
import { VIRTUES, type Virtue } from '../../src/game/properties';
import { UNIQUES } from '../../src/game/uniques';
import { HUNTS, type Hunt } from '../../src/game/hunts';
import { DUSK, HORDE_AT } from '../../src/game/clock';
import { DEEP_LIST, MID_LIST } from '../../src/world/gen/sites/deep';
import { NOTES } from '../../src/game/story';
import type { BuildKind } from '../../src/game/types';

/** 地図のマスの数・大きさと、霧が晴れる半径（src/ui/map.ts と同じ）。 */
const MAP_N = 256, CELL = 4096 / MAP_N, MAP_SEE = 25;
export interface SiteRun { id: string; level: number; secs: number; deaths: number; done: boolean; bossSecs: number }
export interface HordeRun { day: number; kind: string; level: number; won: boolean; keep: number; secs: number }
export class Player {
  readonly bot: Bot;
  readonly sites: SiteRun[] = [];
  readonly hordes: HordeRun[] = [];
  /** 起きたことを、その場で知らせる先。 */
  live: ((t: string) => void) | null = null;
  /** 一歩ごとに呼ぶ（計測用）。 */
  onStep: ((ms: number) => void) | null = null;
  /** 戦いと移動のほかに掛かる時間（秒）：文を読む・品を比べる・能力と技を選ぶ・本拠地で建てて鍛える。 */
  desk = 0;
  /** 途中で止まった訳。 */
  why = '';
  /** explore：行ける所を全部見て回り、戦いのほかに掛かる時間も desk に数える。fresh：初めての人の反応で戦い、初めての部屋では足を止める。 */
  constructor(readonly g: Game, readonly plan: Plan, readonly explore = false, readonly fresh = false) { this.bot = new Bot(g, plan, fresh ? NEW : USED); }

  tick(goal: { x: number; y: number } | null, use = false, near = 14): void {
    const { g } = this;
    if (g.tick % 60 === 0) this.bot.outfit();
    const it = this.bot.step(goal, use, near);
    if (this.onStep) { const t = performance.now(); g.update(it); this.onStep(performance.now() - t); } else g.update(it);
    for (const e of g.takeFx()) if (this.explore) this.spend(e.k, e.n);
    for (const n of g.notes.splice(0)) this.live?.(`${g.day}日 ${g.zone.id} ${n.text}`);
    for (const a of g.asks.splice(0)) if (a.kind === 'note') this.desk += READ(NOTES[a.id]?.text ?? ''); else if (a.kind === 'remains') { if (a.id === 'named') settleNamed(g, +a.data!, true); else buryBoss(g, a.id); }
  }

  /** 掛かる時間の見積もり。文は毎秒 7 字、良い品は比べて 6 秒、段階が上がれば選ぶのに 20 秒。 */
  private spend(k: string, n = 0): void { this.desk += k === 'levelup' ? 20 : k === 'takeitem' ? (n >= 2 ? 6 : 1) : 0; }
  /** 今いる場所を、主を倒すまで進める。limit は秒。 */
  clear(id: string, limit = 1500): SiteRun {
    const { g, bot } = this, t0 = g.tally.time, d0 = g.tally.deaths, r: SiteRun = { id, level: g.level, secs: 0, deaths: 0, done: false, bossSecs: 0 };
    let dead = d0, bossAt = 0, zone = -1, open = new Set<string>(), bad = new Set<string>(), aim = null as { x: number; y: number; id: string } | null, aimT = 0, navAt = -1, scanned = new Set<string>(), openAt = 0, none = false;
    let previous = '', committed = false;
    const sailed = new Set<string>();
    const below = MID_LIST.find(m => m.id === id)?.next?.[0];
    const marks = (): { x: number; y: number; id: string }[] => [...[...g.zone.marks].filter(([k]) => k !== 'bossgate' && !g.zone.packs.some((p) => p.boss && Math.hypot(p.x - g.zone.mark(k).x, p.y - g.zone.mark(k).y) < 260)).map(([k, p]) => ({ ...p, id: `見る:${g.zone.id}/${k}` })), ...g.zone.spots.filter((s) => s.kind === 'note' && !g.flags[`read:${s.data}`]).map((s) => ({ x: s.x, y: s.y, id: s.id }))].filter((m) => !this.seen.has(m.id));
    const boss = (): { x: number; y: number } | null => g.zone.packs.find((p) => p.boss && !g.flags[`slain:${p.boss}`]) ?? null;
    while (g.tally.time - t0 < limit * (this.fresh ? 1.6 : 1)) {
      // 主と相打ちになった後は、起き上がるまで待つ。前の場所のままで片付いたと数えないため。
      if (g.tally.deaths > dead) { dead = g.tally.deaths; bot.falls++; if (!this.fresh && this.lord(id) && dead - d0 >= 3) break; } // 三度退けられたら、同じ装備で挑み続けずに帰って鍛え直す
      if (g.hero.dead > 0) { this.tick(null, false, 30); continue; }
      if (below && g.zone.id === below) { r.done = true; break; }
      if (g.zone.id !== id) { if (this.hordeDue()) break; g.enter(id, g.flags[`post:${id}`] === 1 ? 'post' : 'in'); }
      if (g.zoneStamp !== zone) { zone = g.zoneStamp; aim = null; previous = ''; committed = false; none = false; bad = new Set(); navAt = -1; }
      // 水上から徒歩の経路を引くと、行ける場所が空になり、船上で探索済みになってしまう。
      // 網を取り損ねた時だけ帰りの便も試す。着いた岸で、あらためて道を調べる。
      if (g.mechState.aboard) {
        if (id === 'marsh') sailed.add(g.mechState.aboard === 1 ? 'pier' : 'lock');
        aim = null; navAt = -1; previous = ''; committed = false;
        this.tick(null);
        continue;
      }
      if (g.boss && !bossAt) bossAt = g.tally.time;
      if (g.tick % 30 === 0 || !aim) {
        const h = g.hero; if (this.explore) for (const m of marks()) if (m.id.startsWith('見る:') && Math.hypot(m.x - h.x, m.y - h.y) < 150) this.seen.add(m.id);
        const list = [...bot.todo(), ...(this.explore ? marks() : [])].filter((s) => !bad.has(s.id) && !sailed.has(s.id) && (this.explore || !s.id.endsWith('/wing')));
        if (navAt !== g.zone.navStamp || g.tick - openAt > 3600 || list.some(s => !scanned.has(s.id))) { scanned = new Set(list.map(s => s.id)); const f = new Flow(false, 60000); navAt = g.zone.navStamp; openAt = g.tick; f.begin(g.zone, h.x, h.y); f.step(g.zone, 1e9); open = new Set(list.filter((s) => { const p = g.zone.near(s.x, s.y, 5, 60); return f.dist(p.x, p.y) < 65535; }).map((s) => s.id)); }
        const options = list.filter(s => open.has(s.id) && (!this.fresh || this.known(s)));
        let near = options.sort((a, b) => Math.hypot(a.x - h.x, a.y - h.y) - Math.hypot(b.x - h.x, b.y - h.y))[0] ?? (this.fresh && !g.boss && (list.some((s) => open.has(s.id) && !this.known(s)) || (boss() && !this.known(boss()!))) ? (aim?.id.startsWith('端:') && !this.known(aim) ? aim : this.edge(bad)) : null);
        // 迂回中に二地点の直線距離の順位が入れ替わると、毎回折り返してどちらにも着かない。
        // すぐ元の目標を選び直した時だけ、今の目標が行ける間は歩き通す。75秒の上限はそのまま。
        if (aim && near && near.id !== aim.id) {
          if (near.id === previous && aimT <= 4) committed = true;
          if (committed && options.some(s => s.id === aim?.id)) near = aim;
        }
        if (!near && bad.size && !boss()) bad.clear(); // 行けなかった所を、もう一度試す
        if (!near && bad.size && this.g.zone.marks.has('bossgate') && !g.flags[`${id}/open`]) bad.clear();
        none = !near;
        if (near?.id !== aim?.id) { previous = aim?.id ?? ''; committed = false; aim = near; aimT = 0; }
      }
      if (this.fresh && g.tick % 15 === 0) this.see();
      if (this.fresh && !g.boss && g.tick % 30 === 0) this.look();
      if (aim && (aimT += 1 / 60) > 75) { bad.add(aim.id); aim = null; previous = ''; committed = false; aimT = 0; }
      // 巻上機のように、その場でしのぐ仕掛け。
      const hold = g.mechState.on ? { x: g.mechState.x, y: g.mechState.y } : null;
      // 下り階段を実際に使う。通行条件や待ち伏せが残っている時は一掃済みにしない。
      const stairs = below ? g.zone.portals.find(p => p.to === below) : undefined;
      if (stairs && !aim && !g.boss) {
        if (usablePortal(g, stairs)) { bad.clear(); navAt = -1; }
        this.tick(stairs, !usablePortal(g, stairs), 8);
        continue;
      }
      const b = boss(), end = g.flags[`slain:${this.lord(id)}`] || (!b && !aim && none && !hold && (!g.zone.marks.has('bossgate') || g.flags[g.zone.id + '/open']));
      if (end && !g.boss && (!aim || g.tally.time - t0 > limit * 0.8)) { if (this.lord(id) && g.zone.id === id && !g.flags[`done:${this.lord(id)}`]) buryBoss(g, this.lord(id)!); r.done = true; break; }
      if (hold && !g.boss) this.tick(hold, false, 60); else this.tick(g.boss ?? aim ?? b, !!aim && !g.boss && !/^(見る|端):/.test(aim.id), aim ? aim.id === 'clapper' ? 10 : 14 : 30);
    }
    bot.falls = r.done ? 0 : bot.falls;
    r.secs = Math.round(g.tally.time - t0); r.deaths = g.tally.deaths - d0; r.bossSecs = bossAt ? Math.round(g.tally.time - bossAt) : 0;
    this.sites.push(r); this.live?.(`== ${JSON.stringify(r)} 遊び${(g.tally.time / 60).toFixed(0)}分`);
    return r;
  }
  private readonly seen = new Set<string>();
  private readonly rooms = new Set<string>();
  /** 歩いて見えた所（区画ごと）。初めての人は、見えていない物の場所を知らない。広さは地図の霧が晴れる所と同じ（src/ui/map.ts）。 */
  private readonly sight = new Map<string, Uint8Array>();
  private known(p: { x: number; y: number }): boolean { return !!this.sight.get(this.g.zone.id)?.[Math.floor(p.x / CELL) + Math.floor(p.y / CELL) * MAP_N]; }
  private see(): void {
    const { zone, hero } = this.g; let m = this.sight.get(zone.id); if (!m) this.sight.set(zone.id, (m = new Uint8Array(MAP_N * MAP_N)));
    const cx = Math.floor(hero.x / CELL), cy = Math.floor(hero.y / CELL);
    for (let y = Math.max(0, cy - MAP_SEE); y <= Math.min(MAP_N - 1, cy + MAP_SEE); y++) for (let x = Math.max(0, cx - MAP_SEE); x <= Math.min(MAP_N - 1, cx + MAP_SEE); x++) if ((x - cx) ** 2 + (y - cy) ** 2 < MAP_SEE * MAP_SEE) m[x + y * MAP_N] = 1;
  }
  /** 歩いて行ける、いちばん近い未踏の端。 */
  private edge(bad: ReadonlySet<string>): { x: number; y: number; id: string } | null {
    const { zone, hero } = this.g, f = new Flow(false, 60000); f.begin(zone, hero.x, hero.y); f.step(zone, 1e9);
    let best: { x: number; y: number; id: string } | null = null, bd = 65535;
    for (let y = 0; y < MAP_N; y++) for (let x = 0; x < MAP_N; x++) { const p = { x: (x + 0.5) * CELL, y: (y + 0.5) * CELL }, d = f.dist(p.x, p.y), id = `端:${x},${y}`; if (d < bd && !this.known(p) && !bad.has(id)) { bd = d; best = { ...p, id }; } }
    return best;
  }
  /** 初めて入った部屋で、三秒だけ辺りを見る。 */
  private look(): void {
    const { g } = this, h = g.hero;
    for (const [k, p] of g.zone.marks) { const id = `${g.zone.id}/${k}`; if (this.rooms.has(id) || Math.hypot(p.x - h.x, p.y - h.y) > 170) continue; this.rooms.add(id); for (let i = 0; i < 180 && !g.boss; i++) this.tick(null); return; }
  }
  private lord(id: string): string | undefined { return g_lord(id); }
  hordeDue(): boolean { const { g } = this; return !!g.plan && g.plan.day === g.day && !g.flags[`horde:${g.day}`] && g.time > DUSK - 40; }

  /** 倒されて鍛え直したいのに鉄だけ足りない時は、人と同じく、いまの土地の商人から残滓で買う。 */
  private iron(): void {
    const { g } = this, land = LANDS.filter((l) => g.flags[`post:${l.id}`] === 1).at(-1)?.id, short = (): boolean => g.store.iron < g.store.dust * 0.3 && g.store.dust > 40;
    if (!land || !short()) return;
    g.enter(land, 'post');
    for (const p of g.zone.spots.filter((q) => q.kind === 'trade')) while (short()) { const w = wares(g, p.data!).find((q) => q.mats === 'iron'); if (!w || !buy(g, w)) break; }
  }
  /** 本拠地での身支度：鍛冶・建てる・直す。 */
  home(): void {
    const { g, bot, plan } = this;
    if (this.explore) this.desk += 120;
    if (bot.falls) this.iron();
    if (g.zone.id !== 'home') g.enter('home');
    // 倒されて戻った時は、人と同じく、罠より先に武器と防具へ素材を回す。
    if (!bot.falls || !g.structs.some((b) => b.kind === 'smithy' && b.hp > 0)) this.construct();
    if (g.structs.some((b) => b.kind === 'smithy' && b.hp > 0)) {
      const pref = [...plan.lines], aim = pref.map((l) => ({ blade: 'steel', weight: 'steel', string: 'steel', ash: 'fire', light: 'holy', rot: 'taint', bone: 'wall', wind: 'breath' } as Record<string, string>)[l]).filter(Boolean);
      const want = commissions(g).find((id) => { const u = UNIQUES[id]; return !g.found.has(id) && plan.skills.some(s => s === u.skill) && (u.kind !== 'weapon' || u.base === g.gear.weapon!.base || g.level > 8); });
      if (want) commission(g, want);
      // 鍛えられる拾い物を先に見る。良品を何本打っても、拾った二つの細工は付かない。
      const spare = () => Object.entries(forgeCost(g)).every(([m, n]) => g.store[m as 'wood'] >= n! * (bot.falls ? 1 : 3));
      const weight = (v: Virtue) => plan.want[v.like] ?? 1;
      const held = overlaps(g.gear).gifts;
      for (const { slot, kind } of SLOTS) {
        const it = g.gear[slot], base = kind === 'weapon' ? plan.fam : baseOf(kind);
        const old = it && g.level - it.level >= (kind === 'weapon' ? 2 : 4);
        const keep = it && (it.rank >= 2 || workedPlain(it) || it.virtues.some(id => VIRTUES[id].foundOnly));
        if (it && old && keep && afford(g.store, temperCost(g, it))) temper(g, it);
        else if (!keep && (!it || old || bot.falls && it.rank === 0) && (!it || spare())) {
          // 同じレベルの代わりが袋にある時はそちらを試す。二本目の指輪も細工が重ならないように。
          if (!g.items.some(q => q.level >= g.level && q.base === base && q.virtues.length)) {
            const possible = orders(base).filter(o => !held.has(o.gift.id) && o.aims.some(a => aim.includes(a.id)));
            const order = possible.sort((a, b) => weight(b.gift) - weight(a.gift))[0];
            if (order) {
              const a = order.aims.find(a => aim.includes(a.id))!;
              if (forge(g, base, a.id, undefined, order.gift.id)) held.add(order.gift.id);
            }
          }
        }
        if (!it || it.unique || it.level < g.level - 3) continue;
        if (workedPlain(it) && spare()) {
          const extra = inlays(it).filter(v => !held.has(v.id)).sort((a, b) => weight(b) - weight(a))[0];
          if (extra && inlay(g, it, extra.id)) held.add(extra.id);
        }
        if (affixRoom(it) > 0) {
          const a = AIMS.find(q => aim.includes(q.id) && canAim(q, kind));
          if (a) engrave(g, it, a.id);
        }
      }
    }
    if (bot.falls && this.hordeDue()) this.construct();
    bot.outfit();
    g.hero.hp = g.stats.hp; g.hero.flasks = g.stats.flask;
  }
  /** 灯のまわりに、道の側から置いていく。 */
  construct(): void {
    const { g } = this, L = g.zone.mark('lamp');
    repairAll(g);
    const has = (k: BuildKind): number => g.structs.filter((b) => b.kind === k).length;
    const put = (k: BuildKind, x: number, y: number, rot = 0): boolean => { for (let i = 0; i < 26; i++) { const a = i * 2.4, d = i * 7, px = x + Math.cos(a) * d, py = y + Math.sin(a) * d; if (!cannotBuild(g, k, px, py, rot)) return !!build(g, k, px, py, rot); } return false; };
    if (!has('smithy')) put('smithy', L.x + 250, L.y + 40);
    if (!has('smithy')) return;
    if (!has('herbs')) put('herbs', L.x - 170, L.y - 30);
    const roads = [0, 1, 2].map((i) => { const m = g.zone.mark(`road${i}`); return Math.atan2(m.y - L.y, m.x - L.x); });
    // 人が読める予告だけを使う。今夜の備えが間に合わない時は、次の寄せの前にも置く。
    const h = g.horde, sign = g.plan && g.plan.day - g.day <= 1 ? g.plan : null;
    const guest = h && comingCompany(h);
    const air = sign?.kind === 'crows' || guest?.mix.some(([id]) => id === 'crow');
    const ghosts = sign?.kind === 'wraiths' || guest?.mix.some(([id]) => id === 'wraith');
    const dogs = sign?.kind === 'dogs' || sign?.kind === 'hunt';
    const first: [BuildKind, number][] = air ? [['tower', 3]] : ghosts ? [['holylamp', 4]] : dogs ? [['tower', 1], ['spikes', 4]] : [];
    const want: [BuildKind, number][] = [...first, ['spikes', 6], ['ballista', 3], ['firepot', 5], ['holylamp', 2],
      ['tower', 1], ['spikes', 12], ['ballista', 6], ['firepot', 9], ['holylamp', 4], ['tower', 3]];
    // 打ち直す分を先に取る。ある物の材料が足りなくても、ほかを置ける場合がある。
    const spare = (k: BuildKind, times: number): boolean => afford(g.store, BUILDS[k].cost)
      && Object.entries(forgeCost(g)).every(([m, n]) => g.store[m as 'wood'] - ((BUILDS[k].cost as Record<string, number>)[m] ?? 0) >= n! * times);
    // 前もって分かる弓兵の列には、灯と道を結ぶ筋へ門を置く。弩からの射線は残す。
    if (sign?.kind === 'archers' || sign?.kind === 'march' || guest?.mix.some(([id]) => id === 'archer')) {
      const lanes = [...new Set([...(h && h.lull > 0 ? nextRoads(h) : sign?.roads ?? []), 0, 1, 2])];
      for (const road of lanes) {
        if (has('gate') >= 3 || !spare('gate', 2)) break;
        const a = roads[road];
        if (g.structs.some(q => q.kind === 'gate' && Math.cos(a - Math.atan2(q.y-L.y,q.x-L.x)) > 0.92)) continue;
        for (const d of [72,65,79,57,86,94,104,118,130,146,153,162]) {
          if (build(g,'gate',L.x+Math.cos(a)*d,L.y+Math.sin(a)*d,a+Math.PI/2)) break;
        }
      }
    }
    for (const [j, [k, n]] of want.entries()) while (has(k) < n && spare(k, j < first.length + 4 ? 1 : 3)) {
      const i = has(k), a = roads[i % 3] + (k === 'ballista' ? 0.35 : k === 'tower' ? -0.75 : 0);
      const d = k === 'ballista' ? 95 : k === 'tower' ? 110 : k === 'holylamp' ? 120 : 150 + Math.floor(i / 3) * 44;
      if (!put(k, L.x + Math.cos(a) * d, L.y + Math.sin(a) * d, k === 'ballista' ? roads[i % 3] : 0)) break;
    }
    if (h && h.lull > 0) {
      // 寄せの合間に、向きの外れた一基だけを回す。建て直しや資材の追加は行わない。
      const open = nextRoads(h);
      const b = g.structs.find(q => q.kind === 'ballista' && q.hp > 0 && open.every(k => Math.cos(q.rot - roads[k]) < 0.25));
      if (b) moveStructure(g, b, b.x, b.y, roads[open[0]]);
    }
  }
  /** 今夜の大群を守る（plan があれば、その日の夜まで進める）。 */
  night(): HordeRun | null {
    const { g } = this;
    this.home();
    if (!g.plan) return null;
    if (g.flags[`horde:${g.day}`]) { g.waitTo('dawn'); this.tick(null); } // 今夜の分が済んでいれば、次の日に呼ぶ
    if (g.plan.day !== g.day) g.callHorde();
    g.time = Math.max(g.time, HORDE_AT - 2);
    const L = g.zone.mark('lamp'), t0 = g.tally.time, kind = g.plan.kind, day = g.day, won0 = g.tally.hordes;
    let keep = 1, lv = 0;
    let bout = 0;
    for (let i = 0; i < 60 * 900; i++) {
      if (g.horde && g.horde.lull > 0 && bout === g.horde.bout) { bout++; this.construct(); }
      if (g.horde) { keep = g.horde.hp / g.horde.max; lv = g.horde.level; } else if (lv) break;
      this.tick(L, false, 60);
    }
    // 最後の一手で灯が消えた時も、画面と同じ決着後の値を使う。
    const record = g.lastDefense;
    if (!g.horde && record?.day === day && record.kind === kind) keep = record.hp / record.max;
    const r = { day, kind, level: lv, won: g.tally.hordes > won0, keep: Math.max(0, keep), secs: Math.round(g.tally.time - t0) };
    this.hordes.push(r); this.live?.(`== ${JSON.stringify(r)}`);
    for (let i = 0; i < 240; i++) this.tick(g.zone.mark('in'), false, 20);
    this.home();
    return r;
  }
  /** 夜の頼まれ事を一つ片づける。頼む人の所と本拠地を行き来する分は、身支度と同じだけ掛かると数える。 */
  private hunt(h: Hunt): void {
    const { g, bot } = this; this.home();
    for (let i = 0; i < 9 && !g.flags[`hunt:${h.id}`]; i++) { const t = talk(g, h.by); if (t.choose) choose(g, t, 0); }
    this.desk += READ([...h.ask, ...h.paid].join('')) + 20;
    for (let k = 0; k < 3 && !g.flags[`won:hunt/${h.id}`]; k++) {
      if (this.hordeDue()) this.night();
      const t0 = g.tally.time, d0 = g.tally.deaths, level = g.level; g.enter(h.land, g.flags[`post:${h.land}`] === 1 ? 'post' : 'in'); g.time = Math.max(g.time, DUSK + 5);
      if (!g.flags[`hunt:${h.id}`]) throw new Error(`頼み ${h.id} を引き受けられない`);
      while (g.tally.time - t0 < 300 && g.zone.id === h.land && !g.flags[`won:hunt/${h.id}`]) this.tick(g.foes.find((f) => f.hunt === h.id) ?? g.zone.mark(h.at), false, 30);
      bot.falls = 0; this.sites.push({ id: `夜:${h.id}`, level, secs: Math.round(g.tally.time - t0), deaths: g.tally.deaths - d0, done: !!g.flags[`won:hunt/${h.id}`], bossSecs: 0 });
      for (let i = 0; i < 300 && g.hero.dead > 0; i++) this.tick(null);
      if (g.time > DUSK) { g.waitTo('dawn'); this.tick(null); }
    }
    talk(g, h.by);
  }
  private stop(why: string): false { this.why = why; return false; }
  /** 最初から最後の主まで。 */
  /** 本編から奥の階に寄る時は、必ず途中の階で下り口まで歩く。sim:site は単一の試験用。 */
  private descend(id: string): boolean {
    const d = DEEP_LIST.find(q => q.id === id), mid = d && MID_LIST.find(q => q.up === d.up);
    if (!d || !mid || !this.g.flags['slain:' + g_lord(d.up!)]) return false;
    if (this.hordeDue()) this.night(); else this.home();
    if (!this.clear(mid.id, 600).done || this.g.zone.id !== d.id) return false;
    return this.clear(d.id).done;
  }

  campaign(limitDeaths = 60): boolean {
    const { g } = this;
    this.home();
    for (const land of LANDS) {
      if (!WORLD[land.id]) return this.stop(`${land.id} がない`);
      // 大群の日に切り上げたら、守った後で続きを見て回る。
      for (let k = 0; k < 4 && !this.clear(land.id, 1100).done; k++) if (this.hordeDue()) this.night();
      for (const s of small(land.id)) for (let k = 0; k < 3; k++) { if (this.hordeDue()) this.night(); if (this.clear(s, 500).done) break; }
      for (const s of land.sites) {
        for (let k = 0; k < 16 && !g.flags[`slain:${g_lord(s)}`]; k++) {
          if (g.tally.deaths > limitDeaths) return this.stop('倒れすぎた');
          if (this.hordeDue()) this.night(); else this.home();
          this.clear(s);
          // 二度続けて退けられたら、行ける奥の階を先に回り、段階と装備を上げて戻る。
          if (k >= 1 && !g.flags[`slain:${g_lord(s)}`]) { const d = DEEP_LIST.find((q) => g.flags[`slain:${g_lord(q.up!)}`] && !g.flags[`slain:${g_lord(q.id)}`] && q.level >= g.level - 6); if (d) this.descend(d.id); }
        }
        if (!g.flags[`slain:${g_lord(s)}`]) return this.stop(`${s} の主を倒せない`);
        // 奥の階は寄り道なので、全部を見て回る時だけ。
        const below = DEEP_LIST.find((d) => d.up === s)?.id;
        for (let k = 0; this.explore && below && k < 3 && !g.flags[`slain:${g_lord(below)}`]; k++) this.descend(below);
      }
      if (this.explore) for (const h of HUNTS) if (h.land === land.id) this.hunt(h);
      if (land.id !== 'city') for (let k = 0; k < 8 && g.nextLand(); k++) this.night();
      if (g.nextLand() && land.id !== 'city') return this.stop(`${land.id} の後の大群を守れない`);
    }
    return !!g.flags['slain:firstkeeper'];
  }
}
const READ = (t: string): number => t.length / 7 + 2;
const LORD: Record<string, string> = { gallows: 'headsman', fort: 'warden', swords: 'swordheap', bridge: 'rider', abbey: 'toller', inn: 'plague', tree: 'root', chapel: 'lampkeeper', quarry: 'quarry', valley: 'bones', tower: 'stargazer', manor: 'manor', crypt: 'reliquary', cathedral: 'firstkeeper', ...Object.fromEntries(DEEP_LIST.map((d) => [d.id, d.owner])) };
const g_lord = (id: string): string | undefined => LORD[id];
const small = (land: string): string[] => Object.keys(WORLD).filter((k) => WORLD[k].land === land && !LORD[k] && !MID_LIST.some((d) => d.id === k) && !LANDS.some((l) => l.id === k));
const baseOf = (kind: string): string => ({ head: 'hood', body: 'mail', hands: 'gauntlets', feet: 'boots', ring: 'ring', amulet: 'charm' } as Record<string, string>)[kind];
