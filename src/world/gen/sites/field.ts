// 農地と古戦場の四つの場所。
import { BUILDING_SCALE, CAM_BASE, MILL_WHEEL } from '../../../game/constants';
import { Rng } from '../../../core/rng';
import { REMNANT as R } from '../../land/remnantset';
import { FIELDSET as F } from '../../land/fieldset';
import { FIELDHOLD as H } from '../../land/fieldhold';
import { seenFrom } from '../arena/view';
import { down } from './deep';
import { type SiteDef, type Build, B_BATTLE, B_FARM, B_FOREST, G_BATTLE, G_GRAVE, G_VILLAGE, G_ROAD, G_PAVE, G_RUIN, G_OLDROAD } from '../site';
import { smallSite } from './small';
import { arena } from '../arena';
import { EX_PILLORY, EX_GIBBET, EX_STAKE, EX_POLE, EX_FENCE, EX_HEADS, EX_GATE, EX_BREACH, EX_GALLOWS, EX_GALLOWS_DOWN, EX_WHEEL, EX_WHEEL_DOWN, EX_DECK, SEG_W, EX_SCALE, MOUND_TOP, MOUND_FOOT, MOUND_H } from '../../execution';

/** 杭の柵を輪に立てる。gate の向きだけ門にして空ける。 */
function stakeRing(b: Build, id: string, r: number, gates: readonly number[]): void {
  const s = b.stage(id), step = (SEG_W * EX_SCALE) / r, n = Math.round(6.283 / step);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 6.283, near = Math.min(...gates.map((g) => Math.abs(Math.atan2(Math.sin(a - g), Math.cos(a - g)))));
    if (near < step * 1.1) continue;
    const broken = near < step * 2.2;
    b.put('execution', broken ? EX_BREACH : b.rng.chance(0.2) ? EX_HEADS : EX_FENCE, s.x + Math.cos(a) * r, s.y + Math.sin(a) * r, a - Math.PI / 2);
  }
}

