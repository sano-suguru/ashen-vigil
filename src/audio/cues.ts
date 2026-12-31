// 遊びの合図（Fx）と音の対応。同じ種類の音が一度に重なりすぎないよう、種類ごとに間を空ける。
import { QUIET, type Signal } from '../game/awaken';
import type { Material } from '../game/breakage';
import type { Fx } from '../game/types';
import type { Game } from '../game/game';
import { FOES, loosened, struck } from '../game/foes';
import type { AudioEngine, SfxName } from './audio';

/** [音, 大きさ, 続けて鳴らさない間（秒）]。 */
type Cue = readonly [SfxName, number, number?];
// 一斉に鳴る場合も、方向の異なる返事を別々に聞き取れる間だけ残す。
const STIR: Record<Signal, Cue> = {
  iron: ['iron_draw', 0.78], shackle: ['chains_step', 0.65], rope: ['tension', 0.88],
  powder: ['fuse', 0.89], hoof: ['hoof', 0.78], stone: ['collapse_stone', 0.48],
  water: ['keel_step', 0.81], panel: ['timber', 0.67], lamp: ['torch_swap', 0.61],
  glass: ['prism', 0.76], chime: ['bell_split', 0.87], chisel: ['chisel', 0.85],
  paper: ['leaves', 0.78], breath: ['exhale', 0.84], bone: ['skeleton_rattle', 0.67],
  vermin: ['skitter', 0.76], pulse: ['ribbeat', 0.9], ember: ['fuse', 0.69],
  gravel: ['grit', 0.82], snarl: ['startle', 0.82], coin: ['change', 0.8], cradle: ['timber', 0.84],
};
// 道具が動き出す時の音。技本体の音に重ねるので、発動音は短く、同じ品が複数あっても一度だけ。
// 壁がせり上がる音・石指の捺印・鴉の離陸など、実際に発生した時に鳴らすものはここでは鳴らさない。
const HANDLING: Record<string, Cue> = {
  thousand: ['iron_draw', 0.53], mirror: ['prism', 0.36], procession: ['march', 0.26],
  headsman: ['chains_step', 0.47], abyss: ['crosswind', 0.34], furrow: ['chisel', 0.48],
  hoarse: ['march', 0.53], tether: ['net', 0.46], longnail: ['hammer', 0.31], heel: ['wings', 0.41],
  clapper: ['clapper', 0.45], marrow: ['ribbeat', 0.47], anvil: ['anvil', 0.45], judge: ['bell_split', 0.29],
  weather: ['crosswind', 0.48], starfall: ['prism', 0.47], poacher: ['string_snap', 0.46],
  vigil: ['torch_swap', 0.57], moths: ['leaves', 0.61], handbell: ['bell_thin', 0.31], hangrope: ['tension', 0.62],
  slick: ['spill', 0.49], kiln: ['pot_break', 0.35], pyrewalk: ['hoof', 0.36], magazine: ['fuse', 0.42],
  censer: ['air_pipe', 0.5], thorncoat: ['creak', 0.46], ringer: ['chains_step', 0.36], roll: ['armor_step', 0.49],
  crown: ['bone_step', 0.42], leechring: ['sip', 0.36], bogheart: ['keel_step', 0.46], ribcage: ['skeleton_rattle', 0.35],
  twin: ['exhale', 0.55], charnel: ['gate_ajar', 0.34], pall: ['shuffle', 0.49],
  swallowedkey: ['gate_shut', 0.32], lastbreath: ['exhale', 0.39], broodshell: ['timber', 0.32],
  thirdswing: ['collapse_stone', 0.36], nightlight: ['fuse', 0.26], erasedname: ['wraith_shriek', 0.28],
  noknot: ['net', 0.45], pricetag: ['pick_up', 0.22], keystone: ['chisel', 0.5], dutytag: ['iron_draw', 0.29], birdcage: ['axle', 0.35],
};
const FRACTURE: Record<Material, Cue> = {
  timber:['collapse_wood',0.84], stone:['collapse_stone',0.78], soil:['grit',0.88],
  iron:['iron_fall',0.79], swords:['loose_iron',0.82], rope:['string_snap',0.88],
  wax:['snuff',0.85], pot:['pot_break',0.85], vat:['coopers_hoop',0.37],
  raft:['backwash',0.84], bone:['skeleton_rattle',0.92], egg:['egg_sack',0.81],
  glass:['mirror_crack',0.92], bell:['bell_fall',0.74], quill:['paper_tear',0.82],
  silk:['drape',0.81], skin:['hide_rim',0.78],
};
// 同じ息から飛ぶ五つの玉は一吹き。隣の部屋で矢が放たれても、片方の合図を消さない。
const MISSILES: Record<string, Cue> = {
  foearrow: ['bow', 0.4, 0.06],
  wisp: ['wisp_cast', 0.56, 0.18],
  foemote: ['lamp_spit', 0.54, 0.21],
  bile: ['throat_spray', 0.65, 0.16],
  soul: ['drowned_breath', 0.71, 0.27],
};
const CUES: Record<string, Cue | readonly Cue[]> = {
  shieldShift: ['braced_iron', 0.78, 0.19],
  armorSpin: ['iron_sweep', 0.75, 0.17], armorReap: ['iron_reap', 0.76, 0.15],
  ranks: ['horn', 0.36],
  inherit: [['chains_step', 0.54, 0.36], ['bell_strike', 0.25, 0.32]], charnel: ['iron_draw', 0.36, 0.27],
  jaw: [['eel_snap',0.79,0.29],['keel_step',0.42,0.38]], backwash: ['backwash',0.75,0.43],
  tremble: ['current',0.76,0.62], discharge: ['arc_flash',0.65,0.45],
  short: [['keel_step',0.76,0.39],['string_snap',0.72,0.21]],
  sniff: [['exhale',0.77,0.37],['grit',0.41,0.32]],
  whisper: [['exhale',0.83,0.51],['paper_tear',0.49,0.29]],
  callnote: [['bell_thin',0.71,0.51],['clapper',0.54,0.55]],
  watchme: [['exhale',0.57,0.46],['prism',0.55,0.43]],
  witnessed: [['bell_thin',0.43,0.35],['spill',0.39,0.29]],
  stolen: [['backwash',0.58,0.48],['wraith_shriek',0.38,0.43]],
  scoop: [['grit',0.62,0.4],['iron_draw',0.48,0.3]],
  smother: [['snuff',0.83,0.48],['bone_step',0.53,0.2]],
  flourfire: [['fuse',0.57,0.3],['exhale',0.48,0.36]],
  gatebar: [['drop_bar', 0.85, 0.42], ['shield_drive', 0.45, 0.43]],
  hinge: ['axle', 0.34, 0.53],
  latch: [['gate_shut', 0.48, 0.46], ['hit_mail', 0.26, 0.36]],
  doorbeat: [['gate_shut',0.72,0.39],['hit_mail',0.58,0.45]],
  doorbar: [['gate_shut',0.92,0.52],['timber',0.65,0.44]],
  doorlock: [['iron_draw',0.66,0.36],['bell_thin',0.49,0.38]],
  sealwax: [['brass_bowl',0.38,0.31],['paper_tear',0.7,0.43]],
  linebuckles: [['shuffle',0.78,0.43],['grit',0.58,0.33]],
  pressgate: [['timber',0.71,0.51],['collapse_wood',0.58,0.32]],
  tread: ['bone_step',0.45,0.24],
  pitlamp: [['lamp_wick',0.69,0.21],['loose_iron',0.68,0.19]],
  irontrip: [['iron_fall',0.76,0.35],['grit',0.6,0.4]],
  firebird: [['crow_caw',0.7,0.49],['fuse',0.77,0.23]],
  firewings: [['wings',0.71,0.22],['torch_swap',0.82,0.32]],
  lappot: [['sip',0.69,0.28],['brass_bowl',0.46,0.4]],
  tipstew: [['spill',0.91,0.28],['pan_drop',0.74,0.4]],
  spitbroth: [['backwash',0.77,0.36],['exhale',0.71,0.28]],
  forgeknock: [['anvil',0.89,0.29],['hit_mail',0.57,0.32]],
  undermill: [['millstone',0.68,0.29],['collapse_stone',0.67,0.36]],
  haulstone: [['grit',0.8,0.24],['tension',0.77,0.54]],
  stonespin: [['drape',0.74,0.6],['chains_step',0.57,0.51]],
  beckon: [['exhale', 0.61, 0.26], ['lamp_wick', 0.72, 0.36]],
  cargo: [['timber', 0.68, 0.26], ['tension', 0.64, 0.32]], strapbreak: [['clawbar', 0.8, 0.48],['grit',0.44,0.21]],
  weigh: ['pan_drop', 0.68, 0.2], garland: [['hit_mail', 0.67, 0.3], ['leaves', 0.55, 0.26]],
  millstart: ['millstone', 0.94, 0.31], millroll: ['millstone', 0.54, 0.19], millbank: ['timber', 0.82, 0.18],
  milltap: [['chisel', 0.63, 0.24], ['iron_step', 0.82, 0.21]], millsink: ['bow_wave', 0.54, 0.25],
  drinkBlood: [['sip', 0.58, 0.35], ['pulse_draw', 0.34, 0.35]],
  straw: [['skitter', 0.46, 0.35], ['timber', 0.35, 0.35]], swarming: ['swarm', 0.68, 0.21], honey: ['pulse_draw', 0.48, 0.22],
  dropHook: ['well_hook', 0.81, 0.38], trip: [['chains_step', 0.71, 0.18], ['timber', 0.35, 0.2]], unhook: ['tension', 0.4, 0.36],
  anchorcast: [['keel_step', 0.8, 0.24], ['chains_step', 0.44, 0.25]], spur: ['hoof', 0.61, 0.098],
  laststand: [['bell_strike_dawn', 0.65, 3], ['gate_shut', 0.58, 3]], thaw: ['iron_draw', 0.52, 2],
  clayskip: ['pot_break', 0.68, 0.18], hearthring: ['fuse', 0.57, 0.33],
  wispstep: ['torch_swap', 0.46, 0.17], backsweep: ['crosswind', 0.52, 0.69],
  unlace: [['tension', 0.44, 0.2], ['skeleton_rattle', 0.57, 0.19]], snaprib: ['hit_bone', 0.74, 0.07],
  trade: [['crosswind', 0.39, 0.54], ['exhale', 0.57, 0.33]], pall: ['leaves', 0.44, 0.43],
  briar: ['tension', 0.51, 0.19], bloomThorn: [['leaves', 0.48, 0.28], ['string_snap', 0.56, 0.25]],
  pullknot: ['tension', 0.64, 0.31], setwatch: ['chisel', 0.46, 0.39], liftwatch: ['iron_draw', 0.56, 0.39],
  flutter: ['leaves', 0.55, 0.35],
  rainChange: ['drizzle', 0.61, 0.39], wispBack: ['crosswind', 0.29, 0.41], rain: ['drizzle', 0.24, 0.34],
  looseTooth: [['clawbar', 0.59, 0.16], ['net', 0.31, 0.18]], shootingStar: ['orbit_chime', 0.34, 0.22],
  haft: ['timber', 0.31, 0.12], gather: ['windlass', 0.74, 0.26], bundle: [['string_snap', 0.46, 0.23], ['iron_draw', 0.61, 0.26]],
  nail: ['chisel', 0.64, 0.11], nailpull: ['clawbar', 0.64, 0.22], pinion: ['crosswind', 0.71, 0.34],
  coffin: ['lid', 0.78, 0.27], woodfall: ['timber', 0.42, 0.25], cremate: [['fuse', 0.69, 0.26], ['lid', 0.49, 0.3]],
  breakglass: ['mirror_crack', 0.76, 0.3], pawn: ['coin_edge', 0.69, 0.2],
  flint: [['chisel', 0.61, 0.32], ['fuse', 0.66, 0.45]], execution: [['iron_draw', 0.66, 0.24], ['grain_cut', 0.6, 0.24]],
  subside: ['grit', 0.9, 0.24], pitfall: [['collapse_stone', 0.78, 0.3], ['gate_shut', 0.51, 0.31]],
  swingweight: ['pendulum', 0.73, 0.6], lockchain: ['chains_step', 0.62, 0.19], cage: ['iron_draw', 0.39, 0.68],
  verdict: ['verdict', 0.79, 0.26], clemency: ['bell_fall', 0.76, 0.28],
  hotiron: ['tempered', 0.61, 0.44], dropiron: [['anvil', 0.66, 0.3], ['collapse_stone', 0.38, 0.37]],
  splinter: ['bone_step', 0.54, 0.14], crackmarrow: ['skeleton_rattle', 0.66, 0.22],
  clasp: ['sucker', 0.57, 0.12], drawblood: ['blood_pull', 0.71, 0.15],
  jawopen: ['sheep_bell', 0.63, 0.13], jawsnap: ['brood_bite', 0.74, 0.15],
  barrel: ['coopers_hoop', 0.71, 0.37], kindle: ['fuse', 0.88, 0.18], tide: ['backwash', 0.7, 0.43],
  inhale: ['filter', 0.67, 0.09], exhale: ['bellows', 0.73, 0.55],
  seal: ['seal_stamp', 0.58, 0.24], decree: ['ruling', 0.71, 0.15], poisonCup: ['spill', 0.75, 0.22],
  lampPlaced: ['brass_bowl', 0.62, 0.31], wick: ['snuff', 0.6, 0.14], tainted: ['sip', 0.7, 0.17],
  axle: ['axle', 0.43, 0.69], deathbell: ['bell_low', 0.51, 1.2],
  watchshot: ['watch_bow', 0.58, 0.15], ensnare: ['net', 0.62, 0.26], sanctuary: ['clapper', 0.71, 0.4],
  downwind: ['crosswind', 0.9, 2.1],
  kilnstrike: [['collapse_stone', 0.61, 0.12], ['iron_step', 0.63, 0.12]],
  bellows: [['bellows', 0.77, 0.45], ['heave', 0.49, 0.3]],
  fallingBlade: [['timber',0.46,0.32],['grain_cut',0.78,0.24]],
  netCastOff: [['string_snap',0.72,0.24],['net',0.74,0.25]],
  draught: [['collapse_stone',0.57,0.3],['quench',0.75,0.35]],
  cofferFall: [['chains_step',0.79,0.25],['bell_thin',0.53,0.42]],
  joint: ['string_snap', 0.87, 0.12], sickle: ['grain_cut', 0.7, 0.19], gnaw: ['skitter', 0.55, 0.14],
  douse: ['quench', 0.66, 0.39], drawLamp: ['lamp_draw', 0.79, 0.66],
  towline: ['tension', 0.76, 0.15], pipes: ['air_pipe', 0.81, 0.21], splash: ['keel_step', 0.51, 0.22],
  tossring:['change',0.5,0.14], page:['leaves',0.72,0.14], kneel:['bell_thin',0.4,0.62],
  clink: ['chains_step',0.83,0.22], lightfuse: ['fuse',0.84,0.34],
  tripbell: [['bell_thin',0.61,0.15],['string_snap',0.44,0.24]],
  wind_bolt: ['windlass', 0.53, 0.24],
  vow: ['bell_strike', 0.27, 0.39], censer: ['chains_step', 0.88, 0.23], bolt_release: ['bolt_release', 0.69, 0.12],
  phantom: ['march', 0.66, 0.22], plant: ['thrust', 0.31, 0.1], crows: [['wings', 0.92, 0.29], ['crow_caw', 0.33, 1.5]],
  unroll: [['leaves',0.6],['chisel',0.32]], meridian: [['prism',0.63],['crosswind',0.42]], sidereal: ['tension',0.56],
  salute: ['chains_step', 0.59, 0.32], unwind: ['tension', 0.64], bendwood: ['creak', 0.68],
  bough: [['timber', 0.89], ['leaves', 0.48]], rootring: ['heave', 0.52, 0.28],
  blindfold:['drape',0.68], gleam:['bell_split',0.59],
  soak: ['quench_vat', 0.9], tallow: ['spill', 0.55], catchfire: [['torch_swap', 0.55], ['fuse', 0.65]],
  fare: ['coin_edge', 0.88], haul: [['timber', 0.37], ['crossing', 0.79]],
  noticed: [['exhale', 0.36, 0.4], ['coin_edge', 0.41, 0.4]],
  intercede: [['block', 0.52, 0.1], ['pendant', 0.43, 0.14]],
  ferry: ['crossing', 0.84, 0.5], snap: ['string_snap', 0.72, 0.11],
  sweep: ['swing', 0.7], arrow: ['bow', 0.6, 0.04], shot: ['bow', 0.5, 0.05], dodge: ['dodge', 0.7], dash: ['dodge', 0.6], parry: ['block', 0.9], phase: ['wraith_shriek', 0.7],
  blast: [['collapse_stone', 0.5, 0.12], ['heave', 0.4, 0.1]], nova: ['bell_toll', 0.55, 0.2], ring: ['bell_toll', 0.35, 0.15], slam: ['heave', 0.8, 0.06], thud: ['heave', 0.6, 0.08], quake: ['collapse_stone', 0.6, 0.2], crack: ['collapse_stone', 0.35, 0.12], bell: ['bell_strike', 0.4, 0.2], bellfall: ['bell_strike', 0.5, 0.08], ray: ['bell_strike_dawn', 0.3, 0.06], coldray: ['bell_strike_dawn', 0.3, 0.06], starnova: ['bell_toll', 0.55, 0.2], star: ['pot_break', 0.45, 0.08], rock: ['collapse_stone', 0.45, 0.12], crackline: ['collapse_stone', 0.55, 0.15], ribrise: [['bell_toll', 0.35, 0.15], ['skeleton_rattle', 0.55, 0.12]], beam: ['bell_strike_dawn', 0.35, 0.2],
  peal: ['bell_strike', 0.4, 0.2], waxray: ['bell_strike_dawn', 0.3, 0.06], fireray: ['torch_swap', 0.4, 0.1], waxfall: ['heave', 0.4, 0.08], waxline: ['heave', 0.5, 0.15], waxburst: ['pot_break', 0.55, 0.15], waxring: ['heave', 0.5, 0.15], wash: ['dodge', 0.6, 0.15], waterline: ['dodge', 0.5, 0.15], upwell: ['dodge', 0.5, 0.08], flood: ['dodge', 0.7, 0.2], floodfar: ['dodge', 0.7, 0.2], mire: ['dodge', 0.6, 0.08], drag: ['heave', 0.5, 0.15], firering: ['torch_swap', 0.7, 0.15], pyre: ['torch_swap', 0.8, 0.2],
  sword: ['block', 0.4, 0.06], swords: ['block', 0.55, 0.15], swordring: ['block', 0.6, 0.2], bladefan: [['sliding_cut', 0.63], ['string_snap', 0.44]], ribline: ['skeleton_rattle', 0.6, 0.12], ribring: ['skeleton_rattle', 0.36, 0.12], downbeat: ['hide_center', 0.93], upbeat: ['hide_rim', 0.84], hangfall: ['heave', 0.45, 0.08],
  talons: ['talons', 0.66, 0.15],
  gore: ['claw', 0.6, 0.08], bile: ['claw', 0.4, 0.1], bones: ['skeleton_rattle', 0.6, 0.1], summon: ['heave', 0.5, 0.1], rise: ['heave', 0.4, 0.12], dirt: ['heave', 0.25, 0.2], whip: ['swing', 0.6, 0.08], hurt: ['hurt', 0.8, 0.12], ward: ['block', 0.5, 0.1], wardup: ['bell_strike_dawn', 0.4], guard: ['block', 0.6, 0.06], clang: ['block', 0.5, 0.05],
  herodown: [['knight_down', 0.9], ['great_bell', 0.5]], revive: ['heave', 0.7], heal: ['heal', 0.6, 0.3], levelup: ['bell_dawn', 0.45], takeitem: ['pick_up', 0.7, 0.05], takemat: ['pick_up', 0.35, 0.05], takeflask: ['pick_up', 0.4], equip: ['pick_up', 0.6], chest: [['creak', 0.7], ['pick_up', 0.4]], deposit: ['collapse_wood', 0.3],
  potbreak: ['pot_break', 0.6, 0.05], cratebreak: ['crate_break', 0.6, 0.05], build: ['build', 0.7, 0.08], scrap: ['collapse_wood', 0.5], structfell: ['collapse_wood', 0.8, 0.1], ballista: ['bolt_release', 0.81, 0.11], greatarrow: ['bow', 0.8], doorbreak: ['wall_hit', 0.6, 0.08], lamphit: ['door_break', 0.6, 0.3], forge: [['hammer', 0.8], ['anvil', 0.5]], bind: ['wraith_shriek', 0.4], bury: ['great_bell', 0.35],
  lastcall: [['bell_low', 0.62], ['bell_strike_dawn', 0.35]], lastfire: ['torch_swap', 0.47, 1.2],
  pinhole: [['prism', 0.48, 0.24], ['snuff', 0.36, 0.24]],
  lull: ['bell_toll', 0.35], snuff: ['dodge', 0.5],
  pulse: ['ribbeat', 0.83, 0.3], creak: ['timber', 0.77, 0.29],
  unpin: ['unpin', 0.77],
  mech: ['creak', 0.8], gateopen: ['gate_open', 0.9], guarddown: ['bell_toll', 0.4], post: ['torch_swap', 0.8], landopen: ['great_bell', 0.6], dusk: ['bell_dusk', 0.6], dawn: ['bell_dawn', 0.6], hordestart: [['horn', 0.9], ['bell_alarm', 0.5]], wave: ['horn', 0.6], hordewon: ['bell_dawn', 0.7], hordelost: ['great_bell', 0.6], bossreset: ['bell_toll', 0.3],
  howl: ['howl', 0.7, 0.8], hound: ['startle', 0.5, 0.3], foeswing: ['swing', 0.35, 0.05], kick: ['swing', 0.4, 0.05], clutch: ['swing', 0.35, 0.05], rope: ['swing', 0.4, 0.08], hang: ['gate_open', 0.5, 0.1], deny: ['ui_close', 0.35, 0.3], lost: ['pick_up', 0.5], recall: ['bell_strike_dawn', 0.3], arrive: ['bell_strike_dawn', 0.35], vanish: ['dodge', 0.4, 0.1], stick: ['wall_hit', 0.2, 0.06], dodged: ['swing', 0.3, 0.1], trap: ['whittle', 0.5, 0.1], sign: ['crow_caw', 0.5], collapse: ['collapse_stone', 0.8, 0.2],
};
// 技を出す前に手元で鳴る物。回避で中断できる溜めには着弾・点火・命中の音を足さない。
// 踏み込み斬り、盾打ち、影渡りなどは実際に動き出した瞬間の音だけで伝える。
const PREPARE: Record<string, Cue> = {
  riposte: ['hilt', 0.44], whirl: ['iron_draw', 0.35], leap: ['heave', 0.48], wave: ['two_hand', 0.45],
  sweep: ['two_hand', 0.57], warcry: ['exhale', 0.62], pierce: ['shaft', 0.52], hurl: ['tension', 0.38],
  vault: ['shuffle', 0.43], flurry: ['shaft', 0.28, 0.42], crush: ['maul', 0.55], toll: ['clapper', 0.31],
  break: ['maul', 0.36], tremor: ['iron_step', 0.43], volley: ['wood_bend', 0.38], longshot: ['wood_bend', 0.72],
  rain: ['tension', 0.4], snare: ['whittle', 0.42], orbit: ['pendant', 0.48], sending: ['staff_light', 0.32],
  knell: ['clapper', 0.42], rope: ['net', 0.44], oil: ['backwash', 0.24], torch: ['torch_swap', 0.42],
  firewalk: ['fuse', 0.36], keg: ['coopers_hoop', 0.38], smoke: ['filter', 0.5],
  smite: ['pendant', 0.3], aegis: ['iron_draw', 0.31], hammers: ['chains_step', 0.3],
  warden: ['march', 0.33], raise: ['bone_step', 0.31], lance: ['blood_pull', 0.29], mire: ['sucker', 0.41],
  bones: ['bone_step', 0.38], corpseburst: ['exhale', 0.33], shroud: ['wings', 0.37],
};
// 触れた物の音。門の開閉、騒ぎ出した群れの音は、実際に動いた所から別に届く。
// false は専用の合図だけで足りるもの。数字違いの同じ道具は同じ材質の音を使う。
const TOUCH: Record<string, Cue | false> = {
  basket: ['well_hook', 0.58], knock: ['knuckle', 0.89], shutters: ['reply', 0.97], answer: ['drop_bar', 0.92],
  decree: ['seal_stamp', 0.51], ossuary: ['skeleton_rattle', 0.55, 0.54], signal: ['torch_swap', 0.72],
  hive: ['leaves', 0.43], chock: false, barn: ['gate_ajar', 0.67], cord: ['string_snap', 0.71],
  haul: ['windlass', 0.74], empty: ['net', 0.51], pitch: ['chisel', 0.33, 0.23], kennel: ['snuff', 0.45],
  brine: ['spill', 0.68], last: ['fuse', 0.74], taper: ['lamp_wick', 0.66], mould: ['loose_iron', 0.54], snare: ['string_snap', 0.59],
  brace: ['timber', 0.71], pot: ['spill', 0.66], tongue: ['iron_draw', 0.5], cast: ['clapper', 0.58], strike: false,
  bread: ['leaves', 0.48], smoke: ['fuse', 0.74], hail: false, slate: ['chisel', 0.7], brick: ['grit', 0.53],
  rinse: ['current', 0.4], ink: false, copied: false, give: ['flask_down', 0.85], take: ['cabinet', 0.75],
  mute: ['string_snap', 0.62], blank: ['change', 0.6], pay: ['coin_edge', 0.63], linen: ['linen', 0.85], measure: ['tension', 0.61],
  plug: ['chains_step', 0.69], seam: ['paper_tear', 0.77], oil: ['torch_swap', 0.55], wax: ['filter', 0.47],
  bare: ['exhale', 0.58], sign: ['seal_stamp', 0.49], lift: ['timber', 0.59], hook: ['clawbar', 0.7],
  knot: ['grain_cut', 0.51], wick: ['snuff', 0.69], brake: ['clawbar', 0.54], aim: ['prism', 0.48, 0.26],
  platter: ['brass_bowl', 0.58], serve: ['lid', 0.53], draw: ['leaves', 0.69], protest: ['hit_wood', 0.54],
  loom: ['string_snap', 0.56], slit: ['grit', 0.57], crawl: ['grit', 0.52], wage: ['change', 0.61],
  spark: ['pan_drop', 0.61], cell: ['iron_draw', 0.59], pass: ['keel_step', 0.64], back: ['keel_step', 0.53],
  shell: ['egg_sack', 0.33, 0.57], mine: ['chisel', 0.65, 0.23], cover: ['axle', 0.67], print: ['leaves', 0.59],
  bung: ['coopers_hoop', 0.61], lantern: ['brass_bowl', 0.44], scraps: ['hit_flesh', 0.39], sack: ['drape', 0.4],
  weigh: ['grit', 0.52], label: ['seal_stamp', 0.53], peel: ['chisel', 0.66], waste: ['chains_step', 0.61],
};
const WORKSHOP: Record<string, Cue | false> = {
  fort: false, swords: ['iron_draw', 0.44], abbey: ['tension', 0.57], inn: ['cabinet', 0.49], tree: ['spill', 0.66],
  chapel: ['backwash', 0.47], quarry: ['windlass', 0.54, 0.67], valley: ['chisel', 0.53], manor: ['chains_step', 0.57], crypt: ['hit_bone', 0.54],
};
const HAND: Record<string, Cue | false> = {
  light: ['torch_swap', 0.61], lower: ['string_snap', 0.62], pull: ['iron_draw', 0.68], crank: ['windlass', 0.53],
  ferry: ['keel_step', 0.61], bell: false, snuff: ['snuff', 0.62], cortege: ['clapper', 0.42],
  break: ['clawbar', 0.63], statue: ['grit', 0.48], stone: ['chisel', 0.6], relic: ['pendant', 0.54], altar: ['tempered', 0.46],
};
function touch(g: Game, e: Fx): Cue | false | undefined {
  if (e.text !== 'work' && e.text !== 'handle') return HAND[e.text ?? ''];
  const id = e.type ?? '';
  if (id === 'tool') return WORKSHOP[g.zone.id];
  if (id.endsWith('-bell')) return false;
  return TOUCH[id.startsWith('signal-') ? 'signal' : id.replace(/-?[0-9]+$/, '')];
}
const SHED: Record<ReturnType<typeof loosened>, Cue> = {
  shell: ['carapace', 0.58, 0.15], metal: ['guard_break', 0.6, 0.1], wood: ['wood_bend', 0.61, 0.23], ghost: ['crosswind', 0.39, 0.18],
  flesh: ['drape', 0.68, 0.19], fur: ['grit', 0.49, 0.15], bone: ['skeleton_rattle', 0.57, 0.12],
  ring: ['chains_step', 0.46, 0.14], feather: ['wings', 0.48, 0.23], mud: ['wet_boot', 0.61, 0.16],
};
const SURFACE: Record<ReturnType<typeof struck>, SfxName> = {
  shell: 'hit_shell', bone: 'hit_bone', metal: 'hit_mail', wood: 'hit_wood', ghost: 'hit_spirit', flesh: 'hit_flesh',
};

