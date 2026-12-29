import { WORLD } from './places';
import type { Family } from './types';

// どの敵をどこで倒すかで、狙える品が変わる。
/** 主ごとの落とす傾向。その主の戦い方にちなむ効果が付きやすい。 */
export const GIFTS: Record<string, readonly string[]> = {
  headsman: ['butcher', 'second', 'duel', 'pawned'], warden: ['gatewall', 'landing', 'rift', 'window'], swordheap: ['knives', 'spines', 'second', 'gale'], rider: ['flame', 'stubble', 'pyre', 'furnace'],
  toller: ['belfry', 'landing', 'sentry', 'nightwatch'], plague: ['blight', 'quack', 'bloom', 'caltrops'], undertow: ['blight', 'bloom', 'stray', 'rearguard'], root: ['bloom', 'caltrops', 'blight', 'pawned'], lampkeeper: ['stray', 'nightwatch', 'hallow', 'rearguard'],
  quarry: ['rift', 'landing', 'piledriver', 'miniature'], bones: ['ossuary', 'shards', 'spines', 'rift'], stargazer: ['gale', 'bounty', 'sentry', 'miniature'], manor: ['butcher', 'bounty', 'duel', 'stray'],
  reliquary: ['ossuary', 'hallow', 'shards', 'window'], bishop: ['hallow', 'belfry', 'nightwatch', 'pyre'], firstkeeper: ['gatewall', 'rearguard', 'hallow', 'window'],
  turnkey: ['spines', 'gatewall', 'piledriver', 'tally'], undersong: ['belfry', 'stray', 'sentry', 'tally'], ferryman: ['tally', 'knives', 'pawned', 'bounty'], broodmother: ['bloom', 'blight', 'ossuary', 'spines'],
  foreman: ['rift', 'piledriver', 'landing', 'furnace'], fallenstar: ['hallow', 'gale', 'furnace', 'sentry'], nurse: ['nightwatch', 'quack', 'pyre', 'window'], nameless: ['second', 'duel', 'miniature', 'tally'],
  ropewife: ['caltrops', 'bounty', 'pawned', 'bloom'], swordchild: ['second', 'knives', 'duel', 'tally'], pierman: ['landing', 'gatewall', 'rift', 'quack'], wickman: ['flame', 'pyre', 'stubble', 'furnace'], heartward: ['stray', 'window', 'pawned', 'rearguard'],
};


/** 土地に残っていた仕事や死因を、拾える細工からも読めるようにする。 */
export const REGIONAL: Record<string, readonly string[]> = {
  field: ['drill', 'reflect', 'brace', 'scissor', 'batter', 'trail', 'beacon', 'disarm', 'salvo', 'razor', 'stitch', 'drummer', 'switch', 'bite', 'brand'],
  marsh: ['hound', 'relay', 'hook', 'harpoon', 'butt', 'tripwire', 'quarry', 'pursuit', 'ferry', 'setpiece', 'slip', 'molt', 'watcher', 'contagion', 'mourner'],
  high: ['bank', 'fork', 'stake', 'rubble', 'giant', 'toss', 'quake', 'retort', 'spit', 'wallop', 'rewind', 'anchored', 'gravewax', 'echo', 'martyr'],
  city: ['return', 'fan', 'plunge', 'satellites', 'conduit', 'gong', 'hew', 'cleave', 'javelin', 'retort', 'snatch', 'double', 'lining', 'cross', 'radius', 'bellrope'],
  home: ['wallop', 'batter', 'bank', 'stake', 'quarry', 'spit', 'reflect', 'beacon', 'setpiece', 'anchored', 'cross', 'exchange', 'brand', 'load', 'landing', 'gatewall'],
};
export function regionOf(zone: string): string {
  const land = REGIONAL[zone] ? zone : WORLD[zone]?.land;
  return REGIONAL[land] ? land : 'field';
}
export const giftsOf = (zone: string): readonly string[] => REGIONAL[regionOf(zone)];

