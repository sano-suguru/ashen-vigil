// 農地と古戦場の区画に、専用の小物（fieldset）を組で置く。
// 刈り入れの途中で止まった畑の仕事と、その畑を通り過ぎた戦の跡。家や畑のそばには仕事の跡、街道と野には陣と死者の跡が残る。
import { FIELDSET as F } from '../../land/fieldset';
import { G_BATTLE, G_FIELD, G_GRAVE, G_RUIN, G_VILLAGE } from '../../surface';
import type { Build, SiteDef } from '../site';
import { dressPlan, type Plan, type Scene } from './compose';

const SCENES = {
  // 畑の仕事
  stackyard: { r: 120, ground: G_VILLAGE, items: [[F.haystack, -48, -30], [F.hayrack, 56, -30, 0.12], [F.sheaves, 34, 50, -0.2]], low: [['sack', -40, 40], ['emptysack', 78, 22]] },
  threshing: { r: 105, ground: G_VILLAGE, items: [[F.threshing, 0, 0], [F.sheaves, -98, -16, 0.4], [F.haystack, 88, -44]], low: [['sack', 40, 52], ['sack', 56, 44]] },
  crows: { r: 85, ground: G_FIELD, items: [[F.scarecrow, 0, -20], [F.plough, 50, 44, 0.3]], low: [['crow', -34, 16], ['crow', 26, -44], ['remains', -20, 38]] },
  furrow: { r: 90, ground: G_FIELD, items: [[F.plough, 0, 0, -0.2], [F.sheaves, -84, -40, 0.2], [F.scarecrow, 62, -52]], low: [['sack', 44, 38]] },
  trees: { r: 130, items: [[F.appletree, 0, -10], [F.appletree, -92, 0, 1.4], [F.appletree, 90, -14, 2.6]], low: [['emptysack', -44, 36], ['crow', 46, 30]] },
  cider: { r: 105, ground: G_VILLAGE, items: [[F.cidermill, 0, 0], [F.appletree, 92, -36, 0.8], [F.manger, -92, -36, 0.3]], low: [['sack', 56, 44], ['emptysack', -50, 44]] },
  bees: { r: 105, ground: G_FIELD, items: [[F.skeps, -46, -26, 0.1], [F.skeps, 50, -34, -0.12], [F.skeps, 4, 38, 0.05]], low: [['flowers', -80, 34], ['flowers', 76, 28], ['candles', 44, 50]] },
  sweep: { r: 95, ground: G_VILLAGE, items: [[F.wellsweep, 0, 0], [F.manger, -30, -66, 0.05]], low: [['emptysack', -50, 40]] },
  shepherd: { r: 110, items: [[F.shepwagon, 0, -20, 0.15], [F.manger, 98, 16, -0.7]], low: [['remains', -70, 40], ['sack', 50, 50]] },
  // 戦の跡
  siege: { r: 135, ground: G_BATTLE, items: [[F.trebuchet, 0, -10], [F.gabions, -128, 26, 0.35], [F.shields, 122, 30, -0.4]], low: [['wheel', 60, 62], ['spear', -60, 60], ['helm', 20, 70]] },
  line: { r: 140, ground: G_BATTLE, items: [[F.gabions, 0, -8], [F.pavises, -106, 14, 0.3], [F.spikes, 106, 18, -0.3]], low: [['spear', -50, 48], ['sword', 52, 54], ['helm', 0, 58]] },
  tents: { r: 120, ground: G_RUIN, items: [[F.tent, -20, -26, 0.1], [F.shields, 82, 4, -0.4], [F.pavises, -100, 40, 0.7]], low: [['sack', 40, 46], ['spear', -30, 66]] },
  trophy: { r: 90, ground: G_BATTLE, items: [[F.shields, 0, 0], [F.wargrave, 74, 6, -0.25], [F.horsebones, -86, 14, 0.4]], low: [['sword', 34, 50], ['spear', -30, 48], ['crow', 10, 60]] },
  dead: { r: 95, ground: G_BATTLE, items: [[F.horsebones, 0, 0, 0.2], [F.spikes, -20, -62], [F.wargrave, 78, -8, -0.3]], low: [['spear', 40, 44], ['crow', -46, 30], ['helm', 12, 46]] },
  graves: { r: 100, ground: G_GRAVE, items: [[F.wargrave, -22, 0, 0.06], [F.wargrave, 30, -6, -0.08], [F.wargrave, -76, -8, 0.14], [F.wargrave, 82, 4, -0.1]], low: [['bouquet', -22, 50], ['candles', 56, 44], ['sword', 4, 56]] },
  stakes: { r: 130, ground: G_BATTLE, items: [[F.spikes, 0, 0], [F.spikes, -98, 16, 0.3], [F.spikes, 98, 14, -0.3]], low: [['remains', 48, 44], ['spear', -46, 46]] },
  // 地下
  sorted: { r: 80, items: [[F.skullcrates, 0, 0], [F.skullcrates, 100, 10, -0.5]], low: [['candles', -52, 26], ['helm', 40, 48]] },
  named: { r: 80, items: [[F.slabtomb, 0, 0], [F.slabtomb, 72, 6, -0.12], [F.skullcrates, -90, 8, 0.4]], low: [['candles', 34, 54], ['sword', -34, 50]] },
  wine: { r: 100, items: [[F.tun, -4, 0], [F.tun, 104, 8, -0.3], [F.manger, -96, 10, 0.4]], low: [['emptysack', 30, 52], ['sack', -40, 48]] },
  stolen: { r: 80, items: [[F.shields, 0, 0], [F.tun, -92, -4, 0.3]], low: [['sword', 34, 48], ['sack', 60, 26], ['helm', -30, 50]] },
} satisfies Record<string, Scene>;
type S = keyof typeof SCENES;

