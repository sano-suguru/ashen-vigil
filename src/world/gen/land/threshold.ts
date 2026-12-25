// 道中の寄り道の、入ってすぐの間。どこも同じ火を並べた口にせず、その場所の名の由来になる物を大きく据える。
// 名を隠しても「何の場所に来たか」が最初の画面で分かるようにする（設計書「場所」）。
import { eachFootCell, footprint } from '../../../game/footprint';
import { FIELDSET as F } from '../../land/fieldset';
import { FIELDHOLD as FH } from '../../land/fieldhold';
import { MARSHSET as M } from '../../land/marshset';
import { HIGHSET as H } from '../../land/highset';
import { HIGHHOLD as HH } from '../../land/highhold';
import { MARSHHOLD as MH } from '../../land/marshhold';
import { CITYHOLD as CH } from '../../land/cityhold';
import { CITYSET as C } from '../../land/cityset';
import { G_FIELD, G_FOREST, G_GRASS, G_GRAVE, G_ROCK, G_RUIN, G_SWAMP, G_VILLAGE, G_WASTE, G_BRIDGE, G_OLDROAD, G_PAVE, G_ROAD, G_WATER, G_EARTH, G_PLANK, G_HEWN, G_MOSAIC, G_BRICK } from '../../surface';
import { FREE, SOLID, WALL_EARTH, WALL_PLANK, WALL_HEWN, WALL_ASHLAR, WALL_BRICK, WALL_SLAG, WALL_BONE } from '../../zone';
import { CAM_BASE } from '../../../game/constants';
import type { Build, Pt, RELICS } from '../site';

/** [種類, 番号, 横, 奥, 向きのずれ]。横は正が画面の奥の側で、主役を置く。奥は進む向き。何も書かなければ道の側を向く。 */
type Piece = readonly [kind: string, v: number, u: number, w: number, turn?: number];
/**
 * 地下の灯。どこも足元の燃えさし一つだと、どの地下も同じ絵になったので、そこで暮らした者の灯を選び、置く所も壁際や天井に分ける。
 * relic は灯の元になる床の物。ない物は、同じ位置に据えた物（炉・燭台・灯柱）か、天井の穴が元になる。
 */
interface Glow { rgb: readonly [number, number, number]; z: number; relic?: 'ashbed' | 'candles'; k?: number; flicker?: number; fire?: boolean; pulse?: boolean; soft?: boolean }
const GLOW = {
  ember: { rgb: [1, 0.55, 0.26], z: 8, relic: 'ashbed' }, candle: { rgb: [1, 0.8, 0.52], z: 10, relic: 'candles', k: 0.85, flicker: 0.6 },
  hearth: { rgb: [1, 0.6, 0.28], z: 18 }, lamp: { rgb: [1, 0.86, 0.62], z: 30, flicker: 0.3, k: 0.95 },
  /** 冷めきらない鉱滓・焼けた岩の赤。 */ slag: { rgb: [1, 0.36, 0.16], z: 6, relic: 'ashbed', flicker: 0.3 },
  /** 沼の灯心草と、腐った木の光。 */ fen: { rgb: [0.5, 0.82, 0.6], z: 16, k: 0.8, flicker: 0.2, fire: false, soft: true },
  /** 天井の割れ目や井戸の口から落ちる外の光。 */ sky: { rgb: [0.62, 0.74, 0.94], z: 60, k: 0.85, flicker: 0, fire: false, soft: true },
  /** 星の欠片の青。 */ star: { rgb: [0.42, 0.56, 1], z: 24, k: 0.9, flicker: 0.1, fire: false, pulse: true, soft: true },
} satisfies Record<string, Glow>;
/** 口の間の床の形。掘り方で決まる：四角く積んだ間・長い倉・十字の礼拝所・奥に丸い後陣のある間・壁に寝床を掘った間・掘り場の段・水の削った洞。 */
type Plan = 'round' | 'square' | 'long' | 'cross' | 'apse' | 'niches' | 'steps' | 'pool';
interface Mouth { ground: number; wall?: number; plan?: Plan; /** 壁に沿って立てる支え：[種類, 番号, 間隔]。 */ posts?: readonly [string, number, number]; glow?: readonly (readonly [keyof typeof GLOW, number, number, number])[]; /** 床に散った物。 */ rest?: readonly (readonly [keyof typeof RELICS, number, number])[]; items: readonly Piece[]; low?: readonly (readonly [keyof typeof RELICS, number, number])[]; /** 屋外の灯。火鉢でなく、その場の暮らしの火。 */ fire?: readonly [u: number, w: number, r: number] }
const f = 'fieldset', m = 'marshset', h = 'highset', c = 'cityset', fh = 'fieldhold', mh = 'marshhold', hh = 'highhold', ch = 'cityhold';
const row = (kind: string, v: number, u: number, ws: readonly number[], turn = 0): Piece[] => ws.map((w) => [kind, v, u, w, turn] as const);
/** 編み垣の輪。道の側だけ口を開ける。 */
const fold = (u: number, w: number, r: number): Piece[] => Array.from({ length: 8 }, (_, i) => i).filter((i) => i !== 4).map((i) => { const a = (i / 8) * 6.283; return [f, F.hurdle, u + Math.cos(a) * r, w + Math.sin(a) * r, a + Math.PI] as const; });

