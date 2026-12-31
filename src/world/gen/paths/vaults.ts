// 街道から下りる小さな地下。入口から数歩で、ここで警戒するものを見せる。
import { G_GRAVE, G_RUIN, G_SWAMP, G_ROCK, G_BATTLE } from '../site';
import { type Plan, type Scene, field as f, marsh as m, high as h, city as c, relic, remnant } from './plan';
import { MARSHHOLD as M } from '../../land/marshhold';

function den(s: Scene, id: string, x: number, y: number) {
  s.set(m('stiltroot'), s.at(id, x, y), Math.atan2(y, x));
  s.scatter(f('horsebones'), s.at(id, x * 0.64, y * 0.64), Math.atan2(x, y));
  for (let i = 0; i < 7; i++) s.scatter(['bonebits', i % 3], s.at(id, x * 0.42 + 28 * Math.cos(i * 1.3), y * 0.42 + 17 * Math.sin(i)));
}

export const VAULTS: Record<string, Plan> = {
  barrows: {
    rooms: { in: [800, 2940, 155], a: [1350, 2680, 161], b: [1230, 1840, 146], c: [2190, 2280, 299], d: [2900, 2650, 154], e: [2200, 1370, 249], y: [2880, 1240, 106] },
    links: [['in', 'a', 41], ['a', 'c', 39], ['a', 'b', 26], ['b', 'c', 31], ['c', 'e', 31], ['c', 'd', 54], ['d', 'y', 23], ['y', 'e', 37]],
    bands: [['b', 0], ['d', 1], ['e', 2]], holder: 'c', wake: 'eighth', notes: ['a'], coffers: [['b', 1], ['y', 2], ['c', 3, 'seventh']],
    dark: 0.87,
    set(s) {
      s.earth('c', G_GRAVE, 224);
      for (let i = 0; i < 7; i++) {
        const a = s.b.dir('c', 'a') + (i - 3) * 2 * Math.PI / 7, p = s.b.off('c', a, 158);
        s.scatter(relic('candles'), s.b.off('c', a, 119));
        if (i === 3) {
          s.mark('bed', p); s.scatter(relic('bouquet'), p); s.well(p, 146);
        } else s.set(f('slabtomb'), p, a);
      }
      s.light(s.at('c', 19, -23), 274, [0.84, 0.76, 0.62], 52);
      s.rows('e', 'c', f('orthostat'), 3, 92, 120);
      s.set(['gibbet', 0], s.at('d', -59, -54));
      s.wake('e', 'seventh', 3);
      s.b.pots('b', 4);
    },
  },
  cellars: {
    rooms: { in: [640, 1780, 151], a: [1140, 1870, 147, 328, 673], b: [1870, 1290, 118, 1230, 187], c: [2120, 2010, 179, 1520, 337], d: [2200, 2780, 151, 638, 270], e: [3200, 2000, 236, 440, 703] },
    links: [['in', 'a', 46], ['a', 'c', 44], ['a', 'b', 24], ['b', 'e', 35], ['c', 'e', 53], ['a', 'd', 36], ['d', 'c', 24]],
    bands: [['a', 0], ['b', 3], ['c', 2], ['e', 1]], holder: 'c', notes: ['a'], coffers: [['b', 2], ['e', 3], ['d', 1]],
    set(s) {
      s.rows('b', 'a', f('tun'), 6, 126, 74);
      s.set(f('cidermill'), s.at('d', 170, -52)); s.b.pots('d', 11);
      for (let i = 0; i < 6; i++) {
        const x = (i - 2.5) * 176, y = i % 2 ? 1 : -1;
        // 樽の口と受け皿を同じ向きに。手前の列は斜めに出し、向こう側の栓を路地から狙えるようにする。
        const angle = y > 0 ? -0.72 : Math.PI / 2, dir = angle - Math.PI / 2;
        s.set(f('tun'), s.at('c', x + (y > 0 ? -25 : -4), y * 123), angle);
        s.set(f('tun'), s.at('c', x + (y > 0 ? -87 : -57), y * 123), Math.PI / 2);
        s.action('bung' + i, s.at('c', x + (y > 0 ? 12 : 0), y * 78), '樽の栓を抜く', remnant('oiltap'), {
          after: remnant('emptyvat'), dir,
        });
        s.mark('vat' + i, s.at('c', x, 0));
        s.scatter(relic('blackwater'), s.at('c', x, y * 46));
        s.light(s.at('c', x, -61 * y), 137, [0.97, 0.51, 0.25], 56);
        s.light(s.at('c', x, 51 * y), 103, [0.78, 0.67, 0.43], 66);
      }
      s.action('lantern', s.at('c', 0, -81), '火皿を傾ける', ['brazier', 0], { again: true });
      s.light(s.at('c', 0, -81), 177);
      s.rows('e', 'c', f('manger'), 2, 146, 112); s.b.pots('e', 16);
      s.set(f('wellsweep'), s.at('a', 74, -92));
    },
  },
  wolfden: {
    rooms: { in: [3280, 3370, 159], a: [2810, 2940, 132], b: [2680, 2150, 148], c: [1910, 2570, 256], d: [1440, 1610, 104], e: [2050, 1240, 182], y: [910, 2430, 237], x: [2780, 1340, 134] },
    links: [['in', 'a', 34], ['a', 'b', 26], ['b', 'x', 42], ['x', 'e', 28], ['b', 'c', 31], ['a', 'c', 52], ['c', 'd', 31], ['d', 'e', 33], ['c', 'y', 26]],
    bands: [['b', 2], ['y', 3], ['x', 1], ['c', 0]], notes: ['c'], wake: 'howl', holder: 'd',
    coffers: [['e', 1], ['y', 2], ['x', 3]], dark: 0.89,
    set(s) {
      den(s, 'a', 42, -71); den(s, 'c', 135, -63); den(s, 'c', -162, -85); den(s, 'e', 79, -38);
      s.set(remnant('collars'), s.at('c', -24, -113));
      s.well(s.at('c', -80, -13), 274); s.well(s.at('b'), 159);
      s.set(['marshhold', M.nest], s.at('y', 85, -67));
      s.scatter(m('snare'), s.at('x', 20, 76));
      s.action('scraps', s.at('a', 63, 57), '血の残った肉を奥へ投げる', remnant('bait'), { after: remnant('hide') });
      s.light(s.at('a', 62, 43), 152, [0.85, 0.62, 0.5], 78);
      s.earth('b', G_SWAMP); s.earth('y', G_BATTLE);
    },
  },
  saltcellar: {
    rooms: { in: [2260, 3370, 152], a: [2280, 2770, 196], b: [1600, 2620, 176, 270, 653], c: [2250, 1940, 230, 457, 1326], d: [3070, 2270, 172], e: [2230, 1010, 216, 822, 340], y: [1100, 1600, 151] },
    links: [['in', 'a', 42], ['a', 'b', 30], ['a', 'c', 57, 0], ['b', 'y', 29], ['y', 'e', 28], ['c', 'e', 57, 0], ['c', 'b', 32], ['c', 'd', 48], ['d', 'a', 28]],
    bands: [['b', 0], ['e', 1], ['c', 3], ['y', 2]], holder: 'd', notes: ['a'], coffers: [['y', 1], ['d', 2], ['e', 3]],
    set(s) {
      s.set(m('sunkboat'), s.at('a', 131, -62));
      s.action('sack', 'a', '破れた塩袋を背負う', remnant('saltbag'), { unless: 'spent', after: remnant('spill') });
      s.light(s.at('a', 0, -12), 183, [0.55, 0.72, 0.77], 82);
      s.rows('b', 'y', m('saltcasks'), 5, 99, 111);
      s.ford(s.at('c'), 113, 595, 11, 1);
      for (let i = -3; i <= 3; i++) {
        const p = s.at('c', 0, i * 164);
        s.scatter(m('duckboard'), s.at('c', i % 2 ? -139 : 144, i * 164), 1.57);
        if (i % 2 === 0) s.light(p, 221, [0.41, 0.73, 0.68], 96);
        s.set(m('stiltroot'), s.at('c', i % 2 ? 156 : -168, i * 164));
      }
      s.set(m('sluice'), s.at('d', -55, -69));
      s.set(remnant('salt'), s.at('e', -173, 48)); s.set(remnant('salt'), s.at('e', -80, 48));
      s.action('weigh', 'e', '天秤の空いた皿に塩をあける', remnant('balance'), { unless: 'spent', after: remnant('weighed'), other: true });
      s.well(s.at('e'), 318);
    },
  },
  oldmine: {
    rooms: { in: [520, 2430, 169], a: [1080, 2150, 154], b: [1550, 1330, 144], c: [2180, 2150, 155, 1800, 282], d: [2520, 2910, 156, 517, 274], e: [3380, 2140, 239], y: [2760, 1180, 169] },
    links: [['in', 'a', 39], ['a', 'b', 38], ['a', 'c', 42, 0], ['b', 'y', 37], ['c', 'e', 47, 0], ['c', 'd', 26], ['y', 'e', 33], ['d', 'e', 36]],
    bands: [['d', 1], ['b', 2], ['y', 3], ['c', 0]], holder: 'a', wake: 'burst',
    notes: ['b'], coffers: [['d', 2], ['b', 1], ['e', 3]], dark: 0.92,
    set(s) {
      s.set(h('pitframe'), s.at('a', 14, -85)); s.b.brazier(s.at('a').x - 64, s.at('a').y - 83, 142);
      s.set(h('winch'), s.at('e', 63, -106)); s.set(h('oresled'), s.at('d', -117, -64), 0.34);
      s.set(h('bellmould'), s.at('y', -54, -39));
      s.rows('c', 'e', h('pitprops'), 8, 224, 108);
      for (let i = -3; i <= 3; i++) {
        const q = s.at('c', i * 223, 0);
        s.light(q, 196, [0.67, 0.59, 0.43], 66);
        s.scatter(relic('charbeam'), s.at('c', i * 224, 6), 1.57);
        s.set(h('oretub'), s.at('c', i * 226, i % 2 ? 90 : -90));
      }
      s.earth('c', G_ROCK, 433);
      s.set(['marshhold', M.belfryDown], s.at('b', 67, -23));
      s.wake('e', 'burst', ['beetle*6', 'climber*2']);
    },
  },
  ashtomb: {
    rooms: { in: [2900, 3140, 162], a: [2250, 3020, 187], b: [1380, 2500, 182, 402, 563], c: [2230, 1960, 249, 595, 647], d: [3030, 2250, 184, 312, 589], e: [2250, 1010, 236], x: [3260, 1190, 115], y: [1230, 1170, 127] },
    links: [['in', 'a', 45], ['a', 'b', 37], ['a', 'd', 61], ['b', 'c', 55], ['c', 'd', 43], ['c', 'e', 40], ['b', 'y', 30], ['y', 'e', 26], ['d', 'x', 37]],
    bands: [['a', 0], ['b', 2], ['x', 1], ['e', 3]], holder: 'y', notes: ['c'],
    coffers: [['y', 2], ['x', 3], ['e', 1]],
    set(s) {
      for (const x of [-187, 187]) for (let i = 0; i < 6; i++) {
        const y = i * 93 - 232;
        s.set(h('urnsteps'), s.at('c', x, y), x > 0 ? 1.57 : -1.57);
        s.scatter(relic('ashbed'), s.at('c', x * 0.64, y + 6));
        if (i % 2) s.light(s.at('c', x * 0.81, y - 35), 166, [0.63, 0.76, 0.87], 60);
      }
      s.earth('c', G_GRAVE); s.well(s.at('c'), 205);
      s.action('label', 'c', '骨壺の札に自分の名を写す', remnant('urn'));
      s.action('peel', 'c', '銘を削り落とす', remnant('namedurn'), { when: 'label', after: remnant('scraped') });
      s.rows('b', 'y', h('slabpillar'), 3, 193, 134);
      s.set(h('ashcart'), s.at('d', -65, 14));
      s.set(h('statue'), s.at('e', -98, -78)); s.b.graves(s.b.stage('e'), 4, 3);
      s.earth('e', G_RUIN);
    },
  },
  cistern: {
    rooms: { in: [2080, 3640, 155], a: [2080, 3020, 213, 1100, 382], b: [1270, 2210, 178, 341, 1770], c: [2090, 2090, 391, 1100, 1030], d: [2990, 2110, 173, 280, 1700], e: [2100, 1110, 172, 1370, 294], y: [2290, 548, 121] },
    links: [['in', 'a', 52], ['a', 'b', 47], ['a', 'd', 41], ['b', 'e', 39], ['d', 'e', 41], ['b', 'c', 64], ['c', 'd', 44], ['a', 'c', 37], ['c', 'e', 43], ['e', 'y', 31]],
    bands: [['b', 0], ['a', 2], ['e', 3], ['c', 1]], holder: 'd', notes: ['a'],
    coffers: [['a', 1], ['d', 2], ['y', 3]], dark: 0.72,
    set(s) {
      s.earth('c', G_SWAMP, 592);
      s.ford(s.at('c'), 453, 447, 10, 1);
      for (const x of [-397, -202, 202, 397]) for (const y of [-396, -197, 0, 197, 396]) {
        s.set(['colonnade', 0], s.at('c', x, y));
        if (Math.abs(x) > 300) s.light(s.at('c', x, y), 223, [0.28, 0.62, 0.77], 84);
      }
      s.action('waste', s.at('c', 0, -38), '排水口の鉄鎖を引く', remnant('grate'), { again: true, unless: 'bottom', after: remnant('caught'), r: 52 });
      s.b.chest(s.at('c', 51, 6), 3, { when: 'bottom' });
      s.light(s.at('c', 0, -65), 332, [0.42, 0.79, 0.82], 95);
      s.rows('e', 'c', c('baggage'), 2, 334, 113);
      s.set(c('skiff'), s.at('d', -74, 58)); s.set(c('dole'), s.at('a', 204, -98));
      s.set(c('feet'), s.at('a', -143, -71)); s.rows('b', 'e', m('sluice'), 3, 430, 121);
    },
  },
};
