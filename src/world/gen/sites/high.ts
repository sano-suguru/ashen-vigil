// 第三の土地：高地と灰の荒野。山の側は雪と岩、下は焼けた灰の野。残った人は、坑道の中から出てこない。
import { REMNANT as R } from '../../land/remnantset';
import { FIELDHOLD } from '../../land/fieldhold';
import { HIGHHOLD as H } from '../../land/highhold';
import { HIGHSET } from '../../land/highset';
import { down } from './deep';
import { type SiteDef, B_HIGH, B_ASH, G_PAVE, G_OLDROAD, G_ROCK, G_RUIN, G_WASTE, G_VILLAGE, G_ROAD } from '../site';
import { smallSite } from './small';
import { arena } from '../arena';

export const HIGH: SiteDef = {
  id: 'high', name: '高地と灰の荒野', land: 'home', level: 18, cap: 25, biome: B_HIGH, barrier: 'cliff', road: G_OLDROAD,
  stages: {
    home: [2060, 3800, 180], foot: [2060, 3240, 260, 1.2], ledge: [1360, 3060, 220], toquarry: [600, 3260, 180], mine: [860, 2420, 290], shaft: [420, 1820, 160], pass: [1640, 2340, 250], shrine: [1460, 1640, 210],
    tovalley: [720, 1060, 190], saddle: [1700, 940, 240], totower: [2260, 420, 180], ash: [2760, 2700, 330, 1.15], pyres: [3420, 3200, 220], cinder: [3440, 2160, 260], tomanor: [3760, 1500, 180], kiln: [2540, 1800, 240], tocity: [3180, 760, 190], burrow: [3640, 3700, 160], gaolway: [1300, 3680, 130], windway: [1160, 440, 130], kilnway: [2620, 1240, 130], ashway: [3720, 2720, 130], foundway: [3000, 3740, 130], ovenway: [3760, 440, 130], echoway: [330, 1450, 130], masonway: [690, 3650, 130],
  },
  links: [['home', 'foot', 76], ['foot', 'ledge', 54], ['ledge', 'toquarry', 56], ['ledge', 'mine', 52], ['toquarry', 'mine', 42], ['mine', 'shaft', 42], ['ledge', 'pass', 52], ['foot', 'pass', 58], ['mine', 'pass', 50], ['pass', 'shrine', 50], ['shrine', 'tovalley', 52], ['shrine', 'saddle', 52], ['saddle', 'totower', 52], ['tovalley', 'saddle', 44],
    ['foot', 'ash', 66], ['ash', 'pyres', 50], ['pyres', 'burrow', 42], ['pyres', 'cinder', 46], ['ash', 'cinder', 60], ['cinder', 'tomanor', 58], ['ash', 'kiln', 54], ['pass', 'kiln', 50], ['kiln', 'cinder', 48], ['kiln', 'saddle', 46], ['tomanor', 'tocity', 54], ['saddle', 'tocity', 50], ['ledge', 'gaolway', 40], ['tovalley', 'windway', 40], ['kiln', 'kilnway', 40], ['cinder', 'ashway', 40], ['pyres', 'foundway', 40], ['tocity', 'ovenway', 40], ['shaft', 'echoway', 40], ['toquarry', 'masonway', 40]],
  regions: [['ash', 1.7, B_ASH], ['pyres', 1.9, B_ASH], ['cinder', 1.8, B_ASH], ['tomanor', 2, B_ASH], ['kiln', 1.5, B_ASH], ['burrow', 1.8, B_ASH]],
  exits: [{ at: 'home', to: 'home', label: '聖堂へ戻る', look: 'gate' }, { at: 'toquarry', to: 'quarry', label: '石切り場の奈落へ' }, { at: 'tovalley', to: 'valley', label: '巨人の骨の谷へ' }, { at: 'totower', to: 'tower', label: '星見の塔へ' }, { at: 'tomanor', to: 'manor', label: '焼けた領主の館へ' },
    { at: 'tocity', to: 'city', label: '聖都へ', look: 'gate', need: 'land:city' }, { at: 'shaft', to: 'oldmine', label: '古い坑道へ', look: 'stair' }, { at: 'burrow', to: 'ashtomb', label: '灰の墓所へ', look: 'stair' }, { at: 'gaolway', to: 'gaol', label: '坑夫の牢へ', look: 'stair' }, { at: 'windway', to: 'windgraves', label: '風の墓原へ' }, { at: 'kilnway', to: 'kilnunder', label: '窯の下へ', look: 'stair' }, { at: 'ashway', to: 'ashvillage', label: '灰の村へ' }, { at: 'foundway', to: 'foundry', label: '鋳場へ', look: 'stair' }, { at: 'ovenway', to: 'ovenhouse', label: '竈の村へ' }, { at: 'echoway', to: 'echomine', label: '返事をする坑へ', look: 'stair' }, { at: 'masonway', to: 'masoncamp', label: '石工の飯場へ' }],
  build(b) {
    const { rng } = b, ft = b.stage('foot'), mn = b.stage('mine'), ps = b.stage('pass'), as = b.stage('ash'), kl = b.stage('kiln'), py = b.stage('pyres'), sh = b.stage('shrine');
    b.put('wreckcart', 0, ft.x - 110, ft.y + 40, 0.4); b.pack('foot', ['skeleton*4', 'kite*2'], { k0: 0.3 }); b.pack('foot', ['climber*2', 'beetle*2'], { k0: 0.5 }); b.note({ x: ft.x + 80, y: ft.y - 60 }, 'high-foot', ['noticeboard', 0, 0]);
    b.post({ x: ps.x, y: ps.y - 40 }, ['climber', 'skeleton*4', 'archer']);
    // 坑口の集落：入口を荷車で塞ぎ、外の者を入れたがらない。
    b.c.patch(mn.x, mn.y, 200, G_VILLAGE, [G_ROAD]); b.face('cryptgate', 0, { x: mn.x, y: mn.y - 150 }, 1.57); b.put('townmark', 1, mn.x - 150, mn.y - 60, 1.57); b.put('handcart', 0, mn.x + 60, mn.y - 90, 0.3); b.put('handcart', 0, mn.x - 56, mn.y - 96, 1.2);
    b.houses(mn, 5, 210, { kind: 'highset', v: () => rng.pick([HIGHSET.minehouse, HIGHSET.minehouse2]), a0: 0.5 }); b.put('stall', 3, mn.x + 110, mn.y + 20, 0.1); b.light(mn.x + 108, mn.y + 36, 150); b.brazier(mn.x - 30, mn.y + 50); b.empty('mine', 0.9); b.pots({ x: mn.x + 150, y: mn.y + 70 }, 5);
    b.spot('trade', { x: mn.x + 110, y: mn.y + 56 }, '品を見る', { data: 'mine', r: 30 }); b.spot('npc', { x: mn.x + 6, y: mn.y - 96 }, '話す', { data: 'foreman', r: 32 }); b.spot('npc', { x: mn.x - 96, y: mn.y + 70 }, '話す', { data: 'cook', r: 28 });
    // 坑から締め出された者は、峠の祠にいる。
    b.put('oratory', 0, sh.x, sh.y - 40, 0); b.put('shrine', 0, sh.x - 96, sh.y + 40, 0); b.put('ruin', rng.int(0, 5), as.x + as.r * 0.6, as.y - as.r * 0.5, rng.range(0, 6.28)); b.light(sh.x + 60, sh.y + 20, 150); b.spot('npc', { x: sh.x + 56, y: sh.y + 36 }, '話す', { id: 'vera', data: 'vera', r: 30, unless: 'join:miner' }); b.pack('shrine', ['wraith*3', 'skeleton*3'], { k0: 0.7 }); b.chest('shrine', 1);
    b.pack('ledge', ['beetle*5'], { k0: 0.3 }); b.pack('ledge', ['armor', 'skeleton*3'], { k0: 0.5 }); b.chest('ledge', 1); b.packOn('ledge', 'mine', 0.4, ['skeleton*3', 'kite']); b.packOn('foot', 'ledge', 0.5, ['climber*2']);
    b.pack('pass', ['kite*2', 'climber'], { k0: 0.5 }); b.pack('saddle', ['armor', 'coal*2'], { k0: 0.3 }); b.pack('saddle', ['coal*3'], { k0: 0.5, rank: 2 }); b.chest('saddle', 2); b.put('landmark', 2, b.stage('saddle').x + 60, b.stage('saddle').y - 60, 0);
    b.pack('tovalley', ['skeleton*6', 'banner'], { k0: 0.4 }); b.pack('toquarry', ['beetle*3', 'climber'], { k0: 0.4 }); b.pack('totower', ['wraith*4'], { k0: 0.4 }); b.pack('tocity', ['armor*2', 'climber', 'banner'], { k0: 0.4, rank: 2 }); b.pack('shaft', ['beetle*4'], { k0: 0.4 });
    // 鞍部を吹き抜ける北風と、野を東へ走る熱風。石の陰では煤が積もらない。
    const saddle = b.stage('saddle');
    for (const [id, s, dir, type] of [['saddle', saddle, -Math.PI / 2, R.shelter], ['ash', as, 0, R.bellows]] as const) {
      for (const i of [-1, 1]) {
        const p = { x: s.x + i * (id === 'ash' ? -78 : 117), y: s.y + i * (id === 'ash' ? 154 : 95) };
        b.face('remnantset', type, p, dir, { tag: 'lee' });
        b.z.marks.set(id + i, p);
        b.clear.push({ x: p.x + 45 * Math.cos(dir), y: p.y + 45 * Math.sin(dir), r: 62 });
      }
      b.pack({ x: s.x - 90, y: s.y + 21 }, ['kite*2']);
    }
    // 灰の野：弔いの火を焚き続けた野。焼いた物の灰が、野になった。
    for (const s of [as, py, b.stage('cinder')]) { b.z.scorches.push({ x: s.x, y: s.y, r: s.r * 0.9, age: 120 }); for (let i = 0; i < 9; i++) b.relic(rng.pick(['ashbed', 'charbeam', 'emptysack'] as const), s.x + rng.range(-0.8, 0.8) * s.r, s.y + rng.range(-0.8, 0.8) * s.r); }
    for (let i = 0; i < 5; i++) { const a = i * 1.257 + 0.3; b.put('pyre', i % 2, py.x + Math.cos(a) * 110, py.y + Math.sin(a) * 110, a); }
    const broken = { x: as.x - 162, y: as.y - 23 };
    b.face('remnantset', R.ashcart, broken, -0.38, { tag: 'brick' });
    b.z.marks.set('brick', broken);
    b.spot('work', { x: broken.x + 40, y: broken.y }, '荷台から耐火煉瓦を取る', { id: 'brick', when: 'uncovered', r: 43 });
    b.pack('ash', ['zombie*4', 'coal*2'], { k0: 0.1 }); b.pack('ash', ['armor*2', 'skeleton*4'], { k0: 0.5 }); b.pack('ash', ['wraith*3', 'coal'], { k0: 0.5 }); b.chest('ash', 1); b.pack('pyres', ['zombie*4', 'climber*2'], { k0: 0.5, rank: 1 }); b.chest('pyres', 2); b.note({ x: py.x, y: py.y + 20 }, 'high-pyre', ['gravestone', 1, 0]);
    b.pack('cinder', ['beetle*6'], { k0: 0.3 }); b.pack('cinder', ['kiln'], { k0: 0.5 }); b.houses(b.stage('cinder'), 4, 200, { kind: 'burnthouse', v: () => rng.int(0, 2), a0: 0.4 }); b.chest('cinder', 2);
    b.put('townmark', 2, kl.x, kl.y - 60, 1.57); b.pack('kiln', ['coal*2', 'beetle*4'], { k0: 0.4 }); b.pack('kiln', ['climber*3'], { k0: 0.5 }); b.chest('kiln', 1); b.pots('kiln', 7);
    b.pack('tomanor', ['beetle*4', 'kite*2'], { k0: 0.4 }); b.pack('burrow', ['zombie*4', 'coal'], { k0: 0.4 });
    b.packOn('ash', 'cinder', 0.5, ['skeleton*6']); b.packOn('foot', 'ash', 0.5, ['zombie*4', 'kite*2']); b.packOn('shrine', 'saddle', 0.5, ['armor', 'wraith*2']); b.packOn('kiln', 'saddle', 0.5, ['climber*2', 'archer*2']); b.packOn('tomanor', 'tocity', 0.5, ['armor*2', 'climber']);
  },
};