const MOUTHS: Readonly<Record<string, Mouth>> = {
  // 農地
  orchard: { ground: G_FIELD, items: [...row(f, F.appletree, 104, [-96, -6, 84]), ...row(f, F.appletree, 178, [-50, 40]), ...row(f, F.appletree, -112, [-60, 40])], low: [['sack', 72, 30], ['emptysack', 70, -44], ['crow', 80, 60]] },
  shutvillage: { ground: G_VILLAGE, items: [[f, F.shuthouse, 122, -84], [f, F.shuthouse2, 128, 26], [f, F.shuthouse2, -118, -50], [f, F.shuthouse, -124, 66], ['well', 0, 86, 122]], low: [['bouquet', 78, -80], ['candles', -76, 62]] },
  taxcamp: { ground: G_RUIN, items: [[f, F.tent, 124, -46], ['fieldhold', FH.MEASURES, 104, 52], [f, F.pavises, -104, -30], [f, F.tent, -122, 70, 0.3]], low: [['sack', 70, 20], ['sack', 82, 8], ['emptysack', 64, 84], ['spear', -66, 20]], fire: [70, -4, 150] },
  sheepfold: { ground: G_GRASS, items: [...fold(148, 6, 72), [f, F.shepwagon, -112, 24, 0.2]], low: [['remains', 146, 10], ['sack', -60, 60]] },
  drywell: { ground: G_VILLAGE, items: [[f, F.wellsweep, 102, 0], [f, F.wellsweep, -112, -56, 0.4], ['handcart', 0, 84, -92], ['house', 1, -126, 60], [f, F.manger, 84, 90]], low: [['emptysack', 62, 46], ['remains', 66, -44]] },
  beehives: { ground: G_FIELD, items: [...row(f, F.skeps, 92, [-88, -16, 56]), ...row(f, F.skeps, 156, [-52, 24], 0.2), [f, F.skeps, -92, 20]], low: [['flowers', 66, -50], ['flowers', 70, 24], ['flowers', -64, -40], ['flowers', 120, 90]] },
  wagonyard: { ground: G_VILLAGE, items: [['handcart', 0, 86, -104, 1.4], ['handcart', 0, 88, -48, 1.5], ['handcart', 0, 86, 8, 1.6], [f, F.shepwagon, 104, 92, 1.7], ['handcart', 0, -84, -56, 1.6], ['handcart', 0, -86, 4, 1.4], ['wreckcart', 0, -98, 74, 1.2]], low: [['wheel', 62, 40], ['wheel', -60, -10], ['sack', 66, -44]] },
  // 沼と森
  eelhouse: { ground: G_SWAMP, items: [[m, M.boathouse, 124, -10], [m, M.nets, 108, 96, -0.3], [m, M.eelpots, -92, -36, 0.2], [m, M.eelpots, -96, 44, -0.2]], low: [['blackwater', 74, 40], ['sack', -58, 10]], fire: [72, -72, 150] },
  sunkway: { ground: G_SWAMP, items: [[m, M.signpost, 72, 20, -0.4], [m, M.sunkboat, 122, -58, 0.5], [m, M.bogstakes, 124, 78], [m, M.lamppole, -72, -30], [m, M.bogstakes, -112, 44, 0.5]], low: [['blackwater', 70, -20], ['blackwater', -64, 40], ['remains', 92, 40]] },
  charcoaltown: { ground: G_WASTE, items: [[m, M.kiln, 118, -36], [m, M.kiln, 132, 74, -0.4], [m, M.peat, -92, -48], [m, M.mushlog, -104, 60]], low: [['ashbed', 66, 20], ['charbeam', 70, -90], ['charbeam', -62, 6], ['sack', 76, 120]], fire: [66, 26, 150] },
  watchpost: { ground: G_FOREST, items: [['watchtower', 0, 116, 10], [m, M.lamppole, 78, -76], [m, M.peat, -90, 30, 0.3]], low: [['emptysack', 72, 62], ['spear', -56, -20]] },
  snarewood: { ground: G_FOREST, items: [[m, M.snare, 86, -84], [m, M.ragtree, 122, 6], [m, M.snare, 90, 92, 0.4], [m, M.snare, -88, -10, -0.2]], low: [['remains', 72, -30], ['crow', -60, 40]] },
  singinghole: { ground: G_EARTH, wall: WALL_EARTH, plan: 'pool', posts: [m, M.rootpillar, 92], items: [[m, M.holestone, 96, -14], [m, M.waxstump, -84, 24], [m, M.stiltroot, 104, 84]], low: [['blackwater', 50, 46]], glow: [['sky', 84, -14, 190], ['fen', 96, 92, 120]], rest: [['flowers', 58, -40], ['remains', -48, -30]] },
  saltpans: { ground: G_PLANK, wall: WALL_PLANK, plan: 'long', posts: [m, M.bogstakes, 84], items: [[m, M.saltpan, 88, -52], [m, M.saltpan, 88, 44], [m, M.saltcasks, -88, -10, 0.3], [m, M.lamppole, 70, 108]], low: [['sack', 50, 0]], glow: [['fen', 72, 112, 150], ['ember', 60, -100, 130]], rest: [['sack', -46, 60], ['emptysack', -58, 76]] },
  candlehouse: { ground: G_BRICK, wall: WALL_BRICK, plan: 'niches', posts: [m, M.waxstump, 60], items: [[m, M.waxstump, 78, -28], [mh, MH.wicks, 92, 50], [m, M.waxstump, -80, 6, 0.4]], low: [['candles', 50, 6], ['candles', 62, 100], ['candles', -52, 40]], glow: [['candle', 98, -84, 150], ['candle', 104, 4, 150], ['candle', -58, 50, 110]], rest: [['candles', 100, 8], ['candles', 56, -60]] },
  // 高地
  gaol: { ground: G_HEWN, wall: WALL_ASHLAR, plan: 'square', posts: [ch, CH.pier, 130], items: [['fieldhold', FH.CELLBLOCK, 98, -10], [fh, FH.CHAINPOST, 76, 92], [fh, FH.WARDERDESK, -84, 20, 0.2]], low: [['remains', 48, 60]], glow: [['candle', -62, 30, 130], ['sky', 96, 96, 150]], rest: [['remains', 40, -80], ['emptysack', 44, 0]] },
  windgraves: { ground: G_ROCK, items: [...row(h, H.windpoles, 96, [-86, 0, 86]), [h, H.cairn, -86, -40], [h, H.windpoles, -104, 44]], low: [['spear', 62, -40], ['helm', 66, 46], ['bouquet', -56, -20]] },
  kilnunder: { ground: G_WASTE, wall: WALL_SLAG, plan: 'niches', items: [[h, H.lyejars, 88, -50], [h, H.lyejars, -84, 14, 0.3], [h, H.bellows, 92, 40], [h, H.ashcart, 84, 112, 0.4]], low: [['ashbed', 54, -6], ['emptysack', -46, -30]], glow: [['slag', 118, -4, 200], ['slag', 112, 78, 130]], rest: [['charbeam', 48, 60]] },
  ashvillage: { ground: G_WASTE, items: [[h, H.ashroof, 126, -46], [h, H.chimney, 118, 58], [h, H.ashroof, -126, 28, 0.3], [h, H.ashcart, -90, -84]], low: [['ashbed', 66, 10], ['ashbed', -62, 60], ['charbeam', 70, 96]], fire: [66, 12, 140] },
  foundry: { ground: G_WASTE, wall: WALL_BRICK, plan: 'long', posts: [hh, HH.PILLAR, 120], items: [[h, H.bellmould, 88, -20], [h, H.bloomery, 92, 66], [h, H.bellows, -86, 0, 0.1]], low: [['ashbed', 46, 40], ['charbeam', -50, 44]], glow: [['hearth', 78, 70, 210], ['slag', 60, -84, 120]], rest: [['charbeam', 44, -60], ['ashbed', 60, 108]] },
  ovenhouse: { ground: G_WASTE, items: [[h, H.greatoven, 122, 0], [h, H.minehouse2, -118, -36], [h, H.ashcart, -96, 66]], low: [['sack', 70, 66], ['emptysack', 74, 82], ['ashbed', 66, -56]], fire: [84, 0, 190] },
  echomine: { ground: G_HEWN, wall: WALL_HEWN, plan: 'steps', posts: [h, H.pitprops, 74], items: [[h, H.pitframe, 88, -30], [h, H.oretub, 84, 52, 0.4], [h, H.pitprops, -86, 16, 0.3]], low: [['wheel', 46, 20]], glow: [['sky', 100, -34, 200], ['candle', 76, 92, 100]], rest: [['sack', 50, 78], ['wheel', -40, -40]] },
  masoncamp: { ground: G_ROCK, items: [[h, H.quarryblock, 104, -70], [h, H.statue, 96, 24], [h, H.quarryblock, 118, 104, 0.8], ['highhold', HH.SLEDGE, -100, -30], [h, H.minehouse2, -122, 76]], low: [['wheel', 64, -22], ['sack', 70, 66]], fire: [62, 60, 150] },
  // 聖都
  tannery: { ground: G_RUIN, items: [[c, C.vats, 112, -44], [c, C.vats, 116, 56, 0.2], [c, C.sheets, -96, 0]], low: [['sack', 70, 100], ['emptysack', -62, 40]] },
  hospice: { ground: G_PAVE, items: [[c, C.cots, 104, -52], [c, C.cots, 108, 48], [c, C.basin, -88, -30], [c, C.wrapped, -100, 56]], low: [['bouquet', 70, 0], ['candles', -60, 10]] },
  schoolhouse: { ground: G_PAVE, items: [[c, C.slates, 104, -48], [c, C.slates, 106, 48], [c, C.psalm, -90, 10]], low: [['candles', 70, 0]] },
  laundry: { ground: G_PAVE, items: [...row(c, C.sheets, 104, [-78, 14, 100]), [c, C.basin, -90, 0]], low: [['emptysack', -56, 40]] },
  coffinshop: { ground: G_PAVE, items: [[c, C.coffins, 108, -60], [c, C.coffins, 112, 44, 0.3], [c, C.litter, -96, 0, 0.4]], low: [['bouquet', 68, -6]] },
  namestore: { ground: G_MOSAIC, wall: WALL_ASHLAR, plan: 'square', items: [[c, C.ledgers, 98, -92], [c, C.ledgers, 100, -20], [c, C.ledgers, 98, 52], [c, C.slates, -82, 0]], low: [['candles', 50, 24]], glow: [['lamp', 70, 100, 170], ['candle', -58, 20, 100]], rest: [['emptysack', 58, -40], ['candles', 60, 104]] },
  underbells: { ground: G_PAVE, wall: WALL_ASHLAR, plan: 'round', posts: [ch, CH.pier, 118], items: [[c, C.bell, 80, 24], [c, C.ropes, 92, -66, 0.2], [c, C.bell, -88, 76, 0.5]], low: [['candles', 48, 70]], glow: [['sky', 66, 20, 210], ['candle', 46, 76, 90]], rest: [['remains', 46, -40]] },
  mint: { ground: G_BRICK, wall: WALL_BRICK, plan: 'long', items: [[c, C.press, 88, -30], [c, C.press, 88, 34], [c, C.lotbox, 76, 96], [c, C.ledgers, 100, -100]], low: [['emptysack', 50, 40], ['sack', 56, 66]], glow: [['hearth', 100, 4, 170], ['candle', 58, -92, 110]], rest: [['sack', -50, 20], ['sack', -58, 36], ['ashbed', 104, 4]] },
  // 古戦場の地下
  bonepit: { ground: G_EARTH, wall: WALL_BONE, plan: 'niches', items: [[f, F.skullcrates, 84, -40], [f, F.skullcrates, 86, 34, -0.2], [f, F.shields, -84, 0], [f, F.wargrave, 78, 98]], low: [['helm', 50, 10], ['remains', -50, 40]], glow: [['candle', 96, 0, 150], ['candle', 62, -90, 110]], rest: [['remains', 48, 66], ['helm', 40, -60], ['spear', -44, -20]] },
};
/** 階段で下りる小さな地下の口。掘った者の仕事が、下りてすぐに見えるように。 */
const CELLARS: Readonly<Record<string, Mouth>> = {
  barrows: { ground: G_EARTH, wall: WALL_EARTH, plan: 'cross', posts: [f, F.orthostat, 56], items: [[f, F.slabtomb, 92, 0], [f, F.orthostat, 78, 82, 0.2], [f, F.orthostat, 76, -82, -0.2]], low: [['bouquet', 50, 10]], glow: [['candle', 58, -34, 130], ['sky', 104, 4, 150]], rest: [['helm', 58, 30], ['remains', -44, 30]] },
  cellars: { ground: G_BRICK, wall: WALL_BRICK, plan: 'long', items: [[f, F.tun, 92, -96], [f, F.tun, 92, -26], [f, F.tun, 92, 44], [f, F.manger, -84, 10]], low: [['wheel', 50, 0], ['emptysack', -46, 30]], glow: [['candle', 64, 96, 170], ['candle', -58, -50, 100]], rest: [['sack', 58, 84], ['emptysack', 50, 66]] },
  wolfden: { ground: G_EARTH, wall: WALL_EARTH, plan: 'pool', posts: [m, M.stiltroot, 100], items: [[m, M.stiltroot, 92, -30], [m, M.rootpillar, 84, 66], [h, H.giantbone, -88, 30]], low: [['remains', 52, 20], ['remains', 44, 48], ['blackwater', -48, -10]], glow: [['sky', 104, 20, 180]], rest: [['remains', 62, 34], ['remains', -40, 60], ['remains', 40, -66]] },
  saltcellar: { ground: G_PLANK, wall: WALL_PLANK, plan: 'square', items: [[m, M.saltcasks, 92, -92], [m, M.saltcasks, 94, -20], [m, M.saltcasks, 92, 50, 0.2], [m, M.boatcoffin, -84, 20, 0.2]], low: [['sack', 48, -14], ['emptysack', 46, 60]], glow: [['lamp', 74, 104, 160]], rest: [['sack', 58, -26], ['candles', 70, 104]] },
  oldmine: { ground: G_HEWN, wall: WALL_HEWN, plan: 'steps', posts: [h, H.pitprops, 78], items: [[h, H.pitframe, 88, -50], [h, H.oretub, 82, 34, 0.3], [hh, HH.LADDERS, 96, 92]], low: [['wheel', 46, 40], ['remains', -46, 10]], glow: [['candle', 58, -6, 130], ['sky', 100, 92, 130]], rest: [['sack', 52, 66], ['charbeam', 44, -90]] },
  ashtomb: { ground: G_WASTE, wall: WALL_SLAG, plan: 'niches', posts: [h, H.slabpillar, 110], items: [[h, H.urnsteps, 92, -30], [h, H.urnsteps, 92, 40], [h, H.lyejars, -84, 20]], low: [['ashbed', 46, 70], ['candles', 50, -70]], glow: [['slag', 104, 100, 150], ['candle', 56, -70, 120]], rest: [['bouquet', 56, 4], ['ashbed', -44, -30]] },
  cistern: { ground: G_PAVE, wall: WALL_ASHLAR, plan: 'square', posts: [ch, CH.pier, 88], items: [[c, C.basin, 82, -50], [c, C.wrapped, 86, 44], [c, C.basin, -84, 40]], low: [['blackwater', 48, 4], ['blackwater', -46, -24]], glow: [['sky', 60, 6, 210]], rest: [['blackwater', 66, 96], ['bouquet', 56, 60]] },
};
/** 主を倒すと開く階の口。一段目は番の仕事場、その下は、待っている主の持ち物が先に見える。 */
const DEEPS: Readonly<Record<string, Mouth>> = {
  gallowsmid: { ground: G_EARTH, wall: WALL_EARTH, plan: 'niches', posts: [fh, FH.EARTHPIER, 100], items: [[fh, FH.EARTHPIER, 78, -72], [f, F.skullcrates, 90, 4], [f, F.skullcrates, 84, 78, 0.3]], low: [['remains', 50, 40], ['emptysack', -44, -10]], glow: [['candle', 62, 38, 140], ['ember', 92, -36, 110]], rest: [['remains', 56, -30], ['remains', -46, 50]] },
  gallowsdeep: { ground: G_EARTH, wall: WALL_PLANK, plan: 'long', items: [[fh, FH.HANKRACK, 94, -56], [fh, FH.HANKRACK, 94, 40], [fh, FH.HEMPBALES, 80, 116, 0.2], [fh, FH.HEMPBALES, -84, -20]], low: [['emptysack', 46, 40]], glow: [['candle', 66, -4, 160], ['candle', -50, 40, 110]], rest: [['sack', 48, -40], ['emptysack', -48, 60]] },
  fortmid: { ground: G_PLANK, wall: WALL_ASHLAR, plan: 'square', items: [[fh, FH.SLUICE, 98, -20], [fh, FH.CAGE, 78, 86], [fh, FH.WINDLASS, -84, 10]], low: [['blackwater', 48, 36], ['blackwater', -46, -30], ['blackwater', 46, -60]], glow: [['sky', 104, -20, 170], ['ember', -58, 50, 120]], rest: [['remains', 60, 60]] },
  fortdeep: { ground: G_HEWN, wall: WALL_ASHLAR, plan: 'cross', items: [[fh, FH.CAGE, 80, -96], [fh, FH.CAGE, 92, -26, 0.4], [fh, FH.CHAINPOST, 82, 50], [fh, FH.CHAINPOST, 70, 110]], low: [['remains', 46, -40], ['remains', -44, 30]], glow: [['ember', 112, 14, 170], ['candle', -46, -60, 90]], rest: [['remains', 56, 70], ['helm', 52, 10]] },
  swordsmid: { ground: G_EARTH, wall: WALL_BONE, plan: 'long', items: [[f, F.wargrave, 86, -96], [f, F.wargrave, 88, -30], [f, F.wargrave, 88, 36], [f, F.wargrave, 84, 102]], low: [['helm', 48, -34], ['helm', 46, 32], ['spear', -46, 10]], glow: [['candle', 62, 4, 120], ['candle', 64, 72, 110], ['candle', 62, -64, 110]], rest: [['sword', 50, 68], ['helm', -40, -50]] },
  swordsdeep: { ground: G_EARTH, wall: WALL_EARTH, plan: 'round', posts: [fh, FH.SWORDTUFT, 58], items: [[fh, FH.SWORDRACK, 92, -40], [fh, FH.EARTHPIER, 80, 58], [fh, FH.HELMCAIRN, -84, 20]], low: [['sword', 46, 6], ['sword', -46, 24], ['sword', 48, 84]], glow: [['sky', 96, 8, 200]], rest: [['sword', 58, -76], ['helm', 48, 40], ['sword', -40, -40]] },
  bridgemid: { ground: G_PAVE, wall: WALL_ASHLAR, plan: 'long', items: [[fh, FH.WARDERDESK, 82, -70], [fh, FH.KEGS, 84, 0], [fh, FH.KEGS, 86, 60], [f, F.pavises, 78, 110, 0.4], [fh, FH.WALLNICHE, 104, -112]], low: [['spear', 46, 20]], glow: [['lamp', 66, -64, 170], ['ember', -54, 40, 110]], rest: [['sack', 52, 34], ['spear', 50, 90]] },
  bridgedeep: { ground: G_HEWN, wall: WALL_ASHLAR, plan: 'steps', posts: [fh, FH.SHORING, 110], items: [[fh, FH.SHORING, 84, -100], [fh, FH.ASHLARS, 90, -30], [fh, FH.TREADCRANE, 88, 72]], low: [['blackwater', 46, 70], ['sack', 46, -20]], glow: [['sky', 108, 84, 170], ['candle', 56, -22, 110]], rest: [['blackwater', -44, -50], ['wheel', 48, 100]] },
  abbeymid: { ground: G_PLANK, wall: WALL_ASHLAR, plan: 'cross', posts: [mh, MH.pier, 90], items: [[mh, MH.stalls, 96, -10], [m, M.reeds, 78, 90], [mh, MH.lectern, 66, -80]], low: [['blackwater', 44, 40], ['blackwater', -46, 0], ['candles', 52, -50]], glow: [['fen', 92, 84, 150], ['candle', 58, -56, 120]], rest: [['bouquet', 54, 14]] },
  abbeydeep: { ground: G_MOSAIC, wall: WALL_ASHLAR, plan: 'apse', items: [[mh, MH.organ, 104, 0], [mh, MH.pier, 82, -104], [mh, MH.pier, 82, 104], [mh, MH.pews, -84, 30]], low: [['blackwater', -44, -20], ['candles', 52, -48], ['candles', 52, 48]], glow: [['sky', 92, 0, 200], ['candle', 58, 54, 100], ['candle', 58, -54, 100]], rest: [['candles', 60, 70], ['bouquet', 52, 0]] },
  innmid: { ground: G_BRICK, wall: WALL_PLANK, plan: 'square', items: [[mh, MH.counter, 90, -40], [mh, MH.stools, 78, 40], [f, F.tun, 88, 106], [mh, MH.stools, -84, -10]], low: [['sack', 46, 14], ['candles', 52, -96]], glow: [['lamp', 88, -44, 180], ['candle', -56, 34, 100]], rest: [['emptysack', 48, 70], ['wheel', -46, 60]] },
  inndeep: { ground: G_PLANK, wall: WALL_BRICK, plan: 'long', posts: [mh, MH.mooring, 78], items: [[m, M.keelup, 90, -44], [mh, MH.mooring, 80, 36], [mh, MH.raft, 82, 104, 0.2], [m, M.nets, -88, 10]], low: [['blackwater', 46, 0], ['blackwater', -48, -40]], glow: [['fen', 104, 24, 170], ['lamp', -58, 60, 110]], rest: [['blackwater', 48, 70], ['sack', 50, -90]] },
  treemid: { ground: G_EARTH, wall: WALL_EARTH, plan: 'pool', posts: [m, M.rootpillar, 84], items: [[mh, MH.rootarch, 98, 0], [mh, MH.cocoon, 76, 88], [mh, MH.cocoon, 78, -84, 0.6]], low: [['remains', 48, 34], ['crow', -42, 10]], glow: [['sky', 96, 0, 170], ['fen', 70, 96, 100]], rest: [['remains', 50, -40], ['emptysack', -40, -40]] },
  treedeep: { ground: G_EARTH, wall: WALL_EARTH, plan: 'niches', posts: [m, M.stiltroot, 84], items: [[mh, MH.clutch, 84, -62], [mh, MH.clutch, 90, 6, 0.5], [mh, MH.clutch, 84, 74, 0.9], [mh, MH.cocoon, -80, 40]], low: [['remains', 46, -20]], glow: [['fen', 104, -28, 160], ['fen', 98, 50, 140]], rest: [['remains', 48, 40], ['remains', -44, -30]] },
  chapelmid: { ground: G_PAVE, wall: WALL_BRICK, plan: 'long', items: [[mh, MH.bedstead, 90, -86], [mh, MH.bedstead, 90, -10], [mh, MH.bedstead, 90, 64], [mh, MH.roster, -92, 92]], low: [['candles', 48, -48]], glow: [['candle', 54, -48, 130], ['lamp', 104, 106, 150]], rest: [['bouquet', 50, 26], ['candles', 100, 108]] },
  chapeldeep: { ground: G_BRICK, wall: WALL_ASHLAR, plan: 'round', items: [[mh, MH.jar, 82, -84], [mh, MH.vat, 92, -10], [mh, MH.jar, 84, 56], [mh, MH.rushlight, 74, 106], [mh, MH.jars, -84, 20]], low: [['blackwater', 46, 26]], glow: [['hearth', 76, 106, 170], ['candle', 98, -52, 120]], rest: [['candles', 98, -50], ['blackwater', -44, -40]] },
  quarrymid: { ground: G_HEWN, wall: WALL_HEWN, plan: 'steps', posts: [h, H.pitprops, 96], items: [[hh, HH.SLEDGE, 90, -40], [h, H.quarryblock, 88, 60], [hh, HH.BENCH, -90, 10]], low: [['wheel', 46, 14]], glow: [['sky', 104, 10, 200]], rest: [['wheel', 52, -90], ['sack', 48, 100]] },
  quarrydeep: { ground: G_HEWN, wall: WALL_HEWN, plan: 'square', posts: [hh, HH.PROP, 74], items: [[hh, HH.CART, 84, -64], [hh, HH.FACE, 108, 24], [hh, HH.LADDERS, 88, 104], [hh, HH.CART, -86, 30, 0.5]], low: [['wheel', 48, 60], ['remains', -44, -20]], glow: [['candle', 60, -10, 150], ['candle', 64, 78, 110]], rest: [['candles', 62, -14], ['sack', 50, -30]] },
  valleymid: { ground: G_EARTH, wall: WALL_BONE, plan: 'round', posts: [hh, HH.RIB, 86], items: [[hh, HH.BUNDLE, 82, -80], [hh, HH.BUNDLE, 90, -8, 0.6], [hh, HH.TAGS, 82, 70]], low: [['remains', 48, 34]], glow: [['sky', 100, 30, 190]], rest: [['remains', 52, -44], ['remains', -46, 20], ['helm', 46, 74]] },
  valleydeep: { ground: G_GRAVE, wall: WALL_BONE, plan: 'apse', posts: [hh, HH.CHESTRIB, 72], items: [[hh, HH.DRUM, 88, 0], [hh, HH.BIRDCAGE, 76, 84], [hh, HH.SPINE, 78, -84], [hh, HH.DRUM, -86, -20]], low: [['remains', -44, 30]], glow: [['slag', 116, 4, 180], ['slag', -58, 40, 100]], rest: [['remains', 50, 44], ['remains', 48, -44]] },
  towermid: { ground: G_MOSAIC, wall: WALL_ASHLAR, plan: 'apse', items: [[hh, HH.SHELF, 94, -92], [hh, HH.SHELF, 100, 0], [hh, HH.SHELF, 94, 92, -0.1], [h, H.armillary, -84, 10]], low: [['ashbed', 48, -40], ['candles', 54, 44]], glow: [['star', 108, 46, 160], ['candle', 60, 48, 120]], rest: [['candles', 60, -50], ['ashbed', -44, 60]] },
  towerdeep: { ground: G_WASTE, wall: WALL_SLAG, plan: 'steps', posts: [hh, HH.SHARD, 120], items: [[hh, HH.SHARD, 86, -52], [hh, HH.GAZER, 78, 22], [hh, HH.GAZER, 82, 60, 0.3], [hh, HH.SPOIL, -88, 0]], low: [['ashbed', 46, -10], ['ashbed', -44, 30]], glow: [['star', 74, -52, 200], ['star', 110, 90, 130]], rest: [['ashbed', 52, 96]] },
  manormid: { ground: G_PAVE, wall: WALL_BRICK, plan: 'long', items: [[hh, HH.HEARTH, 100, -30], [hh, HH.TABLE, 78, 76, 0.4], [hh, HH.CANDLES, 80, -104], [hh, HH.CHAIRS, -84, 0]], low: [['charbeam', 46, 40], ['emptysack', -46, 60]], glow: [['hearth', 74, -30, 220], ['candle', 66, -104, 100]], rest: [['charbeam', 50, 110], ['ashbed', 66, -30]] },
  manordeep: { ground: G_MOSAIC, wall: WALL_SLAG, plan: 'square', items: [[hh, HH.CRADLE, 80, -84], [hh, HH.HORSE, 74, -20], [hh, HH.BED, 92, 60], [hh, HH.DOOR, 104, -44], [hh, HH.SCREEN, -84, 0]], low: [['charbeam', -46, 50], ['ashbed', 48, 10]], glow: [['candle', 62, 100, 150], ['slag', 112, -8, 120]], rest: [['charbeam', 50, -56], ['emptysack', 48, 40]] },
  cryptmid: { ground: G_PAVE, wall: WALL_ASHLAR, plan: 'cross', items: [[ch, CH.lots, 90, -40], [ch, CH.bench, 84, 40], [ch, CH.lamps, 88, 100], [ch, CH.votive, -84, 0]], low: [['candles', 50, 0]], glow: [['lamp', 74, 100, 180], ['candle', 54, 0, 110]], rest: [['bouquet', 50, -30], ['candles', 56, -86]] },
  cryptdeep: { ground: G_PAVE, wall: WALL_ASHLAR, plan: 'niches', items: [[ch, CH.names, 92, -90], [ch, CH.blank, 94, -20], [ch, CH.names, 92, 50], [ch, CH.blank, 88, 116], [ch, CH.bench, -84, 10]], low: [['candles', 50, -50]], glow: [['sky', 70, 10, 190]], rest: [['bouquet', 52, 30], ['charbeam', 48, 90]] },
};
/** 塗り替えない地面。 */
const KEEP: readonly number[] = [G_ROAD, G_OLDROAD, G_BRIDGE, G_WATER];
/** 壁の材と床の材。地下でない場所は 0 と undefined。 */
export function lining(id: string): { wall: number; floor?: number } { const o = CELLARS[id] ?? DEEPS[id] ?? MOUTHS[id]; return o?.wall ? { wall: o.wall, floor: o.ground } : { wall: 0 }; }