export const EXECUTION: SiteDef = {
  exits: [{ at: 'in', to: 'field', label: '街道へ戻る' }, { ...down('hill', 'gallowsmid', 'headsman', '横穴へ下りる'), turn: 1.16 }],
  id: 'gallows', name: '処刑場の丘', land: 'field', level: 3, biome: B_BATTLE, barrier: 'forest',
  stages: {
    in: [420, 3500, 170], cart: [900, 3060, 190, 1.3], camp: [1560, 3260, 230], west: [1080, 2240, 240], pit: [560, 1640, 210],
    cross: [1880, 2360, 250], east: [2620, 2840, 250], pens: [3300, 2420, 230, 1.2], north: [1720, 1420, 250], ash: [980, 880, 200],
    gate: [2540, 1660, 220], hill: [3080, 900, 330],
  },
  links: [['in', 'cart', 70], ['cart', 'camp', 62], ['cart', 'west', 58], ['west', 'pit', 48], ['camp', 'cross', 66], ['west', 'cross', 56], ['cross', 'east', 60], ['east', 'pens', 52], ['cross', 'north', 62], ['north', 'ash', 46], ['north', 'gate', 60], ['cross', 'gate', 58, 0.05], ['gate', 'hill', 74, 0.04]],
  ground(b) {
    b.z.cliffs.mounds = [{ ...b.stage('hill'), top: MOUND_TOP + 90, foot: MOUND_FOOT + 110, h: MOUND_H }];
    for (const id of ['cross', 'gate', 'hill']) { const s = b.stage(id); b.c.patch(s.x, s.y, s.r * 0.8, G_BATTLE); }
    const p = b.stage('pit'); b.c.patch(p.x, p.y, p.r * 0.7, G_GRAVE);
    // 丘の上：罪人を引いた道が門から壇まで踏み固められ、壇の前だけ、血を流すために石が敷いてある。
    const h = b.stage('hill'), a = b.dir('gate', 'hill');
    for (let d = -250; d < 110; d += 26) b.c.patch(h.x + Math.cos(a) * d + Math.sin(d * 0.05) * 8, h.y + Math.sin(a) * d, 30, G_ROAD);
    b.c.patch(h.x + Math.cos(a) * 120, h.y + Math.sin(a) * 120, 58, G_PAVE);
  },
  build(b) {
    const { rng } = b;
    b.post(b.off('in', b.dir('in', 'cart') - 1.2, 70));
    // 入口：処刑を見に来た荷車の列。
    const cart = b.stage('cart');
    for (let i = 0; i < 3; i++) b.put('wreckcart', 0, cart.x + (i - 1) * 90 + rng.range(-14, 14), cart.y + rng.range(-70, 70), rng.range(0, 6.28));
    b.pack('cart', ['rat*5']);
    b.packOn('in', 'cart', 0.6, ['zombie*2']);
    b.note(b.off('in', b.dir('in', 'cart') + 0.9, 80), 'gallows-road');
    // 野営：刑吏の天幕と焚き火。
    const camp = b.stage('camp');
    b.put('camp', 0, camp.x, camp.y, 0);
    b.light(camp.x + 4, camp.y + 8, 170);
    b.pots('camp', 6); b.pots('camp', 4);
    b.pack('camp', ['skeleton*3', 'archer*2'], { k0: 0.5 });
    b.pack('camp', ['gleaner*2', 'dog*2'], { k0: 0.5 });
    b.chest('camp', 1);
    // 丘は最初の一台で開く。まだ掛かっている縄から死体が降る。
    const gallows = ['west', 'east', 'north'] as const;
    gallows.forEach((id, i) => {
      const s = b.stage(id);
      b.empty(id, 0.5);
      b.face('landmark', 1, { x: s.x, y: s.y - 10 }, Math.PI / 2, { tag: `hang${i}` });
      b.spot('lower', { x: s.x, y: s.y + 46 }, '縄を切る（斬撃・矢でも切れる）', { id: `hang${i}`, data: `hang${i}`, r: 40 });
      // まわりの晒し物は台ごとに替える：街道の側は吊り籠、囲いの側は車刑の輪、灰の側は首の杭。
      b.ring(id, 'execution', () => (i === 0 ? EX_GIBBET : i === 1 ? EX_WHEEL : rng.pick([EX_POLE, EX_STAKE])), i === 2 ? 9 : 4, 0.7);
      b.pack({ x: s.x + 70, y: s.y + 60 }, ['hanged*3', i === 2 ? 'deadknight' : 'zombie*2'], { wake: `hang${i}`, r: 90 });
      b.pack({ x: s.x - 90, y: s.y + 40 }, i === 1 ? ['skeleton*4', 'banner'] : ['skeleton*2', 'pavise'], { wake: `hang${i}`, r: 80 });
    });
    b.pack('west', ['zombie*4', 'crow*3'], { k0: 0.55 });
    b.pack('east', ['skeleton*3', 'archer*2'], { k0: 0.55 });
    b.pack('north', ['zombie*3', 'hanged'], { k0: 0.55 });
    b.pack('north', ['dog*3'], { k0: 0.6 });
    // 首を埋めた穴。
    const pit = b.stage('pit');
    b.graves({ x: pit.x, y: pit.y + 20 }, 5, 4, 0.1, 0.6);
    b.pack('pit', ['gleaner', 'zombie*4'], { k0: 0.1 });
    b.pack('pit', ['hanged*2'], { k0: 0.3 });
    b.chest('pit', 2);
    b.note('pit', 'gallows-pit');
    // 十字路：晒し台。
    const cr = b.stage('cross');
    b.put('execution', EX_PILLORY, cr.x + 60, cr.y - 40, 0.3); b.put('execution', EX_PILLORY, cr.x - 70, cr.y + 30, -0.2); b.put('execution', EX_GIBBET, cr.x - 40, cr.y - 90, 0);
    b.pack('cross', ['skeleton*4', 'deadknight']);
    b.packOn('camp', 'cross', 0.5, ['rat*5', 'archer']);
    b.packOn('cross', 'north', 0.5, ['dog*3']);
    b.packOn('cross', 'east', 0.5, ['gleaner*2']);
    b.packOn('west', 'cross', 0.5, ['skeleton*2', 'pavise']);
    // 獣の檻。
    const pens = b.stage('pens');
    b.wall('palisade', b.arc(pens, 120, 0.4, 3.6, 5), { gap: 0.3 });
    b.pack('pens', ['dog*3'], { k0: 0 }); b.pack('pens', ['dog*3', 'horse'], { k0: 0.4 });
    b.chest('pens', 2); b.pots('pens', 6);
    const ash = b.stage('ash');
    b.put('pyre', 0, ash.x, ash.y, 0); b.pack('ash', ['zombie*2', 'hanged'], { rank: 1 }); b.chest('ash', 2);
    // 門と丘。
    const g = b.stage('gate'), h = b.stage('hill'), a = b.dir('gate', 'hill');
    b.pack('gate', ['deadknight', 'pavise', 'skeleton*3']);
    b.pack('gate', ['zombie*3', 'banner'], { k0: 0.4 });
    b.brazier(g.x + Math.cos(a + 1.2) * 110, g.y + Math.sin(a + 1.2) * 110); b.brazier(g.x + Math.cos(a - 1.2) * 110, g.y + Math.sin(a - 1.2) * 110);
    const back = a + Math.PI, R = 262, gx = h.x + Math.cos(back) * R, gy = h.y + Math.sin(back) * R;
    stakeRing(b, 'hill', R, [back]);
    for (const o of [-0.075, 0.075]) b.put('execution', EX_GATE, h.x + Math.cos(back + o) * R, h.y + Math.sin(back + o) * R, back - Math.PI / 2, { tag: 'bossgate' });
    // 柵の輪は、板の隙間もすべて塞ぐ。門の前だけは、開くまで閉じる印にする。
    b.c.cells(h.x - R - 20, h.y - R - 20, h.x + R + 20, h.y + R + 20, (x, y, k) => { const d = Math.hypot(x - h.x, y - h.y); if (Math.abs(d - R) < 9 && b.z.nav[k] !== 2) b.z.nav[k] = Math.hypot(x - gx, y - gy) < 44 ? 3 : 1; });
    b.z.marks.set('bossgate', { x: gx, y: gy });
    b.empty('hill', 0.95);
    // 奥に刑吏の壇、その前を囲む絞首台と車刑の輪。身を隠せるが、主の大技で一つずつ折れていく。
    const hx = (q: number, d: number): number => h.x + Math.cos(a + q) * d, hy = (q: number, d: number): number => h.y + Math.sin(a + q) * d;
    b.face('execution', EX_DECK, { x: hx(0, 192), y: hy(0, 192) }, a + Math.PI);
    for (const [q, d] of [[0.8, 142], [-2.2, 132]] as const) b.face('execution', EX_GALLOWS, { x: hx(q, d), y: hy(q, d) }, a + q + Math.PI + rng.range(-0.2, 0.2), { breaks: EX_GALLOWS_DOWN, r: 24 });
    // 片側に車刑の輪が三つ並び、もう片側には首を運ぶ荷車が乗り捨ててある。
    for (const [q, d] of [[-0.75, 128], [-1.12, 172], [-1.5, 130]] as const) b.put('execution', EX_WHEEL, hx(q, d), hy(q, d), rng.range(0, 6), { breaks: EX_WHEEL_DOWN, r: 14 });
    b.put('wreckcart', 0, hx(1.75, 150), hy(1.75, 150), a + 0.5); b.put('execution', EX_PILLORY, hx(2.3, 160), hy(2.3, 160), a + 2.3 + Math.PI / 2);
    for (let i = 0; i < 5; i++) b.decor('bonebits', rng.int(0, 2), hx(1.75, 150) + rng.range(-34, 34), hy(1.75, 150) + rng.range(20, 44));
    // 柵ぎわ：刎ねた首の杭が門から壇へ並び、奥に吊り籠。
    for (let i = 0; i < 4; i++) for (const o of [-1, 1]) { const q = o * (2.75 - i * 0.36); b.put('execution', i % 2 ? EX_STAKE : EX_POLE, hx(q, 222), hy(q, 222), 0); }
    for (const q of [0.62, -0.62]) b.put('execution', EX_GIBBET, hx(q, 226), hy(q, 226), 0);
    // 壇の前は、首の受け籠からあふれた骨と、捨てられた得物。
    for (let i = 0; i < 9; i++) b.decor('bonebits', rng.int(0, 2), hx(rng.range(-0.35, 0.35), rng.range(110, 150)), hy(rng.range(-0.35, 0.35), rng.range(110, 150)));
    for (let i = 0; i < 4; i++) b.decor('arms', rng.int(0, 1), hx(rng.range(2.6, 3.7), rng.range(120, 210)), hy(rng.range(2.6, 3.7), rng.range(120, 210)));
    b.brazier(h.x + Math.cos(a + 0.9) * 215, h.y + Math.sin(a + 0.9) * 215); b.brazier(h.x + Math.cos(a - 0.9) * 215, h.y + Math.sin(a - 0.9) * 215);
    b.pack({ x: hx(0, 96), y: hy(0, 96) }, ['headsman'], { boss: 'headsman', r: 4 });
  },
};


