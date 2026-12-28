// 生活の痕跡。調べる品と、同じ文書の別の手掛かりを離して置けるようにする。
export const REMNANT = {
  picker: 0, nailed: 1, balance: 2, sorting: 3, collars: 4, yoke: 5, comb: 6, repairs: 7,
  eel: 8, boots: 9, mouths: 10, kennel: 11, salt: 12, alarm: 13, taper: 14, pelts: 15,
  keys: 16, folded: 17, bread: 18, dolls: 19, clappers: 20, lasts: 21, tally: 22, compass: 23,
  hides: 24, scroll: 25, physic: 26, crown: 27, die: 28, slate: 29, boiler: 30, cradle: 31,
  grindstone: 32, crossbar: 33, shroud: 34, shoeing: 35, lift: 36, hatch: 37, trough: 38,
  spigot: 39, pail: 40, roll: 41, calendar: 42, leash: 43, screen: 44, bolt: 45, bare: 46, greatblade: 47,
  barn: 48, brokenBarn: 49, scorpion: 50, unstrung: 51, quarrel: 52,
  punt: 53, capstan: 54, fishnet: 55, barepost: 56,
  shelter: 57, bellows: 58, ashcart: 59, fired: 60,
  carriage: 61, silent: 62, carriage1: 63, silent1: 64, carriage2: 65, silent2: 66,
  taut: 67, splitpin: 68,
  defaced: 69, codex: 70, sealed: 71,
  crowBell: 72, houndBell: 73, eweBell: 74, wolfBell: 75,
  crowRung: 76, houndRung: 77, eweRung: 78, wolfRung: 79,
  coldBasket: 80, coldClay: 81, darkLamp: 82, innLamp: 83, drained: 84,
  blanks: 85, cavity: 86, counter: 87,
  firepit: 88, hotPit: 89,
  boltDoor: 90, peephole: 91, slip: 92, openDoor: 93,
  grate: 94, unchained: 95, caught: 96,
} as const;
export const REMNANT_N = Object.keys(REMNANT).length;
