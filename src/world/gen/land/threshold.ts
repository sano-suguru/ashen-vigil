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
import { G_BATTLE, G_FIELD, G_FOREST, G_GRASS, G_GRAVE, G_ROCK, G_RUIN, G_SWAMP, G_VILLAGE, G_WASTE, G_BRIDGE, G_OLDROAD, G_PAVE, G_ROAD, G_WATER } from '../../surface';
import { FREE, SOLID } from '../../zone';
import type { Build, Pt, RELICS } from '../site';

/** [種類, 番号, 横, 奥, 向きのずれ]。横は正が画面の奥の側で、主役を置く。奥は進む向き。何も書かなければ道の側を向く。 */
type Piece = readonly [kind: string, v: number, u: number, w: number, turn?: number];
interface Mouth { ground: number; items: readonly Piece[]; low?: readonly (readonly [keyof typeof RELICS, number, number])[]; /** 灯。火鉢でなく、その場の暮らしの火。 */ fire?: readonly [u: number, w: number, r: number] }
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
  singinghole: { ground: G_SWAMP, items: [[m, M.holestone, 78, -10], [m, M.waxstump, -80, 20]], low: [['blackwater', 50, 40]], fire: [70, 34, 140] },
  saltpans: { ground: G_RUIN, items: [[m, M.saltpan, 84, 0], [m, M.saltcasks, -86, -10, 0.3]], low: [['sack', 56, 46]], fire: [60, -44, 150] },
  candlehouse: { ground: G_RUIN, items: [[m, M.waxstump, 78, -28], [m, M.waxstump, 82, 40, 0.8], [m, M.waxstump, -80, 6, 0.4]], low: [['candles', 50, 6], ['candles', 56, 66], ['candles', -52, 40]], fire: [54, 8, 150] },
  // 高地
  gaol: { ground: G_ROCK, items: [['fieldhold', FH.CELLBLOCK, 96, 0], [h, H.oretub, -82, 20, 0.4]], low: [['remains', 50, 50]], fire: [62, -52, 140] },
  windgraves: { ground: G_ROCK, items: [...row(h, H.windpoles, 96, [-86, 0, 86]), [h, H.cairn, -86, -40], [h, H.windpoles, -104, 44]], low: [['spear', 62, -40], ['helm', 66, 46], ['bouquet', -56, -20]] },
  kilnunder: { ground: G_WASTE, items: [[h, H.lyejars, 80, -20], [h, H.lyejars, -84, 14, 0.3]], low: [['ashbed', 50, 40], ['emptysack', -46, -30]], fire: [56, 42, 150] },
  ashvillage: { ground: G_WASTE, items: [[h, H.ashroof, 126, -46], [h, H.chimney, 118, 58], [h, H.ashroof, -126, 28, 0.3], [h, H.ashcart, -90, -84]], low: [['ashbed', 66, 10], ['ashbed', -62, 60], ['charbeam', 70, 96]], fire: [66, 12, 140] },
  foundry: { ground: G_WASTE, items: [[h, H.bellmould, 84, 0], [h, H.bellows, -86, 0, 0.1]], low: [['ashbed', 46, 50], ['charbeam', -50, 44]], fire: [56, -52, 150] },
  ovenhouse: { ground: G_WASTE, items: [[h, H.greatoven, 122, 0], [h, H.minehouse2, -118, -36], [h, H.ashcart, -96, 66]], low: [['sack', 70, 66], ['emptysack', 74, 82], ['ashbed', 66, -56]], fire: [84, 0, 190] },
  echomine: { ground: G_ROCK, items: [[h, H.pitframe, 86, -10], [h, H.pitprops, -86, 16, 0.3]], low: [['wheel', 50, 50]], fire: [60, 44, 140] },
  masoncamp: { ground: G_ROCK, items: [[h, H.quarryblock, 104, -70], [h, H.statue, 96, 24], [h, H.quarryblock, 118, 104, 0.8], ['highhold', HH.SLEDGE, -100, -30], [h, H.minehouse2, -122, 76]], low: [['wheel', 64, -22], ['sack', 70, 66]], fire: [62, 60, 150] },
  // 聖都
  tannery: { ground: G_RUIN, items: [[c, C.vats, 112, -44], [c, C.vats, 116, 56, 0.2], [c, C.sheets, -96, 0]], low: [['sack', 70, 100], ['emptysack', -62, 40]] },
  hospice: { ground: G_PAVE, items: [[c, C.cots, 104, -52], [c, C.cots, 108, 48], [c, C.basin, -88, -30], [c, C.wrapped, -100, 56]], low: [['bouquet', 70, 0], ['candles', -60, 10]] },
  schoolhouse: { ground: G_PAVE, items: [[c, C.slates, 104, -48], [c, C.slates, 106, 48], [c, C.psalm, -90, 10]], low: [['candles', 70, 0]] },
  laundry: { ground: G_PAVE, items: [...row(c, C.sheets, 104, [-78, 14, 100]), [c, C.basin, -90, 0]], low: [['emptysack', -56, 40]] },
  coffinshop: { ground: G_PAVE, items: [[c, C.coffins, 108, -60], [c, C.coffins, 112, 44, 0.3], [c, C.litter, -96, 0, 0.4]], low: [['bouquet', 68, -6]] },
  namestore: { ground: G_PAVE, items: [[c, C.ledgers, 82, -44], [c, C.ledgers, 86, 58, -0.2]], low: [['candles', 46, 24]], fire: [50, 8, 140] },
  underbells: { ground: G_GRAVE, items: [[c, C.bell, 84, 30], [c, C.ropes, 80, -66, 0.2]], low: [['candles', 50, 46]], fire: [52, -14, 140] },
  mint: { ground: G_PAVE, items: [[c, C.press, 82, 0], [c, C.lotbox, 74, 78]], low: [['emptysack', 50, 40], ['sack', 56, 52]], fire: [54, -44, 140] },
  // 古戦場の地下
  bonepit: { ground: G_BATTLE, items: [[f, F.skullcrates, 80, -26], [f, F.skullcrates, 82, 44, -0.2], [f, F.shields, -84, 0]], low: [['helm', 50, 10], ['remains', -50, 40]], fire: [54, 6, 140] },
};
/** 階段で下りる小さな地下の口。掘った者の仕事が、下りてすぐに見えるように。 */
const CELLARS: Readonly<Record<string, Mouth>> = {
  barrows: { ground: G_GRAVE, items: [[f, F.slabtomb, 84, 0], [f, F.orthostat, 78, 82, 0.2], [f, F.orthostat, 76, -82, -0.2]], low: [['bouquet', 50, 10], ['candles', 50, -30]], fire: [50, 44, 140] },
  cellars: { ground: G_RUIN, items: [[f, F.tun, 82, -52], [f, F.tun, 84, 42]], low: [['wheel', 48, 0], ['emptysack', -46, 30]], fire: [48, -4, 140] },
  wolfden: { ground: G_SWAMP, items: [[m, M.stiltroot, 84, -24], [m, M.rootpillar, 78, 66]], low: [['remains', 48, 20], ['remains', 40, 48], ['blackwater', -48, 10]], fire: [44, -52, 120] },
  saltcellar: { ground: G_RUIN, items: [[m, M.saltcasks, 80, -56], [m, M.saltcasks, 84, 24, 0.2], [m, M.boatcoffin, 74, 96]], low: [['sack', 48, -14], ['emptysack', 46, 60]], fire: [44, 24, 140] },
  oldmine: { ground: G_ROCK, items: [[h, H.pitframe, 82, -30], [h, H.oretub, 78, 62, 0.3]], low: [['wheel', 46, 40], ['remains', -46, 10]], fire: [48, 8, 140] },
  ashtomb: { ground: G_WASTE, items: [[h, H.urnsteps, 84, 0], [h, H.slabpillar, 74, 88]], low: [['ashbed', 46, 30], ['candles', 46, -24]], fire: [46, 28, 140] },
  cistern: { ground: G_PAVE, items: [[c, C.basin, 74, -30], [c, C.wrapped, 78, 54]], low: [['blackwater', 46, 14], ['blackwater', -44, -24]], fire: [42, -66, 140] },
};
/** 主を倒すと開く階の口。一段目は番の仕事場、その下は、待っている主の持ち物が先に見える。 */
const DEEPS: Readonly<Record<string, Mouth>> = {
  gallowsmid: { ground: G_GRAVE, items: [[fh, FH.EARTHPIER, 78, -60], [f, F.skullcrates, 84, 10], [f, F.skullcrates, 80, 78, 0.3]], low: [['remains', 46, 40], ['emptysack', -44, -10]], fire: [46, -20, 140] },
  gallowsdeep: { ground: G_RUIN, items: [[fh, FH.HANKRACK, 86, -44], [fh, FH.HEMPBALES, 80, 58, 0.2]], low: [['emptysack', 46, 40]], fire: [48, 8, 140] },
  fortmid: { ground: G_SWAMP, items: [[fh, FH.SLUICE, 92, -20], [fh, FH.CAGE, 74, 82]], low: [['blackwater', 48, 30], ['blackwater', -46, -20], ['blackwater', 44, -60]], fire: [44, 62, 130] },
  fortdeep: { ground: G_ROCK, items: [[fh, FH.CAGE, 76, -76], [fh, FH.CAGE, 82, -10, 0.4], [fh, FH.CHAINPOST, 78, 62]], low: [['remains', 46, -40], ['remains', -44, 30]], fire: [48, 28, 140] },
  swordsmid: { ground: G_BATTLE, items: [[f, F.wargrave, 80, -76], [f, F.wargrave, 84, -6], [f, F.wargrave, 80, 66]], low: [['helm', 48, -34], ['helm', 46, 32], ['spear', -46, 10]], fire: [44, 0, 130] },
  swordsdeep: { ground: G_BATTLE, items: [[fh, FH.SWORDRACK, 84, -40], [fh, FH.EARTHPIER, 78, 58]], low: [['sword', 46, 6], ['sword', -46, 24], ['sword', 48, 84]], fire: [46, 26, 140] },
  bridgemid: { ground: G_RUIN, items: [[fh, FH.WARDERDESK, 80, -40], [fh, FH.KEGS, 80, 48], [f, F.pavises, 76, 100, 0.4]], low: [['spear', 46, 20]], fire: [46, -2, 140] },
  bridgedeep: { ground: G_ROCK, items: [[fh, FH.SHORING, 76, -66], [fh, FH.ASHLARS, 88, 20]], low: [['blackwater', 46, 60], ['sack', 44, -30]], fire: [46, -8, 140] },
  abbeymid: { ground: G_SWAMP, items: [[mh, MH.stalls, 88, -20], [m, M.reeds, 76, 78]], low: [['blackwater', 44, 30], ['blackwater', -46, 0], ['candles', 48, -56]], fire: [44, -36, 130] },
  abbeydeep: { ground: G_PAVE, items: [[mh, MH.organ, 92, 0]], low: [['blackwater', -44, 20], ['candles', 46, -40], ['candles', 46, 44]], fire: [44, 0, 140] },
  innmid: { ground: G_RUIN, items: [[mh, MH.counter, 84, -30], [mh, MH.stools, 74, 62]], low: [['sack', 46, 24], ['candles', 48, -70]], fire: [46, 0, 140] },
  inndeep: { ground: G_SWAMP, items: [[m, M.keelup, 86, -30], [mh, MH.mooring, 76, 56]], low: [['blackwater', 44, 10], ['blackwater', -48, -30]], fire: [44, 40, 130] },
  treemid: { ground: G_SWAMP, items: [[m, M.ragtree, 92, 0], [mh, MH.cocoon, 74, 80]], low: [['remains', 44, 34], ['crow', -42, 10]], fire: [44, -46, 130] },
  treedeep: { ground: G_SWAMP, items: [[mh, MH.clutch, 78, -52], [mh, MH.clutch, 80, 30, 0.5], [mh, MH.cocoon, 72, 88]], low: [['remains', 42, -10]], fire: [42, 58, 130] },
  chapelmid: { ground: G_PAVE, items: [[mh, MH.bedstead, 82, -52], [mh, MH.bedstead, 84, 30], [mh, MH.roster, 72, 96]], low: [['candles', 46, -8]], fire: [44, 66, 140] },
  chapeldeep: { ground: G_RUIN, items: [[mh, MH.jar, 78, -68], [mh, MH.vat, 84, 4], [mh, MH.jar, 78, 72]], low: [['blackwater', 44, -30]], fire: [44, 38, 130] },
  quarrymid: { ground: G_ROCK, items: [[hh, HH.SLEDGE, 88, -30], [h, H.quarryblock, 86, 66]], low: [['wheel', 46, 14]], fire: [46, -74, 140] },
  quarrydeep: { ground: G_ROCK, items: [[hh, HH.CART, 80, -46], [hh, HH.LADDERS, 84, 42]], low: [['wheel', 44, 60], ['remains', -44, -20]], fire: [46, 0, 140] },
  valleymid: { ground: G_GRAVE, items: [[hh, HH.BUNDLE, 78, -72], [hh, HH.BUNDLE, 84, -4, 0.6], [hh, HH.TAGS, 76, 70]], low: [['remains', 46, 34]], fire: [44, -36, 140] },
  valleydeep: { ground: G_GRAVE, items: [[hh, HH.DRUM, 82, 0], [hh, HH.BIRDCAGE, 70, 76], [hh, HH.SPINE, 72, -76]], low: [['remains', -44, 20]], fire: [44, 44, 130] },
  towermid: { ground: G_PAVE, items: [[hh, HH.SHELF, 86, -46], [hh, HH.SHELF, 86, 46, -0.1]], low: [['ashbed', 46, -40], ['candles', 46, 30]], fire: [46, 0, 140] },
  towerdeep: { ground: G_WASTE, items: [[hh, HH.SHARD, 80, -52], [hh, HH.GAZER, 82, 32]], low: [['ashbed', 44, -10], ['ashbed', -44, 30]], fire: [44, 78, 130] },
  manormid: { ground: G_RUIN, items: [[hh, HH.HEARTH, 90, -20], [hh, HH.TABLE, 78, 82, 0.5]], low: [['charbeam', 46, 40], ['emptysack', -44, 10]], fire: [58, -20, 150] },
  manordeep: { ground: G_RUIN, items: [[hh, HH.CRADLE, 76, -58], [hh, HH.HORSE, 74, 10], [hh, HH.BED, 84, 78]], low: [['charbeam', -46, 20], ['ashbed', 44, -20]], fire: [44, 38, 130] },
  cryptmid: { ground: G_PAVE, items: [[ch, CH.lots, 82, -40], [ch, CH.bench, 78, 52]], low: [['candles', 46, 4]], fire: [44, 24, 140] },
  cryptdeep: { ground: G_PAVE, items: [[ch, CH.names, 82, -56], [ch, CH.blank, 82, 26], [ch, CH.names, 80, 100]], low: [['candles', 46, -14]], fire: [44, 58, 130] },
};
/** 塗り替えない地面。 */
const KEEP: readonly number[] = [G_ROAD, G_OLDROAD, G_BRIDGE, G_WATER];

