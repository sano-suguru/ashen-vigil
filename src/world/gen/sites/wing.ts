// 寄り道の相手を倒すと、主の初期体力に加えて、実際にその者が支えていた技が変わる。
import { type Build, type SiteDef, type Pt, G_GRAVE, G_ROCK, G_WASTE, G_SWAMP, G_TILLED, G_BATTLE, G_PAVE, G_HOLY } from '../site';
import { Scene, field, marsh, high, city, remnant, relic, type ObjectAt } from '../paths/plan';
import { FIELDHOLD as F } from '../../land/fieldhold';
import { HIGHHOLD as H } from '../../land/highhold';
import { MARSHHOLD as M } from '../../land/marshhold';
import { CITYHOLD as C } from '../../land/cityhold';

interface Wing {
  at: string;
  stage: [number, number, number];
  width: number;
  owner: string;
  fell: string;
  /** 奥行き・横位置・幅・高さ。道の向きに合わせて掘る。 */
  dig(w: Workshop): void;
  set(w: Workshop): void;
}

export const WING_CUT = 0.15;
class Workshop {
  readonly s: Scene;
  readonly a: number;
  readonly name: string;
  constructor(readonly b: Build, readonly w: Wing) {
    this.s = new Scene(b, { foes: [] });
    this.a = b.dir(w.at, 'wing');
    this.name = b.z.id;
  }

  p(u: number, v = 0): Pt { return this.b.off('wing', this.a + Math.atan2(v, u), Math.hypot(u, v)); }
  bay(u: number, v: number, r: number) { const p = this.p(u, v); this.b.c.room(p.x, p.y, r, 0.14); }
  box(u: number, v: number, w: number, h: number, turn = 0) {
    const p = this.p(u, v); this.b.c.box(p.x, p.y, w, h, this.a + turn, this.b.z.indoor ? 1 : 7);
  }
  set(e: ObjectAt, u: number, v: number, turn = 0) {
    this.s.set(e, this.p(u, v), this.a + turn);
  }
  /** 物を調べる時も殴る時も足元が重ならないよう、立つ所を残す。 */
  tool(e: Parameters<typeof remnant>[0], u: number, v: number, label?: string, turn = 0) {
    const pt = this.s.mark('tool', this.p(u, v));
    const item = remnant(e), angle = this.a + Math.PI / 2 + turn;
    // 砥石の輪や鉄床の長辺は、道の向きによって真横を向く。短辺しか見えなくなる時は少し傾ける。
    const turnAside = (e === 'grindstone' || e === 'shoeing') && Math.abs(Math.cos(angle + Math.PI / 8)) < 0.55;
    this.b.put(item[0], item[1], pt.x, pt.y, turnAside ? angle - 0.86 : angle, { tag: 'tool' });
    if (label) {
      const q = this.p(u - 33, v);
      this.b.spot('handle', this.b.z.near(q.x, q.y, 8, 57), label, { id: 'tool', r: 39, unless: 'tool' });
    }
    return pt;
  }
  station(u: number, v: number, group: string[], wake?: string) {
    this.b.pack(this.p(u, v), group, { rank: 2, r: group.length > 1 ? 54 : 17, name: this.w.owner, guard: this.name + '/wing', wake });
  }
  note(u: number, v: number, item: ObjectAt = relic('remains')) {
    const p = this.p(u, v); this.b.note(this.b.z.near(p.x, p.y, 8), this.name + '-wing', [item[0], item[1], this.a]);
  }
  chest(u: number, v: number, when?: string) {
    const p = this.p(u, v); this.b.chest(this.b.z.near(p.x, p.y, 13), 3, { id: 'stores', when });
  }
}

