// 沼と森の区画に、専用の小物（marshset）を組で置く。
// 水かさの増した土地で、舟と網と葦で食べていた跡と、沈めた死者を留める物。水ぎわには舟と杭、森には炭焼きと罠、死者の多い所には布と蝋が集まる。
import { MARSHSET as M } from '../../land/marshset';
import { G_FOREST, G_SWAMP, G_VILLAGE, G_WASTE } from '../../surface';
import type { Build, SiteDef } from '../site';
import { dressPlan, type Plan, type Scene } from './compose';

const SCENES = {
  // 水ぎわの暮らし
  boathouse: { r: 130, ground: G_SWAMP, items: [[M.boathouse, 0, -20], [M.eelpots, 112, 10, -0.35], [M.keelup, -122, 10, 0.4], [M.duckboard, 0, 60, 1.57]], low: [['blackwater', 70, 60], ['sack', -50, 56]] },
  fishing: { r: 120, ground: G_SWAMP, items: [[M.nets, 0, -20], [M.eelpots, -98, 16, 0.4], [M.sunkboat, 96, 30, -0.5], [M.duckboard, -20, 52]], low: [['blackwater', 40, 62], ['emptysack', -56, 58]] },
  boatyard: { r: 110, ground: G_VILLAGE, items: [[M.keelup, 0, 0, 0.1], [M.nets, 30, -62], [M.reeds, -92, -10, 0.3]], low: [['sack', 60, 40]] },
  reedcut: { r: 95, ground: G_SWAMP, items: [[M.reeds, 0, 0], [M.reeds, 74, -22, 1.2], [M.peat, -98, 0, 0.3]], low: [['emptysack', 40, 44], ['blackwater', -40, 60]] },
  peatcut: { r: 105, ground: G_SWAMP, items: [[M.peat, 0, 0], [M.peat, 106, -20, -0.5], [M.reeds, -82, -14, 0.5]], low: [['blackwater', 20, 64], ['sack', -50, 46]] },
  sluice: { r: 120, ground: G_SWAMP, items: [[M.sluice, 0, -16], [M.bogstakes, 108, 20, -0.3], [M.eelpots, -104, 16, 0.3]], low: [['blackwater', 0, 58], ['blackwater', 44, 64]] },
  salt: { r: 110, ground: G_VILLAGE, items: [[M.saltpan, 0, 0], [M.saltcasks, -104, -10, 0.4], [M.saltcasks, 102, -14, -0.4]], low: [['sack', 40, 56], ['sack', 56, 48]] },
  // 沈んだ道と死者
  drowned: { r: 110, ground: G_SWAMP, items: [[M.bogstakes, 0, 0], [M.sunkboat, -108, 10, 0.5], [M.lamppole, 74, -14], [M.bogstakes, 116, 30, -0.4]], low: [['blackwater', 50, 62], ['remains', -40, 60]] },
  lostway: { r: 90, ground: G_SWAMP, items: [[M.signpost, 0, -10], [M.duckboard, -40, 40, 0.2], [M.duckboard, 52, 46, -0.15], [M.lamppole, 70, -20]], low: [['blackwater', 0, 60], ['remains', 28, 20]] },
  offerings: { r: 105, ground: G_SWAMP, items: [[M.ragtree, 0, -10], [M.waxstump, 78, 22, -0.3], [M.holestone, -78, 12, 0.3]], low: [['candles', 34, 56], ['bouquet', -30, 58], ['flowers', 60, 60]] },
  stone: { r: 85, ground: G_SWAMP, items: [[M.holestone, 0, 0], [M.waxstump, -70, 14, 0.3], [M.stiltroot, 82, -4]], low: [['candles', 30, 46], ['bouquet', -28, 50]] },
  // 森の仕事
  charcoal: { r: 125, ground: G_WASTE, items: [[M.kiln, 0, -10], [M.kiln, 118, 14, -0.5], [M.mushlog, -120, -4, 0.3]], low: [['charbeam', 60, 60], ['ashbed', -30, 62], ['sack', 26, 70]] },
  trapper: { r: 100, ground: G_FOREST, items: [[M.snare, 0, 0], [M.stiltroot, -86, 0], [M.snare, 100, 14, -0.5]], low: [['remains', 36, 48], ['blackwater', -40, 50]] },
  rot: { r: 105, ground: G_FOREST, items: [[M.mushlog, 0, 0, 0.1], [M.stiltroot, 104, -6], [M.stiltroot, -106, 8]], low: [['flowers', 30, 44], ['blackwater', -44, 46]] },
  // 地下
  coffins: { r: 85, items: [[M.boatcoffin, 0, 0], [M.boatcoffin, 4, 62, 0.08], [M.waxstump, 92, 6]], low: [['blackwater', -30, 34], ['candles', 66, 44]] },
  waxed: { r: 80, items: [[M.waxstump, 0, 0], [M.stiltroot, -80, 2], [M.waxstump, 66, 16]], low: [['candles', 30, 44], ['candles', -26, 42], ['blackwater', 0, 56]] },
  stores: { r: 90, items: [[M.saltcasks, 0, 0], [M.saltcasks, 96, 8, -0.4], [M.eelpots, -98, 8, 0.4]], low: [['sack', 40, 44], ['blackwater', -30, 48]] },
  under: { r: 95, items: [[M.mushlog, 0, 0], [M.stiltroot, 108, 4], [M.bogstakes, -106, 10]], low: [['blackwater', 30, 44], ['remains', -30, 46]] },
  landing: { r: 95, items: [[M.sunkboat, 0, 0, 0.1], [M.lamppole, 78, -10], [M.nets, -10, -56]], low: [['blackwater', 30, 44], ['blackwater', -36, 48]] },
} satisfies Record<string, Scene>;
type S = keyof typeof SCENES;

