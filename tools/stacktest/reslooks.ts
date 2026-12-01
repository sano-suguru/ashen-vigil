// 住民の一体ずつの見た目（務め・男女・髪・肌・服）。男女はおおよそ半々になるよう務めごとに決めた。
// 髪・肌・服は、並べた時に似た色が続かないよう一体ずつ選んだ（色の違いは最後にまとめて選べるようにする）。
import type { Look } from '../../src/art/stack/resmats';

export const LOOKS: Record<string, [string, Look]> = {
  gatherer: ['採集人（大人の女）', { sex: 'f', age: 'adult', job: 'gatherer', hair: 2, skin: 0, cloth: 2 }],
  hunter: ['狩人（大人の男）', { sex: 'm', age: 'adult', job: 'hunter', hair: 0, skin: 2, cloth: 3 }],
  carpenter: ['大工（大人の女）', { sex: 'f', age: 'adult', job: 'carpenter', hair: 3, skin: 1, cloth: 1 }],
  blacksmith: ['鍛冶屋（大人の男）', { sex: 'm', age: 'adult', job: 'blacksmith', hair: 4, skin: 3, cloth: 5 }],
  priest: ['司祭（大人の男）', { sex: 'm', age: 'adult', job: 'priest', hair: 5, skin: 0, cloth: 0 }],
  watchman: ['見張り（大人の女）', { sex: 'f', age: 'adult', job: 'watchman', hair: 0, skin: 2, cloth: 3 }],
  gravekeeper: ['墓守（大人の男）', { sex: 'm', age: 'adult', job: 'gravekeeper', hair: 2, skin: 1, cloth: 2 }],
  peddler: ['行商人（大人の女）', { sex: 'f', age: 'adult', job: 'peddler', hair: 4, skin: 3, cloth: 3 }],
  bellringer: ['鐘つき（大人の男）', { sex: 'm', age: 'adult', job: 'bellringer', hair: 3, skin: 0, cloth: 5 }],
  exorcist: ['祓い手（大人の女）', { sex: 'f', age: 'adult', job: 'exorcist', hair: 5, skin: 2, cloth: 1 }],
  elderm: ['老人の男（髭・杖）', { sex: 'm', age: 'elder', job: 'none', hair: 0, skin: 1, cloth: 4 }],
  elderf: ['老人の女（肩掛け・杖）', { sex: 'f', age: 'elder', job: 'none', hair: 1, skin: 0, cloth: 2 }],
  girl: ['女の子（子ども・務めなし）', { sex: 'f', age: 'child', job: 'none', hair: 2, skin: 2, cloth: 1 }],
};
