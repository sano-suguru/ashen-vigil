// F キー：調べる・拾う・話す。近くの対象を選び、対話を開く。
import type { Game } from './game/game';
import type { Building, Resident, BuildingType, Drop, Site, GearSlot } from './game/types';
import type { UI, DialogOption } from './ui/ui';
import { BUILD_DEFS, CHOOSABLE, costText, isStanding, isWall } from './game/buildings';
import { priorityBlocker, canAfford, priorityCost, priorityName } from './game/village';
import { GEAR, SLOT_NAMES, canBreakAltar, forgeBlocker, lordOf, orderForge, pickDrop, pileLeft, smithyTier, startBreakAltar, startSalvage, hasBlacksmith, SMITHY_UPGRADE } from './game/expedition';
import { personLabel, pickLine } from './game/lines';
import { eat, priestHeal } from './game/knight';
import { acceptWanderer, refuseWanderer } from './game/residents';
import { JOB_NAMES } from './game/lines';
import { dist } from './core/math';

export type Target =
  | { kind: 'resident'; r: Resident }
  | { kind: 'building'; b: Building }
  | { kind: 'wanderer' }
  | { kind: 'drop'; d: Drop }
  | { kind: 'pile'; i: number; x: number; y: number }
  | { kind: 'altar'; s: Site };

export interface InteractHooks {
  rest: () => void;
  beginPlacing: (r: Resident) => void;
}

function buildingReach(k: { x: number; y: number }, b: Building): number {
  if (isWall(b.type)) return dist(k.x, k.y, b.x, b.y) - b.w / 2;
  const dx = Math.max(0, Math.abs(k.x - b.x) - b.w / 2), dy = Math.max(0, Math.abs(k.y - b.y) - b.d / 2);
  return Math.hypot(dx, dy);
}

export function findTarget(g: Game): Target | null {
  const k = g.knight;
  if (k.dead) return null;
  if (k.channel) return null;
  if (g.wanderer && dist(k.x, k.y, g.wanderer.x, g.wanderer.y) < 34) return { kind: 'wanderer' };
  let best: Target | null = null, bd = 22;
  for (const d of g.drops) {
    const dd = dist(k.x, k.y, d.x, d.y);
    if (dd < bd) { bd = dd; best = { kind: 'drop', d }; }
  }
  if (best) return best;
  bd = 20;
  g.world.piles.forEach((p, i) => {
    if (pileLeft(g, i) <= 0) return;
    const dd = dist(k.x, k.y, p.x, p.y);
    if (dd < bd) { bd = dd; best = { kind: 'pile', i, x: p.x, y: p.y }; }
  });
  if (best) return best;
  for (const s of g.world.sites) {
    if (s.purified || dist(k.x, k.y, s.altarX, s.altarY) > 34) continue;
    return { kind: 'altar', s };
  }
  bd = 26;
  for (const r of g.residents) {
    if (!r.alive || r.inside != null) continue;
    const d = dist(k.x, k.y, r.x, r.y);
    if (d < bd) { bd = d; best = { kind: 'resident', r }; }
  }
  if (best) return best;
  bd = 12;
  for (const b of g.buildings) {
    if (b.progress <= 0) continue;
    const d = buildingReach(k, b);
    if (d < bd) { bd = d; best = { kind: 'building', b }; }
  }
  return best;
}

export function promptText(t: Target): { x: number; y: number; z: number; text: string } {
  if (t.kind === 'wanderer') return { x: 0, y: 0, z: 0, text: 'F：流れ者と話す' };
  if (t.kind === 'drop') return { x: t.d.x, y: t.d.y, z: 14, text: `F：落とした鉄を拾う（${t.d.amt}）` };
  if (t.kind === 'pile') return { x: t.x, y: t.y, z: 18, text: 'F：瓦礫を漁る' };
  if (t.kind === 'altar') return { x: t.s.altarX, y: t.s.altarY, z: 30, text: 'F：穢れた祭壇を調べる' };
  if (t.kind === 'resident') return { x: t.r.x, y: t.r.y, z: 30, text: `F：${t.r.name}と話す` };
  return { x: t.b.x, y: t.b.y, z: 20, text: `F：${BUILD_DEFS[t.b.type].name}を調べる` };
}

export function interact(g: Game, ui: UI, t: Target, hooks: InteractHooks): void {
  g.play('ui_open');
  if (t.kind === 'wanderer') return talkWanderer(g, ui);
  if (t.kind === 'drop') { ui.toast(pickDrop(g, t.d.id)); return; }
  if (t.kind === 'pile') {
    const why = startSalvage(g, t.i);
    if (why) ui.toast(why);
    return;
  }
  if (t.kind === 'altar') return inspectAltar(g, ui, t.s);
  if (t.kind === 'resident') return talkResident(g, ui, t.r, hooks);
  return inspectBuilding(g, ui, t.b, hooks);
}