/** 口の間の向き：a は道の進む向き、n は画面の奥の側へ道を横切る向き。手前に大きな物を立てると、着いた主人公が隠れる。 */
function frame(b: Build, room: string, to: string): { a: number; n: number } {
  const a = b.dir(room, to); return { a, n: a + (Math.PI / 2) * (Math.cos(a + Math.PI / 2 + Math.PI / 2 + CAM_BASE) >= 0 ? 1 : -1) };
}
/** 口の間を掘る。敵のいない間なので形を変えても戦いは変わらない。真ん中・道・階段・据える物の所は、どの形でも空ける。 */
export function dig(b: Build, id: string, room: string, to: string): boolean {
  const plan = (CELLARS[id] ?? DEEPS[id] ?? MOUTHS[id])?.plan;
  if (!plan || plan === 'round') return false;
  const s = b.stage(room), { a, n } = frame(b, room, to), { c } = b;
  const box = (u: number, w: number, du: number, dw: number, wob = 0, turn = 0): void => c.box(s.x + Math.cos(n) * u + Math.cos(a) * w, s.y + Math.sin(n) * u + Math.sin(a) * w, dw, du, a + turn, wob);
  const hole = (u: number, w: number, r: number, wob = 0.1): void => c.room(s.x + Math.cos(n) * u + Math.cos(a) * w, s.y + Math.sin(n) * u + Math.sin(a) * w, r, wob);
  if (plan === 'square') box(0, 0, 262, 320, 2);
  else if (plan === 'long') box(8, 0, 224, 360, 4);
  else if (plan === 'cross') { box(8, 0, 218, 350, 2); box(0, 0, 340, 150, 2); }
  else if (plan === 'apse') { box(-10, 0, 226, 310, 2); hole(76, 0, 96, 0.02); }
  else if (plan === 'niches') { box(4, 0, 230, 320, 7); for (const w of [-112, -38, 38, 112]) hole(116, w, 30); }
  else if (plan === 'steps') { box(10, -40, 250, 240, 9, 0.22); box(0, 60, 270, 220, 9, -0.26); box(0, 0, 200, 330, 8); }
  else { c.room(s.x, s.y, s.r * 0.98, 0.5); hole(70, -80, 74, 0.4); hole(80, 74, 66, 0.4); }
  return true;
}

