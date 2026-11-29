// 第2段階：遠征・鉄・鍛冶場・浄化。設計書 §5・§6・§7。
//   - 騎士は廃村の瓦礫を漁って鉄を運び（最大 CARRY_MAX）、柵の内側に入ると蓄えに納める。
//   - 倒れると運んでいた物をその場に落とす。拾いに戻れる。
//   - 浄化していない場所には、昼も番人（アンデッド数体）がいる。祭壇に近づくと祭壇の主が現れる。
//   - 祭壇の主を倒して祭壇を壊すと浄化。その場所からは湧かず、住民が資材を回収し畑を作れる。
//   - 鍛冶場は三段。騎士が鉄を払って頼むと、鍛冶屋が半日かけて打つ。
import type { Game } from './game';
import type { Building, GearSlot, Site, Stock, Undead } from './types';
import type { UndeadKind } from '../art/pixels';
import { dist } from '../core/math';
import { RING_R } from './constants';
import { isStanding } from './buildings';
import { N_FREE, IRON_PER_PILE } from '../world/world';

/** 騎士が運べる鉄の量。 */
export const CARRY_MAX = 10;
/** 鍛冶屋が一つ打つのにかかる秒（昼の半分）。 */
export const FORGE_TIME = 180;
/** 祭壇を壊す・瓦礫を漁るのにかかる秒。 */
export const ALTAR_TIME = 4;
export const SALVAGE_TIME = 3;
/** 祭壇の主が起き上がる、祭壇からの距離。 */
export const LORD_WAKE = 80;

export interface GearDef {
  name: string;
  /** 打つのに要る鍛冶場の段階（0 = 初めから持っている）。 */
  tier: number;
  iron: number;
  /** 攻撃の倍率（剣）。 */
  dmg?: number;
  /** 骸骨兵の構えを崩す倍率（剣）。 */
  guardDmg?: number;
  /** 受ける傷の倍率（鎧）。 */
  take?: number;
  /** 盾で受けた時のスタミナの減りの倍率（盾）。 */
  block?: number;
  desc: string;
}

export const GEAR: Record<GearSlot, GearDef[]> = {
  sword: [
    { name: '古い剣', tier: 0, iron: 0, dmg: 1, desc: '聖堂に縛られた時から携えている剣。' },
    { name: '鉄の剣', tier: 1, iron: 8, dmg: 1.25, desc: '攻撃 +25%。' },
    { name: '鍛えた長剣', tier: 3, iron: 15, dmg: 1.5, guardDmg: 1.4, desc: '攻撃 +50%。骸骨兵の構えを崩しやすい。' },
  ],
  armor: [
    { name: '古い鎧', tier: 0, iron: 0, take: 1, desc: '傷だらけの鎧。' },
    { name: '鎖帷子', tier: 2, iron: 10, take: 0.8, desc: '受ける傷 -20%。' },
    { name: '板金鎧', tier: 3, iron: 18, take: 0.65, desc: '受ける傷 -35%。' },
  ],
  shield: [
    { name: '古い盾', tier: 0, iron: 0, block: 1, desc: '縁の欠けた盾。' },
    { name: '補強した盾', tier: 2, iron: 8, block: 0.7, desc: '盾で受けた時のスタミナの減りが少ない。' },
  ],
};

export const SLOT_NAMES: Record<GearSlot, string> = { sword: '剣', armor: '鎧', shield: '盾' };

/** 鍛冶場の増築（to 段目へ）の費用。 */
export const SMITHY_UPGRADE: Record<number, Partial<Stock>> = { 2: { stone: 30, iron: 10 }, 3: { stone: 40, iron: 20 } };
export const SMITHY_UPGRADE_WORK = 50;

// ---- 鍛冶場 ----

/** 立っている鍛冶場（なければ undefined）。 */
export function smithy(g: Game): Building | undefined {
  return g.buildings.find((b) => b.type === 'smithy' && b.progress >= 1);
}

export function smithyTier(g: Game): number {
  const s = smithy(g);
  return s && isStanding(s) ? s.tier ?? 1 : 0;
}

export function hasBlacksmith(g: Game): boolean {
  return g.residents.some((r) => r.alive && r.job === 'blacksmith' && r.age >= 15);
}