// 箱や主から一度に何点も落ちた時は、一番気づいてほしい品の位置で一度だけ鳴らす。
// 並の掘り出し物は普通の逸品より少なく、銀糸が低くて草に隠れる。
const dropPriority = (e: Fx) => e.n === 3 ? 5 : e.text === 'rare' ? (e.n === 2 ? 4 : 3) : e.n ?? 0;
const DROPS: readonly Cue[] = [
  ['leather_drop', 0.49, 0.14], ['iron_drop', 0.47, 0.16], ['steel_drop', 0.55, 0.23],
  ['silver_drop', 0.67, 0.26], ['gold_drop', 0.7, 0.26], ['relic_drop', 0.77, 0.26],
];

export class Cues {
  private last = new Map<string, number>();
  constructor(private audio: AudioEngine) {}
  private play(id: string, c: Cue, now: number, o: { pan: number; distance: number }, k = 1): void {
    if (now - (this.last.get(id) ?? -9) < (c[2] ?? 0.03)) return;
    this.last.set(id, now); this.audio.play(c[0], { volume: c[1] * k, ...o });
  }
  on(g: Game, list: readonly Fx[], now: number, panOf: (x: number, y: number) => number): void {
    const h = g.hero;
    // いくつもの太鼓が応える部屋でも、足元に近い物の向きで一度だけ鳴らす。
    let drum: Fx | undefined, struckSkin = false;
    let drop: Fx | undefined, highest = -1, distance = 700;
    for (const e of list) {
      if (e.k === 'itemdrop') {
        const priority = dropPriority(e), d = Math.hypot(e.x - h.x, e.y - h.y);
        if (d <= 700 && (priority > highest || priority === highest && d < distance)) {
          drop = e; highest = priority; distance = d;
        }
      }
      if (e.k === 'downbeat' || e.k === 'upbeat') struckSkin = true;
      if (e.k !== 'ribrise' || e.text !== 'drum') continue;
      if (!drum || Math.hypot(e.x-h.x, e.y-h.y) < Math.hypot(drum.x-h.x, drum.y-h.y)) drum = e;
    }
    for (const e of list) {
      const far = e.x || e.y ? Math.hypot(e.x - h.x, e.y - h.y) : 0;
      if (far > 700) continue;
      const o = { pan: far > 12 ? panOf(e.x, e.y) : 0, distance: far };
      if (e.k === 'ribrise' && (struckSkin || e.text === 'drum')) {
        if (e === drum) this.play('respond', ['drum_answer', 0.72, 0.22], now, o);
        continue;
      }
      if (e.k === 'mech') {
        const cue = touch(g, e);
        if (cue) this.play('hand:' + cue[0], cue, now, o);
        if (cue !== undefined) continue;
      }
      if (e.k === 'cast') {
        const prep = PREPARE[e.text ?? ''];
        if (prep) this.play('ready:' + e.text, prep, now, o);
        continue;
      }
      if (e.k === 'setPoint') { this.play('prepareTip', ['wood_bend', 0.34, 0.15], now, o); continue; }
      if (e.k === 'caughtPoint') { this.play('halt', ['haft_end', 0.66, 0.15], now, o); continue; }
      if (e.art === 'ironKnot') { this.play('mourning', ['ankle_iron',0.68,0.2], now, o); continue; }
      if (e.art === 'soulGlass') { this.play('lastBreath', ['last_breath',0.51,0.3], now, o); continue; }
      if (e.art === 'inhale') { this.play('drawBreath', ['draw_breath',0.62,0.24], now, o); continue; }
      if (e.art === 'sever') { this.play('sever', ['sliding_cut',0.67,0.28], now, o); continue; }
      if (e.art === 'suture') { this.play('suture', ['taut_wire',0.56,0.26], now, o); continue; }
      if (e.art === 'scourge') { this.play('scourge', ['swarm',0.38,0.72], now, o); continue; }
      if (e.art === 'tallow') { this.play('tallow', ['lamp_wick',0.57,0.4], now, o); continue; }
      if (e.art === 'shoulder') { this.play('shoulder', ['body_check',0.69,0.24], now, o); continue; }
      if (e.k === 'weight') { this.play('weight', ['iron_step',0.54,0.2], now, o); continue; }
      if (e.art === 'looseEnds') { this.play('escape', ['tension',0.65,0.25], now, o); continue; }
      if (e.art === 'heelBlade') { this.play('heel', ['sliding_cut',0.56,0.15], now, o); continue; }
      if (e.k === 'shed') { this.play('molt', ['cast_off',0.65,0.18], now, o); continue; }
      if (e.art === 'pennant') { this.play('order', ['side_drum',0.58,0.24], now, o); continue; }
      if (e.art === 'sidelight') { this.play('sideCup', ['spilt_lamp',0.59,0.1], now, o); continue; }
      if (e.art === 'filament') { this.play('filament', ['taut_wire', 0.54, 0.2], now, o); continue; }
      if (e.k === 'castShadow') { this.play('javelin', ['shaft_echo', 0.53, 0.23], now, o); continue; }
      if (e.art === 'heelSweep') { this.play('lever', ['haft_end', 0.66, 0.23], now, o); continue; }
      if (e.k === 'tune') { this.play('tuneBell', ['tune_bell', 0.61, 0.24], now, o); continue; }
      if (e.art === 'resound') { this.play('ringBells', ['sound_bells', 0.7, 0.35], now, o); continue; }
      if (e.art === 'chips') { this.play('chips', ['pebbles', 0.66, 0.21], now, o); continue; }
      if (e.art === 'tremorDust') { this.play('tremor', ['tremor', 0.62, 0.23], now, o); continue; }
      if (e.art === 'wallPin') { this.play('wallPin', ['shaft_lock', 0.75, 0.12], now, o); continue; }
      if (e.art === 'wallCrash') { this.play('wallCrash', ['wall_hit', 0.73, 0.14], now, o); continue; }
      if (e.art === 'bodyCheck') { this.play('bodyCheck', ['body_check', 0.67, 0.13], now, o); continue; }
      if (e.art === 'impale') { this.play('quills', ['quills', 0.68, 0.16], now, o); continue; }
      if (e.art === 'tonic') { this.play('stopper', ['stopper', 0.59, 0.3], now, o); continue; }
      if (e.art === 'furnace') { this.play('vent', ['bellows', 0.64, 0.52], now, o); continue; }
      if (e.art === 'lamps') { this.play('lamp', ['lamp_wick', 0.33, 2.2], now, o); continue; }
      if (e.k === 'dash' && e.art === 'lunge') { this.play('running', ['sliding_cut', 0.75, 0.11], now, o); continue; }
      if (e.art === 'retort') { this.play('retort', ['shield_drive', 0.61, 0.13], now, o); continue; }
      if (e.k === 'cone' && e.art === 'bash') { this.play('drive', ['shield_drive', 0.76, 0.26], now, o); continue; }
      if (e.k === 'clot' && e.text === 'martyr') { this.play('clot', ['blood_clot', 0.61, 0.4], now, o); continue; }
      if (e.k === 'ray' && e.text === 'martyr') { this.play('returnBlade', ['blood_edge', 0.68, 0.14], now, o); continue; }
      if (e.k === 'heal' && e.text === 'leech') { this.play('leech', ['pulse_draw', 0.44, 0.6], now, o); continue; }
      if (e.k === 'thud' && e.text === 'worm') {
        this.play('upturn', ['heave', 0.48, 0.19], now, o);
        this.play('burrow', ['skeleton_rattle', 0.38, 0.19], now, o);
        continue;
      }
      if (e.k === 'thud' && e.text === 'giant') { this.play('heel', ['heave', 0.36, 0.38], now, o); continue; }
      if (e.art === 'backShield') { this.play('rim', ['shield_drive', 0.53, 0.15], now, o); continue; }
      if (e.art === 'backEdge') { this.play('edge', ['swing', 0.43, 0.15], now, o); continue; }
      if (e.art === 'fellRight' || e.art === 'fellLeft') { this.play('hewing', ['two_hand', 0.51, 0.14], now, o); continue; }
      if (e.k === 'swingstart' || e.k === 'swing') {
        const start = e.k === 'swingstart', last = e.n === 2;
        // 引き始めと手を離す時を分ける。回避で取り消したのに矢の音が鳴らないようにする。
        let cue: Cue | undefined;
        if (e.text === 'ghost') cue = ['swing', 0.17];
        else if (e.type === 'bow') cue = start ? ['wood_bend', 0.43] : [e.art === 'longdraw' ? 'bow_heavy' : 'bow', 0.51];
        else if (e.type === 'rite') {
          if (start && last && e.art === 'cense') cue = ['pendant', 0.54];
          else if (!start) cue = last && (e.art === 'crook' || e.art === 'cast2') ? ['pole_drop', 0.56] : ['staff_light', last ? 0.58 : 0.42];
        } else if (start) {
          if (e.art === 'pike' || e.art === 'fence' || e.type === 'spear' && e.art !== 'part') cue = ['shaft', 0.56];
          else if (e.type === 'great') cue = ['two_hand', last ? 0.69 : 0.61];
          else if (e.type === 'mace') cue = ['maul', last ? 0.63 : 0.56];
          else cue = ['swing', e.art === 'press' ? 0.18 : 0.48];
        } else if (e.art === 'press' || e.art === 'pick' || e.art === 'prongs') cue = ['hilt', 0.57];
        else if (e.art === 'backbit' || e.art === 'wheel') cue = ['swing', 0.39];
        else if (last && (e.type === 'mace' || e.type === 'great') && e.art !== 'lift' && e.art !== 'bit') cue = ['pole_drop', 0.58];
        if (cue) this.play(e.k, cue, now, o);
        continue;
      }
      if (e.k === 'relic') {
        const sound = HANDLING[e.text ?? ''];
        if (sound) this.play('relic:' + e.text, sound, now, o);
        continue;
      }
      if (e.art === 'zenith') { this.play('zenith', ['falling_glass', 0.55, 0.14], now, o); continue; }
      if (e.k === 'stir' || e.k === 'bossdead') {
        const s = e.k === 'stir' ? e.text as Signal : QUIET[e.text!][0];
        this.play('room:' + s, STIR[s], now, o);
        continue;
      }
      if (e.k === 'bell' && e.text === 'fold') {
        const sound = (['fold_crow', 'fold_hound', 'fold_ewe', 'fold_wolf'] as const)[e.n ?? 0];
        this.play(sound, [sound, 0.81, 0.21], now, o);
        continue;
      }
      if (e.k === 'bell' && e.text && ['low', 'step', 'high', 'echo'].includes(e.text)) {
        const voice = e.text === 'low' ? 'bell_low' : e.text === 'step' ? 'clapper' : 'bell_thin';
        this.play('choir-' + e.text, [voice, e.text === 'echo' ? 0.14 : 0.26, 0.4], now, o);
        continue;
      }
      if (e.k === 'bell' && e.text?.startsWith('bell')) {
        this.play(e.text, [e.text === 'belllow' ? 'bell_low' : e.text === 'bellcrack' ? 'bell_split' : 'bell_thin', 0.64, 0.23], now, o);
        continue;
      }
      if (e.k === 'splash' && e.art === 'splash') {
        this.play('oiljar', ['pot_break', 0.45, 0.18], now, o);
        this.play('oilslick', ['spill', 0.7, 0.18], now, o);
        continue;
      }
      if (e.art === 'oilflash' || e.art === 'torch') {
        this.play('oilflash', ['oil_flash', e.art === 'oilflash' ? 0.94 : 0.68, 0.16], now, o);
        if (e.art === 'torch') this.play('clay', ['pot_break', 0.39, 0.18], now, o);
        continue;
      }
      if (e.art === 'oilpool') { this.play('oilpool', ['fuse', 0.58, 0.24], now, o); continue; }
      if (e.k === 'splash' && e.text === 'surge') { this.play('surge', ['bow_wave', 0.81, 0.48], now, o); continue; }
      if (e.k === 'crank') { this.play('crank', ['creak', 0.45, 0.88], now, o); continue; }
      if (e.k === 'hurt' && e.text === 'shield') { this.play('hurt', ['hurt', 0.3, 0.15], now, o); continue; }
      if (e.k === 'postfell') {
        this.play(`fall-${e.text}`,FRACTURE[e.text as Material] ?? FRACTURE.timber,now,o);
        continue;
      }
      if (e.k === 'footfall') {
        this.play('footfall', [e.text === 'keel' ? 'keel_step' : e.text === 'kiln' ? 'iron_step' : e.text === 'shrinebearer' ? 'chains_step' : 'soil_step', 0.67, 0.24], now, o);
        continue;
      }
      // 同時に二本。音量を重ねず、閂の両端から一度に外れる音にする。
      if (e.k === 'chain' && e.text === 'penitent') {
        this.play('penitent_chain', ['chains_step', 0.88, 0.14], now, o);
        this.play('penitent_slash', ['swing', 0.42, 0.1], now, o);
        continue;
      }
      if (e.k === 'chain' && e.text === 'firstkeeper') { this.play('links', ['chains_step', 0.92, 0.25], now, o); continue; }
      if (e.k === 'foeswing' && e.text === 'beetle') {
        this.play('pincers', ['pincers', 0.52, 0.094], now, o);
        continue;
      }
      if (e.k === 'dirt' && e.text === 'kite') {
        this.play('setdown', ['grit', 0.52, 0.14], now, o);
        continue;
      }
      if (e.k === 'stagger') {
        this.play('stagger', SHED[loosened(e.text)], now, o);
        continue;
      }
      if (e.k === 'foeshot') {
        const cue = MISSILES[e.text ?? ''] ?? MISSILES.foearrow;
        this.play(cue[0], cue, now, o);
        continue;
      }
      if (e.k === 'shield') { this.play('shield', [e.n ? 'ricochet' : 'buckler', 0.82, 0.08], now, o); continue; }
      if (e.k === 'shothit' && e.n) { this.play('ricochet', ['ricochet', 0.52, 0.073], now, o); continue; }
      if (e.k === 'itemdrop') {
        if (e === drop) this.play(highest === 5 ? 'relic' : highest >= 3 ? 'treasure' : 'itemdrop', DROPS[highest], now, o);
        continue;
      }
      if (e.k === 'wallrise') {
        this.play('blockade', [e.text === 'bars' ? 'gate_shut' : e.text === 'bolt' ? 'iron_draw' : e.text === 'stone' ? 'collapse_stone' : e.text === 'piles' ? 'chisel' : 'creak', 0.58, 0.25], now, o);
        continue;
      }
      if (e.k === 'hit') {
        const s = struck(e.text);
        const sound = s !== 'flesh' ? SURFACE[s] : e.type === 'cut' ? 'hit_edge' : e.type === 'pierce' ? 'hit_point' : 'hit_flesh';
        // 乱れ突きや分裂弾で複数が重なっても重低音を重ね続けない。強打はその上に通す。
        const big = !!e.r, rapid = now - (this.last.get('impact') ?? -9) < 0.135;
        this.play(big ? 'heavy-impact' : 'impact', [sound, big ? 0.81 : rapid ? 0.35 : 0.65, big ? 0.085 : 0.055], now, o);
        continue;
      }
      if (e.k === 'kill') { const s = e.text ? FOES[e.text]?.sound : ''; this.play('kill', [s === 'bone' ? 'skeleton_rattle' : s === 'ghost' ? 'wraith_shriek' : 'finish', 0.6, 0.06], now, o); continue; }
      if (e.k === 'bury' && e.text) this.audio.mourn();
      const c = CUES[e.k]; if (!c) continue;
      if (typeof c[0] === 'string') this.play(e.k, c as Cue, now, o); else (c as readonly Cue[]).forEach((q, i) => this.play(`${e.k}${i}`, q, now, o));
    }
  }
}
