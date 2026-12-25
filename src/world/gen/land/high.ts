// 高地と灰の荒野の区画に、専用の小物（highset）を組で置く。
// 山の側には掘る・切る・運ぶ仕事の跡と峠の目印、灰の野には焼けた家と、逃げる途中で埋もれた物が残る。
import { HIGHSET as H } from '../../land/highset';
import { G_ROCK, G_RUIN, G_WASTE } from '../../surface';
import type { Build, SiteDef } from '../site';
import { dressPlan, type Plan, type Scene } from './compose';

const SCENES = {
  // 峠
  pass: { r: 100, ground: G_ROCK, items: [[H.cairn, 0, -6], [H.windpoles, -86, -14], [H.ramskulls, 84, 10, -0.3]], low: [['remains', 30, 46]] },
  shelter: { r: 105, ground: G_ROCK, items: [[H.windwall, 0, -10], [H.oresled, 116, 14, -0.4], [H.cairn, -100, -6]], low: [['sack', 40, 40], ['emptysack', -20, 46]] },
  banners: { r: 110, ground: G_ROCK, items: [[H.windpoles, 0, 0], [H.windpoles, 100, -16, 0.2], [H.cairn, -86, 6]], low: [['spear', 40, 40], ['helm', -30, 44]] },
  herd: { r: 95, ground: G_ROCK, items: [[H.ramskulls, 0, 0], [H.windwall, -20, -58], [H.cairn, 84, 0]], low: [['remains', 36, 40], ['remains', -48, 36]] },
  // 掘る・切る
  shaft: { r: 125, ground: G_ROCK, items: [[H.winch, 0, -12], [H.pitprops, 114, 8, -0.3], [H.oretub, -122, 16, 0.4]], low: [['wheel', 60, 56], ['sack', -44, 58]] },
  haul: { r: 115, ground: G_ROCK, items: [[H.oretub, 0, 0], [H.oresled, 110, 12, -0.4], [H.pitprops, -106, -6, 0.3]], low: [['wheel', -40, 52], ['sack', 60, 48]] },
  quarry: { r: 115, ground: G_ROCK, items: [[H.quarryblock, 0, 0], [H.quarryblock, -104, -14, 1.2], [H.oresled, 110, 8, -0.4]], low: [['wheel', 48, 54]] },
  carver: { r: 110, ground: G_ROCK, items: [[H.statue, 0, 0, 0.3], [H.quarryblock, 92, -20, -0.3], [H.windwall, -96, -24, 0.4]], low: [['candles', 40, 58], ['emptysack', -44, 50]] },
  smelt: { r: 115, ground: G_WASTE, items: [[H.bloomery, 0, 0], [H.bellows, -98, -10, 0.1], [H.oresled, 104, 10, -0.5]], low: [['ashbed', 44, 60], ['charbeam', -40, 56], ['sack', 60, 54]] },
  foundry: { r: 120, ground: G_WASTE, items: [[H.bellmould, 0, 0], [H.bloomery, 100, -14, -0.2], [H.bellows, -106, -12, 0.2]], low: [['ashbed', -40, 56], ['charbeam', 50, 60]] },
  bones: { r: 110, ground: G_ROCK, items: [[H.giantbone, 0, 0], [H.ramskulls, 108, -8, -0.3], [H.oresled, -112, 4, 0.4]], low: [['remains', 40, 46], ['sack', -40, 50]] },
  // 灰の野
  hearth: { r: 125, ground: G_RUIN, items: [[H.chimney, 0, -14], [H.burntgate, -108, 40, 0.5], [H.ashcart, 118, 30, -0.4]], low: [['ashbed', 40, 62], ['charbeam', -30, 60], ['emptysack', 60, 70]] },
  flight: { r: 115, ground: G_WASTE, items: [[H.ashcart, 0, 0], [H.burntgate, 106, -30, -0.3], [H.windpoles, -104, -22]], low: [['ashbed', 40, 56], ['remains', -36, 52], ['emptysack', 64, 44]] },
  burned: { r: 100, ground: G_WASTE, items: [[H.burntgate, 0, -10], [H.urnsteps, 92, 16, -0.4], [H.chimney, -108, -20, 0.3]], low: [['charbeam', 20, 40], ['ashbed', -40, 50]] },
  urns: { r: 95, ground: G_WASTE, items: [[H.urnsteps, 0, 0], [H.urnsteps, 98, 8, -0.3], [H.cairn, -78, 4]], low: [['candles', 48, 46], ['bouquet', -34, 48], ['ashbed', 10, 60]] },
  stars: { r: 95, ground: G_RUIN, items: [[H.armillary, 0, 0], [H.statue, 86, -4, -0.4], [H.urnsteps, -90, 6, 0.4]], low: [['candles', 40, 50], ['ashbed', -40, 48]] },
  // 地下
  gallery: { r: 95, items: [[H.pitframe, 0, -10], [H.oretub, 112, 14, -0.4], [H.pitprops, -106, 4, 0.4]], low: [['wheel', 40, 44], ['sack', -40, 46]] },
  sump: { r: 90, items: [[H.winch, 0, 0], [H.pitframe, -112, 0, 0.4]], low: [['sack', 50, 50], ['remains', -36, 54]] },
  lye: { r: 90, items: [[H.lyejars, 0, 0], [H.urnsteps, 98, 8, -0.4], [H.lyejars, -108, 6, 0.4]], low: [['ashbed', 40, 44], ['emptysack', -40, 44]] },
  niches: { r: 85, items: [[H.urnsteps, 0, 0], [H.urnsteps, -98, 8, 0.4], [H.statue, 86, 20, -0.4]], low: [['candles', 40, 44], ['ashbed', -36, 48]] },
  cutters: { r: 95, items: [[H.giantbone, 0, 0], [H.ramskulls, 112, 8, -0.4], [H.lyejars, -114, 4, 0.4]], low: [['remains', 40, 44], ['sack', -40, 44]] },
  cast: { r: 95, items: [[H.bellmould, 0, 0], [H.bellows, 110, 0, 2.8], [H.oretub, -116, 8, 0.4]], low: [['ashbed', 40, 54], ['charbeam', -40, 54]] },
  sky: { r: 85, items: [[H.armillary, 0, 0], [H.lyejars, 98, 4, -0.4], [H.urnsteps, -92, 6, 0.4]], low: [['candles', 40, 44], ['candles', -40, 44]] },
} satisfies Record<string, Scene>;
type S = keyof typeof SCENES;