/** 打てるか。打てない理由を返す（打てるなら null）。 */
export function forgeBlocker(g: Game, slot: GearSlot, level: number): string | null {
  const def = GEAR[slot][level];
  if (g.knight.gear[slot] >= level) return '持っている';
  if (smithyTier(g) < def.tier) return `鍛冶場が${def.tier}段目になれば打てる`;
  if (g.forge) return 'いま打っている物がある';
  if (!hasBlacksmith(g)) return '鍛冶屋がいない';
  if (g.stock.iron < def.iron) return '鉄が足りない';
  return null;
}

export function orderForge(g: Game, slot: GearSlot, level: number): void {
  const def = GEAR[slot][level];
  g.addStock('iron', -def.iron);
  g.forge = { slot, level, t: 0, total: FORGE_TIME };
  g.addLog(`鍛冶屋に${def.name}を頼んだ。（鉄 -${def.iron}）`, 'info');
}

/** 鍛冶屋が働いた分だけ進める。打ち上がったら true。 */
export function forgeWork(g: Game, dt: number): boolean {
  const f = g.forge;
  if (!f) return false;
  f.t += dt;
  if (f.t < f.total) return false;
  const def = GEAR[f.slot][f.level];
  g.knight.gear[f.slot] = Math.max(g.knight.gear[f.slot], f.level);
  g.forge = null;
  g.addLog(`${def.name}が打ち上がった。騎士の身に着けた。`, 'good', true);
  g.toasts.push(`${def.name}が打ち上がった。（${def.desc}）`);
  return true;
}

// ---- 運ぶ・落とす・納める ----

export function carried(g: Game): number {
  return g.knight.carrying.iron ?? 0;
}

/** 倒れた時：運んでいた物をその場に落とす。 */
export function dropCarried(g: Game): void {
  const k = g.knight;
  for (const [res, amt] of Object.entries(k.carrying) as [keyof Stock, number][]) {
    if (!amt) continue;
    g.drops.push({ id: g.id(), x: k.x, y: k.y, res, amt });
    g.addLog(`運んでいた鉄 ${amt} を、倒れた場所に落とした。`, 'bad');
  }
  k.carrying = {};
}

/** 落とした物を拾う。拾えた量を返す。 */
export function pickDrop(g: Game, id: number): string {
  const d = g.drops.find((o) => o.id === id);
  if (!d) return '';
  const room = CARRY_MAX - carried(g);
  if (room <= 0) return 'これ以上は持てない。';
  const take = Math.min(room, d.amt);
  d.amt -= take;
  g.knight.carrying.iron = carried(g) + take;
  if (d.amt <= 0) g.drops = g.drops.filter((o) => o !== d);
  g.play('pick_up', d.x, d.y);
  return `鉄を拾った。（運んでいる鉄 ${carried(g)}/${CARRY_MAX}）`;
}

function depositIfHome(g: Game): void {
  const k = g.knight;
  if (k.dead || !carried(g)) return;
  if (dist(k.x, k.y, g.world.vx, g.world.vy) > RING_R - 8) return;
  const n = carried(g);
  g.addStock('iron', n);
  k.carrying = {};
  g.play('pick_up', k.x, k.y);
  g.addLog(`持ち帰った鉄を村の蓄えに納めた。（鉄 +${n}）`, 'good');
  g.addFx({ kind: 'text', x: k.x, y: k.y, z: 34, life: 1.4, text: `鉄 +${n}` });
}

// ---- 瓦礫 ----

export function pileLeft(g: Game, i: number): number {
  return g.piles[i] ?? 0;
}

export function startSalvage(g: Game, i: number): string | null {
  if (pileLeft(g, i) <= 0) return 'もう何も残っていない。';
  if (carried(g) >= CARRY_MAX) return `これ以上は持てない。（鉄 ${CARRY_MAX}/${CARRY_MAX}）`;
  g.knight.channel = { kind: 'salvage', id: i, t: 0, total: SALVAGE_TIME };
  return null;
}