/** 入ってすぐの間 room を、場所 id の名の由来の物で飾る。to は道の続く部屋。 */
export function threshold(b: Build, id: string, room: string, to: string): void {
  const o = MOUTHS[id] ?? CELLARS[id] ?? DEEPS[id], s = b.stage(room), { z } = b;
  if (!o) return;
  const { a, n } = frame(b, room, to), set: Pt[] = [];
  const at = (u: number, w: number): Pt => ({ x: s.x + Math.cos(n) * u + Math.cos(a) * w, y: s.y + Math.sin(n) * u + Math.sin(a) * w });
  const stand = (kind: string, v: number, p: Pt, rot: number): boolean => {
    const own = b.own(kind, v), foot = footprint(`${kind}:${own}`);
    let clash = false;
    if (foot) eachFootCell(foot, p.x, p.y, rot, (k) => { if (z.nav[k] === SOLID && b.c.open[k]) clash = true; });
    if (clash || b.nearRoad(p.x, p.y, 40)) return false;
    b.put(kind, v, p.x, p.y, rot); b.yard.push({ x: p.x, y: p.y, r: (foot?.reach ?? 14) + 16 }); set.push(p);
    return true;
  };
  if (!o.wall) b.c.patch(s.x, s.y, s.r * 0.9, o.ground, KEEP);
  for (const [kind, v, u, w, turn = 0] of o.items) stand(kind, v, at(u, w), n + (u > 0 ? Math.PI : 0) - Math.PI / 2 + turn);
  for (const [name, u, w] of o.low ?? []) { const p = at(u, w); if (z.nav[z.cellOf(p.x, p.y)] === FREE) b.relic(name, p.x, p.y); }
  if (o.fire) { const p = at(o.fire[0], o.fire[1]); b.light(p.x, p.y, o.fire[2], 10); if (!KEEP.includes(z.ground[z.cellOf(p.x, p.y)])) b.relic('ashbed', p.x, p.y); }
  if (o.glow) {
    // 灯の数は場所ごとに違うので、乱数は一度だけ引く（引く数が変わると、この後に置く敵の場所まで動く）。
    const turn = b.rng.range(0, 6.28);
    o.glow.forEach(([look, u, w, r], i) => { const p = at(u, w), g: Glow = GLOW[look]; b.light(p.x, p.y, r, g.z, g.rgb, g); if (g.relic && z.nav[z.cellOf(p.x, p.y)] === FREE) b.relic(g.relic, p.x, p.y, turn + i); });
    (o.rest ?? []).forEach(([name, u, w], i) => { const p = at(u, w); if (z.nav[z.cellOf(p.x, p.y)] === FREE) b.relic(name, p.x, p.y, turn + 2 + i * 1.7); });
  }
  // 壁の支え：口（道と階段）を空け、据えた物から離して、画面の奥の壁に沿って間を置いて立てる。
  if (o.posts) {
    const [kind, v, step] = o.posts; let last: Pt | null = null;
    for (let i = -34; i <= 34; i++) {
      const g = n + i * 0.05, d = [...Array(26).keys()].map((k) => 60 + k * 6).find((q) => b.c.at(s.x + Math.cos(g) * q, s.y + Math.sin(g) * q) > -14);
      if (d === undefined) continue;
      const p = { x: s.x + Math.cos(g) * d, y: s.y + Math.sin(g) * d };
      if ((last && Math.hypot(p.x - last.x, p.y - last.y) < step) || set.some((q) => q !== last && Math.hypot(p.x - q.x, p.y - q.y) < 46) || z.portals.some((q) => Math.hypot(p.x - q.x, p.y - q.y) < 84)) continue;
      if (stand(kind, v, p, g + Math.PI / 2)) last = p;
    }
  }
  // ここには、ほかの小物や木立を混ぜない。
  b.clear.push({ x: s.x, y: s.y, r: s.r });
}
