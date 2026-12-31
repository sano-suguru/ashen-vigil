// 技を使えるようになる段階。武器の技はその武器を持っている間だけ、力の技はいつでも使える。
import type { Game } from './game';
import type { Family, Item, SkillSlot } from './types';
import { familyOf } from './gear';
import { WEAPONS } from './weapons';
import { RIM_TIME } from './handling';
import { actionRate, SKILL_IDS, SKILLS } from './skills';

const AT: Record<string, number> = {
  lunge: 1, bash: 3, whirl: 6, riposte: 10, leap: 3, wave: 1, sweep: 6, warcry: 10, pierce: 1, hurl: 3, vault: 6, flurry: 10, crush: 1, toll: 3, break: 6, tremor: 10,
  volley: 1, longshot: 3, snare: 6, rain: 10, sending: 1, orbit: 3, rope: 6, knell: 10,
  oil: 1, torch: 1, firewalk: 5, keg: 9, smoke: 12, smite: 1, nova: 4, aegis: 8, hammers: 13, warden: 17, raise: 1, lance: 1, mire: 5, bones: 8, corpseburst: 11, shadow: 15, shroud: 19,
};
export const learnAt = (id: string): number => AT[id];
export const knows = (g: Game, id: string): boolean => g.level >= AT[id] || !!g.flags[`learn:${id}`];
/** 段階ごとの、技を入れられる欄の数。 */
export const skillSlots = (level: number): number => (level >= 14 ? 6 : level >= 8 ? 5 : level >= 4 ? 4 : level >= 2 ? 3 : 2);
/** 欄から外した切り替えの技は、そこで切れる（外したまま体力が減り続けるのを防ぐ）。 */
export function dropUnusedToggles(g: Game): void { for (const id in g.toggles) if (!g.skillBar.some((s) => s?.id === id)) delete g.toggles[id]; }
export function setSkill(g: Game, slot: number, id: string | null): void {
  if (slot >= skillSlots(g.level)) return;
  if (!id) { g.skillBar[slot] = null; dropUnusedToggles(g); g.refresh(); return; }
  if (!SKILLS[id] || !knows(g, id)) return;
  const was = g.skillBar.findIndex((s) => s?.id === id);
  if (was >= 0) { const t = g.skillBar[slot]; g.skillBar[slot] = g.skillBar[was]; g.skillBar[was] = t; } else g.skillBar[slot] = { id };
  dropUnusedToggles(g);
  g.refresh();
}

const armed = (q: SkillSlot | null) => !!q && SKILLS[q.id].fam in WEAPONS;

/** 持ち替える前に袋からも確かめられる。今の力は位置を動かさず、前に使った武器の技を先に戻す。 */
export function skillsWith(g: Game, fam: Family): (SkillSlot | null)[] {
  if (fam === g.family()) return g.skillBar.slice();
  return changedArts(g, fam);
}

function changedArts(g: Game, fam: Family): (SkillSlot | null)[] {
  const saved = g.weaponArts[fam];
  const bar = g.skillBar.map((q, i) => {
    if (q && !armed(q)) return q;
    // 教わった技を外した時に空いた欄にも、元の武器を持てば技が戻る。
    return saved?.[i] ?? null;
  });
  // 初めての武器、または力から武器の技に替えた欄。後の欄に戻す技を先に取らない。
  const available = SKILL_IDS.filter(id => SKILLS[id].fam === fam && knows(g, id) && !bar.some(q => q?.id === id));
  for (const [i, q] of g.skillBar.entries()) {
    if (!q || bar[i] || saved?.[i] === null) continue;
    const at = available.findIndex(id => learnAt(id) === learnAt(q.id));
    const id = available.splice(Math.max(0, at), 1)[0];
    if (id) bar[i] = { id };
  }
  return bar;
}

export function switchWeapon(g: Game, weapon: Item | undefined, skills?: Game['skillBar']): void {
  const old = familyOf(weapon), fam = g.family(), h = g.hero;
  if (old !== fam) {
    // 空けていた欄と、まだ開いていなかった欄を区別する。後から開いた欄には新しい技を入れられる。
    const layout: Record<number, SkillSlot | null> = {};
    for (let i = 0; i < skillSlots(g.level); i++) {
      const q = g.skillBar[i];
      if (!q || SKILLS[q.id].fam === old) layout[i] = q;
    }
    g.weaponArts[old] = layout;
  }
  if (skills || old !== fam) {
    g.skillBar = skills ?? changedArts(g, fam);
    dropUnusedToggles(g);
  }
  // 連撃は元の一本に限る。袋で持ち替えて元へ戻しても、初撃だけを連発できない。
  const a = h.act;
  const count = a?.kind === 'attack' && !a.fired ? a.step : h.combo;
  if (count && h.comboT > 0 && weapon) {
    h.sequence = { weapon, combo: count, t: h.comboT, parting: h.parting };
  }
  h.combo = h.comboT = 0;
  delete h.parting;
  if (h.sequence && h.sequence.weapon === g.gear.weapon) {
    h.combo = h.sequence.combo; h.comboT = h.sequence.t;
    h.parting = h.sequence.parting;
    delete h.sequence;
  }
  // 持ち替える前の先行入力で別の一手を出さない。
  if (h.buffer?.kind === 'skill' || h.buffer?.kind === 'attack') h.buffer = null;
  if (a?.kind === 'attack' || (a?.kind === 'skill' && a.skill && SKILLS[a.skill].fam in WEAPONS)) {
    // いったん手放せば刃の返しや踏み込みは途切れる。一打が出た後は、元の武器の速さで構え直す。
    const spent = a.fired || (a.retort && a.t >= RIM_TIME - 1e-6);
    const end = Math.min(a.freeAt, a.dur);
    h.act = spent && a.t < end ? {
      kind: 'regrip', pose: 'regrip', t: a.t, hitAt: a.t, dir: h.aim, fired: true, freeAt: end, dur: end,
      step: 0, lunge: 0, lungeT: 0, walk: a.kind === 'attack' ? 0.35 : 0.2,
      regrip: { swing: a.kind === 'attack' && a.fired, rate: actionRate(a, g.stats.speed) },
    } : null;
    h.z = 0;
  }
  g.parry = null;
}