function finishSalvage(g: Game, i: number): void {
  const p = g.world.piles[i];
  const take = Math.min(pileLeft(g, i), IRON_PER_PILE, CARRY_MAX - carried(g));
  if (take <= 0) return;
  g.piles[i] -= take;
  g.knight.carrying.iron = carried(g) + take;
  g.play('pick_up', p.x, p.y);
  g.addFx({ kind: 'text', x: p.x, y: p.y, z: 20, life: 1.4, text: `鉄 +${take}` });
  g.toasts.push(`瓦礫から鉄を掘り出した。（運んでいる鉄 ${carried(g)}/${CARRY_MAX}）`);
  const site = g.world.sites[p.siteId];
  if (site && g.world.piles.every((q, j) => q.siteId !== p.siteId || g.piles[j] <= 0)) g.addLog(`${site.name}の鉄は掘り尽くした。`, 'info', true);
}

// ---- 祭壇 ----

/** 祭壇を壊せるか（主を倒した日のうち）。 */
export function canBreakAltar(g: Game, s: Site): boolean {
  if (s.purified) return false;
  const st = g.siteState[s.id];
  return st.lordDownDay === g.clock.day && !lordOf(g, s.id);
}

export function startBreakAltar(g: Game, s: Site): void {
  g.knight.channel = { kind: 'altar', id: s.id, t: 0, total: ALTAR_TIME };
}

export function purify(g: Game, s: Site): void {
  s.purified = true;
  const st = g.siteState[s.id];
  st.wood = s.kind === 'ruin' ? 60 : 20;
  st.stone = s.kind === 'ruin' ? 80 : 40;
  for (const u of g.undead) if (u.leash === s.id && u.deadT <= 0) u.burnT = Math.max(u.burnT, 0.01);
  g.play('bell_dawn');
  g.shake = Math.max(g.shake, 0.5);
  g.addFx({ kind: 'heal', x: s.altarX, y: s.altarY, z: 10, life: 2 });
  g.addLog(`${s.name}の穢れた祭壇を砕いた。この地からは、もう死者は湧かない。`, 'good', true);
  g.banner = { text: '浄化', sub: `${s.name}は静まった。住民が資材を拾いに来られる。`, t: 0 };
}

function finishChannel(g: Game): void {
  const c = g.knight.channel!;
  g.knight.channel = null;
  if (c.kind === 'salvage') finishSalvage(g, c.id);
  else {
    const s = g.world.sites[c.id];
    if (s && canBreakAltar(g, s)) purify(g, s);
  }
}

/** 作業を進める（knight.ts から毎 tick）。動く・斬る・避けると止まる。 */
export function updateChannel(g: Game, dt: number, interrupted: boolean): void {
  const c = g.knight.channel;
  if (!c) return;
  if (interrupted || g.knight.dead) {
    g.knight.channel = null;
    return;
  }
  const prev = c.t;
  c.t += dt;
  if (Math.floor(prev / 0.6) !== Math.floor(c.t / 0.6)) g.play(c.kind === 'altar' ? 'wall_hit' : 'build', g.knight.x, g.knight.y, 0.5);
  if (c.t >= c.total) finishChannel(g);
}

// ---- 番人と祭壇の主 ----

export function lordOf(g: Game, siteId: number): Undead | undefined {
  return g.undead.find((u) => u.kind === 'altarlord' && u.leash === siteId && u.deadT <= 0 && u.burnT <= 0);
}

/** 場所の強さ：村から遠いほど強い（0.8..1.4）。 */
export function sitePower(g: Game, s: Site): number {
  const d = dist(s.x, s.y, g.world.vx, g.world.vy);
  return 0.8 + 0.6 * Math.max(0, Math.min(1, (d - 520) / 930));
}

/** 番人が離れない範囲（場所の中心から）。 */
export function leashRadius(s: Site): number {
  return s.r + 50;
}

function spawnAt(g: Game, kind: UndeadKind, x: number, y: number, siteId: number, power = 1): Undead | null {
  if (kind !== 'wraith' && g.world.nav[g.world.cellOf(x, y)] !== N_FREE) return null;
  const u = g.spawnUndead(kind, x, y, siteId);
  u.leash = siteId;
  if (power !== 1) {
    u.maxHp = Math.round(u.maxHp * power);
    u.hp = u.maxHp;
    u.power = power;
  }
  return u;
}