function inspectAltar(g: Game, ui: UI, s: Site): void {
  const body = [`${s.name}の奥に据えられた、穢れた祭壇。黒い染みが石を伝い、刻まれた輪が病んだ光を放っている。`];
  const opts: DialogOption[] = [];
  if (canBreakAltar(g, s)) {
    body.push('主は斃れた。いまなら祭壇を砕ける。');
    opts.push({ label: '祭壇を壊す', note: '（しばらく手が離せない）', action: () => { startBreakAltar(g, s); close(ui, g); } });
  } else if (lordOf(g, s.id)) {
    body.push('祭壇の主が立ちはだかっている。主を討たねば、祭壇には触れられない。');
  } else {
    body.push('近づけば、祭壇の主が起き上がるだろう。');
  }
  opts.push({ label: '立ち去る', action: () => close(ui, g) });
  ui.dialog('穢れた祭壇', body, opts);
}

/** 鍛冶場：武具を頼む。 */
function smithyOptions(g: Game, ui: UI, b: Building, body: string[]): DialogOption[] {
  const tier = smithyTier(g);
  body.push(`段階：${['', '一', '二', '三'][tier] ?? '一'}段目${b.upgrade ? `（${['', '', '二', '三'][b.upgrade.to]}段目へ増築中 ${Math.floor(b.upgrade.progress * 100)}%）` : ''}　蓄えの鉄：${Math.floor(g.stock.iron)}`);
  if (tier < 3 && !b.upgrade) body.push(`増築は掲示板で選ぶ。（${['', '', '二', '三'][tier + 1]}段目：${costText(SMITHY_UPGRADE[tier + 1])}）`);
  if (!hasBlacksmith(g)) body.push('鍛冶屋がいない。');
  if (g.forge) {
    const f = g.forge;
    body.push(`鍛冶屋が${GEAR[f.slot][f.level].name}を打っている。（${Math.floor((f.t / f.total) * 100)}%・昼のうちだけ進む）`);
  }
  const k = g.knight;
  body.push(`身に着けた物：${(['sword', 'armor', 'shield'] as GearSlot[]).map((sl) => GEAR[sl][k.gear[sl]].name).join('・')}`);
  const opts: DialogOption[] = [];
  for (const slot of ['sword', 'armor', 'shield'] as GearSlot[]) {
    GEAR[slot].forEach((def, level) => {
      if (level === 0 || k.gear[slot] >= level) return;
      const why = forgeBlocker(g, slot, level);
      opts.push({
        label: `${def.name}を頼む`,
        note: `　${SLOT_NAMES[slot]}・鉄${def.iron}・${def.desc}${why ? `　― ${why}` : ''}`,
        disabled: !!why,
        action: () => {
          orderForge(g, slot, level);
          g.play('ui_select');
          ui.toast(`鍛冶屋に${def.name}を頼んだ。昼のうちに、半日ほどで打ち上がる。`);
          ui.closeModal();
        },
      });
    });
  }
  return opts;
}

function close(ui: UI, g: Game): void {
  g.play('ui_close');
  ui.closeModal();
}

function talkWanderer(g: Game, ui: UI): void {
  const w = g.wanderer!;
  const fed = g.living.length + 1;
  ui.dialog(`流れ者　${w.name}`, [
    `${JOB_NAMES[w.job]}だという、${w.age}歳の${w.sex === 'm' ? '男' : '女'}。`,
    `「${w.story}」`,
    `受け入れれば働き手が増えるが、食い扶持も増える。（食料 ${Math.floor(g.stock.food)}・住民 ${fed - 1}人）`,
  ], [
    { label: '村に迎え入れる', action: () => { acceptWanderer(g); close(ui, g); } },
    { label: '追い返す', action: () => { refuseWanderer(g); close(ui, g); } },
    { label: 'まだ決めない', action: () => close(ui, g) },
  ]);
}

function talkResident(g: Game, ui: UI, r: Resident, hooks: InteractHooks): void {
  const line = pickLine(g.rng, { job: r.job, age: r.age, night: g.night, hungry: r.satiety < 30, hurt: r.hp < 50, grieving: false });
  const opts: DialogOption[] = [];
  if (r.job === 'watchman' && r.age >= 15) {
    opts.push({ label: '持ち場を指す', note: '（次に左クリックした所）', action: () => { ui.closeModal(); hooks.beginPlacing(r); } });
    if (r.postX != null) opts.push({ label: '持ち場を門に戻す', action: () => { r.postX = r.postY = null; ui.toast(`${r.name}は門の持ち場に戻る。`); close(ui, g); } });
  }
  if (r.job === 'priest' && r.age >= 15) {
    const ch = g.chapel;
    const nearChapel = ch && isStanding(ch) && dist(r.x, r.y, ch.doorX, ch.doorY) < 90;
    opts.push({
      label: '傷を診てもらう',
      disabled: !nearChapel,
      note: nearChapel ? '' : '（聖堂のそばでなければできない）',
      action: () => { ui.toast(priestHeal(g)); close(ui, g); },
    });
  }
  opts.push({ label: '住民手帳で見る', action: () => ui.notebook(g, r.id) });
  opts.push({ label: '立ち去る', action: () => close(ui, g) });
  const status: string[] = [];
  if (r.hp < 50) status.push('傷を負っている');
  if (r.satiety < 30) status.push('飢えている');
  ui.dialog(`${r.name}　${personLabel(r.age, r.job, r.sex)}・${Math.floor(r.age)}歳`, [`「${line}」`, ...(status.length ? [`（${status.join('・')}）`] : [])], opts);
}