/** 石切り場の奈落：渦を巻いて底へ下りる段。支えを外して上の段を落とし、底への道を作る。 */
export const QUARRY: SiteDef = {
  id: 'quarry', name: '石切り場の奈落', land: 'high', level: 19, biome: B_HIGH, barrier: 'cliff', road: G_ROCK,
  exits: [{ at: 'in', to: 'high', label: '崖の道へ戻る' }, down('pit', 'quarrymid', 'quarry', '坂を下りる')],
  stages: { in: [2040, 300, 170], rim: [2640, 520, 230, 1.2], crane: [3340, 980, 230], prop0: [3620, 1760, 210], cut: [3340, 2560, 240], prop1: [2740, 3180, 220], barracks: [1960, 3620, 220], ledge: [1220, 3280, 230], prop2: [560, 2620, 220], store: [540, 1800, 200], hoist: [1080, 1180, 220], face: [1700, 1120, 190], lip: [1540, 2060, 160], pit: [2300, 2080, 340] },
  links: [['in', 'rim', 58], ['rim', 'crane', 52], ['crane', 'prop0', 50], ['prop0', 'cut', 48], ['cut', 'prop1', 48], ['prop1', 'barracks', 48], ['barracks', 'ledge', 48], ['ledge', 'prop2', 48], ['prop2', 'store', 44], ['store', 'hoist', 46], ['hoist', 'face', 46], ['face', 'in', 44], ['rim', 'face', 42], ['hoist', 'lip', 50], ['ledge', 'lip', 46], ['lip', 'pit', 60, 0.02]],
  ground(b) { for (const id of ['pit', 'cut', 'prop0', 'prop1', 'prop2']) { const s = b.stage(id); b.c.patch(s.x, s.y, s.r * 0.8, G_WASTE); } },
  build(b) {
    const pt = b.stage('pit'), lp = b.stage('lip'), cr = b.stage('crane');
    b.post(b.off('in', b.dir('in', 'rim') + 1.3, 70)); b.note(b.off('in', b.dir('in', 'rim') - 0.9, 80), 'quarry-list', ['noticeboard', 0, 0]);
    b.put('townmark', 1, cr.x, cr.y - 60, 1.57); b.put('handcart', 0, cr.x + 90, cr.y + 40, 0.5);
    b.pack('rim', ['skeleton*4', 'climber*2'], { k0: 0.3 }); b.pack('rim', ['beetle*5'], { k0: 0.5 }); b.pack('crane', ['armor', 'coal'], { k0: 0.3 }); b.chest('crane', 1); b.pots('crane', 6);
    (['prop0', 'prop1', 'prop2'] as const).forEach((id, i) => {
      const s = b.stage(id); b.empty(id, 0.6); b.put('highhold', H.DERRICK, s.x, s.y - 44, i * 1.4, { tag: 'stone:' + id });
      b.spot('break', { x: s.x, y: s.y + 8 }, ['吊り石を落とす', 'そりの留め木を抜く', '崖の支えを折る'][i], { id, data: id, r: 36 });
      if (i === 0) {
        b.put('highset', HIGHSET.oretub, s.x + 106, s.y - 55, 0.4);
        b.put('highhold', H.BENCH, s.x - 126, s.y + 50, -1.1);
      } else if (i === 1) {
        for (const x of [-108, 126]) b.put('highhold', H.SLEDGE, s.x + x, s.y + 64, b.dir(id, 'pit'));
        b.put('highset', HIGHSET.winch, s.x + 53, s.y + 136, 0);
      } else {
        for (const p of b.arc(s, 144, -1.62, 0.1, 5)) b.put('boulder', b.rng.int(0, 2), p.x, p.y, b.rng.range(0, 3));
        b.put('highset', HIGHSET.pitprops, s.x - 134, s.y - 52, 0.06);
      }
      b.pack(id, [['armor*2', 'archer*2'], ['climber*3', 'archer'], ['armor', 'beetle*5']][i], { k0: 0.2, k1: 0.5 }); b.pack(id, [['beetle*6'], ['climber*3'], ['skeleton*4', 'banner']][i], { k0: 0.3, k1: 0.6 });
    });
    b.pack('cut', ['zombie*5', 'coal'], { k0: 0.3 }); b.pack('cut', ['climber*2', 'beetle*3'], { k0: 0.5, rank: 2 }); b.chest('cut', 2);
    b.houses(b.stage('barracks'), 5, 180, { kind: 'highset', v: () => HIGHSET.minehouse, a0: 0.3 }); b.pack('barracks', ['climber', 'skeleton*4'], { k0: 0.2 }); b.chest('barracks', 1); b.pots('barracks', 7); b.note('barracks', 'quarry-wage');
    b.pack('ledge', ['armor*2', 'coal'], { k0: 0.4 }); b.pack('store', ['beetle*7'], { k0: 0.3 }); b.chest('store', 2); b.chest('store', 1); b.pack('hoist', ['climber*2', 'archer*3'], { k0: 0.3 }); b.pack('hoist', ['armor*2'], { k0: 0.4, rank: 1 }); b.pack('face', ['beetle*4', 'skeleton*3'], { k0: 0.4 }); b.chest('face', 1);
    b.spot('keep', b.spotIn('ledge', 0.3, 0.7), '歯を拾う', { id: 'tooth', data: 'tooth', look: ['relic', 0, 0] });
    b.packOn('prop0', 'cut', 0.5, ['skeleton*5']); b.packOn('prop1', 'barracks', 0.5, ['armor', 'coal*2']); b.packOn('prop2', 'store', 0.5, ['climber*2']);
    b.pack('lip', ['armor*2'], { k0: 0.2 }); b.shutGate('lip', 'pit', 'rubble', 0.35, 1); b.brazier(lp.x - 50, lp.y - 60); b.brazier(lp.x - 50, lp.y + 60);
    b.empty('pit', 1); b.face('landmark', 8, { x: pt.x + 30, y: pt.y - 230 }, 1.57); arena(b, 'pit', 'quarry', b.dir('lip', 'pit'));
    b.pack({ x: pt.x, y: pt.y }, ['quarry'], { boss: 'quarry', r: 4 });
  },
};

