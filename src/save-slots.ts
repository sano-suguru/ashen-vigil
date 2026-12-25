// 記録の置き場：手で選ぶ三つの枠。遊んでいる枠へ自動で書く。
import { SAVE_VERSION, type Game } from './game/game';
import { canSave, loadGame, saveGame, type SaveData } from './game/save';
import { ORIGINS, type OriginId } from './game/origins';
import { WORLD } from './game/places';

export const SLOT_COUNT = 3;
const key = (i: number): string => `lychgate.save.${i}`;
export interface SlotInfo { line: string; at: number }
interface Stored { d: SaveData; at: number }
const read = (i: number): Stored | null => { try { const s = JSON.parse(localStorage.getItem(key(i)) ?? 'null') as Stored | null; return s?.d?.v === SAVE_VERSION ? s : null; } catch { return null; } };
export function slotInfo(i: number): SlotInfo | null {
  const s = read(i); if (!s) return null;
  const d = s.d.s as { level: number; day: number; depth: number; tally: { time: number } }, t = Math.round(d.tally.time / 60);
  return { line: `${ORIGINS[s.d.origin as OriginId].name}　レベル ${d.level}　${d.day} 日目　${WORLD[s.d.zone]?.name ?? ''}　${Math.floor(t / 60)}時間${t % 60}分${d.depth ? `　深さ ${d.depth}` : ''}`, at: s.at };
}
export function writeSlot(i: number, g: Game): boolean {
  if (!canSave(g)) return false;
  try { localStorage.setItem(key(i), JSON.stringify({ d: saveGame(g), at: Date.now() } satisfies Stored)); return true; } catch { return false; }
}
export const readSlot = (i: number): Game | null => loadGame(read(i)?.d);
export const dropSlot = (i: number): void => { try { localStorage.removeItem(key(i)); } catch { /* 消せなくても遊べる */ } };
/** 以前の作りの記録と設定を片付ける（形が違い、読めない）。 */
export function sweepOld(): void { try { for (const k of Object.keys(localStorage)) if (!k.startsWith('lychgate.') && /ashen|vigil/i.test(k)) localStorage.removeItem(k); } catch { /* 触れなくても困らない */ } }