/** 最初の一振りには、初期技を変えなくても試せるものが入る。 */
export const FIRST: Record<Family, readonly string[]> = {
  sword: ['reflect', 'scissor', 'retort', 'disarm'], great: ['trail', 'hook', 'hew', 'batter'],
  spear: ['spit', 'brace', 'javelin', 'harpoon'], mace: ['quake', 'gong', 'toss', 'rubble'],
  bow: ['drill', 'fan', 'bank', 'fork', 'salvo'], rite: ['hound', 'relay', 'conduit', 'satellites', 'beacon'],
};

export const TROPHY: Record<string, readonly string[]> = {
  harrow: ['giant', 'cleave', 'razor', 'scissor', 'drill', 'quake', 'brace', 'satellites'],
  keel: ['harpoon', 'hook', 'snatch', 'tripwire', 'ferry', 'disarm', 'toss'],
  kiln: ['batter', 'bank', 'rift', 'furnace', 'spit', 'retort', 'echo', 'rubble'],
  shrinebearer: ['bellrope', 'gong', 'exchange', 'return', 'hew', 'conduit', 'javelin', 'pursuit'],
};
// 迎撃した一団が携えていた物。主役の攻め方か、それに抗った者の得物を一つ残す。
// 例：射手の連射や矢、矢を受けた盾。荷車を押した力と、正面で持ち堪えた者の靴。
const bags: Record<string, readonly string[]> = {
  herd: ['gravewax', 'cleave', 'scissor', 'spit', 'cross'],
  dogs: ['pursuit', 'butt', 'bite', 'slip', 'brace'],
  breakers: ['batter', 'wallop', 'toss', 'load', 'anchored'],
  archers: ['fan', 'salvo', 'reflect', 'stake', 'drill'],
  wraiths: ['double', 'molt', 'ferry', 'echo', 'rewind'],
  plague: ['contagion', 'stitch', 'martyr', 'lining', 'brand'],
  crows: ['hound', 'relay', 'snatch', 'plunge', 'watcher'],
  under: ['fork', 'quake', 'spines', 'slip', 'rubble'],
  march: ['retort', 'disarm', 'drummer', 'javelin', 'exchange'],
  hunt: ['razor', 'switch', 'bite', 'harpoon', 'hound'],
  iron: ['quarry', 'bank', 'giant', 'brace', 'anchored'],
};

export function spoilsOfRaid(q: import('./hordes').HordeKind): readonly string[] {
  return q.front ? TROPHY[q.front.giant] : bags[q.id];
}
export const LAMP_MARK = 0.6;
export const earnsExtra = (hp: number, max: number) => hp / max > LAMP_MARK;

export const spoils: Record<string, readonly string[]> = {
  rat: ['quack', 'bloom', 'contagion'], gleaner: ['hook', 'scissor', 'cleave'], pavise: ['salvo', 'drill', 'reflect'],
  leech: ['bite', 'slip', 'martyr'], stilt: ['plunge', 'stake', 'javelin'], boglight: ['relay', 'ferry', 'slip', 'beacon'],
  kite: ['plunge', 'rubble', 'spines'], coal: ['brand', 'flame', 'furnace'], climber: ['hook', 'harpoon', 'load'],
  hand: ['cross', 'quarry', 'satellites'], penitent: ['retort', 'martyr', 'rearguard'], organ: ['gong', 'echo', 'conduit'],
  archer: ['fan', 'plunge', 'salvo', 'tripwire', 'drill'], deadknight: ['retort', 'reflect', 'disarm', 'brace'],
  wraith: ['double', 'molt', 'ferry', 'echo'], hanged: ['snatch', 'hook', 'harpoon', 'mourner'],
  beetle: ['quarry', 'anchored', 'spines', 'rubble'], armor: ['bank', 'toss', 'stake', 'giant'],
  werewolf: ['bite', 'razor', 'pursuit'], banner: ['cross', 'drummer', 'exchange', 'bellrope'],
  eel: ['conduit', 'snatch', 'relay', 'slip'],
  worm: ['fork', 'contagion', 'slip', 'quake'], crow: ['relay', 'hound', 'salvo', 'javelin'],
  horse: ['pursuit', 'butt', 'batter', 'wallop'], dog: ['hook', 'cleave', 'tripwire'],
};
export function spoilsOf(zone: string, kind: string): readonly string[] {
  const gifts = giftsOf(zone);
  return spoils[kind] ? [...spoils[kind], ...gifts] : gifts;
}