/** 農地と古戦場：聖堂の東。人の住んだ畑が西に、昔の戦場が南に、川と大橋の市が東にある。 */
export const FIELD: SiteDef = {
  id: 'field', name: '農地と古戦場', land: 'home', level: 1, cap: 9, biome: B_FARM, barrier: 'forest', road: G_ROAD,
  stages: {
    home: [330, 2280, 170], farm: [880, 2180, 300, 1.2], mill: [1000, 3010, 240], cross: [1640, 2060, 230], hamlet: [1500, 1180, 280, 1.15],
    togallows: [860, 520, 180], barrow: [2240, 700, 200], tofort: [3200, 520, 190], ridge: [2560, 1330, 260],
    plain: [2020, 3020, 380, 1.2], toswords: [2180, 3780, 170], cellar: [1080, 3730, 170], market: [2920, 2260, 310, 1.1], tobridge: [3760, 2380, 160], ford: [3060, 3200, 210], orchardway: [420, 3240, 130], shutway: [1560, 520, 130], taxway: [3640, 3460, 140], pitway: [3500, 1420, 140], shepway: [3780, 940, 130], wellway: [400, 1080, 130], beeway: [690, 3730, 130], wagonway: [3730, 2770, 130],
  },
  links: [['home', 'farm', 76], ['farm', 'cross', 72], ['farm', 'mill', 50], ['farm', 'hamlet', 52], ['cross', 'hamlet', 60], ['hamlet', 'togallows', 60], ['hamlet', 'barrow', 48], ['cross', 'ridge', 62], ['ridge', 'tofort', 60], ['barrow', 'tofort', 44],
    ['cross', 'plain', 66], ['plain', 'toswords', 62], ['mill', 'cellar', 46], ['mill', 'plain', 48], ['cross', 'market', 72, 0.06], ['market', 'tobridge', 70, 0.05], ['plain', 'ford', 52], ['ford', 'market', 50], ['ridge', 'market', 48], ['mill', 'orchardway', 42], ['hamlet', 'shutway', 42], ['tofort', 'shepway', 40], ['togallows', 'wellway', 40], ['cellar', 'beeway', 40], ['tobridge', 'wagonway', 40], ['ford', 'taxway', 42], ['ridge', 'pitway', 42]],
  river: { pts: [[2700, 40], [2360, 1050], [2300, 1900], [2520, 2700], [2620, 3400], [2900, 4060]], w: 26 },
  regions: [['plain', 1.7, B_BATTLE], ['toswords', 2.2, B_BATTLE], ['ridge', 1.4, B_BATTLE], ['ford', 1.3, B_BATTLE], ['togallows', 1.8, B_FOREST], ['barrow', 1.6, B_FOREST]],
  exits: [{ at: 'home', to: 'home', label: '聖堂へ戻る', look: 'gate' }, { at: 'togallows', to: 'gallows', label: '処刑場の丘へ' }, { at: 'tofort', to: 'fort', label: '狼煙の砦へ' }, { at: 'toswords', to: 'swords', label: '千の剣の野へ' }, { at: 'tobridge', to: 'bridge', label: '崩れた大橋へ' },
    { at: 'barrow', to: 'barrows', label: '塚の下へ', look: 'stair' }, { at: 'cellar', to: 'cellars', label: '酒蔵の跡へ', look: 'stair' }, { at: 'orchardway', to: 'orchard', label: '果樹園へ' }, { at: 'shutway', to: 'shutvillage', label: '戸の開かない村へ' }, { at: 'shepway', to: 'sheepfold', label: '羊の囲いへ' }, { at: 'wellway', to: 'drywell', label: '井戸の村へ' }, { at: 'beeway', to: 'beehives', label: '養蜂場へ' }, { at: 'wagonway', to: 'wagonyard', label: '荷駅へ' }, { at: 'taxway', to: 'taxcamp', label: '野営地へ' }, { at: 'pitway', to: 'bonepit', label: '骨穴へ', look: 'stair' }],
  build(b) {
    const { rng } = b, farm = b.stage('farm'), mk = b.stage('market'), ham = b.stage('hamlet'), cr = b.stage('cross'), mill = b.stage('mill');
    // 畑と農家：父を納屋に閉めた家。
    for (const [dx, dy, w, h, r] of [[-150, -150, 190, 120, 0.1], [90, -175, 170, 110, -0.08], [-120, 170, 210, 120, -0.05], [140, 165, 170, 130, 0.12]] as const) b.field(farm.x + dx, farm.y + dy, w, h, r, true);
    b.face('farm', 1, { x: farm.x + 40, y: farm.y + 30 + (b.dir('farm', 'mill') > 0 ? -110 : 110) }, 1.57, { ruin: 0.3 });
    b.put('remnantset', R.barn, farm.x - 190, farm.y + 20, 0, { tag: 'barn' });
    const door = { x: farm.x - 190, y: farm.y + 68 };
    b.z.marks.set('latch', door);
    b.spot('work', door, 'かんぬきを外す（中から物音）', { id: 'barn', r: 34 });
    b.pack(door, ['gleaner'], { name: '麦刈りハンス', rank: 1, wake: 'barn', guard: 'field/barn' });
    b.put('well', 0, farm.x + 90, farm.y + 60);
    b.note({ x: farm.x + 96, y: farm.y + 8 }, 'field-farm');
    // 何が畑に残ったか。こぼれた穀物に集まる獣、刈り取りの途中の農夫、戦場から来た兵。
    // 村や納屋の位置は動かさない。畑の二か所が近い地形でも、同時に高火力の射手は置かない。
    const tracks = new Rng(b.z.seed ^ 0x54d7129);
    const [crop, edge, road] = tracks.pick([
      [['zombie*2', 'rat*3'], ['crow*3'], ['gleaner*2']],
      [['dog*2', 'crow'], ['zombie', 'rat*4'], ['skeleton*2', 'dog']],
      [['gleaner', 'rat*4'], ['zombie', 'crow*2'], ['dog*3', 'gleaner']],
      [['skeleton*2', 'zombie'], ['dog', 'rat*3'], ['archer', 'skeleton']],
      [['crow*2', 'rat*2'], ['gleaner', 'dog'], ['zombie*2', 'crow*3']],
      [['zombie', 'dog'], ['skeleton', 'crow*2'], ['pavise', 'rat*3']],
      [['rat*5'], ['zombie', 'skeleton'], ['gleaner', 'crow*2']],
      [['gleaner', 'crow'], ['dog*2', 'zombie'], ['zombie*2', 'dog']],
    ]);
    b.pots('farm', 5); b.pack('farm', crop, { k0: 0.5 }); b.pack('farm', edge, { k0: 0.6 });
    // 畑を過ぎて村へ向かう細道。四つ辻は前哨の衛兵が守っている。
    b.packOn('farm', 'hamlet', 0.58, road);
    // 粉挽き小屋の水路の上に、羽根の欠けた車輪をはめる。
    const house = b.put('townmark', 0, mill.x, mill.y - 40);
    const { w, d, x, y } = MILL_WHEEL;
    b.put('millwheel', 0, house.x + (x + 0.5 - w / 2) * BUILDING_SCALE, house.y + (y + 0.5 - d / 2) * BUILDING_SCALE);
    b.field(mill.x - 60, mill.y + 110, 220, 100, 0.06, true);
    b.pack('mill', ['zombie*3', 'dog*2'], { k0: 0.4 }); b.chest('mill', 1); b.pots('mill', 6);
    // 四つ辻の前哨。
    b.post({ x: cr.x + 20, y: cr.y - 60 }, ['skeleton*3', 'zombie*2']);
    b.note({ x: cr.x - 60, y: cr.y - 26 }, 'field-cross');
    b.put('execution', 6, cr.x + 110, cr.y + 70, 0.3);
    // 焼けた小村。
    b.c.patch(ham.x, ham.y, 170, G_VILLAGE, [G_ROAD]);
    b.houses(ham, 7, 185, { kind: 'burnthouse', v: () => rng.int(0, 2), a0: 0.3 }); b.put('well', 0, ham.x + 10, ham.y + 6);
    b.z.scorches.push({ x: ham.x, y: ham.y, r: 190, age: 90 });
    b.pack('hamlet', ['rat*6'], { k0: 0.1 }); b.pack('hamlet', ['skeleton*3', 'pavise'], { k0: 0.5 }); b.pack('hamlet', ['gleaner*2'], { rank: 2, k0: 0.4 });
    b.chest('hamlet', 2); b.pots('hamlet', 7);
    b.packOn('hamlet', 'togallows', 0.5, ['skeleton*4']); b.packOn('hamlet', 'barrow', 0.5, ['dog*4']);
    b.graves(b.stage('barrow'), 4, 3, 0.1, 0.4); b.pack('barrow', ['harrow'], { k0: 0.4 });
    b.pack('togallows', ['zombie*2', 'crow*2'], { k0: 0.4 });
    // 尾根：陣の跡。
    const rg = b.stage('ridge'); b.put('camp', 0, rg.x - 60, rg.y, 0.2); b.light(rg.x - 56, rg.y + 8, 150);
    b.wall('palisade', b.arc(rg, 170, 0.2, 2.6, 5), { gap: 0.35 });
    b.pack('ridge', ['skeleton*4', 'archer*2'], { k0: 0.2 }); b.pack('ridge', ['deadknight', 'gleaner*2'], { k0: 0.5, rank: 1 }); b.chest('ridge', 1);
    b.packOn('ridge', 'tofort', 0.5, ['pavise*2', 'zombie*2']);
    // 古い戦場。
    const pl = b.stage('plain');
    for (let i = 0; i < 26; i++) { const p = b.spotIn('plain', 0, 1); b.relic(rng.pick(['sword', 'spear', 'helm', 'crow', 'wheel'] as const), p.x, p.y); }
    b.put('landmark', 2, pl.x + 40, pl.y - 60, 0); b.put('wreckcart', 0, pl.x - 200, pl.y + 80, 0.7); b.put('wreckcart', 0, pl.x + 230, pl.y + 110, 2.2);
    const bow = { x: pl.x - 268, y: pl.y + 9 };
    b.face('remnantset', R.scorpion, bow, 0, { tag: 'siege' });
    for (let i = 0; i <= 10; i++) b.clear.push({ x: bow.x + 58 + i * 48, y: bow.y, r: 43 });
    b.z.marks.set('string', { x: bow.x - 28, y: bow.y });
    b.z.marks.set('muzzle', { x: bow.x + 56, y: bow.y });
    b.spot('work', { x: bow.x - 45, y: bow.y }, '据え弩のねじり紐を抜く', { id: 'cord', r: 53 });
    b.pack('plain', ['rat*6', 'skeleton*2'], { k0: 0.1 }); b.pack('plain', ['skeleton*3', 'banner'], { k0: 0.5 }); b.pack('plain', ['dog*3'], { k0: 0.5 }); b.pack('plain', ['gleaner*2', 'horse'], { k0: 0.5 }); b.chest('plain', 1); b.chest('plain', 2);
    b.packOn('plain', 'toswords', 0.5, ['skeleton*3', 'pavise']); b.packOn('mill', 'plain', 0.5, ['zombie*2', 'rat*3']);
    b.pack('cellar', ['zombie*2', 'dog*2'], { k0: 0.3 });
    b.pack('ford', ['pavise', 'gleaner*2'], { k0: 0.2 }); b.pack('ford', ['deadknight*2'], { k0: 0.4, rank: 2 }); b.chest('ford', 2);
    b.packOn('cross', 'plain', 0.5, ['skeleton*3', 'crow*2']); b.packOn('cross', 'ridge', 0.5, ['gleaner*2']);
    // 橋のたもとの市：通行料を取り、死者の持ち物も売り買いする。
    b.c.patch(mk.x, mk.y, 230, G_VILLAGE, [G_ROAD]);
    b.houses(mk, 9, 235, { a0: 0.35, v: () => rng.int(0, 6), ruin: 0.12 });
    b.face('markethall', 0, { x: mk.x - 6, y: mk.y - 96 }, 1.57);
    for (const [i, dx, dy] of [[0, -110, 30], [1, 96, 18], [2, -92, 96], [3, 31, 120]] as const) {
      const angle = rng.range(-0.2, 0.2);
      if (i === 1) b.put('fieldset', F.spoils, mk.x + dx, mk.y + dy, angle);
      else b.put('stall', i, mk.x + dx, mk.y + dy, angle);
    }
    b.light(mk.x - 96, mk.y + 40, 150); b.light(mk.x + 100, mk.y + 40, 150); b.brazier(mk.x, mk.y + 60);
    b.pots({ x: mk.x + 150, y: mk.y - 40 }, 5); b.empty('market', 0.9);
    b.spot('trade', { x: mk.x + 96, y: mk.y + 58 }, '青旗の下の武具を見る', { data: 'market', r: 30 });
    b.spot('npc', { x: mk.x + 157, y: mk.y + 63 }, '話す', { data: 'broker', r: 26 });
    b.spot('npc', { x: mk.x - 66, y: mk.y + 70 }, '話す', { data: 'widow', r: 28 });
    const tl = b.off('market', b.dir('market', 'cross'), 215); b.spot('npc', { x: tl.x, y: tl.y + 34 }, '話す', { data: 'tollboy', r: 34 }); b.put('barricade', 0, tl.x, tl.y - 60, 1.57);
    b.packOn('market', 'tobridge', 0.75, ['rat*5']);
  },
};

