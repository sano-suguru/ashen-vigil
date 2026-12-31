import { type Plan, remnant, field as f, relic, type ObjectAt } from './plan';
import { G_BATTLE, G_GRAVE, G_TILLED, G_RUIN, G_FIELD } from '../site';

const hook: ObjectAt = ['gibbet', 0], cart: ObjectAt = ['handcart', 0];

export const FARMS: Record<string, Plan> = {
  // 接ぎ木をした二列と、土だけの一列。墓穴まで来ても持ち出さなければ静かに帰れる。
  orchard: {
    rooms: { in: [540, 2040, 211], a: [1130, 2040, 233, 328, 1120], b: [1950, 1580, 171, 1480, 272], c: [2000, 2040, 178, 1520, 272], d: [1860, 2500, 155, 1390, 236], y: [2490, 2950, 111], z: [2960, 2000, 256, 434, 1140] },
    links: [['in', 'a', 59], ['a', 'b', 55], ['a', 'c', 68, 0], ['a', 'd', 55], ['b', 'z', 88], ['c', 'z', 51, 0], ['d', 'z', 60], ['d', 'y', 32]],
    spare: ['a', 'b', 'c', 'd', 'y', 'z'], bands: [], notes: ['a', 'z'], coffers: [['y', 2], [s => s.across('b', 'z', -211, 4), 1], [s => s.across('c', 'z', 363, -3), 1]],
    wake: 'basket', holder: 'd',
    set(s) {
      for (const id of ['b', 'c']) {
        s.rows(id, 'z', f('appletree'), 9, 148, 96);
        for (let i = -5; i <= 5; i++) s.scatter(relic(i % 4 === 0 ? 'crow' : 'flowers'), s.across(id, 'z', i * 118, i % 2 ? 56 : -65));
      }
      s.set(remnant('picker'), s.across('c', 'z', 72, -79), -0.22);
      s.set(remnant('picker'), s.across('b', 'z', -215, 81), 1.83);
      s.rows('d', 'y', ['stump', 1], 3, 71, 73);
      s.earth('d', G_TILLED, 152); s.set(f('cidermill'), s.at('z', 24, -124));
      s.action('basket', 'd', '林檎の籠を穴から引き上げる', relic('sack'));
      s.well(s.at('y'));
    },
  },
  shutvillage: {
    rooms: { in: [2080, 3510, 215], a: [2080, 2880, 216, 710, 316], b: [1510, 2180, 162, 310, 1290], c: [2630, 2270, 172, 344, 1110], d: [2120, 1710, 211, 832, 329], e: [3010, 1360, 150], y: [940, 2190, 142], z: [2010, 980, 232] },
    links: [['in', 'a', 54], ['a', 'b', 48, 0], ['a', 'c', 48, 0], ['b', 'd', 42], ['c', 'd', 42], ['d', 'e', 28], ['b', 'y', 31], ['d', 'z', 48]],
    bands: [['b', 0], ['e', 2]], notes: ['a', s => s.at('y', 24, 11)], coffers: [['c', 1], ['e', 2], ['z', 2], ['y', 2, 'shutters']],
    spare: ['b', 'c', 'd', 'z', 'y'], holder: 'd', wake: 'answer',
    set(s) {
      s.set(f('joiner'), s.at('y', -78, 9), -0.12);
      s.set(cart, s.at('y', 77, -54), 1.15);
      s.scatter(relic('wheel'), s.at('y', 63, -18), -0.5);
      for (const k of ['b', 'c']) for (const i of [-1, 1]) for (let j = -2; j <= 2; j++) {
        if (k === 'c' && j === 0 && i === -1) continue;
        const at = s.at(k, i * 119, j * 202 + (k === 'b' ? 24 : 0));
        s.set(j === 0 ? remnant('nailed') : f(i * j < 0 ? 'shuthouse2' : 'shuthouse'), at, i * 1.42);
      }
      s.set(remnant('nailed'), s.at('c', -90, -68), -0.4);
      s.scatter(relic('crow'), s.at('c', -74, -47));
      s.rows('d', 'z', f('hurdle'), 3, 85, 162);
      s.set(f('shuthouse'), s.at('d', 0, -100));
      s.action('knock', 'd', '戸を叩く', remnant('boltDoor'));
      s.action('shutters', 'd', 'もう一度、叩く', remnant('peephole'), { when: 'knock' });
      s.action('answer', 'd', '三度目の呼び声に答える', remnant('slip'), { when: 'shutters', after: remnant('openDoor') });
      s.set(hook, s.at('z', 58, -62));
      s.wake('b', 'answer', 1); s.wake('c', 'answer', 4);
    },
  },
  taxcamp: {
    rooms: { in: [430, 1590, 215], a: [1100, 1590, 208], b: [1170, 2260, 175], c: [2100, 1590, 221, 1260, 432], d: [2050, 2850, 189], y: [1560, 3310, 123], z: [3210, 1580, 285, 552, 744] },
    links: [['in', 'a', 85, 0], ['a', 'c', 86, 0], ['a', 'b', 38], ['b', 'd', 32], ['d', 'y', 26], ['c', 'z', 58, 0], ['d', 'z', 33]],
    bands: [['b', 2], ['c', 1, 1], ['d', 4], ['z', 0]], notes: ['a', 'c'], coffers: [['d', 1], ['z', 3], ['y', 2]],
    spare: ['a', 'c', 'z'], holder: 'c',
    set(s) {
      s.set(remnant('balance'), s.at('c', -65, -74));
      s.scatter(relic('sack'), s.at('c', -101, -70));
      s.scatter(relic('sack'), s.at('c', -80, -41));
      s.rows('c', 'a', f('gabions'), 7, 134, 148);
      s.rows('z', 'c', f('tent'), 3, 173, 209);
      for (const u of [-140, -84, 98, 165]) s.scatter(relic('sack'), s.across('z', 'c', u, 110));
      s.set(['noticeboard', 0], s.at('a', -35, -81));
      s.set(f('sheaves'), s.at('a', 112, 61));
      const p = s.action('decree', s.at('a', 25, 74), '徴収状を荷車に括る', cart, { after: ['handcart', 1] });
      s.mark('levy', p);
      s.set(f('pavises'), s.at('z', -84, -52));
    },
  },
  bonepit: {
    rooms: { in: [2060, 640, 160], a: [2080, 1180, 211, 810, 309], b: [1180, 1880, 168], c: [2090, 2030, 287], d: [3000, 1800, 199], y: [3300, 2450, 132], e: [1130, 2710, 167], z: [2110, 3080, 272] },
    links: [['in', 'a', 48], ['a', 'b', 38], ['a', 'c', 28], ['a', 'd', 38], ['c', 'b', 75], ['d', 'c', 42], ['d', 'y', 34], ['b', 'e', 36], ['e', 'z', 48], ['c', 'z', 66], ['y', 'z', 35]],
    bands: [['b', 0], ['d', 1], ['e', 3], ['c', 2]], notes: ['a', 'y'], coffers: [['e', 1], ['y', 2], ['c', 3, 'quiet']],
    spare: ['a', 'c', 'y', 'z'], dark: 0.77,
    set(s) {
      // 赤毛の子を別に寄せた棚。立石を並べる墓穴の外に設ける。
      s.set(f('skullcrates'), s.at('y', -54, -59), 0.21);
      s.scatter(relic('bouquet'), s.at('y', -28, -28));
      s.well(s.at('y', 29, 9), 118);
      s.rows('a', 'c', f('wargrave'), 2, 132, 224);
      s.rows('c', 'z', f('skullcrates'), 4, 104, 164);
      s.earth('c', G_GRAVE, 249); s.earth('z', G_BATTLE, 171);
      for (let i = 0; i < 28; i++) s.scatter(['bonebits', i % 3], s.b.off('c', i * 2.39, 97 + i % 5 * 22));
      s.well(s.at('c'), 335);
      s.set(remnant('sorting'), s.at('c', 13, -118), -0.13);
      s.light(s.at('c', 44, -75), 157);
      s.b.brazier(s.at('c').x - 67, s.at('c').y - 105, 173);
      s.action('ossuary', 'c', '骨を火床へ寄せる', remnant('firepit'), { again: true, unless: 'quiet', after: remnant('hotPit') });
      s.set(f('shields'), s.at('z', -80, 70)); s.set(f('orthostat'), s.at('z', 115, -25));
    },
  },
  sheepfold: {
    rooms: { in: [520, 3080, 201], a: [1090, 2940, 168], b: [1410, 2290, 161], c: [2220, 2970, 161], d: [2160, 1970, 181], e: [2990, 2540, 152], y: [1040, 1690, 119], z: [2450, 1020, 244, 670, 401] },
    links: [['in', 'a', 47], ['a', 'b', 64], ['b', 'y', 27], ['b', 'd', 46], ['b', 'c', 43], ['a', 'c', 57], ['c', 'e', 45], ['e', 'd', 50], ['d', 'z', 39, 0]],
    bands: [['b', 0], ['e', 3]], notes: ['a', 'z'], coffers: [['b', 1], ['y', 2], ['z', 3]], seal: 'd', spare: ['a', 'b', 'd', 'e', 'z'],
    set(s) {
      s.set(remnant('collars'), s.at('c', -45, -73), -0.38);
      s.set(f('hurdle'), s.at('c', -114, -40), -0.58);
      s.rows('z', 'd', f('hurdle'), 4, 93, 192);
      s.rows('d', 'z', f('manger'), 2, 139, 112);
      s.set(f('shepwagon'), s.at('a', 100, 8));
      for (const [id, label, first, rung] of [
        ['a', '鴉', 'crowBell', 'crowRung'], ['e', '犬', 'houndBell', 'houndRung'],
        ['b', '羊', 'eweBell', 'eweRung'], ['d', '狼', 'wolfBell', 'wolfRung'],
      ] as const) {
        const p = s.action(id + '-bell', id, '「' + label + '」の鈴を鳴らす', remnant(first), { after: remnant(rung) });
        s.light({ x: p.x + 11, y: p.y + 12 }, 104, [1, 0.68, 0.36], 46);
      }
      s.earth('z', G_FIELD, 235);
    },
  },
  drywell: {
    rooms: { in: [660, 2960, 212], a: [1080, 2480, 183], b: [1320, 1600, 202], c: [2000, 2060, 248], d: [2660, 1410, 173], e: [2840, 2330, 196], y: [3310, 3020, 146], z: [1920, 840, 235] },
    links: [['in', 'a', 52], ['a', 'b', 40], ['a', 'c', 54], ['b', 'c', 73], ['c', 'd', 64], ['c', 'e', 50], ['d', 'e', 45], ['e', 'y', 47], ['b', 'z', 62], ['d', 'z', 46]],
    bands: [['a', 0], ['z', 1], ['e', 3]], notes: ['a', 'z'], coffers: [['d', 1], ['y', 2], ['z', 2], ['c', 3, 'bucket']],
    spare: ['b', 'c', 'e'], holder: 'c', wake: 'wellup',
    set(s) {
      for (const id of ['b', 'e', 'd']) s.action('signal-' + id, id, '井戸端の篝火を焚く', remnant('coldBasket'), { after: ['brazier', 0] });
      s.set(f('wellsweep'), s.at('c', 81, -42)); s.set(['well', 0], s.at('c', 22, -26));
      s.set(remnant('yoke'), s.at('c', -65, -32), 0.23);
      s.set(f('tun'), s.at('c', -112, -41));
      s.set(f('tun'), s.at('c', 141, -22));
      s.set(f('tun'), s.at('c', 159, 14));
      s.wake('b', 'signal-b', 2); s.wake('e', 'signal-e', 4); s.wake('d', 'signal-d', 1);
      s.b.pots('e', 9);
    },
  },
  beehives: {
    rooms: { in: [3220, 2140, 209], a: [2620, 2140, 166], b: [1970, 1810, 180], c: [1580, 2430, 195, 556, 339], d: [1020, 1870, 159], y: [2370, 2910, 151], z: [1250, 1200, 208] },
    links: [['in', 'a', 60], ['a', 'b', 48], ['a', 'y', 56], ['b', 'z', 30], ['b', 'c', 42], ['y', 'c', 34], ['c', 'd', 45], ['d', 'z', 59]],
    bands: [['b', 1], ['y', 2], ['d', 0]], notes: ['a', 'c'], coffers: [['z', 2], ['y', 1], ['d', 2]], spare: ['a', 'c', 'b', 'd', 'z'], wake: 'sting', holder: 'b',
    set(s) {
      for (const [i, id] of ['b', 'c', 'd'].entries()) {
        const model = (['wax', 'thorns', 'straw'] as const)[i];
        s.action('hive-' + i, id, ['蜜蝋の巣箱を残す', '針の巣箱を残す', '藁の巣箱を残す'][i], f(model), { unless: 'drawn', after: true, other: f('burntHives') });
        s.set(f('hayrack'), s.at(id, 85, 63));
        s.scatter(relic('ashbed'), s.at(id, -81, 29));
      }
      s.set(remnant('comb'), s.at('c', 39, -89));
      s.set(remnant('comb'), s.at('b', 112, -39), 0.92);
      s.set(f('manger'), s.at('z', -61, 29));
      s.earth('c', G_RUIN);
    },
  },
  wagonyard: {
    rooms: { in: [3500, 2760, 210], a: [2980, 2680, 168], b: [2980, 1970, 151], c: [2200, 1970, 160, 870, 265], d: [2200, 2690, 154, 1304, 196], y: [2370, 1400, 132], z: [1170, 1970, 236, 530, 372] },
    links: [['in', 'a', 58], ['a', 'b', 52, 0], ['b', 'c', 60, 0], ['c', 'z', 65, 0], ['c', 'y', 36], ['c', 'd', 59, 0], ['a', 'd', 42], ['d', 'z', 48]],
    bands: [['b', 0], ['c', 1], ['d', 2, 1], ['y', 3]], notes: ['a', s => s.at('y', 49, 23)], coffers: [['d', 2]], spare: ['b', 'c', 'd', 'y', 'z'],
    set(s) {
      s.b.chest(s.at('b', -38, 102), 1);
      s.b.chest(s.at('z', 49, -141), 3);
      s.rows('d', 'a', cart, 6, 174, 69);
      // 倉庫と待ち列を行き来する荷担ぎの十字路。両脇の廃車の間に車大工の台がある。
      const side = Math.sign(s.at('d').y - s.at('c').y), uphill = Math.sign(s.at('b').x - s.at('c').x);
      const knot = s.mark('knot', s.at('c', 28 * uphill, 67 * side));
      s.b.clear.push({ ...knot, r: 32 });
      s.set(remnant('repairs'), s.at('c', 182 * uphill, 101 * side));
      s.scatter(relic('spear'), s.at('c', -36, -81));
      s.rows('c', 'b', ['wreckcart', 0], 4, 182, 101);
      s.action('chock', 'b', '車止めを蹴り外す', cart, { dir: s.b.dir('b', 'z') });
      s.set(['wreckcart', 0], s.at('y', -45, -38), -0.75);
      s.set(f('horsebones'), s.at('z', -52, 84));
      s.set(f('spikes'), s.at('z', -88, -81));
    },
  },
};
