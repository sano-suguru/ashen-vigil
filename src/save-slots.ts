// 記録の置き場：手で選ぶ三つの枠。遊んでいる枠へ自動で書く。
import { SAVE_VERSION, type Game } from './game/game';
import { canSave, loadGame, saveGame, type SaveData } from './game/save';
import { ORIGINS, type OriginId } from './game/origins';
import { WORLD } from './game/places';

export const SLOT_COUNT = 3;
// 形の違う記録は読み込まない。以前の版を開き直せるよう、旧版の枠には書き込まない。
const key = (i: number): string => `lychgate.save.v${SAVE_VERSION}.${i}`;
export type SlotInfo = { line: string; at: number } & (
  { problem: 'access' } | { problem: 'damaged'; raw: string } | { problem?: never; raw: string; traveler: string; place: string; elapsed: string }
);
interface Stored { d: SaveData; at: number }
// 壊れた記録と空き枠を混同すると、初めから遊んだ時の自動保存で古い枠を潰す。
const denied = Symbol('denied');
function read(i: number): string | null | typeof denied {
  try { return localStorage.getItem(key(i)); } catch { return denied; }
}

function parse(raw: string): Stored | null {
  try {
    const slot = JSON.parse(raw) as Stored, d = slot?.d;
    if (d?.v !== SAVE_VERSION || !Object.hasOwn(ORIGINS, d.origin) || !Object.hasOwn(WORLD, d.zone) ||
      !Number.isFinite(slot.at) || !Number.isFinite(d.seed) || !Number.isFinite(d.rng) ||
      !Array.isArray(d.structs) || !Array.isArray(d.found) || !d.maps || typeof d.maps !== 'object') return null;
    const data = d.s;
    if (!data || !Array.isArray(d.items) || !data.gear || !data.flags || !Number.isFinite(data.level) ||
      !Number.isFinite(data.day) || !Number.isFinite(data.depth) || !Number.isFinite((data.tally as Game['tally'])?.time)) return null;
    return slot;
  } catch { return null; }
}

export function slotInfo(i: number): SlotInfo | null {
  const raw = read(i);
  if (raw === null) return null;
  if (raw === denied) return { line: '記録の読み書きが許されていません。', at: 0, problem: 'access' };
  const s = parse(raw);
  if (!s) return { line: `記録 ${i + 1} を読み込めません。`, at: 0, raw, problem: 'damaged' };
  const d = s.d.s as unknown as Pick<Game, 'level' | 'day' | 'depth' | 'tally'>, t = Math.round(d.tally.time / 60);
  const traveler = `${ORIGINS[s.d.origin as OriginId].name}　レベル ${d.level}`;
  const place = `${d.day} 日目　${WORLD[s.d.zone].name}`;
  const elapsed = `${Math.floor(t / 60)}時間${t % 60}分${d.depth ? `　深さ ${d.depth}` : ''}`;
  return { line: [traveler, place, elapsed].join('　'), traveler, place, elapsed, at: s.at, raw };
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

// 題に戻れば旅とともに手放す。保存時刻だけでは同時刻の別の旅や削除を見分けられない。
const previous = new WeakMap<Game, Map<number, string>>();
function remember(g: Game, i: number, raw: string): void {
  let slots = previous.get(g);
  if (!slots) { slots = new Map(); previous.set(g, slots); }
  slots.set(i, raw);
}

export function freeSlot(except: number): number {
  for (let i = 0; i < SLOT_COUNT; i++) if (i !== except && read(i) === null) return i;
  return -1;
}

export function changedSlot(i: number, g: Game, raw = read(i)): boolean {
  if (i < 0 || i >= SLOT_COUNT) return false;
  return raw !== denied && raw !== (previous.get(g)?.get(i) ?? null);
}

export function writeSlot(i: number, g: Game, conflict?: () => void): boolean {
  if (i < 0 || !canSave(g)) return false;
  try {
    const next = JSON.stringify({ d: saveGame(g), at: Date.now() } satisfies Stored);
    // 装備と地図の書き出しに時間がかかるので、比較は書き込む直前に行う。
    const raw = read(i);
    if (raw === denied) return false;
    if (changedSlot(i, g, raw)) { conflict?.(); return false; }
    localStorage.setItem(key(i), next);
    remember(g, i, next);
    return true;
  } catch { return false; }
}
export function readSlot(i: number): Game | null {
  const raw = read(i);
  if (typeof raw !== 'string') return null;
  const slot = parse(raw);
  if (!slot) return null;
  try {
    const g = loadGame(slot.d);
    if (g) remember(g, i, raw);
    return g;
  } catch { return null; }
}
export function matchesSlot(i: number, expected: SlotInfo): boolean {
  return expected.problem !== 'access' && read(i) === expected.raw;
}
export function dropSlot(i: number, expected: SlotInfo): boolean {
  if (!matchesSlot(i, expected)) return false;
  try { localStorage.removeItem(key(i)); return true; } catch { return false; }
}
