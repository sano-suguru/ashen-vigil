import { type Plan, remnant, city as c, relic, type ObjectAt } from './plan';
import { G_GRAVE, G_HOLY, G_RUIN, G_SWAMP } from '../site';

const post: ObjectAt = ['colonnade', 1];

export const STREETS: Record<string, Plan> = {
  tannery: {
    rooms: { in: [3500, 2930, 209], a: [2870, 2930, 207], b: [1880, 2930, 162, 1346, 323], c: [1920, 2080, 186, 1610, 340], d: [900, 2510, 157, 291, 1212], e: [2760, 1230, 185, 416, 424], y: [1410, 1160, 142], z: [3060, 2040, 244] },
    links: [['in', 'a', 63, 0], ['a', 'b', 61, 0], ['b', 'd', 49, 0], ['d', 'c', 62, 0.03], ['b', 'c', 31], ['d', 'y', 32], ['y', 'e', 38], ['e', 'z', 41], ['c', 'z', 75, 0]],
    bands: [['b', 0], ['d', 1], ['y', 3], ['e', 2]], notes: ['a', 'z'], coffers: [['d', 2], ['y', 3], ['z', 2]], spare: ['a', 'b', 'c', 'e', 'z'],
    set(s) {
      s.rows('b', 'a', c('vats'), 8, 161, 123);
      for (const i of [-1, 1]) {
        s.set(remnant('hides'), s.across('c', 'z', -87, i * 92), s.b.dir('c', 'z') + (i > 0 ? Math.PI : 0));
        s.set(remnant('hides'), s.across('c', 'z', 89, i * 102), s.b.dir('c', 'z') + (i > 0 ? Math.PI : 0));
      }
      // 獣の鼻が隠れるのは張った皮の裏。両手で削る台は作業場の出入口に分けて置く。
      for (const side of [-1, 1]) for (const i of [-3, -2, 2, 3]) {
        const rack = (i === 2 || i === -3) === (side === 1);
        const p = s.across('c', 'z', 209 * i, (rack ? 106 : 128) * side);
        s.set(remnant(rack ? 'hides' : 'fleshingBeam'), p, s.b.dir('c', 'z') + (side > 0 ? Math.PI : 0));
      }
      for (const i of [-1, 1]) {
        s.set(remnant('fleshingBeam'), s.across('c', 'z', i * 217, 129), s.b.dir('c', 'z') + i * 0.2);
        s.set(c('vats'), s.across('c', 'z', i * 236, -125));
      }
      s.set(c('skiff'), s.at('z', -111, -76)); s.set(c('baggage'), s.at('a', 124, -43));
      s.rows('e', 'z', c('wrapped'), 2, 141, 114);
      s.earth('b', G_SWAMP, 508); s.earth('c', G_RUIN);
      for (const i of [-2, -1, 0, 1, 2]) {
        const p = s.across('b', 'a', i * 217, i % 2 * 45);
        s.scatter(relic('blackwater'), p); s.mark('spill' + i, p);
      }
      s.action('rinse', 'e', '染みを洗い流す', c('basin'), { again: true });
      s.wake('c', 'scent', 4);
    },
  },
  namestore: {
    rooms: {
      in: [2030, 565, 154], a: [2030, 1210, 162, 663, 368], b: [1020, 2250, 168, 399, 1005],
      c: [2030, 2230, 435], d: [2950, 1210, 145, 503, 612], y: [2950, 2440, 193, 423, 531],
      z: [1910, 3210, 232, 902, 479],
    },
    links: [
      ['in', 'a', 48], ['a', 'c', 66, 0], ['a', 'd', 43, 0], ['d', 'y', 35, 0],
      ['y', 'c', 32, 0.025], ['b', 'c', 52], ['b', 'z', 40], ['c', 'z', 61, 0],
    ],
    bands: [['b', 2], ['c', 3], ['d', 1]], notes: ['a', 'y'], coffers: [['b', 2], ['y', 3], ['d', 1]],
    dark: 0.89, spare: ['a', 'b', 'c', 'd', 'y', 'z'],
    set(s) {
      const side = Math.sign(s.at('d').x - s.at('a').x), deep = Math.sign(s.at('z').y - s.at('a').y);
      // 受付の横から書記の詰所へ。番兵が読み上げを待つ壁に人名札が並ぶ。
      s.action('ink', 'a', '村名を消す（写しを諦める）', remnant('scroll'), { unless: 'copied', after: remnant('defaced'), other: true });
      s.set(c('lotbox'), s.at('a', -128 * side, 18 * deep));
      for (const x of [-244, 186]) s.set(c('seekers'), s.at('a', x * side, -108 * deep));
      s.light(s.at('a', -35 * side, -20 * deep), 207);
      for (const x of [-1, 1]) {
        for (let j = -2; j <= 2; j++) {
          if (x > 0 || j !== 0) s.set(c(x > 0 ? 'ledgers' : 'seekers'), s.at('d', 198 * x * side, 106 * j), x * side * Math.PI / 2);
          s.set(c('ledgers'), s.at('b', 138 * x * side, 158 * j), x * side * Math.PI / 2);
        }
        s.set(c('slates'), s.at('y', 94 * x, -171 * deep), deep < 0 ? 0 : Math.PI);
      }
      s.light(s.at('d', side * 143, -61 * deep), 282, [0.86, 0.7, 0.42], 57);
      s.light(s.at('b', -49 * side, 276 * deep), 199, [0.95, 0.67, 0.39], 60);
      s.set(remnant('scroll'), s.at('y', 89 * side, 70 * deep), side * 0.65);
      s.light(s.at('y', 72 * side, 67 * deep), 194);
      // 閲覧室。四方から入る者を見渡せるよう机を中央に置き、放射状の棚の外にも回廊を残す。
      s.earth('c', G_HOLY, 272); s.well(s.at('c'), 360);
      for (const x of [-1, 1]) for (const y of [-1, 1]) {
        const a = Math.atan2(y, x) - Math.PI / 2;
        s.set(post, s.at('c', x * 216, y * 216), a);
        for (const r of [96, 159]) s.set(c('ledgers'), s.at('c', x * r, y * r), a);
        s.light(s.at('c', x * 126, y * 126), 144, [0.92, 0.68, 0.39], 43);
      }
      s.set(c('slates'), s.at('c', -53 * side, 4), side * Math.PI / 2);
      s.action('copied', 'z', '最初の頁を写す', remnant('codex'), { unless: 'ink', after: remnant('sealed') });
      s.earth('z', G_HOLY, 206); s.well(s.at('z'), 392);
      for (const x of [-1, 1]) {
        s.set(c('confess'), s.at('z', x * 170, -129 * deep));
        s.set(c('banner'), s.at('z', x * 115, 161 * deep));
        s.set(c('slates'), s.at('z', x * 274, 34 * deep), Math.PI / 2);
      }
    },
  },
  hospice: {
    rooms: { in: [960, 3250, 213], a: [1360, 2770, 178], b: [2360, 2730, 168, 1150, 322], c: [2380, 1910, 271, 569, 503], d: [1340, 1920, 168, 350, 828], y: [3210, 1910, 143, 292, 616], z: [2370, 1010, 231, 1200, 358] },
    links: [['in', 'a', 58], ['a', 'b', 53, 0], ['a', 'd', 51, 0], ['b', 'y', 41], ['b', 'c', 76, 0], ['d', 'c', 56, 0], ['y', 'c', 34, 0], ['d', 'z', 42], ['c', 'z', 39, 0]],
    bands: [['d', 3], ['y', 2]], notes: ['b', 'z'], coffers: [['y', 2], ['z', 3]], spare: ['a', 'b', 'c', 'd', 'z'], wake: 'fever', holder: 'b',
    set(s) {
      // 薬棚と六番の枕も二列の中に入れる。ほかの寝台の前へ重ねると二つの枕が重なり、手が届かない。
      for (const y of [-1, 1]) for (const i of [-5, -3, -1, 1, 3, 5]) {
        if (y < 0 && Math.abs(i) === 3) continue;
        s.set(c('cots'), s.at('b', i * 77, y * 116), y > 0 ? Math.PI : 0);
      }
      s.rows('z', 'a', c('wrapped'), 3, 95, 149);
      s.rows('d', 'a', c('dole'), 3, 187, 123);
      s.set(c('litter'), s.at('a', 109, 51)); s.set(c('confess'), s.at('a', -47, -116));
      s.action('give', s.at('b', 231, -96), '六番の枕に薬を置く　薬瓶1本', c('cots'), { unless: 'take', after: c('tonic'), other: true });
      s.action('take', s.at('b', -231, -96), '薬棚を開ける　薬を補う', remnant('physic'), { unless: 'give', after: remnant('drained'), other: true });
      s.set(remnant('physic'), s.at('c', -94, -11), -0.85);
      s.set(c('cots'), s.at('c', -72, -86), 0.48);
      s.rows('c', 'z', post, 4, 118, 213); s.set(c('basin'), s.at('c', 0, 117));
    },
  },
  underbells: {
    rooms: { in: [3060, 840, 168], a: [2490, 1160, 166], b: [1700, 1120, 179], c: [2160, 2050, 334, 668, 665], d: [1260, 2140, 168], y: [3060, 2120, 151], z: [1990, 3110, 235] },
    links: [['in', 'a', 51], ['a', 'b', 47], ['b', 'd', 50], ['a', 'c', 55], ['a', 'y', 26], ['d', 'c', 48], ['c', 'y', 49], ['d', 'z', 40], ['c', 'z', 55]],
    bands: [['d', 2], ['z', 4]], notes: ['a', 'd'], coffers: [['b', 2], ['y', 2], ['z', 3]],
    spare: ['a', 'c', 'd', 'y'], dark: 0.73, holder: 'c', wake: 'toll',
    set(s) {
      s.set(c('bell'), s.at('a', -84, 40)); s.set(c('ropes'), s.at('a', -109, -83));
      for (const u of [-159, 159]) for (const v of [-135, 135]) s.set(c('bell'), s.at('c', u, v));
      s.set(remnant('crown'), s.at('c', 9, -99));
      s.light(s.at('c', 9, -99), 168, [0.96, 0.68, 0.3], 49);
      s.mark('silk', s.at('c', -97, 54));
      s.action('mute', s.at('c', -97, 54), '残る一本を断つ', c('ropes'), { unless: 'toll', after: c('cutRope'), other: true });
      s.light(s.at('c'), 370, [0.74, 0.76, 0.68], 105);
      s.set(c('ropes'), s.at('y')); s.set(c('votives'), s.at('d', 35, -58));
      s.wake('b', 'toll', 0); s.wake('y', 'toll', 1);
    },
  },
  mint: {
    rooms: { in: [810, 1810, 170], a: [1400, 1810, 194, 316, 717], b: [2040, 1120, 164, 1110, 306], c: [2180, 1810, 214, 1310, 315], d: [2900, 1190, 157, 302, 567], e: [1790, 2580, 161], y: [2470, 2650, 169], z: [3200, 2030, 250, 438, 914] },
    links: [['in', 'a', 42, 0], ['a', 'c', 55, 0], ['a', 'b', 41], ['b', 'd', 45, 0], ['d', 'z', 49], ['c', 'z', 40], ['a', 'e', 32], ['e', 'y', 36], ['y', 'c', 40]],
    bands: [['b', 3], ['d', 4], ['c', 2]], notes: ['a', 'e'], coffers: [['d', 2], ['z', 2], ['y', 1]], spare: ['a', 'c', 'b', 'z', 'y'], dark: 0.81,
    set(s) {
      s.set(remnant('die'), s.across('c', 'a', 0, 99), s.b.dir('c', 'a') + Math.PI);
      s.set(remnant('die'), s.across('c', 'a', 0, -99), s.b.dir('c', 'a'));
      for (const side of [-1, 1]) s.light(s.across('c', 'a', 0, side * 76), 156, [0.93, 0.72, 0.4], 64);
      s.rows('c', 'a', c('press'), 4, 271, 120);
      s.rows('b', 'a', c('queue'), 3, 124, 123);
      s.rows('z', 'd', c('shields'), 4, 145, 124);
      for (let i = 0; i < 4; i++) {
        const p = s.across('c', 'a', (i - 1.5) * 271);
        s.mark('die' + i, p); s.light(p, 139, [0.87, 0.61, 0.24], 69);
        s.scatter(relic('helm'), p);
      }
      s.well(s.at('y'));
      // 試し打ちと勘定台には天窓。灯りの列が奥の型打ちへ続く。
      const blank = s.action('blank', 'a', '試し打ちを拾う', remnant('blanks'), { after: remnant('cavity') });
      const pay = s.action('pay', 'z', '硬貨を裏返す', remnant('counter'), { when: 'blank', before: true, after: true });
      s.light({ x: blank.x + 12, y: blank.y + 32 }, 175, [1, 0.85, 0.64], 62);
      s.well({ x: pay.x - 15, y: pay.y + 30 }, 162);
      s.set(c('dole'), s.at('z', 0, -112));
    },
  },
  schoolhouse: {
    rooms: { in: [650, 2810, 210], a: [1330, 2570, 176, 318, 644], b: [1940, 2020, 159], c: [1350, 1410, 202, 712, 427], d: [2390, 1410, 181, 774, 389], z: [2680, 2580, 233, 1070, 502] },
    links: [['in', 'a', 42], ['a', 'c', 50, 0], ['c', 'd', 37, 0], ['c', 'b', 28], ['d', 'z', 40], ['a', 'b', 39], ['b', 'z', 51]],
    bands: [], notes: ['a', 'z'], coffers: [['b', 2], [s => s.at('c', 72, 10), 1], ['z', 2]], spare: ['a', 'c', 'd', 'z'], wake: 'evening', holder: 'z',
    set(s) {
      s.set(remnant('slate'), s.at('c', -89, -72), -0.28);
      s.set(remnant('slate'), s.at('z', -24, -99));
      for (const id of ['c', 'd']) s.rows(id, id === 'c' ? 'd' : 'c', c('slates'), 3, 162, 117);
      for (const side of [-1, 1]) for (const k of [-2, -1, 0, 1, 2]) {
        s.set(c('slates'), s.at('z', k * 186, side * 156));
        s.scatter(relic('candles'), s.at('z', k * 186, side * 119));
      }
      s.set(c('psalm'), s.at('a', -49, -116)); s.earth('c', G_HOLY);
      s.wake('c', 'extra', 1); s.wake('d', 'extra', 4);
    },
  },
  laundry: {
    rooms: { in: [730, 960, 205], a: [1280, 1490, 210], b: [1250, 2260, 181], c: [2100, 2270, 242, 950, 530], d: [2870, 2340, 178], e: [1460, 3080, 144], y: [3150, 1600, 150], z: [2520, 1210, 237] },
    links: [['in', 'a', 69], ['a', 'b', 67], ['a', 'c', 41], ['b', 'e', 35], ['b', 'c', 66], ['c', 'd', 68], ['e', 'd', 47], ['d', 'y', 46], ['y', 'z', 59], ['z', 'c', 38]],
    bands: [['b', 3], ['e', 4], ['y', 2]], notes: ['a', 'z'], coffers: [['y', 1], ['e', 2], ['d', 3, 'clean']], holder: 'd', wake: 'dirty',
    spare: ['a', 'b', 'c', 'd', 'z'],
    set(s) {
      for (const k of [-1, 0, 1]) {
        const p = s.at('c', 95 + 92 * k, k === -1 ? 101 : -84);
        s.set(remnant('boiler'), p);
        s.light(p, 85, [1, 0.45, 0.18], 8);
      }
      s.rows('b', 'a', c('vats'), 3, 111, 142); s.set(c('skiff'), s.at('a', -74, 53));
      for (let i = 0; i < 5; i++) {
        const p = s.at('c', (i - 2) * 167, i % 2 === 0 ? -94 : 94);
        s.action('linen' + i, p, '白布をめくる', c('sheets'), { unless: 'clean', after: c('gathered'), other: true });
        s.scatter(relic('blackwater'), s.at('c', (i - 2) * 167, 18));
      }
      s.rows('d', 'y', c('wrapped'), 2, 106, 112);
      s.set(c('loom'), s.at('z', 128, -56));
      s.earth('c', G_SWAMP, 331); s.wake('c', 'dirty', 0);
    },
  },
  coffinshop: {
    rooms: { in: [2050, 3350, 211], a: [2060, 2820, 172], b: [1260, 2130, 170, 352, 900], c: [2030, 2070, 245, 649, 509], d: [2800, 2140, 162, 317, 990], y: [940, 1380, 143], z: [2470, 1150, 210, 871, 338] },
    links: [['in', 'a', 61], ['a', 'b', 48], ['a', 'c', 36, 0], ['a', 'd', 47], ['b', 'y', 39], ['b', 'c', 44], ['c', 'z', 49], ['z', 'd', 30], ['y', 'z', 29]],
    bands: [['y', 4], ['d', 1]], notes: ['a', 'c'], coffers: [['d', 2], ['y', 2], ['z', 2]], holder: 'b', wake: 'measure', spare: ['a', 'b', 'c', 'd', 'z'],
    set(s) {
      s.rows('b', 'y', c('coffins'), 3, 136, 94); s.rows('d', 'z', c('baggage'), 4, 120, 110);
      s.set(c('seekers'), s.at('a', 75, -26));
      s.rows('c', 'a', c('coffins'), 4, 104, 205); s.earth('c', G_GRAVE);
      s.set(remnant('cradle'), s.at('c', 87, -53), -0.12);
      s.scatter(relic('flowers'), s.at('c', 66, -36));
      s.action('measure', 'c', '自分の寸法に縄を切る', c('queue'), { after: true });
      s.set(c('litter'), s.at('z', -168, 60)); s.set(c('banner'), s.at('z', 204, -54));
      s.set(c('coffins'), s.at('z', 247, -7));
      s.mark('hole', s.at('z', 134, 0));
    },
  },
};