const TOMB: Plan<S> = { rest: ['named', 'sorted', 'stolen'] }, CELLAR: Plan<S> = { rest: ['wine', 'stolen', 'wine', 'sorted'] };
const PLANS: Readonly<Record<string, Plan<S>>> = {
  field: {
    rooms: {
      home: ['crows'], farm: ['stackyard', 'threshing', 'crows'], mill: ['threshing', 'furrow'], cross: ['furrow', 'trophy'], hamlet: ['sweep', 'crows'], togallows: ['graves'], barrow: ['graves'], tofort: ['line'], ridge: ['tents', 'stakes', 'line'],
      plain: ['siege', 'stakes', 'dead', 'trophy', 'line'], toswords: ['trophy'], cellar: ['cider'], market: ['shepherd'], tobridge: ['tents'], ford: ['stakes', 'dead'], orchardway: ['trees'], shutway: ['stackyard'], taxway: ['tents'], pitway: ['trophy'], shepway: ['shepherd'], wellway: ['sweep'], beeway: ['bees'], wagonway: ['sweep'],
    },
    way: [F.wargrave, F.scarecrow, F.pavises, F.sheaves],
  },
  gallows: { rooms: { in: ['crows'], cart: ['sweep', 'shepherd'], camp: ['tents', 'cider'], west: ['graves'], pit: ['graves'], cross: ['trophy', 'stakes'], east: ['dead'], pens: ['shepherd', 'sweep'], north: ['crows', 'graves'], ash: ['dead'], gate: ['line'], wing: ['tents'] }, way: [F.wargrave, F.scarecrow] },
  fort: { rooms: { in: ['stakes'], works: ['siege', 'line', 'stakes'], breach: ['trophy'], ward: ['tents', 'line', 'trophy', 'stakes'], west: ['line'], armory: ['trophy'], east: ['stakes'], stable: ['sweep', 'dead'], north: ['tents'], pit: ['graves', 'dead'], wing: ['tents', 'trophy'] }, way: [F.pavises, F.wargrave, F.gabions] },
  swords: { rooms: { in: ['trophy'], van: ['line', 'stakes'], left: ['dead', 'graves'], right: ['tents', 'trophy'], rear: ['siege', 'stakes'], ditch: ['dead', 'trophy'], tents: ['tents', 'tents', 'graves'], horses: ['dead', 'dead', 'sweep'], chapel: ['graves'], wing: ['trophy', 'graves'] }, way: [F.wargrave, F.pavises] },
  bridge: { rooms: { in: ['tents'], bank: ['stackyard', 'sweep', 'line'], toll: ['stakes'], isle: ['line', 'graves'], isle2: ['dead', 'tents'], pier: ['stakes'], wreck: ['trophy'], shrine: ['graves'], wing: ['tents', 'dead'] }, way: [F.pavises, F.shields] },
  orchard: { rest: ['trees', 'cider', 'trees', 'crows'], way: [F.appletree, F.scarecrow] },
  shutvillage: { rest: ['stackyard', 'sweep', 'crows', 'threshing', 'furrow'], way: [F.scarecrow, F.sheaves] },
  taxcamp: { rest: ['tents', 'line', 'sweep', 'trophy', 'stakes'], way: [F.pavises, F.wargrave] },
  sheepfold: { rest: ['shepherd', 'crows', 'stackyard', 'shepherd', 'sweep'], way: [F.sheaves, F.scarecrow] },
  drywell: { rest: ['sweep', 'furrow', 'threshing', 'stackyard'], way: [F.scarecrow, F.sheaves] },
  beehives: { rest: ['bees', 'trees', 'bees', 'crows'], way: [F.skeps, F.appletree] },
  wagonyard: { rest: ['sweep', 'tents', 'shepherd', 'threshing', 'dead'], way: [F.sheaves, F.wargrave] },
  barrows: TOMB, bonepit: { rest: ['sorted', 'named', 'stolen', 'sorted'] }, gallowsmid: TOMB, swordsmid: TOMB, swordsdeep: { rest: ['stolen', 'named', 'sorted'] }, bridgedeep: TOMB,
  cellars: CELLAR, gallowsdeep: CELLAR, fortdeep: { rest: ['sorted', 'wine', 'stolen'] }, fortmid: { rest: ['stolen', 'sorted', 'wine'] }, bridgemid: { rest: ['stolen', 'wine'] },
};

export function field(b: Build, def: SiteDef): void { dressPlan(b, def, 'fieldset', SCENES, PLANS[def.id] ?? {}); }