/** 狼煙の砦：三つの火が揃うまで開かない門。火を入れるたびに、守備隊が持ち場へ戻る。 */
function cellAt(b: Build) {
  const west = b.stage('west');
  return { x: west.x - 141, y: west.y + 105 };
}

export const FORT: SiteDef = {
  dig(b, id) {
    // 狼煙場を囲む林に牢と前庭の分を開ける。外周の揺れで戸の前が森にならないようにする。
    if (id === 'west') {
      const cell = cellAt(b);
      b.c.room(cell.x + 18, cell.y + 38, 102, 0.14);
    }
    return false;
  },
  id: 'fort', name: '狼煙の砦', land: 'field', level: 5, biome: B_BATTLE, barrier: 'forest',
  exits: [{ at: 'in', to: 'field', label: '街道へ戻る' }, down('keep', 'fortmid', 'warden', '水牢へ下りる')],
  stages: {
    in: [2080, 3820, 170], works: [2040, 3180, 260, 1.4], breach: [2060, 2640, 150], ward: [2060, 2060, 420, 1.15],
    west: [980, 2120, 210], armory: [760, 1420, 223], east: [3140, 1980, 210], stable: [3380, 2700, 220, 1.2], north: [1340, 1200, 200], gate: [2100, 1290, 170], keep: [2140, 660, 320], pit: [900, 2960, 180],
  },
  links: [['in', 'works', 72], ['works', 'breach', 66, 0.04], ['breach', 'ward', 70, 0.02], ['ward', 'west', 54], ['west', 'armory', 46], ['armory', 'north', 44], ['ward', 'north', 48], ['ward', 'east', 54], ['east', 'stable', 50], ['works', 'pit', 46], ['pit', 'west', 40], ['stable', 'works', 42], ['ward', 'gate', 64, 0.02], ['gate', 'keep', 66, 0.02]],
  ground(b) { for (const id of ['ward', 'keep', 'gate']) { const s = b.stage(id); b.c.patch(s.x, s.y, s.r * 0.85, G_RUIN); } b.c.road(b.link('breach', 'ward'), 26, G_PAVE); b.c.road(b.link('ward', 'gate'), 26, G_PAVE); },
  build(b) {
    const { rng } = b, w = b.stage('works'), wd = b.stage('ward'), k = b.stage('keep'), g = b.stage('gate'), out = b.dir('ward', 'breach');
    b.post(b.off('in', b.dir('in', 'works') + 1.1, 70));
    b.note(b.off('in', b.dir('in', 'works') - 0.9, 80), 'fort-order');
    // 攻め手の残した外の柵と荷車。
    for (let i = 0; i < 6; i++) b.put('barricade', i % 2, w.x + (i - 2.5) * 100 + rng.range(-10, 10), w.y + (i % 2 ? 40 : -50), rng.range(-0.3, 0.3));
    b.put('wreckcart', 0, w.x - 220, w.y + 30, 0.4);
    b.pack('works', ['zombie*3', 'rat*4'], { k0: 0.1 }); b.pack('works', ['archer*2', 'skeleton*2'], { k0: 0.5 }); b.packOn('in', 'works', 0.6, ['dog*4']);
    b.pack('breach', ['skeleton*3', 'deadknight'], { k0: 0 });
    // 城壁：攻められた側だけが崩れている。
    b.wall('stonewall', b.arc(wd, 395, out + 0.34, out + 2.1, 9), { gap: 0.12 }); b.wall('stonewall', b.arc(wd, 395, out - 2.1, out - 0.34, 9), { gap: 0.3 });
    b.face('landmark', 11, { x: wd.x - Math.cos(out) * 40, y: wd.y - Math.sin(out) * 90 }, 1.57);
    b.put('camp', 0, wd.x + 170, wd.y + 90, 0.3); b.light(wd.x + 174, wd.y + 98, 160);
    b.pack('ward', ['skeleton*3', 'pavise'], { k0: 0.3 }); b.pack('ward', ['deadknight*2', 'skeleton*2'], { k0: 0.3 }); b.pack('ward', ['rat*5', 'zombie*3'], { k0: 0.5 }); b.pack('ward', ['skeleton*3', 'banner'], { k0: 0.5, rank: 2 });
    b.pots('ward', 7); b.pots('ward', 5); b.note('ward', 'fort-wall');
    // 三つの火。
    (['west', 'east', 'north'] as const).forEach((id, i) => {
      const s = b.stage(id); b.empty(id, 0.5);
      // 弧を一周以上回すと杭が重なる。狼煙の前だけは口を開けておく。
      const front = Math.PI / 2 - CAM_BASE;
      b.put('watchtower', 0, s.x, s.y - 40, 0);
      b.wall('palisade', b.arc(s, 130, front + rng.range(0.6, 1.3), front + rng.range(5, 5.68), 7), { gap: 0.31 });
      b.spot('light', { x: s.x, y: s.y + 26 }, ['歩兵を呼び出す狼煙', '弓兵を呼び出す狼煙', '退却の狼煙'][i], { id: `fire${i}`, data: `fire${i}`, r: 36, look: ['pyre', 1, 0] });
      b.pack(id, [['pavise*2', 'skeleton*2'], ['zombie*3', 'dog*2'], ['deadknight', 'pavise']][i], { k0: 0.4 });
      b.pack({ x: s.x + 80, y: s.y + 70 }, ['skeleton*4', 'deadknight'], { wake: `fire${i}`, r: 90, rank: i }); b.pack({ x: s.x - 90, y: s.y + 60 }, i === 1 ? ['horse*2', 'skeleton*2'] : ['archer*2', 'banner'], { wake: `fire${i}`, r: 80 });
    });
    const ar = b.stage('armory');
    b.houses(ar, 3, 156, { kind: 'storehouse', v: () => 0, a0: 0.4 });
    b.pack('armory', ['deadknight*2', 'pavise'], { k0: 0 });
    // 受け渡しの庭は三棟の内側。裏手はすぐ林になる。
    b.chest(b.spotIn('armory', 0.28, 0.47, 14), 2);
    b.chest(b.spotIn('armory', 0.28, 0.47, 14), 1);
    b.keep('ledger', b.spotIn('armory', 0.2, 0.5));
    b.pack('stable', ['horse'], { k0: 0.1 }); b.pack('stable', ['rat*6', 'horse'], { k0: 0.4 }); b.put('storehouse', 0, b.stage('stable').x, b.stage('stable').y - 90, 0); b.chest('stable', 1); b.pots('stable', 5);
    b.graves(b.stage('pit'), 4, 3, 0.3, 0.6); b.pack('pit', ['zombie*4', 'gleaner'], { k0: 0.2 }); b.chest('pit', 2);
    // 西の狼煙を囲む柵の外。扉の開いた面を前に向け、トビアスは敷居をまたいだところで止まる。
    const cell = cellAt(b);
    b.clear.push({ x: cell.x + 14, y: cell.y + 28, r: 88 });
    b.spot('npc', { x: cell.x + 13, y: cell.y + 34 }, '話す', { id: 'tobias', data: 'tobias', r: 30, unless: 'join:deserter' });
    b.put('fieldset', F.cell, cell.x, cell.y, -CAM_BASE);
    b.packOn('ward', 'gate', 0.4, ['deadknight*2', 'archer', 'pavise']); b.packOn('ward', 'east', 0.5, ['zombie*4']); b.packOn('stable', 'works', 0.5, ['rat*4', 'skeleton*2']);
    // 内の門と、守備長の間。
    b.shutGate('gate', 'keep', 'barricade', 0.35, 1);
    b.brazier(g.x - 90, g.y); b.brazier(g.x + 90, g.y);
    const back = b.dir('keep', 'gate'); b.wall('stonewall', b.arc(k, 300, back + 0.4, back + 5.88, 16)); b.empty('keep', 1); arena(b, 'keep', 'warden', back + Math.PI);
    b.pack({ x: k.x - Math.cos(back) * 90, y: k.y - Math.sin(back) * 90 }, ['warden'], { boss: 'warden', r: 4 });
  },
};

