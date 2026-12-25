// 変化：技に付けて動きを変える。探索で見つけ、一度得ればどの技にも付け替えられる（なくならない）。
import type { Params, Skill, Tag } from './skills';

export interface Mod { id: string; name: string; desc: string; fit(s: Skill): boolean; apply(P: Params, s: Skill): void }
const has = (...tags: Tag[]) => (s: Skill): boolean => tags.some((t) => s.tags.includes(t));
const any = (): boolean => true;
const M = (id: string, name: string, desc: string, fit: Mod['fit'], apply: Mod['apply']): Mod => ({ id, name, desc, fit, apply });
/** 数を増やして意味のある技。 */
const COUNT = new Set(['whirl', 'wave', 'pierce', 'hurl', 'flurry', 'toll', 'volley', 'longshot', 'rain', 'snare', 'orbit', 'sending', 'torch', 'keg', 'smite', 'hammers', 'warden', 'raise', 'lance', 'bones', 'corpseburst']);

/** 地に跡を残せない技（自分で動き回る物・呼ぶ物・初めから地に残る物）。 */
const BARE = new Set(['orbit', 'smoke', 'mire', 'warden', 'raise', 'shroud', 'oil', 'torch', 'firewalk']);
const trace = (s: Skill): boolean => !BARE.has(s.id);
/** 呼んだ者の戦い方は、範囲で変わらない。 */
const spread = (s: Skill): boolean => !s.tags.includes('ally');
/** 続く長さのある技。 */
const LASTS = new Set(['riposte', 'warcry', 'tremor', 'snare', 'orbit', 'knell', 'oil', 'torch', 'firewalk', 'smoke', 'aegis', 'warden', 'raise', 'mire']);
/** 飛んでいく物（雨矢は空から落ちるだけなので、当たった後の動きを持たない）。 */
const flies = (s: Skill): boolean => s.tags.includes('shot') && s.id !== 'rain';

const LIST: Mod[] = [
  M('echo', '重ね', '半分の強さで、もう一度遅れて出る。', (s) => !s.tags.includes('move') && !s.tags.includes('ally') && s.id !== 'shroud' && s.id !== 'riposte', (P) => { P.echo += 1; P.cost *= 1.3; }),
  M('split', '裂け', '数が増えるが、一つ一つは軽くなる。', (s) => COUNT.has(s.id), (P) => { P.n += 2; P.dmg *= 0.76; P.cost *= 1.2; }),
  M('wide', '広がり', '届く範囲が大きく広がる。', spread, (P) => { P.area *= 1.35; P.cost *= 1.2; }),
  M('narrow', '凝り', '範囲は狭まるが、ダメージが増す。', spread, (P) => { P.area *= 0.75; P.dmg *= 1.35; }),
  M('embers', '残り火', '当たった所に火が残る。', (s) => trace(s) || s.id === 'oil', (P) => { P.leave = 'fire'; P.cost *= 1.15; }),
  M('hallow', '清めの跡', '当たった所に聖なる光が残り、踏む敵を焼く。', trace, (P) => { P.leave = 'holy'; P.cost *= 1.15; }),
  M('taintmark', '穢れの跡', '当たった所が穢れ、踏む敵を腐らせる。', trace, (P) => { P.leave = 'rot'; P.rot += 0.12; P.cost *= 1.15; }),
  M('blood', '血の代', '気力の代わりに体力を払う。ダメージは増す。', (s) => s.cost > 0, (P) => { P.hp += 0.015 + P.cost * 0.0018; P.cost = 0; P.dmg *= 1.25; }),
  M('trap', '置き撃ち', '狙った所に仕掛け、敵が踏んだ時に放つ。ダメージが大きく増す。', (s) => !s.tags.includes('move') && !s.tags.includes('ally') && !s.tags.includes('guard') && s.id !== 'shroud' && s.id !== 'flurry' && s.id !== 'warcry' && s.id !== 'tremor', (P) => { P.trap = true; P.dmg *= 1.6; }),
  M('pull', '引き寄せ', '当たった敵を退けず、手元へ引き寄せる。', (s) => s.mult > 0.3 && !s.tags.includes('ally') && s.id !== 'rope', (P) => { P.pull = 190; P.push = 0; }),
  M('hammer', '重い手', '出るのが少し遅くなり、のけぞらせる力が大きく増す。', has('melee', 'area'), (P) => { P.poise *= 2; P.dmg *= 1.12; P.wind *= 1.25; }),
  M('burst', '飛び散り', '倒した敵が爆ぜ、まわりを打つ。', (s) => s.mult > 0.3, (P) => { P.burst += 1.4; }),
  M('chain', '飛び移り', '飛び道具が、当たった敵から別の敵へ移る。', flies, (P) => { P.chain += 2; P.dmg *= 0.85; }),
  M('return', '戻り', '飛び道具が、端まで行くと手元へ戻る。', flies, (P) => { P.ret = true; P.dmg *= 0.9; }),
  M('seek', '追い', '飛び道具が敵を追う。', flies, (P) => { P.home += 6; P.speed *= 0.85; }),
  M('thirst', '啜り', 'ダメージの一部を体力として吸収する。', (s) => s.mult > 0.3, (P) => { P.leech += 0.025; P.cost *= 1.1; }),
  M('wound', '深手', '当たった敵が血を流し続ける。', (s) => s.mult > 0.3, (P) => { P.bleed += 0.4; }),
  M('around', '四方', '前だけでなく、後ろと左右にも出る。', (s) => s.tags.includes('dir') && s.id !== 'firewalk', (P, s) => { P.ring += 3; P.dmg *= s.tags.includes('move') ? 0.8 : 0.7; P.cost *= 1.35; }),
  M('swift', '早手', '消費気力とクールダウンが減る。ダメージは少し下がる。', any, (P) => { P.cost *= 0.65; P.cd *= 0.7; P.dmg *= 0.88; P.wind *= 0.85; }),
  M('linger', '長居', '残る物・呼んだ者・護りが長く続く。', (s) => LASTS.has(s.id), (P) => { P.dur *= 1.6; P.cost *= 1.1; }),
];
export const MODS: Record<string, Mod> = Object.fromEntries(LIST.map((m) => [m.id, m]));
export const MOD_IDS: readonly string[] = LIST.map((m) => m.id);
/** 技に付けられる変化の数（段階で増える）。 */
export const modSlots = (level: number): number => (level >= 24 ? 3 : level >= 10 ? 2 : 1);
