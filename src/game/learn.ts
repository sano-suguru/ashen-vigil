// 技を使えるようになる段階。武器の技はその武器を持っている間だけ、力の技はいつでも使える。
import type { Game } from './game';
import type { Family, SkillSlot } from './types';
import { WEAPONS } from './weapons';
import { SKILL_IDS, SKILLS } from './skills';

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
function drop(g: Game): void { for (const id in g.toggles) if (!g.skillBar.some((s) => s?.id === id)) delete g.toggles[id]; }
export function setSkill(g: Game, slot: number, id: string | null): void {
  if (slot >= skillSlots(g.level)) return;
  if (!id) { g.skillBar[slot] = null; drop(g); g.refresh(); return; }
  if (!SKILLS[id] || !knows(g, id)) return;
  const was = g.skillBar.findIndex((s) => s?.id === id);
  if (was >= 0) { const t = g.skillBar[slot]; g.skillBar[slot] = g.skillBar[was]; g.skillBar[was] = t; } else g.skillBar[slot] = { id };
  drop(g);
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

export function switchWeapon(g: Game, old: Family): void {
  const fam = g.family(), h = g.hero;
  if (old !== fam) {
    // 空けていた欄と、まだ開いていなかった欄を区別する。後から開いた欄には新しい技を入れられる。
    const layout: Record<number, SkillSlot | null> = {};
    for (let i = 0; i < skillSlots(g.level); i++) {
      const q = g.skillBar[i];
      if (!q || SKILLS[q.id].fam === old) layout[i] = q;
    }
    g.weaponArts[old] = layout;
    g.skillBar = changedArts(g, fam);
    drop(g);
  }
  h.combo = h.comboT = 0;
  // 同系統の二本でも、手放した剣の構えや手元で続く技は引き継がない。
  // 振り終えた通常攻撃の硬直だけは、同じ武器を持ち直しても残す。
  const a = h.act;
  if (a?.kind === 'attack' && (!a.fired || fam !== old) || a?.kind === 'skill' && a.skill && SKILLS[a.skill].fam in WEAPONS) {
    h.act = null; h.z = 0; h.buffer = null;
  }
  g.parry = null;
}