/** 千の剣の野：広い野の真ん中に剣の塚。名のある三本を抜くと、塚が起き上がる。 */
export const SWORDS: SiteDef = {
  id: 'swords', name: '千の剣の野', land: 'field', level: 6, biome: B_BATTLE, barrier: 'thicket',
  exits: [{ at: 'in', to: 'field', label: '街道へ戻る' }, down('heap', 'swordsmid', 'swordheap', '墓坑へ下りる')],
  stages: { in: [2100, 380, 170], heap: [2080, 2060, 430, 1.1], van: [2060, 1180, 260, 1.4], left: [900, 1900, 280], right: [3240, 2100, 280], rear: [1980, 3260, 290, 1.3], ditch: [900, 3060, 220], tents: [3260, 3160, 240], horses: [3240, 1040, 220], chapel: [900, 860, 200] },
  links: [['in', 'van', 90], ['van', 'heap', 110, 0.03], ['heap', 'left', 80], ['heap', 'right', 80], ['heap', 'rear', 90], ['left', 'ditch', 52], ['ditch', 'rear', 50], ['right', 'tents', 54], ['tents', 'rear', 52], ['van', 'horses', 54], ['horses', 'right', 48], ['van', 'chapel', 52], ['chapel', 'left', 48]],
  build(b) {
    const { rng } = b, h = b.stage('heap');
    b.post(b.off('in', b.dir('in', 'van') + 1.1, 70)); b.note(b.off('in', b.dir('in', 'van') - 0.8, 90), 'swords-letter');
    // 倒れた者の数だけ剣が立つ。塚に近いほど密に。
    for (const id of ['van', 'heap', 'left', 'right', 'rear', 'ditch']) { const s = b.stage(id); for (let i = 0; i < (id === 'heap' ? 190 : 70); i++) { const p = b.spotIn(id, id === 'heap' ? 0.18 : 0, 1.05, 4), o = seenFrom({ x: h.x, y: h.y + 80 }, p); if (Math.abs(o.sx) < 100 && o.sy < 30 && o.sy > -230) continue; /* 主の背。体も剣なので、剣を立てると溶ける。 */ b.relic(rng.pick(['sword', 'sword', 'sword', 'spear', 'helm'] as const), p.x, p.y); } b.c.patch(s.x, s.y, s.r * 0.8, G_BATTLE); }
    b.empty('heap', 1); arena(b, 'heap', 'swordheap', b.dir('van', 'heap')); b.z.marks.set('heap', { x: h.x, y: h.y + 80 });
    b.pack('van', ['skeleton*5'], { k0: 0.1 }); b.pack('van', ['skeleton*3', 'pavise', 'archer'], { k0: 0.5 }); b.pack('van', ['deadknight', 'banner', 'skeleton*3'], { k0: 0.5 });
    (['left', 'right', 'rear'] as const).forEach((id, i) => {
      const s = b.stage(id); b.empty(id, 0.5);
      b.spot('pull', { x: s.x, y: s.y }, ['歩兵の剣を抜く（突き上げを封じる）', '射手の剣を抜く（剣の雨を封じる）', '隊長の剣を抜く（兵の招集を封じる）'][i], { unless: 'sword', id: `sword${i}`, data: `sword${i}`, r: 34, look: ['keepsword', 0, 0] });
      b.ring(id, 'stonewall', 2, 5, 0.5); b.brazier(s.x + 60, s.y - 60);
      b.pack(id, [['skeleton*5', 'banner'], ['deadknight*2', 'archer', 'pavise'], ['horse*2', 'skeleton*3']][i], { k0: 0.4 });
      b.pack({ x: s.x, y: s.y + 60 }, [['deadknight', 'skeleton*6'], ['deadknight', 'skeleton*3', 'rat*3'], ['deadknight*2', 'archer*4']][i], { wake: `sword${i}`, r: 120, rank: 2 });
    });
    b.pack('heap', ['crow*6'], { k0: 0.2, k1: 0.6 }); b.pack('heap', ['skeleton*6', 'banner'], { k0: 0.6 }); b.pack('heap', ['skeleton*4', 'deadknight*2'], { k0: 0.7 });
    b.pack('ditch', ['zombie*4', 'rat*5'], { k0: 0.1 }); b.pack('ditch', ['rat*7'], { k0: 0.4 }); b.chest('ditch', 2);
    b.keep('ring', b.spotIn('ditch', 0, 0.4));
    const t = b.stage('tents'); for (const [dx, dy] of [[-80, -40], [70, -60], [0, 70]] as const) { b.put('camp', 0, t.x + dx, t.y + dy, rng.range(0, 6)); b.light(t.x + dx + 4, t.y + dy + 8, 140); } b.pack('tents', ['skeleton*3', 'pavise'], { k0: 0.3 }); b.pack('tents', ['deadknight*2'], { k0: 0.2, rank: 2 }); b.chest('tents', 2); b.pots('tents', 8);
    b.pack('horses', ['horse*3'], { k0: 0.2 }); b.pack('horses', ['dog*4'], { k0: 0.4 }); b.chest('horses', 1); for (let i = 0; i < 5; i++) { const p = b.spotIn('horses', 0.2, 0.9); b.decor('deadstock', rng.int(0, 1), p.x, p.y); }
    const c = b.stage('chapel'); b.face('woodchapel', 0, { x: c.x, y: c.y - 40 }, 1.57, { ruin: 0.5 }); b.graves({ x: c.x + 20, y: c.y + 90 }, 5, 2); b.note({ x: c.x - 70, y: c.y + 30 }, 'swords-list'); b.pack('chapel', ['gleaner*3'], { k0: 0.4 }); b.chest('chapel', 1);
    b.packOn('left', 'ditch', 0.5, ['zombie*4']); b.packOn('right', 'tents', 0.5, ['skeleton*4', 'crow*2']); b.packOn('chapel', 'left', 0.5, ['dog*3', 'gleaner']); b.packOn('horses', 'right', 0.5, ['skeleton*3', 'pavise']);
    b.pack({ x: h.x, y: h.y + 80 }, ['swordheap'], { boss: 'swordheap', r: 4, wake: 'all' });
  },
};