const MINE: Plan<S> = { rest: ['gallery', 'sump', 'gallery', 'cast'] };
const PLANS: Readonly<Record<string, Plan<S>>> = {
  high: {
    rooms: {
      home: ['pass'], foot: ['pass', 'shelter', 'haul'], ledge: ['banners', 'haul'], toquarry: ['quarry'], mine: ['shaft'], shaft: ['haul'], pass: ['shelter', 'pass'], shrine: ['carver', 'banners'], tovalley: ['bones'], saddle: ['shelter', 'herd'], totower: ['stars'], ash: ['hearth', 'flight', 'burned'], pyres: ['urns', 'flight'], cinder: ['hearth', 'flight', 'burned'], tomanor: ['burned'],
      kiln: ['smelt', 'foundry'], tocity: ['flight'], burrow: ['urns'], gaolway: ['haul'], windway: ['banners'], kilnway: ['smelt'], ashway: ['hearth'], foundway: ['foundry'], ovenway: ['burned'], echoway: ['shaft'], masonway: ['carver'],
    },
    way: [H.cairn, H.windpoles, H.ramskulls, H.cairn],
  },
  quarry: { rooms: { in: ['quarry'], rim: ['quarry', 'shaft'], crane: ['quarry', 'haul'], prop0: ['haul'], cut: ['quarry', 'shaft'], prop1: ['quarry'], barracks: ['shelter', 'carver'], ledge: ['haul', 'shelter'], prop2: ['quarry'], store: ['smelt'], hoist: ['shaft'], face: ['quarry'], lip: ['haul'], wing: ['haul', 'quarry'] }, way: [H.pitprops, H.cairn] },
  valley: { rooms: { in: ['pass'], mouth: ['bones', 'banners', 'shelter'], flag0: ['bones'], ribs: ['bones', 'herd', 'banners'], camp: ['shelter', 'bones'], hand: ['bones'], flag1: ['herd'], spine: ['banners', 'bones'], shrine: ['urns'], flag2: ['banners'], drift: ['shelter'], wing: ['banners', 'bones'] }, way: [H.cairn, H.ramskulls, H.windpoles] },
  tower: { rooms: { in: ['pass'], stairs: ['banners', 'stars'], ward: ['stars', 'carver', 'shelter'], king: ['stars'], archive: ['stars'], knight: ['carver'], pool: ['shelter'], child: ['urns'], lens: ['stars'], bridge: ['banners', 'shelter'], garden: ['urns', 'carver'], wing: ['stars', 'urns'] }, way: [H.cairn, H.armillary, H.windpoles] },
  manor: { rooms: { in: ['burned'], drive: ['flight', 'hearth'], court: ['burned', 'flight', 'hearth'], well0: ['hearth'], kitchens: ['hearth'], well1: ['burned'], kennels: ['flight', 'burned'], gallery: ['burned'], library: ['urns'], chapel: ['urns', 'burned'], cellar: ['flight'], well2: ['flight'], wing: ['burned', 'flight'] }, way: [H.burntgate, H.urnsteps] },
  windgraves: { rest: ['banners', 'pass', 'shelter', 'banners', 'herd'], way: [H.windpoles, H.cairn] },
  ashvillage: { rest: ['hearth', 'flight', 'burned', 'urns'], way: [H.burntgate, H.urnsteps] },
  ovenhouse: { rest: ['hearth', 'smelt', 'burned', 'urns'], way: [H.burntgate, H.cairn] },
  masoncamp: { rest: ['carver', 'quarry', 'shelter', 'quarry', 'haul'], way: [H.cairn, H.quarryblock] },
  oldmine: MINE, gaol: MINE, echomine: MINE, quarrymid: { rest: ['gallery', 'sump'] }, quarrydeep: MINE, foundry: { rest: ['cast', 'gallery', 'cast', 'sump'] },
  ashtomb: { rest: ['niches', 'lye'] }, valleymid: { rest: ['cutters', 'niches'] }, valleydeep: { rest: ['cutters', 'niches', 'cutters'] }, kilnunder: { rest: ['lye', 'niches'] },
  towermid: { rest: ['sky', 'lye', 'niches'] }, towerdeep: { rest: ['sky', 'niches', 'sky'] }, manormid: { rest: ['lye', 'niches'] }, manordeep: { rest: ['niches', 'lye'] },
};

export function high(b: Build, def: SiteDef): void { dressPlan(b, def, 'highset', SCENES, PLANS[def.id] ?? {}); }
