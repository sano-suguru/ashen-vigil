// 技を使えるようになる段階。武器の技はその武器を持っている間だけ、力の技はいつでも使える。
import type { Game } from './game';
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

/** 武器の技だけ同じ段階のものに差し替える。祈りや呪い、空き欄はそのまま残す。 */
export function switchWeapon(g: Game): void {
  const fam = g.family();
  const available = SKILL_IDS.filter(id => SKILLS[id].fam === fam && knows(g, id) && !g.skillBar.some(q => q?.id === id));
  for (const [i, q] of g.skillBar.entries()) {
    if (!q || !(SKILLS[q.id].fam in WEAPONS) || SKILLS[q.id].fam === fam) continue;
    const at = available.findIndex(id => learnAt(id) === learnAt(q.id));
    const id = available.splice(Math.max(0, at), 1)[0];
    g.skillBar[i] = id ? { id } : null;
  }
  drop(g);
  const h = g.hero;
  h.combo = h.comboT = 0;
  // 構え中に別の武器の攻撃を確定しない。
  if (h.act?.kind === 'attack' || h.act?.kind === 'skill' && h.act.skill && SKILLS[h.act.skill].fam in WEAPONS) {
    h.act = null; h.z = 0; h.buffer = null;
  }
  g.parry = null;
}