function inspectBuilding(g: Game, ui: UI, b: Building, hooks: InteractHooks): void {
  const def = BUILD_DEFS[b.type];
  if (b.type === 'noticeboard') return priorityBoard(g, ui);
  const body: string[] = [def.desc];
  if (b.progress < 1) body.push(`建設中（${Math.floor(b.progress * 100)}%）`);
  else if (b.maxHp < 9000) {
    const pct = Math.round((b.hp / b.maxHp) * 100);
    body.push(b.broken ? '壊れていて使えない。大工が直すのを待つしかない。' : `傷み具合：${pct >= 95 ? 'しっかりしている' : pct >= 70 ? '少し傷んでいる' : pct >= 40 ? 'ひどく傷んでいる' : '今にも崩れそうだ'}（${pct}%）`);
  }
  if (b.type === 'farm') body.push(`実り：${Math.floor((b.growth ?? 0) * 100)}%`);
  if (b.occupants.length) {
    const names = b.occupants.map((id) => g.resident(id)).filter((r): r is Resident => !!r).map((r) => `${r.name}（${personLabel(r.age, r.job, r.sex)}）`);
    body.push(`中にいる者：${names.join('、')}`);
  } else if (b.type === 'house' || b.type === 'chapel' || b.type === 'storehouse') body.push('中には誰もいない。');
  if (b.type === 'house') {
    const dwellers = g.residents.filter((r) => r.alive && r.homeId === b.id).map((r) => r.name);
    body.push(`住んでいる者：${dwellers.length ? dwellers.join('、') : 'なし'}`);
  }
  const opts: DialogOption[] = [];
  const usable = isStanding(b);
  if (b.type === 'smithy' && usable) opts.push(...smithyOptions(g, ui, b, body));
  if ((b.type === 'chapel' || b.type === 'storehouse') && usable) {
    opts.push({ label: '食料を口にする', note: `（食料 ${Math.floor(g.stock.food)}）`, action: () => { ui.toast(eat(g)); close(ui, g); } });
  }
  if (b.type === 'chapel' && usable) {
    const priest = g.residents.find((r) => r.alive && r.job === 'priest' && r.age >= 15 && (r.inside === b.id || dist(r.x, r.y, b.doorX, b.doorY) < 90));
    opts.push({
      label: '司祭に傷を診てもらう',
      disabled: !priest,
      note: priest ? '' : '（司祭が近くにいない）',
      action: () => { ui.toast(priestHeal(g)); close(ui, g); },
    });
  }
  if ((b.type === 'chapel' || b.type === 'house') && usable) {
    opts.push({
      label: '夕方まで休む',
      disabled: g.night,
      note: g.night ? '（夜は休めない）' : '',
      action: () => { ui.closeModal(); hooks.rest(); },
    });
  }
  opts.push({ label: '立ち去る', action: () => close(ui, g) });
  ui.dialog(def.name, body, opts);
}

function priorityBoard(g: Game, ui: UI): void {
  const body = ['村の大工に、次に何を建てるかを示す。示せるのは一つだけ。他のことは住民に任せる。'];
  body.push(`いまの優先：${g.priority ? priorityName(g, g.priority) : 'なし（住民に任せる）'}`);
  body.push(`蓄え：木材 ${Math.floor(g.stock.wood)}・石 ${Math.floor(g.stock.stone)}・鉄 ${Math.floor(g.stock.iron)}`);
  const pending = g.buildings.filter((b) => b.progress < 1 || b.upgrade).map((b) => (b.upgrade ? '鍛冶場の増築' : BUILD_DEFS[b.type].name));
  if (pending.length) body.push(`建設中：${pending.join('、')}`);
  const opts: DialogOption[] = CHOOSABLE.map((t: BuildingType) => {
    const blocker = priorityBlocker(g, t);
    const afford = canAfford(g, t);
    return {
      label: `${priorityName(g, t)}${g.priority === t ? '（選択中）' : ''}`,
      note: `　${costText(priorityCost(g, t))}${blocker ? `　― ${blocker}` : !afford ? '　― 資材が足りない' : ''}`,
      disabled: !!blocker,
      action: () => {
        g.priority = t;
        g.play('ui_select');
        ui.toast(`次は${priorityName(g, t)}に取りかかるよう伝えた。`);
        ui.closeModal();
      },
    };
  });
  opts.push({ label: '住民に任せる', action: () => { g.priority = null; ui.toast('建てる物は住民に任せた。'); ui.closeModal(); } });
  opts.push({ label: '立ち去る', action: () => close(ui, g) });
  ui.dialog('掲示板', body, opts);
}
