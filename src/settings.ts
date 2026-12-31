// 設定（この端末に残す。遊びの記録とは別）。
export type Action = 'up' | 'down' | 'left' | 'right' | 'dodge' | 'flask' | 'use' | 's2' | 's3' | 's4' | 's5' | 's6' | 'recall' | 'bag' | 'skills' | 'talents' | 'map' | 'build';
export const ACTIONS: readonly { id: Action; name: string; key: string }[] = [
  { id: 'up', name: '上へ歩く', key: 'KeyW' }, { id: 'down', name: '下へ歩く', key: 'KeyS' }, { id: 'left', name: '左へ歩く', key: 'KeyA' }, { id: 'right', name: '右へ歩く', key: 'KeyD' },
  { id: 'dodge', name: '回避', key: 'Space' }, { id: 'flask', name: '薬を飲む', key: 'Digit1' }, { id: 'use', name: '触れる・話す', key: 'KeyF' },
  { id: 's2', name: '技 2', key: 'KeyQ' }, { id: 's3', name: '技 3', key: 'KeyE' }, { id: 's4', name: '技 4', key: 'KeyR' }, { id: 's5', name: '技 5', key: 'KeyC' }, { id: 's6', name: '技 6', key: 'KeyX' },
  { id: 'recall', name: '門へ帰る', key: 'KeyT' }, { id: 'bag', name: '装備', key: 'KeyI' }, { id: 'skills', name: '技', key: 'KeyK' }, { id: 'talents', name: '能力', key: 'KeyN' }, { id: 'map', name: '地図', key: 'KeyM' }, { id: 'build', name: '建てる', key: 'KeyB' },
];
export interface Settings { vol: number; music: number; shake: boolean; calm: boolean; digits: boolean; tells: boolean; aimAtBody: boolean; quality: 'auto' | 'high' | 'low'; hints: boolean; report: boolean; keys: Record<Action, string> }
const KEY = 'lychgate.settings';
const fresh = (): Settings => ({ vol: 0.8, music: 0.7, shake: true, calm: false, digits: false, tells: false, aimAtBody: true, quality: 'auto', hints: true, report: true, keys: Object.fromEntries(ACTIONS.map((a) => [a.id, a.key])) as Record<Action, string> });
export function loadSettings(): Settings {
  const s = fresh();
  try { const d = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Settings>; Object.assign(s, d, { keys: { ...s.keys, ...(d.keys ?? {}) } }); } catch { /* 壊れた設定は、初めの値に戻す */ }
  return s;
}
export function saveSettings(s: Settings): void { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* 残せなくても遊べる */ } }
export const resetKeys = (s: Settings): void => { s.keys = fresh().keys; };
const NAMES: Record<string, string> = { Space: 'Space', ShiftLeft: '左Shift', ShiftRight: '右Shift', ControlLeft: '左Ctrl', ControlRight: '右Ctrl', AltLeft: '左Alt', Tab: 'Tab', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Enter: 'Enter' };
export const keyName = (c: string): string => NAMES[c] ?? c.replace(/^(Key|Digit)/, '').replace('Numpad', '#');
export const skillKeys = (k: Settings['keys']) => ['右', keyName(k.s2), keyName(k.s3), keyName(k.s4), keyName(k.s5), keyName(k.s6)];

/** 建築中も使う操作のキーを、施設を選ぶ数字で奪わない。初期設定の薬（1）は建築中には飲めない。 */
const shared: Action[] = ['up', 'down', 'left', 'right', 's2', 's3', 's4', 's6', 'build', 'bag', 'skills', 'talents', 'map'];
export function buildKey(keys: Settings['keys'], i: number): string {
  if (i < 0 || i > 9) return '';
  const number = String((i + 1) % 10);
  return shared.some(id => keys[id] === 'Digit' + number) ? '' : number;
}
