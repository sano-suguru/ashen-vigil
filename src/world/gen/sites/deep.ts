// 主を倒すと開く奥の階。上の場所の話の続きがあり、専用の主がいる。どの階も、歩く間ずっと働く危うさが一つある（mechanisms.ts の HAZARDS）。
import { bywaySite, type Byway } from './byway';

export const DEEP_LIST: readonly Byway[] = [
  { id: 'fortdeep', name: '砦の地下牢', land: 'field', at: 'fortdeep', up: 'fort', level: 8, look: 'cellar', shape: 5, trick: 'wards', foes: [['hanged*5'], ['skeleton*5', 'archer*2'], ['zombie*8'], ['deadknight*2', 'hanged*3'], ['worm*2', 'zombie*4']], owner: 'turnkey', last: ['turnkey'], note: 'fd-wall', note2: 'fd-meal' },
  { id: 'abbeydeep', name: '沈んだ堂の底', land: 'marsh', at: 'abbeydeep', up: 'abbey', level: 14, look: 'crypt', shape: 6, trick: 'call', foes: [['wraith*4'], ['bell', 'hanged*3'], ['bloated*3'], ['deadknight*2', 'wraith*3'], ['worm*3', 'hanged*2']], owner: 'undersong', last: ['undersong'], note: 'ad-hymn', note2: 'ad-breath' },
  { id: 'inndeep', name: '宿の下の水路', land: 'marsh', at: 'inndeep', up: 'inn', level: 15, look: 'cave', shape: 7, trick: 'lamps', foes: [['zombie*8'], ['worm*4'], ['bloated*3', 'dog*3'], ['hanged*6'], ['wraith*4', 'zombie*4']], owner: 'ferryman', last: ['ferryman'], note: 'id-fare', note2: 'id-boat' },
  { id: 'treedeep', name: '根の下の巣', land: 'marsh', at: 'treedeep', up: 'tree', level: 16, look: 'cave', shape: 5, trick: 'pulls', foes: [['beetle*8'], ['worm*4'], ['tree*2', 'beetle*4'], ['hanged*5', 'beetle*3'], ['bloated*2', 'beetle*5']], owner: 'broodmother', last: ['broodmother'], note: 'td-egg', note2: 'td-rope' },
  { id: 'quarrydeep', name: '掘り抜いた底', land: 'high', at: 'quarrydeep', up: 'quarry', level: 22, look: 'mine', shape: 6, trick: 'pulls', foes: [['armor*2', 'zombie*4'], ['beetle*9'], ['skeleton*7', 'banner'], ['worm*4'], ['armor*3', 'bloated*2']], owner: 'foreman', last: ['foreman'], note: 'qd-count', note2: 'qd-song' },
  { id: 'towerdeep', name: '落ちた星の穴', land: 'high', at: 'towerdeep', up: 'tower', level: 25, look: 'crypt', shape: 7, trick: 'lamps', foes: [['wraith*5'], ['deadknight*3', 'archer*2'], ['armor*3'], ['wraith*3', 'bell'], ['deadknight*2', 'wraith*3']], owner: 'fallenstar', last: ['fallenstar'], note: 'sd-pit', note2: 'sd-ear' },
  { id: 'manordeep', name: '焼け残った子供部屋', land: 'high', at: 'manordeep', up: 'manor', level: 26, look: 'cellar', shape: 6, trick: 'graves', foes: [['dog*8'], ['wraith*5'], ['zombie*9'], ['werewolf', 'dog*4'], ['armor*3', 'wraith*2']], owner: 'nurse', last: ['nurse'], note: 'md-bed', note2: 'md-song' },
  { id: 'cryptdeep', name: '名を消された間', land: 'city', at: 'cryptdeep', up: 'crypt', level: 30, look: 'tomb', shape: 5, trick: 'wards', foes: [['armor*3', 'archer*3'], ['wraith*6'], ['deadknight*4'], ['bell*2', 'skeleton*5'], ['deadknight*3', 'banner', 'wraith*2']], owner: 'nameless', last: ['nameless'], note: 'cd-stone', note2: 'cd-lot' },
];
export const DEEP_SITES = DEEP_LIST.map(bywaySite);
/** 上の場所から下りる口。主の間に開き、主を倒すまで塞がっている。 */
export const down = (at: string, to: string, boss: string, label: string): { at: string; to: string; label: string; look: 'stair'; need: string; arrive: string } => ({ at, to, label, look: 'stair', need: `slain:${boss}`, arrive: 'in' });
