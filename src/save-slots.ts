// 記録の置き場：手で選ぶ三つの枠。遊んでいる枠へ自動で書く。
import { SAVE_VERSION, type Game } from './game/game';
import { canSave, loadGame, saveGame, type SaveData } from './game/save';
import { ORIGINS, type OriginId } from './game/origins';
import { WORLD } from './game/places';

export const SLOT_COUNT = 3;
// 形の違う記録は読み込まない。以前の版を開き直せるよう、旧版の枠には書き込まない。
const key = (i: number): string => `lychgate.save.v${SAVE_VERSION}.${i}`;
export type SlotInfo = { line: string; at: number } & (
  { problem: 'access' | 'damaged' } | { problem?: never; traveler: string; place: string; elapsed: string }
);
interface Stored { d: SaveData; at: number }
// 壊れた記録と空き枠を混同すると、初めから遊んだ時の自動保存で古い枠を潰す。
function read(i: number): Stored | 'damaged' | 'access' | null {
  let raw: string | null;
  try { raw = localStorage.getItem(key(i)); } catch { return 'access'; }
  if (raw === null) return null;
  try {
    const slot = JSON.parse(raw) as Stored, d = slot?.d;
    if (d?.v !== SAVE_VERSION || !Object.hasOwn(ORIGINS, d.origin) || !Object.hasOwn(WORLD, d.zone) ||
      !Number.isFinite(slot.at) || !Number.isFinite(d.seed) || !Number.isFinite(d.rng) ||
      !Array.isArray(d.structs) || !Array.isArray(d.found) || !d.maps || typeof d.maps !== 'object') return 'damaged';
    const data = d.s;
    if (!data || !Array.isArray(data.items) || !data.gear || !data.flags || !Number.isFinite(data.level) ||
      !Number.isFinite(data.day) || !Number.isFinite(data.depth) || !Number.isFinite((data.tally as Game['tally'])?.time)) return 'damaged';
    return slot;
  } catch { return 'damaged'; }
}

export function slotInfo(i: number): SlotInfo | null {
  const s = read(i);
  if (s === null) return null;
  if (s === 'access') return { line: '記録の読み書きが許されていません。', at: 0, problem: s };
  if (s === 'damaged') return { line: `記録 ${i + 1} を読み込めません。`, at: 0, problem: s };
  const d = s.d.s as unknown as Pick<Game, 'level' | 'day' | 'depth' | 'tally'>, t = Math.round(d.tally.time / 60);
  const traveler = `${ORIGINS[s.d.origin as OriginId].name}　レベル ${d.level}`;
  const place = `${d.day} 日目　${WORLD[s.d.zone].name}`;
  const elapsed = `${Math.floor(t / 60)}時間${t % 60}分${d.depth ? `　深さ ${d.depth}` : ''}`;
  return { line: [traveler, place, elapsed].join('　'), traveler, place, elapsed, at: s.at };
}

export function olderSlots(): boolean {
  try {
    for (let i = 0; i < SLOT_COUNT; i++) {
      if (localStorage.getItem(`lychgate.save.${i}`) !== null) return true;
      // 204 から版ごとに枠を分けた。間を何版か空けて戻った場合も、古い枠を残したと伝える。
      for (let v = SAVE_VERSION - 1; v >= 204; v--) if (localStorage.getItem(`lychgate.save.v${v}.${i}`) !== null) return true;
    }
  } catch { /* ブラウザの拒否は現在の枠で知らせる */ }
  return false;
}

export function writeSlot(i: number, g: Game): boolean {
  if (i < 0 || !canSave(g)) return false;
  try { localStorage.setItem(key(i), JSON.stringify({ d: saveGame(g), at: Date.now() } satisfies Stored)); return true; } catch { return false; }
}
export function readSlot(i: number): Game | null {
  const slot = read(i);
  if (!slot || typeof slot === 'string') return null;
  try { return loadGame(slot.d); } catch { return null; }
}
export function dropSlot(i: number): boolean {
  try { localStorage.removeItem(key(i)); return true; } catch { return false; }
}