const PLANS: Readonly<Record<string, Plan<S>>> = {
  marsh: {
    rooms: {
      home: ['lostway'], dike: ['drowned', 'reedcut', 'fishing'], fork: ['lostway', 'fishing'], landing: ['boathouse', 'boatyard'], stilts: ['fishing', 'reedcut'], toabbey: ['drowned'], flat: ['peatcut', 'fishing', 'drowned'], toinn: ['lostway'], drowned: ['drowned', 'offerings'], sluice: ['sluice', 'boatyard'],
      wood: ['rot', 'trapper', 'offerings'], charcoal: ['charcoal', 'rot'], totree: ['offerings'], hollow: ['trapper', 'rot', 'stone'], tochapel: ['stone'], graves: ['drowned', 'offerings'], den: ['trapper'], eelway: ['fishing'], sunkenway: ['lostway'], singway: ['stone'], charway: ['charcoal'], saltway: ['salt'], watchway: ['trapper'], candleway: ['stone'], snareway: ['trapper'],
    },
    way: [M.signpost, M.lamppole, M.holestone, M.reeds],
  },
  abbey: { rooms: { in: ['boatyard'], jetty: ['boathouse', 'fishing'], court: ['drowned', 'offerings', 'stone'], low: ['lostway'], garth: ['reedcut', 'drowned', 'offerings'], thin: ['stone'], dorm: ['offerings', 'drowned'], crack: ['drowned'], scriptorium: ['stone'], locks: ['sluice'], wing: ['sluice', 'drowned'] }, way: [M.lamppole, M.signpost] },
  inn: { rooms: { in: ['lostway'], street: ['boatyard', 'lostway'], stable: ['peatcut'], well: ['drowned', 'reedcut'], mews: ['fishing'], tannery: ['salt', 'fishing'], square: ['drowned', 'sluice', 'boatyard'], bath: ['drowned', 'stone'], cemetery: ['offerings', 'drowned'], stores: ['salt', 'reedcut'], wing: ['fishing', 'boatyard'] }, way: [M.lamppole, M.signpost, M.reeds] },
  tree: { rooms: { in: ['offerings'], glade: ['offerings', 'trapper', 'rot'], ropes: ['offerings', 'trapper'], heart0: ['rot'], bog: ['peatcut', 'drowned'], heart1: ['rot'], ring: ['offerings', 'stone', 'rot'], nests: ['trapper', 'rot'], heart2: ['stone'], thorn: ['trapper', 'charcoal'], wing: ['rot', 'offerings'] }, way: [M.holestone, M.waxstump, M.stiltroot] },
  chapel: { rooms: { in: ['stone'], approach: ['offerings', 'stone'], lych: ['stone', 'offerings'], north: ['stone'], yard: ['offerings', 'stone', 'drowned'], cells: ['stone'], east: ['drowned'], south: ['offerings', 'peatcut'], charnel: ['stone'], cloister: ['offerings', 'reedcut'], wing: ['stone', 'charcoal'] }, way: [M.waxstump, M.lamppole, M.holestone] },
  eelhouse: { rest: ['fishing', 'boathouse', 'reedcut', 'fishing', 'boatyard'], way: [M.eelpots, M.lamppole] },
  sunkway: { rest: ['lostway', 'drowned', 'fishing', 'lostway', 'rot'], way: [M.signpost, M.lamppole] },
  charcoaltown: { rest: ['charcoal', 'rot', 'peatcut', 'charcoal', 'trapper'], way: [M.mushlog, M.reeds] },
  watchpost: { rest: ['trapper', 'charcoal', 'rot', 'stone'], way: [M.lamppole, M.stiltroot] },
  snarewood: { rest: ['trapper', 'rot', 'trapper', 'offerings'], way: [M.stiltroot, M.signpost] },
  singinghole: { rest: ['under', 'waxed', 'landing'] }, wolfden: { rest: ['under', 'waxed', 'under'] }, treemid: { rest: ['under', 'waxed'] }, treedeep: { rest: ['under', 'under', 'waxed'] }, inndeep: { rest: ['landing', 'under', 'landing', 'stores'] },
  saltcellar: { rest: ['stores', 'landing', 'stores'] }, saltpans: { rest: ['salt', 'stores', 'salt', 'landing'] }, candlehouse: { rest: ['waxed', 'waxed', 'stores'] }, innmid: { rest: ['stores', 'landing', 'coffins'] }, chapeldeep: { rest: ['waxed', 'stores'] },
  abbeymid: { rest: ['coffins', 'landing', 'waxed'] }, chapelmid: { rest: ['waxed', 'coffins'] }, abbeydeep: { rest: ['coffins', 'waxed', 'coffins', 'landing'] },
};

export function marsh(b: Build, def: SiteDef): void { dressPlan(b, def, 'marshset', SCENES, PLANS[def.id] ?? {}); }