/** 巨人の骨の谷：一本の深い谷。呼び旗を折らなければ、倒した骨が何度でも起きる。 */
export const VALLEY: SiteDef = {
  id: 'valley', name: '巨人の骨の谷', land: 'high', level: 21, biome: B_HIGH, barrier: 'cliff', snow: 2, road: G_OLDROAD,
  exits: [{ at: 'in', to: 'high', label: '尾根へ戻る' }, down('skull', 'valleymid', 'bones', '束ね場へ下りる')],
  stages: { in: [360, 3560, 170], mouth: [900, 3220, 270, 1.2], flag0: [780, 2400, 240], ribs: [1660, 2720, 300, 1.2], camp: [1880, 3480, 230], hand: [2620, 3180, 220], flag1: [2560, 2320, 250], spine: [1700, 1840, 260], shrine: [820, 1480, 210], flag2: [1580, 880, 240], drift: [3340, 2620, 210], neck: [2620, 1360, 190], skull: [3320, 860, 340] },
  links: [['in', 'mouth', 74], ['mouth', 'flag0', 52], ['mouth', 'ribs', 62], ['mouth', 'camp', 48], ['camp', 'hand', 48], ['ribs', 'hand', 46], ['ribs', 'flag1', 54], ['hand', 'drift', 46], ['drift', 'flag1', 46], ['flag0', 'spine', 48], ['ribs', 'spine', 52], ['flag1', 'spine', 50], ['flag0', 'shrine', 44], ['shrine', 'flag2', 46], ['spine', 'flag2', 50], ['flag2', 'neck', 50], ['spine', 'neck', 52], ['neck', 'skull', 64, 0.02]],
  build(b) {
    const { rng } = b, rb = b.pt(1660, 2876), sk = b.stage('skull'), hd = b.stage('hand'), cp = b.stage('camp'), nk = b.stage('neck');
    b.post(b.off('in', b.dir('in', 'mouth') + 1.2, 70)); b.note(b.off('mouth', b.dir('mouth', 'ribs') + 1.1, 150), 'valley-song', ['gravestone', 4, 0]);
    // 肋骨は南のくぼみに残す。広間の中央は四つの道が重なり、通行幅を取ると骨を退けることがある。
    b.put('landmark', 3, rb.x, rb.y, 0.3); b.put('landmark', 3, hd.x, hd.y - 50, 2.1); b.put('landmark', 3, b.stage('spine').x, b.stage('spine').y - 40, 1.1);
    b.pack('mouth', ['skeleton*6'], { k0: 0.2 }); b.pack('mouth', ['archer*2', 'skeleton*2'], { k0: 0.5 }); b.pack('mouth', ['kite*3'], { k0: 0.5 });
    (['flag0', 'flag1', 'flag2'] as const).forEach((id, i) => {
      const s = b.stage(id); b.empty(id, 0.5); b.pack({ x: s.x, y: s.y }, ['boneflag'], { guard: `valley/${id}`, r: 4 }); b.brazier(s.x + 70, s.y - 50);
      b.pack(id, ['skeleton*7'], { k0: 0.35, k1: 0.6 }); b.pack(id, [['archer*3', 'climber'], ['archer*2', 'banner'], ['climber*2']][i], { k0: 0.5, k1: 0.8 });
    });
    b.pack('ribs', ['skeleton*6', 'banner'], { k0: 0.4 }); b.pack('ribs', ['kite*3'], { k0: 0.5 }); b.pack('ribs', ['armor*2'], { k0: 0.5, rank: 2 }); b.chest('ribs', 1);
    for (const [dx, dy] of [[-70, -30], [60, -50], [10, 70]] as const) { b.put('camp', 0, cp.x + dx, cp.y + dy, rng.range(0, 6)); b.light(cp.x + dx + 4, cp.y + dy + 8, 140); } b.pack('camp', ['skeleton*4', 'archer*4'], { k0: 0.4 }); b.chest('camp', 2); b.note('camp', 'valley-diggers'); b.pots('camp', 6);
    b.pack('hand', ['climber*2', 'skeleton*3'], { k0: 0.4 }); b.chest('hand', 1); b.pack('drift', ['climber*2', 'beetle*4'], { k0: 0.3 }); b.chest('drift', 2); b.pack('spine', ['skeleton*6'], { k0: 0.3 }); b.pack('spine', ['armor*2', 'kite*2'], { k0: 0.5 });
    b.put('oratory', 1, b.stage('shrine').x, b.stage('shrine').y - 40, 0); b.pack('shrine', ['wraith*3'], { k0: 0.3 }); b.chest('shrine', 2);
    b.packOn('mouth', 'camp', 0.5, ['kite*2']); b.packOn('hand', 'drift', 0.5, ['skeleton*3', 'beetle*4']); b.packOn('shrine', 'flag2', 0.5, ['climber', 'skeleton*4']);
    b.pack('neck', ['climber*2', 'archer*3'], { k0: 0.2 }); b.brazier(nk.x, nk.y - 70); b.brazier(nk.x, nk.y + 70);
    b.empty('skull', 1); b.put('landmark', 3, sk.x + 30, sk.y - 240, 0); arena(b, 'skull', 'bones', b.dir('neck', 'skull'));
    b.pack({ x: sk.x, y: sk.y }, ['bones'], { boss: 'bones', r: 4 });
  },
};