/** 祭壇の主が呼ぶ配下。 */
export function summonMinions(g: Game, lord: Undead): void {
  const s = g.world.sites[lord.leash!];
  const n = (lord.power ?? 1) > 1.1 ? 3 : 2;
  for (let i = 0; i < n; i++) {
    for (let t = 0; t < 8; t++) {
      const a = g.rng.range(0, Math.PI * 2), d = g.rng.range(18, 34);
      if (spawnAt(g, 'zombie', lord.x + Math.cos(a) * d, lord.y + Math.sin(a) * d, s.id)) break;
    }
  }
  g.addFx({ kind: 'text', x: lord.x, y: lord.y, z: 44, life: 1.6, text: '配下を呼んだ', color: '#b8c890' });
  g.play('undead_groan', lord.x, lord.y, 1.2);
}

function updateSites(g: Game): void {
  const k = g.knight;
  if (k.dead) return;
  const day = g.clock.day;
  for (const s of g.world.sites) {
    if (s.purified) continue;
    const st = g.siteState[s.id];
    const dSite = dist(k.x, k.y, s.x, s.y);
    // 番人：近づいた日に一度だけ出る。前の日の番人は土に還る。
    if (dSite < s.r + 110 && st.guardDay !== day) {
      st.guardDay = day;
      for (const u of g.undead) if (u.leash === s.id && u.kind !== 'altarlord' && u.deadT <= 0) u.deadT = 2.4;
      const n = Math.min(5, 2 + Math.floor(day / 3));
      for (let i = 0; i < n; i++) {
        const kind: UndeadKind = day >= 4 && g.rng.chance(0.35) ? 'skeleton' : 'zombie';
        for (let t = 0; t < 10; t++) {
          const a = g.rng.range(0, Math.PI * 2), d = g.rng.range(s.r * 0.2, s.r * 0.7);
          if (spawnAt(g, kind, s.x + Math.cos(a) * d, s.y + Math.sin(a) * d, s.id)) break;
        }
      }
    }
    // 祭壇の主：祭壇に近づくと現れる（倒した日のうちは現れない）。
    if (dist(k.x, k.y, s.altarX, s.altarY) < LORD_WAKE && st.lordDownDay !== day && !lordOf(g, s.id)) {
      const lord = spawnAt(g, 'altarlord', s.altarX, s.altarY + 14, s.id, sitePower(g, s)) ?? spawnAt(g, 'altarlord', s.altarX, s.altarY, s.id, sitePower(g, s));
      if (lord) {
        g.play('wraith_shriek', lord.x, lord.y, 1.2);
        g.shake = Math.max(g.shake, 0.4);
        g.addLog(`${s.name}の祭壇から、祭壇の主が起き上がった。`, 'bad');
        g.addFx({ kind: 'text', x: lord.x, y: lord.y, z: 48, life: 2, text: '祭壇の主', color: '#c8b0a0' });
      }
    }
  }
}

/** 祭壇の主が倒れた。 */
export function onLordDown(g: Game, u: Undead): void {
  const s = g.world.sites[u.leash!];
  if (!s) return;
  g.siteState[s.id].lordDownDay = g.clock.day;
  g.addLog(`${s.name}の祭壇の主を討った。今のうちに祭壇を壊せ。`, 'good', true);
  g.toasts.push('祭壇の主を討った。祭壇を調べて壊せ（今日のうちに）。');
}

// ---- 浄化した場所の畑 ----

/** 柵の外の畑（浄化した場所に作った物）か。 */
export function isOutsideFarm(g: Game, b: Building): boolean {
  return b.type === 'farm' && dist(b.x, b.y, g.world.vx, g.world.vy) > RING_R + 20;
}

/** 夜明け：昨夜アンデッドが出ていれば、柵の外の畑が荒らされることがある。 */
export function trampleOutsideFarms(g: Game, spawned: number): void {
  if (spawned <= 0) return;
  for (const b of g.buildings) {
    if (!isOutsideFarm(g, b) || b.progress < 1) continue;
    if (!g.rng.chance(0.3)) continue;
    b.growth = Math.max(0, (b.growth ?? 0) - 0.6);
    b.hp = Math.max(1, b.hp - b.maxHp * 0.4);
    const s = g.world.sites.find((o) => dist(o.x, o.y, b.x, b.y) < o.r + 80);
    g.addLog(`${s ? s.name + 'の' : '柵の外の'}畑が、夜のうちに荒らされていた。`, 'bad');
  }
}

export function update(g: Game): void {
  depositIfHome(g);
  updateSites(g);
}