/** 崩れた大橋：川の中州をつなぐ長い一本道。巻上機の中州で守るか、向こうの留め金を壊す。 */
export const BRIDGE: SiteDef = {
  id: 'bridge', name: '崩れた大橋', land: 'field', level: 8, biome: B_FARM, barrier: 'water', road: G_PAVE,
  exits: [{ at: 'in', to: 'field', label: '市へ戻る' }, down('far', 'bridgemid', 'rider', '詰所へ下りる')],
  stages: { in: [360, 2060, 190], bank: [880, 2060, 280], toll: [1420, 2060, 170], isle: [1960, 1500, 230, 1.2], isle2: [1980, 2660, 240, 1.2], pier: [2420, 2060, 200], wreck: [2520, 3240, 190], shrine: [2540, 880, 180], gate: [2960, 2060, 150], far: [3560, 2060, 340] },
  links: [['in', 'bank', 90], ['bank', 'toll', 64, 0.02], ['toll', 'pier', 52, 0.02], ['toll', 'isle', 44], ['toll', 'isle2', 44], ['isle', 'pier', 40], ['isle2', 'pier', 40], ['isle', 'shrine', 38], ['isle2', 'wreck', 38], ['pier', 'gate', 56, 0.02], ['gate', 'far', 62, 0.01]],
  ground(b) { for (const [p, q] of [['bank', 'toll'], ['toll', 'pier'], ['pier', 'gate'], ['gate', 'far']] as const) b.c.road(b.link(p, q), 40, G_PAVE); },
  build(b) {
    const { rng } = b, bk = b.stage('bank'), t = b.stage('toll'), f = b.stage('far'), gt = b.stage('gate');
    b.post(b.off('in', b.dir('in', 'bank') + 1.1, 80));
    b.note(b.off('bank', b.dir('bank', 'toll') + 0.8, 150), 'bridge-toll');
    b.houses(bk, 5, 200, { a0: 0.8, v: () => rng.int(0, 2), kind: 'burnthouse' }); b.pack('bank', ['rat*5', 'zombie*2'], { k0: 0.1 }); b.pack('bank', ['skeleton*3', 'archer*2'], { k0: 0.4 }); b.pots('bank', 7); b.chest('bank', 1);
    // 橋の欄干と、渡れずに残った荷車。
    for (const [p, q] of [['bank', 'toll'], ['toll', 'pier'], ['pier', 'gate']] as const) { const l = b.link(p, q); for (let i = 1; i < l.length - 1; i++) { const a = Math.atan2(l[i + 1].y - l[i].y, l[i + 1].x - l[i].x); for (const o of [-1, 1]) if (rng.chance(0.75)) b.put('stonewall', rng.int(0, 2), l[i].x - Math.sin(a) * 58 * o, l[i].y + Math.cos(a) * 58 * o, a); } }
    b.put('walltower', 0, t.x, t.y - 110, 0); b.put('walltower', 1, t.x, t.y + 110, 0); b.brazier(t.x - 70, t.y - 60); b.brazier(t.x - 70, t.y + 60);
    b.pack('toll', ['deadknight*2', 'pavise'], { k0: 0.1 }); b.packOn('bank', 'toll', 0.5, ['cart', 'zombie*3']);
    b.packOn('toll', 'pier', 0.5, ['cart*2', 'skeleton*3']); b.put('wreckcart', 0, (t.x + b.stage('pier').x) / 2, t.y - 24, 0.3);
    (['isle', 'isle2'] as const).forEach((id, i) => {
      const s = b.stage(id); b.empty(id, 0.5); b.put('watchtower', 0, s.x - 60, s.y - 50, 0);
      b.spot('crank', { x: s.x, y: s.y + 10 }, i ? '留め金を割る（鎖が暴れる）' : '巻上機を回す（中州を守る）', { unless: 'open', id: `crank${i}`, data: `crank${i}`, r: 38, look: ['fieldhold', i ? H.CHAINPOST : H.WINDLASS, 0] });
      b.pack(id, i ? ['zombie*4', 'rat*4'] : ['skeleton*3', 'pavise'], { k0: 0.3 });
      if (!i) for (let w = 0; w < 3; w++) b.pack({ x: s.x + rng.range(-120, 120), y: s.y + rng.range(-120, 120) }, [['gleaner*2'], ['skeleton*4', 'deadknight'], ['horse', 'deadknight', 'pavise']][w], { wake: `crank${i}w${w}`, r: 100 });
    });
    const sh = b.stage('shrine'); b.put('oratory', 0, sh.x, sh.y - 30, 0); b.pack('shrine', ['gleaner*2', 'hanged*2'], { k0: 0.3 }); b.chest('shrine', 2); b.note({ x: sh.x + 70, y: sh.y + 40 }, 'bridge-fire');
    const wr = b.stage('wreck'); for (let i = 0; i < 4; i++) b.put('wreckcart', 0, wr.x + rng.range(-100, 100), wr.y + rng.range(-90, 90), rng.range(0, 6)); b.pack('wreck', ['zombie*3', 'rat*4'], { k0: 0.2 }); b.pack('wreck', ['deadknight*2'], { k0: 0.3, rank: 2 }); b.chest('wreck', 2); b.pots('wreck', 6);
    b.pack('pier', ['deadknight*2', 'banner', 'skeleton*3'], { k0: 0.1 }); b.pack('pier', ['pavise', 'archer*2'], { k0: 0.5 });
    b.shutGate('gate', 'far', 'barricade', 0.3, 0); b.brazier(gt.x - 60, gt.y - 70); b.brazier(gt.x - 60, gt.y + 70);
    b.empty('far', 1); b.c.patch(f.x, f.y, 260, G_OLDROAD, [G_PAVE]); b.z.scorches.push({ x: f.x, y: f.y, r: 260, age: 60 });
    arena(b, 'far', 'rider', b.dir('gate', 'far'));
    b.pack({ x: f.x + 60, y: f.y }, ['rider'], { boss: 'rider', r: 4 });
  },
};

export const FIELD_SMALL: readonly SiteDef[] = [
  smallSite({ id: 'barrows', name: '七人塚', land: 'field', level: 4, look: 'tomb', foes: [['rat*4', 'zombie*2'], ['skeleton*3', 'archer*2'], ['hanged*2', 'zombie*2'], ['rat*7']], last: ['deadknight*2', 'skeleton*4'], note: 'barrow-name' }),
  smallSite({ id: 'cellars', name: '塞がれた酒蔵', land: 'field', level: 3, look: 'cellar', foes: [['zombie*2', 'rat*6'], ['dog*4'], ['gleaner*2', 'zombie*2'], ['rat*8']], last: ['gleaner', 'zombie*4', 'rat*3'], note: 'wine-count' }),
];
export const FIELD_SITES: readonly SiteDef[] = [FIELD, EXECUTION, FORT, SWORDS, BRIDGE, ...FIELD_SMALL];