/** 星見の塔：雪の尾根。三つの像の向きが、扉の錠になっている。 */
export const TOWER: SiteDef = {
  id: 'tower', name: '星見の塔', land: 'high', level: 22, biome: B_HIGH, barrier: 'cliff', snow: 4, dark: 0.25, road: G_PAVE,
  exits: [{ at: 'in', to: 'high', label: '尾根へ戻る' }, down('dome', 'towermid', 'stargazer', '書庫の下へ')],
  stages: { in: [3640, 3640, 170], stairs: [3080, 3360, 230, 1.2], ward: [2360, 3060, 270], king: [1520, 3440, 220], archive: [700, 3180, 210], knight: [1420, 2480, 230], pool: [640, 2160, 210], child: [3240, 2500, 220], lens: [3540, 1700, 210], bridge: [2520, 1900, 230], garden: [1400, 1360, 230], door: [2280, 1160, 170], dome: [2960, 640, 330] },
  links: [['in', 'stairs', 60], ['stairs', 'ward', 58], ['stairs', 'child', 48], ['ward', 'king', 48], ['king', 'archive', 44], ['archive', 'pool', 42], ['ward', 'knight', 50], ['king', 'knight', 44], ['knight', 'pool', 44], ['child', 'lens', 44], ['ward', 'bridge', 52], ['child', 'bridge', 46], ['lens', 'bridge', 44], ['knight', 'garden', 46], ['pool', 'garden', 42], ['bridge', 'door', 52], ['garden', 'door', 48], ['door', 'dome', 60, 0.02]],
  ground(b) { for (const id of ['ward', 'dome', 'door', 'king', 'knight', 'child']) { const s = b.stage(id); b.c.patch(s.x, s.y, s.r * 0.75, G_RUIN, [G_PAVE]); } },
  build(b) {
    const wd = b.stage('ward'), dm = b.stage('dome'), dr = b.stage('door'), ar = b.stage('archive');
    b.post(b.off('in', b.dir('in', 'stairs') + 1.2, 70)); b.pack('stairs', ['wraith*3', 'skeleton*3'], { k0: 0.3 }); b.pack('stairs', ['armor*2'], { k0: 0.5 });
    b.face('landmark', 9, { x: wd.x, y: wd.y - 80 }, 1.57); b.note({ x: wd.x + 60, y: wd.y + 20 }, 'tower-lock', ['noticeboard', 0, 0]); b.pack('ward', ['wraith*4', 'banner'], { k0: 0.5 }); b.pack('ward', ['climber*2', 'archer*2'], { k0: 0.5, rank: 1 });
    ([['king', '王', 0], ['knight', '騎士', 1], ['child', '子ども', 2]] as const).forEach(([id, name, v], i) => {
      const s = b.stage(id); b.empty(id, 0.5); b.spot('statue', { x: s.x, y: s.y + 34 }, `${name}の像を回す`, { id, data: name, r: 40, unless: 'open' }); b.put('colossus', v + 3, s.x, s.y - 16, 0, { tag: `statue:${id}` });
      if (i === 0) {
        b.graves({ x: s.x - 82, y: s.y - 119 }, 4, 2, 0.12, 0.6);
        b.put('highhold', H.SHELF, s.x + 125, s.y - 75, -0.72);
      } else if (i === 1) {
        b.put('fieldhold', FIELDHOLD.STANDARD, s.x + 116, s.y + 74, 1.7);
        for (const x of [-154, -99]) b.put('pyre', 0, s.x + x, s.y + 5, 1.7);
        b.brazier(s.x - 105, s.y + 64, 210);
      } else {
        b.put('highhold', H.BIRDCAGE, s.x - 114, s.y - 72, -0.6);
        b.put('highhold', H.SCOPE, s.x + 110, s.y - 68, -1.4);
        for (const k of [-1, 0, 1]) b.decor('relic', 3, s.x + 52 + k * 27, s.y - 108, k);
      }
      b.pack(id, [['armor*3'], ['climber*3', 'banner'], ['wraith*5']][i], { k0: 0.5 }); b.brazier(s.x + 90, s.y + 30);
    });
    b.houses(ar, 2, 140, { kind: 'storehouse', v: () => 0, a0: 0.8 }); b.note({ x: ar.x, y: ar.y }, 'tower-stars', ['noticeboard', 0, 0]); b.light(ar.x + 30, ar.y + 10, 140); b.pack('archive', ['wraith*3', 'kite'], { k0: 0.4 }); b.chest('archive', 2); b.pots('archive', 5);
    b.pack('pool', ['kite*2'], { k0: 0.2, rank: 2 }); b.relic('blackwater', b.stage('pool').x, b.stage('pool').y); b.chest('pool', 2); b.pack('lens', ['armor*2', 'wraith*3'], { k0: 0.3 }); b.chest('lens', 1); b.spot('keep', b.spotIn('lens', 0.1, 0.5), '硝子を拾う', { id: 'lens', data: 'lens', look: ['relic', 11, 0] });
    b.pack('bridge', ['climber*2', 'archer*3'], { k0: 0.3 }); b.pack('bridge', ['armor*2'], { k0: 0.5 }); b.graves(b.stage('garden'), 5, 3, 0.1, 0.4); b.pack('garden', ['wraith*5', 'skeleton*3'], { k0: 0.4 }); b.chest('garden', 1);
    b.packOn('king', 'archive', 0.5, ['armor', 'wraith*2']); b.packOn('child', 'lens', 0.5, ['skeleton*5']); b.packOn('knight', 'garden', 0.5, ['climber*2', 'wraith']);
    b.pack({ x: dr.x, y: dr.y }, ['armor*2', 'wraith*3'], { wake: 'aligned', r: 100, rank: 2 }); b.shutGate('door', 'dome', 'barricade', 0.35, 0); b.brazier(dr.x - 60, dr.y - 60); b.brazier(dr.x - 60, dr.y + 60);
    b.empty('dome', 1); arena(b, 'dome', 'stargazer', b.dir('door', 'dome'));
    b.pack({ x: dm.x, y: dm.y }, ['stargazer'], { boss: 'stargazer', r: 4 });
  },
};