export const WINGS: Record<string, Wing> = {
  gallows: {
    at: 'ash', stage: [470, 990, 227], width: 47, owner: '研ぎ師ルーベン', fell: '刃が欠けたままだ。役人は振り下ろした剣を抜くのに手間取る。',
    dig(w) { w.bay(-56, 6, 154); w.box(81, 4, 266, 213); w.bay(77, -122, 98); },
    set(w) {
      const { b, s } = w;
      s.earth('wing', G_WASTE, 185);
      s.light(w.tool('grindstone', -42, -23), 130, [1, 0.64, 0.25], 33);
      w.set(high('bellows'), -90, -102, 0.2);
      w.set(['fieldhold', F.MEASURES], 138, -66, 1.54);
      w.set(field('skullcrates'), 55, -173, 1.7);
      s.scatter(relic('ashbed'), w.p(55, 61));
      s.scatter(relic('helm'), w.p(83, 54));
      b.pack(w.p(38, -102), ['rat*6'], { r: 53 });
      w.note(-143, 66, relic('emptysack')); w.chest(130, -137);
      w.station(114, 15, ['deadknight']);
    },
  },
  fort: {
    at: 'gate', stage: [2590, 1270, 244], width: 31, owner: '閂番の兵長', fell: '盾の裏の留め金が落ちた。守備長は盾を上げたまま歩けない。',
    dig(w) { w.box(5, 0, 469, 192); w.box(126, 8, 154, 443); },
    set(w) {
      const { b, s } = w;
      s.earth('wing', G_PAVE, 214);
      w.tool('crossbar', -126, -49, '閂を外して格子を落とす');
      w.set(['fieldhold', F.GRILLE], 84, -145, 1.57);
      w.set(field('pavises'), 177, 121, -1.55);
      w.set(field('shields'), -15, -70);
      for (const side of [-1, 1]) {
        const p = s.mark('bar' + side, w.p(121, 101 * side));
        s.light(p, 122);
      }
      b.pack(w.p(151, 169), ['archer*3'], { r: 27 });
      w.note(-195, 50); w.chest(148, -194);
      w.station(96, -53, ['pavise', 'skeleton*2']);
    },
  },
  swords: {
    at: 'ditch', stage: [670, 3550, 248], width: 50, owner: '剣を立てる司祭', fell: '剣塚が刃を呼んでも、応じるのは一振りだけだ。',
    dig(w) { w.bay(-87, 0, 114); w.bay(76, 5, 179); w.bay(18, -151, 83); },
    set(w) {
      const { b, s } = w;
      s.earth('wing', G_GRAVE, 260);
      w.tool('shroud', -95, 44, '埋められた剣に手を添える');
      for (let i = -3; i <= 3; i++) {
        const p = w.p(64 + 117 * Math.cos(i * 0.64), 127 * Math.sin(i * 0.64));
        s.set(['fieldhold', i % 3 ? F.SWORDTUFT : F.HELMCAIRN], p, w.a + i * 0.64);
      }
      w.set(['fieldhold', F.OPENBARROW], 29, -210);
      s.scatter(relic('flowers'), w.p(-28, 27)); s.well(w.p(103, -36), 177);
      b.pack(w.p(178, 26), ['skeleton*6'], { r: 49, wake: 'procession' });
      w.chest(15, -156); w.note(-73, -61, relic('sword'));
      w.station(64, 18, ['banner', 'deadknight']);
    },
  },
  bridge: {
    at: 'gate', stage: [2950, 1590, 277], width: 67, owner: '蹄鉄打ちのカスパル', fell: '石を蹴る蹄の音が鈍った。騎手の往復に三度目はない。',
    dig(w) { w.box(-14, 0, 494, 241); w.box(-85, -110, 199, 158); w.bay(181, 16, 143); },
    set(w) {
      const { s, b } = w;
      s.earth('wing', G_BATTLE, 273);
      const p = w.tool('shoeing', -137, -65);
      s.light(p, 174);
      for (const u of [-32, 67, 158]) {
        w.set(field('hurdle'), u, 87); w.set(field('manger'), u + 24, -91, -1.57);
      }
      w.set(field('horsebones'), 259, -36, 0.92); w.set(high('bloomery'), -111, -149);
      b.pack(w.p(171, 9), ['horse*3'], { r: 67 });
      w.note(-170, -145, relic('sack')); w.chest(-37, -143);
      w.station(104, 2, ['deadknight', 'archer']);
    },
  },
  abbey: {
    at: 'locks', stage: [1230, 670, 247], width: 34, owner: '綱を引き続ける男', fell: '綱が切れた。鐘守りが打った音は、壁で跳ね返らずに消える。',
    dig(w) { w.box(14, 0, 390, 141); w.box(-26, 33, 156, 534); w.bay(155, 49, 87); },
    set(w) {
      const { b, s } = w;
      const p = w.tool('lift', -26, -153, '濡れた綱に体重をかける');
      s.well(p, 246);
      s.ford(w.p(-26, 41), Math.abs(Math.sin(w.a)) * 186 + 53, Math.abs(Math.cos(w.a)) * 186 + 53, 12);
      w.set(['marshhold', M.ropes], -55, 263); w.set(marsh('sluice'), -71, 113, 1.57);
      s.mark('anchor', w.p(-26, 231)); s.set(marsh('bogstakes'), w.p(147, 97));
      b.pack(w.p(-24, 133), ['leech*5'], { r: 34 });
      w.station(-29, 47, ['bell', 'hanged*2']);
      w.note(-9, -76, relic('sack')); w.chest(188, 57);
    },
  },
  inn: {
    at: 'lane', stage: [2150, 2990, 244], width: 43, owner: '薬を運ぶ使い走り', fell: '十号室に薬が届かない。寝台から、もう膨れた死体は起きない。',
    dig(w) { w.box(-47, 0, 387, 141); w.box(17, -108, 204, 209); w.box(152, 77, 158, 268); },
    set(w) {
      const { s } = w;
      const p = w.tool('hatch', 54, -119, '薬を先に受け取る');
      s.light(p, 165); s.light(w.p(166, 130), 88);
      w.set(['marshhold', M.counter], -76, -99, 1.54);
      w.set(['marshhold', M.bedstead], 101, 155, 1.57);
      w.set(['marshhold', M.stair], 177, 196, -1.54);
      w.set(remnant('physic'), 8, -174);
      w.b.wall('stonewall', [w.p(-70, -197), w.p(54, -197), w.p(54, -161)], { v: 2 });
      w.b.wall('palisade', [w.p(54, -79), w.p(54, -24)], { v: 2 });
      s.scatter(relic('charbeam'), w.p(14, -81), w.a);
      s.scatter(relic('ashbed'), w.p(-30, -156));
      w.station(134, -8, ['bloated']); w.note(-147, 27, relic('sack'));
      w.chest(205, 91);
    },
  },
  tree: {
    at: 'nests', stage: [470, 1390, 269], width: 41, owner: '水をやる女', fell: '根から汁が抜けていく。輪を踏んでも足までは絡め取られない。',
    dig(w) { w.bay(-88, -10, 128); w.bay(5, -111, 125); w.bay(123, -49, 135); w.bay(134, 107, 144); w.bay(12, 144, 106); },
    set(w) {
      const { b, s } = w;
      s.earth('wing', G_TILLED, 246);
      w.tool('trough', 4, -55, '桶を傾けて畝に流す');
      for (let k = -1; k <= 1; k++) {
        w.set(marsh('stiltroot'), k * 86 + 44, 118, k);
        w.set(marsh('mushlog'), k * 85 + 54, 189, 0.16 * k);
        s.mark('furrow' + k, w.p(46 + k * 87, 70));
      }
      w.set(marsh('ragtree'), 159, -125, -0.42);
      s.scatter(relic('blackwater'), w.p(13, -122));
      s.ford(w.p(-34, -153), 68, 57, 8);
      b.pack(w.p(47, 153), ['tree*2', 'crow*4'], { r: 55 });
      w.station(151, -14, ['hanged']); w.note(-63, -74, relic('bouquet'));
      w.chest(86, 206);
    },
  },
  chapel: {
    at: 'porch', stage: [990, 3590, 228], width: 34, owner: '油を運ぶ者', fell: '替えの油が尽きた。灯守りの光は、堂の端まで届かない。',
    dig(w) { w.box(-45, 0, 362, 167); w.box(43, -33, 267, 219, -0.65); w.bay(101, -126, 97); },
    set(w) {
      const { s, b } = w;
      s.earth('wing', G_SWAMP, 175);
      s.light(w.tool('spigot', -165, -42, '油を石畳に撒く'), 150);
      w.set(['marshhold', M.rushlight], 159, -114); s.light(w.p(159, -114), 131);
      w.set(['marshhold', M.jars], -33, -95); w.set(marsh('waxstump'), 76, -178);
      // 床にこぼれた油は、取っ手の裏から壺の列を回り込んで火皿の手前まで伝う。
      s.mark('spout', w.p(-126, -38));
      s.mark('gutter', w.p(36, -42));
      s.mark('brazier', w.p(142, -102));
      for (let i = 0; i < 5; i++) s.scatter(relic('candles'), w.p(-134 + 47 * i, 55 - i * 5));
      b.pack(w.p(120, -119), ['boglight*3'], { r: 30 });
      w.station(36, 16, ['wraith', 'hanged']);
      w.note(-83, -42, relic('candles')); w.chest(148, -52, 'won:chapel/wing');
    },
  },
  quarry: {
    at: 'lip', stage: [1030, 2110, 232], width: 29, owner: '飯を落とす係', fell: '底に餌が落ちてこない。蟲は一度潜ると、しばらく地上でもがく。',
    dig(w) { w.box(-63, 0, 287, 140); w.bay(-33, 61, 136); w.box(94, 97, 172, 338, -0.33); w.box(91, -61, 156, 181, 0.42); },
    set(w) {
      const { s, b } = w;
      s.earth('wing', G_ROCK, 211);
      w.tool('pail', 69, -74, '空の弁当箱を引き上げる');
      s.well(w.p(163, 186), 219);
      w.set(['highhold', H.SUPPER], -83, 103);
      w.set(['highhold', H.LADDERS], 96, 168, -1.9);
      w.set(high('chimney'), 201, 144);
      w.set(high('pitprops'), -113, -40, 1.55);
      b.pack(w.p(137, 193), ['climber*2'], { r: 29, wake: 'supper' });
      w.station(31, 72, ['armor', 'coal*2']); w.note(-33, 122, relic('sack'));
      w.chest(114, -120, 'supper');
    },
  },
  valley: {
    at: 'neck', stage: [2950, 1750, 242], width: 40, owner: '名札を綴る書記', fell: '王冠に足りない名がある。骨の檻には二つの穴が開く。',
    dig(w) { w.box(0, 0, 416, 89); w.bay(-120, 0, 116); w.bay(123, -31, 119); w.bay(54, 124, 114); },
    set(w) {
      const { s, b } = w;
      s.earth('wing', G_GRAVE);
      w.tool('roll', -89, -58, '白い名札に自分の名を刻む');
      w.set(['highhold', H.TAGS], -169, 46);
      w.set(['highhold', H.HAND], 46, 191);
      w.set(high('ramskulls'), 170, -99);
      s.scatter(relic('helm'), w.p(98, 42)); s.scatter(relic('spear'), w.p(84, 57));
      b.pack(w.p(57, 146), ['skeleton*4'], { r: 62, wake: 'rollcall' });
      w.note(-24, 11, relic('helm')); w.chest(174, -31);
      w.station(109, 116, ['climber', 'banner']);
    },
  },
  tower: {
    at: 'door', stage: [2070, 710, 244], width: 32, owner: '暦を直す弟子', fell: '暦がずれた。落ちる星が一拍遅れる。',
    dig(w) { w.bay(36, 5, 178); w.box(-28, 0, 413, 102); w.box(21, 8, 116, 466); },
    set(w) {
      const { s } = w;
      const p = w.tool('calendar', 13, 13);
      s.earth('wing', G_HOLY); s.well(p, 212);
      for (const side of [-1, 1]) {
        w.set(['highhold', H.SHELF], 25, side * 198, side > 0 ? 3.14 : 0);
        w.set(high('slabpillar'), -69, side * 94);
        s.mark('noon' + side, w.p(25, side * 136));
      }
      w.set(['highhold', H.SCOPE], 161, -38, 0.73);
      w.note(-116, -21, remnant('scroll')); w.chest(118, 64);
      w.station(34, -76, ['wraith', 'kite*2']);
    },
  },
  manor: {
    at: 'stairs', stage: [3270, 1030, 254], width: 28, owner: '鞭持ちの犬番', fell: '食事を告げる鞭の音が絶えた。館の主は死体を食わない。',
    dig(w) { w.box(-31, 0, 353, 149); w.box(28, -77, 189, 249); w.box(118, 126, 248, 168); },
    set(w) {
      const { b, s } = w;
      s.light(w.tool('leash', -121, -38, '鎖を鳴らして犬を呼ぶ'), 125);
      w.set(remnant('kennel'), 189, 150);
      w.set(remnant('hides'), -27, -165);
      w.set(['highhold', H.SCREEN], 32, 165, 1.57);
      w.set(['highhold', H.HEARTH], 73, -129); s.light(w.p(67, -114), 191);
      b.pack(w.p(133, 103), ['dog*4'], { r: 39 });
      w.station(53, -87, ['climber']); w.note(-48, 45, relic('sack')); w.chest(189, 101);
    },
  },
  crypt: {
    at: 'relic2', stage: [1230, 1110, 243], width: 34, owner: '骨を混ぜる堂守', fell: '骨が足りない。積まれた聖者からは、もう兵がこぼれない。',
    dig(w) { w.box(-12, -39, 333, 139); w.box(33, -125, 175, 177); w.box(-77, 86, 151, 236); w.box(59, 138, 274, 133); },
    set(w) {
      const { b, s } = w;
      s.earth('wing', G_GRAVE, 202);
      s.light(w.tool('screen', 64, -121, 'ふるいに残る骨を砕く'), 152);
      s.set(city('coffins'), w.p(108, -166), w.a + 1.57);
      w.set(city('wrapped'), -102, 121);
      w.set(['cityhold', C.casketDown], 117, 168, 0.23);
      s.light(w.p(108, 128), 165); s.mark('handpile', w.p(57, 130));
      b.pack(w.p(57, 130), ['hand*6'], { r: 50, wake: 'rattle' });
      w.station(16, -22, ['deadknight']); w.note(-106, -58, relic('candles'));
      w.chest(146, 105);
    },
  },
  cathedral: {
    at: 'choir', stage: [1590, 1350, 247], width: 46, owner: '閂を磨く司祭', fell: '錆が浮いた。番人が受けた一撃は、閂を通して手に返る。',
    dig(w) { w.box(-76, 0, 344, 109); w.box(54, 0, 289, 327); w.bay(148, 0, 134); },
    set(w) {
      const { b, s } = w;
      const p = w.tool('bolt', 184, 0);
      s.earth('wing', G_PAVE, 266); s.light(p, 176);
      for (const side of [-1, 1]) {
        w.set(['cityhold', C.pews], 37, side * 105, side < 0 ? 1.57 : -1.57);
        w.set(city('sentry'), -72, side * 83);
        w.set(city('censer'), 149, side * 111);
        s.mark('watch' + side, w.p(-7, side * 148));
      }
      w.note(-184, -28, relic('candles')); w.chest(102, -126);
      b.pack(w.p(157, -5), ['penitent*3'], { r: 64, wake: 'patrol' });
      w.station(117, 86, ['organ', 'wraith'], 'patrol');
    },
  },
};

export function withWing(d: SiteDef): SiteDef {
  const w = WINGS[d.id]; if (!w) return d;
  return {
    ...d, stages: { ...d.stages, wing: w.stage }, links: [...d.links, [w.at, 'wing', w.width, 0.07]],
    dig(b, id) {
      if (id !== 'wing') return d.dig?.(b, id) ?? false;
      w.dig(new Workshop(b, w)); return true;
    },
    build(b) {
      d.build(b); b.empty('wing', 1.08);
      w.set(new Workshop(b, w));
    },
  };
}