/** 入ってすぐの間 room を、場所 id の名の由来の物で飾る。to は道の続く部屋、away は画面の奥の向き。 */
export function threshold(b: Build, id: string, room: string, to: string, away: number): void {
  const o = MOUTHS[id] ?? CELLARS[id] ?? DEEPS[id], s = b.stage(room), a = b.dir(room, to), { z } = b;
  if (!o) return;
  // 横の向きは、画面の奥の側を正にする。手前に大きな物を立てると、着いた主人公が隠れる。
  const side = Math.cos(a + Math.PI / 2 - away) >= 0 ? 1 : -1, n = a + (Math.PI / 2) * side;
  const at = (u: number, w: number): Pt => ({ x: s.x + Math.cos(n) * u + Math.cos(a) * w, y: s.y + Math.sin(n) * u + Math.sin(a) * w });
  b.c.patch(s.x, s.y, s.r * 0.9, o.ground, KEEP);
  for (const [kind, v, u, w, turn = 0] of o.items) {
    const p = at(u, w), own = b.own(kind, v), foot = footprint(`${kind}:${own}`), rot = n + (u > 0 ? Math.PI : 0) - Math.PI / 2 + turn;
    let clash = false;
    if (foot) eachFootCell(foot, p.x, p.y, rot, (k) => { if (z.nav[k] === SOLID && b.c.open[k]) clash = true; });
    if (clash || b.nearRoad(p.x, p.y, 40)) continue;
    b.put(kind, v, p.x, p.y, rot); b.yard.push({ x: p.x, y: p.y, r: (foot?.reach ?? 14) + 16 });
  }
  for (const [name, u, w] of o.low ?? []) { const p = at(u, w); if (z.nav[z.cellOf(p.x, p.y)] === FREE) b.relic(name, p.x, p.y); }
  if (o.fire) { const p = at(o.fire[0], o.fire[1]); b.light(p.x, p.y, o.fire[2], 10); if (!KEEP.includes(z.ground[z.cellOf(p.x, p.y)])) b.relic('ashbed', p.x, p.y); }
  // ここには、ほかの小物や木立を混ぜない。
  b.clear.push({ x: s.x, y: s.y, r: s.r });
}
