import { WORLD } from './places';
import type { Family } from './types';

/** 主を倒すたび、手口を写す逸品に少なくとも一つが入る。鍛冶屋の基本の細工をここでは保証しない。 */
export const GIFTS: Record<string, readonly string[]> = {
  headsman: ['cleave', 'hew', 'load', 'martyr'], // 首切り役人が刃を溜め、膝をついた者へ振り下ろす。
  warden: ['retort', 'batter', 'anchored', 'wallop'], // 門扉で押すか、受けてから返すか。
  swordheap: ['scissor', 'fan', 'return', 'cross'], // 周りの刃を一度に放ち、また手元へ戻す。
  rider: ['spit', 'trail', 'brace', 'razor'], // 馬蹄の火を引いて列を突き通す。
  toller: ['gong', 'quake', 'bellrope', 'echo'], // 鐘を撞いてから一拍遅れ、床に響く。
  plague: ['molt', 'exchange', 'contagion', 'lining'], // 薬で抑えるか、他の体に移すか。
  root: ['hook', 'harpoon', 'setpiece', 'snatch'], // 吊り縄、枝、根。手の届かない獲物を足元へ寄せる。
  lampkeeper: ['satellites', 'conduit', 'hound', 'switch'], // 光を結び、背後の影まで照らす。
  quarry: ['rubble', 'plunge', 'quake', 'slip'], // 岩を砕き、足元へ打ち込む。
  bones: ['giant', 'hook', 'quarry', 'drummer'], // 大きな体の隙と、呼び寄せた骸。
  stargazer: ['drill', 'plunge', 'conduit', 'radius'], // 星を結ぶ筋と、着弾点に残る広さ。
  manor: ['hound', 'pursuit', 'bite', 'drummer'], // 血の跡に食い付き、群れを呼ぶ。
  reliquary: ['ferry', 'satellites', 'gravewax', 'mourner'], // 運ばれた死体から別の力を引き出す。
  bishop: ['cross', 'radius', 'bellrope', 'stake'], // 聖堂を横切る光と吊り鐘を落とす所。
  firstkeeper: ['reflect', 'brace', 'anchored', 'double'], // 盾と閂で止め、身代わりを立てる。
  turnkey: ['snatch', 'disarm', 'stake', 'setpiece'], // 鎖と錠。引き寄せた者の手と足を止める。
  undersong: ['relay', 'echo', 'drummer', 'exchange'], // 一人の声から次の声へ、調子を合わせて応じる。
  ferryman: ['javelin', 'butt', 'return', 'rewind'], // 舟から岸へ、岸から舟へ。帰り道にも刃を通す。
  broodmother: ['quarry', 'batter', 'molt', 'contagion'], // 殻を割るか捨てるか。傷を群れに移す。
  foreman: ['hew', 'load', 'rubble', 'wallop'], // 一打一打の間に崩落が来る。
  fallenstar: ['fork', 'salvo', 'plunge', 'brand'], // 空で砕けて降り注ぎ、地に火を残す。
  nurse: ['relay', 'ferry', 'stitch', 'mourner'], // 寝台の間で灯を移し、傷を繕う。
  nameless: ['scissor', 'disarm', 'double', 'watcher'], // 二人を重ねて狙いを逸らし、死角を斬る。
  ropewife: ['harpoon', 'toss', 'slip', 'setpiece'], // 輪に捕らえて投げる。抜け方も残る。
  swordchild: ['javelin', 'return', 'pursuit', 'switch'], // 拾った刃で間合いを変え、背中を刺す。
  pierman: ['bank', 'stake', 'spit', 'wallop'], // 橋脚にぶつけ、石積みの間を抜く。
  wickman: ['trail', 'lining', 'brand', 'rewind'], // 油と火。踏んだ跡を逆に辿る。
  heartward: ['giant', 'gong', 'gravewax', 'stitch'], // 胸郭を砕き、骨髄で身を守る。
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