/** 焼けた領主の館：まだ燃えている。井戸の水を流した所から、火が引いていく。 */
export const MANOR: SiteDef = {
  id: 'manor', name: '焼けた領主の館', land: 'high', level: 24, biome: B_ASH, barrier: 'thicket', dark: 0.3, road: G_PAVE,
  exits: [{ at: 'in', to: 'high', label: '灰の野へ戻る' }, down('hall', 'manormid', 'manor', '厨房へ下りる')],
  stages: { in: [360, 2060, 170], drive: [900, 2060, 230, 1.3], court: [1580, 2060, 300, 1.1], well0: [1500, 1160, 220], kitchens: [900, 1140, 210], well1: [1600, 2960, 220], kennels: [920, 3000, 230], gallery: [2300, 1420, 230, 1.2], library: [2260, 640, 210], chapel: [2320, 2720, 230], cellar: [2300, 3460, 200], well2: [3020, 2720, 220], stairs: [3040, 1500, 190], hall: [3630, 2060, 315] },
  links: [['in', 'drive', 70], ['drive', 'court', 64], ['court', 'well0', 50], ['well0', 'kitchens', 42], ['kitchens', 'drive', 42], ['court', 'well1', 50], ['well1', 'kennels', 46], ['kennels', 'drive', 42], ['court', 'gallery', 50], ['well0', 'gallery', 44], ['gallery', 'library', 44], ['library', 'stairs', 40], ['court', 'chapel', 50], ['well1', 'chapel', 42], ['chapel', 'cellar', 42], ['cellar', 'well2', 42], ['chapel', 'well2', 46], ['gallery', 'stairs', 50], ['well2', 'stairs', 46, 0.04], ['stairs', 'hall', 58, 0.02]],
  // 大広間だけは焦げ跡を置かない。古い焦げ跡には草の芽が出るので、敷石の間が草地に見えてしまう。
  ground(b) { for (const id of ['court', 'gallery', 'hall', 'chapel', 'stairs', 'library', 'kitchens']) { const s = b.stage(id); b.c.patch(s.x, s.y, s.r * 0.85, G_RUIN, [G_PAVE]); if (id !== 'hall') b.z.scorches.push({ x: s.x, y: s.y, r: s.r, age: 20 }); } },
  build(b) {
    const { rng } = b, ct = b.stage('court'), hl = b.stage('hall'), st = b.stage('stairs');
    b.post(b.off('in', b.dir('in', 'drive') + 1.2, 70)); b.note(b.off('in', b.dir('in', 'drive') - 0.9, 90), 'manor-guests', ['noticeboard', 0, 0]);
    b.face('landmark', 5, { x: ct.x, y: ct.y - 120 }, 1.57); b.put('fountain', 0, ct.x, ct.y + 60, 0);
    for (const id of ['court', 'gallery', 'library', 'chapel', 'kitchens', 'hall'] as const) { b.ring(id, 'wallstub', () => rng.int(0, 1), 8, 0.93); const s = b.stage(id); for (let i = 0; i < 5; i++) b.relic(rng.pick(['charbeam', 'ashbed'] as const), s.x + rng.range(-0.7, 0.7) * s.r, s.y + rng.range(-0.7, 0.7) * s.r); }
    b.pack('drive', ['beetle*6'], { k0: 0.3 }); b.pack('drive', ['armor*2', 'skeleton*3'], { k0: 0.5 }); b.pack('court', ['coal', 'zombie*3'], { k0: 0.4 }); b.pack('court', ['climber*2', 'archer*3'], { k0: 0.5 }); b.pack('court', ['armor*3'], { k0: 0.5, rank: 2 });
    (['well0', 'well1', 'well2'] as const).forEach((id, i) => { const s = b.stage(id); b.empty(id, 0.45); b.put('well', 0, s.x, s.y - 26, 0); b.spot('break', { x: s.x, y: s.y + 10 }, ['厨房の水を流す', '犬舎に水を流す', '広間へ水を流す'][i], { id, data: id, r: 36 }); b.pack(id, [['wraith*4', 'zombie*4'], ['climber*2', 'coal'], ['armor*3', 'banner']][i], { k0: 0.4 }); b.pack({ x: s.x + 70, y: s.y + 60 }, [['climber*2'], ['coal*2', 'zombie*3'], ['kite*3']][i], { wake: id, r: 90, rank: 1 }); });
    b.pack('kitchens', ['coal*2', 'zombie*3'], { k0: 0.3 }); b.chest('kitchens', 1); b.pots('kitchens', 8); b.wall('palisade', b.arc(b.stage('kennels'), 130, 0.4, 3.4, 5), { gap: 0.3 }); b.pack('kennels', ['beetle*5', 'coal'], { k0: 0.1 }); b.pack('kennels', ['climber*2'], { k0: 0.4, rank: 2 }); b.chest('kennels', 2); b.note('kennels', 'manor-dogs');
    b.pack('gallery', ['wraith*3', 'armor*2'], { k0: 0.3 }); b.pack('gallery', ['climber*3'], { k0: 0.5 }); b.pack('library', ['wraith*6'], { k0: 0.3 }); b.chest('library', 3, { when: 'well0', id: 'letters' }); b.note('library', 'manor-letter'); b.put('altar', 0, b.stage('chapel').x, b.stage('chapel').y - 60, 0); b.pack('chapel', ['zombie*4', 'wraith*2'], { k0: 0.3 }); b.chest('chapel', 1); b.pack('cellar', ['coal*3'], { k0: 0.2 }); b.pack('cellar', ['beetle*6'], { k0: 0.5 }); b.chest('cellar', 2); b.pots('cellar', 8);
    b.packOn('court', 'chapel', 0.5, ['zombie*6']); b.packOn('gallery', 'stairs', 0.4, ['coal*2', 'archer*3']); b.packOn('well2', 'stairs', 0.5, ['kite*2']);
    b.pack('stairs', ['armor*2', 'coal*2'], { k0: 0.2 }); b.brazier(st.x - 60, st.y); b.brazier(st.x + 60, st.y);
    b.empty('hall', 1); arena(b, 'hall', 'manor', b.dir('stairs', 'hall'));
    b.pack({ x: hl.x, y: hl.y }, ['manor'], { boss: 'manor', r: 4 });
  },
};

export const HIGH_SITES: readonly SiteDef[] = [HIGH, QUARRY, VALLEY, TOWER, MANOR,
  smallSite({ id: 'oldmine', name: '古い坑道', land: 'high', level: 20, look: 'mine', foes: [['beetle*6'], ['armor*2', 'coal'], ['climber*3'], ['coal*3']], last: ['climber*2', 'armor*2'], note: 'mine-wall' }),
  smallSite({ id: 'ashtomb', name: '灰の墓所', land: 'high', level: 21, look: 'tomb', foes: [['wraith*4'], ['climber*2'], ['zombie*5', 'banner'], ['armor*2', 'wraith*2']], last: ['climber*2', 'wraith*3'], note: 'ash-name' }),
];
