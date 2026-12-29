// 最後の土地：聖都。門を閉ざして逃げてきた人を締め出し、中から先に静かになった町。
import { ALTAR_STEP, offering } from '../../land/belongings';
import { CITYSET } from '../../land/cityset';
import { CITYHOLD as T } from '../../land/cityhold';
import { down } from './deep';
import { type SiteDef, type Build, B_FARM, B_HIGH, G_PAVE, G_RUIN, G_GRAVE, G_HOLY } from '../site';
import { smallSite } from './small';
import { arena } from '../arena';
import { WALL_ASHLAR } from '../../zone';

/** 通りの両側の灯と、置き去りの荷。 */
function street(b: Build, ids: readonly string[]): void {
  const { rng } = b;
  for (const id of ids) { const s = b.stage(id); for (let i = 0; i < 3; i++) { const p = b.spotIn(id, 0.7, 0.95, 16); if (Math.abs(p.y - b.stage('market').y) < 82 && (id === 'market' || id === 'fountain')) continue; if (rng.chance(0.5)) b.put('handcart', 0, p.x, p.y, rng.range(0, 6)); else b.brazier(p.x, p.y); } b.pots({ x: s.x + s.r * 0.6, y: s.y - s.r * 0.4 }, 5); }
}

export const CITY: SiteDef = {
  id: 'city', name: '聖都', land: 'high', level: 26, cap: 29, biome: B_FARM, barrier: 'town', road: G_PAVE,
  stages: {
    in: [320, 2060, 180], outer: [860, 2060, 300, 1.05], breach: [1000, 2960, 190], gate: [1440, 2060, 150], market: [2020, 2060, 300, 1.15], canal: [1700, 2960, 210], weavers: [2560, 3020, 240], bakers: [1760, 1180, 220], knights: [2560, 1080, 250],
    ward: [1200, 600, 260], fountain: [2920, 2060, 270], alms: [3300, 2900, 220], tocrypt: [2440, 3700, 180], bridge: [3360, 1300, 200], tocathedral: [3720, 1960, 190], cisternway: [3300, 3640, 160], tanway: [500, 3340, 130], nameway: [640, 980, 140], hospway: [3760, 3240, 130], bellway: [2060, 440, 130], mintway: [3680, 680, 130], schoolway: [1220, 3680, 130], washway: [1450, 1690, 130], coffinway: [2050, 3610, 130],
  },
  links: [['in', 'outer', 78], ['outer', 'breach', 52], ['breach', 'canal', 46], ['outer', 'gate', 60, 0.02], ['gate', 'market', 81, 0.01], ['canal', 'market', 48], ['canal', 'weavers', 46], ['weavers', 'market', 48], ['market', 'bakers', 48], ['bakers', 'ward', 48], ['bakers', 'knights', 46], ['knights', 'market', 48], ['market', 'fountain', 82, 0.021], ['knights', 'bridge', 46], ['fountain', 'bridge', 46], ['fountain', 'alms', 46], ['weavers', 'alms', 44], ['weavers', 'tocrypt', 50], ['alms', 'cisternway', 42], ['tocrypt', 'cisternway', 40], ['bridge', 'tocathedral', 50], ['fountain', 'tocathedral', 60], ['breach', 'tanway', 40], ['ward', 'nameway', 40], ['alms', 'hospway', 40], ['bakers', 'bellway', 40], ['bridge', 'mintway', 40], ['breach', 'schoolway', 40], ['gate', 'washway', 40], ['tocrypt', 'coffinway', 40]],
  exits: [{ at: 'in', to: 'high', label: '荒野へ戻る', arrive: 'city' }, { at: 'tocrypt', to: 'crypt', label: '大聖堂の地下へ', look: 'stair', arrive: 'in' }, { at: 'tocathedral', to: 'cathedral', label: '大聖堂へ', look: 'gate', arrive: 'in' }, { at: 'cisternway', to: 'cistern', label: '水槽の跡へ', look: 'stair', arrive: 'in' }, { at: 'tanway', to: 'tannery', label: '革なめしの通りへ', arrive: 'in' }, { at: 'nameway', to: 'namestore', label: '名簿の蔵へ', look: 'stair', arrive: 'in' }, { at: 'hospway', to: 'hospice', label: '施療院へ', arrive: 'in' }, { at: 'bellway', to: 'underbells', label: '鐘楼の下へ', look: 'stair', arrive: 'in' }, { at: 'mintway', to: 'mint', label: '貨幣打ちの蔵へ', look: 'stair', arrive: 'in' }, { at: 'schoolway', to: 'schoolhouse', label: '習い字の家へ', arrive: 'in' }, { at: 'washway', to: 'laundry', label: '洗い場へ', arrive: 'in' }, { at: 'coffinway', to: 'coffinshop', label: '棺屋へ', arrive: 'in' }],
  build(b) {
    const { rng } = b, ou = b.stage('outer'), gt = b.stage('gate'), mk = b.stage('market'), wd = b.stage('ward'), fn = b.stage('fountain');
    // 門の外：締め出された者たちの野営。待ったまま、減っていった。
    const a = b.dir('outer', 'gate');
    b.face('citygate', 0, { x: gt.x, y: gt.y }, a + Math.PI); for (const o of [-1, 1]) { for (let i = 0; i < 3; i++) b.put('citywall', rng.int(0, 5), gt.x - Math.sin(a) * (94 + i * 78) * o, gt.y + Math.cos(a) * (94 + i * 78) * o, a + Math.PI / 2); b.put('walltower', 0, gt.x - Math.sin(a) * 330 * o, gt.y + Math.cos(a) * 330 * o, 0); }
    for (let i = 0; i < 6; i++) { const p = b.spotIn('outer', 0.35, 0.85, 26); if (b.nearRoad(p.x, p.y, 40)) continue; b.put('camp', 0, p.x, p.y, rng.range(0, 6)); if (i < 2) b.light(p.x + 4, p.y + 8, 140); }
    b.graves({ x: ou.x - 20, y: ou.y + 200 }, 7, 2, 0.05); b.pack('outer', ['zombie*4', 'hand*5'], { k0: 0.5 }); b.pack('outer', ['armor*2', 'skeleton*4'], { k0: 0.6 }); b.note({ x: gt.x - Math.cos(a) * 110 - 40, y: gt.y - 70 }, 'city-gate');
    b.post(b.off('outer', a + 2.3, 130), ['deadknight*2', 'penitent', 'organ']);
    b.spot('npc', b.off('outer', a - 2.2, 150), '話す', { id: 'waif', data: 'waif', r: 30, unless: 'join:child' });
    b.pack('breach', ['deadknight*3', 'zombie*3'], { k0: 0.3 }); b.pack('canal', ['hand*6', 'penitent'], { k0: 0.3 }); b.chest('canal', 1); b.keep('seal', b.spotIn('canal', 0.1, 0.5));
    // 市の広場と、通りの町家。
    b.c.patch(mk.x, mk.y, 230, G_HOLY, [G_PAVE]); b.face('markethall', 0, { x: mk.x, y: mk.y - 150 }, 1.57); for (const [i, dx, dy] of [[0, -150, 109], [1, 130, 115], [2, -80, 130]] as const) b.put('stall', i, mk.x + dx, mk.y + dy, rng.range(-0.3, 0.3), { ruin: 0.3 });
    b.pack('market', ['skeleton*4', 'organ'], { k0: 0.4 }); b.pack('market', ['armor*3'], { k0: 0.5 }); b.pack('market', ['deadknight*2', 'penitent'], { k0: 0.5, rank: 1 }); b.chest('market', 1);
    street(b, ['market', 'weavers', 'bakers', 'knights', 'fountain', 'alms']);
    b.pack('weavers', ['hand*7'], { k0: 0.3 }); b.pack('weavers', ['wraith*3', 'zombie*3'], { k0: 0.5, rank: 2 }); b.chest('weavers', 2); b.pack('bakers', ['zombie*5', 'hand*4'], { k0: 0.3 }); b.chest('bakers', 1); b.pack('knights', ['deadknight*3'], { k0: 0.3 }); b.pack('knights', ['armor*2', 'organ'], { k0: 0.5, rank: 2 }); b.chest('knights', 2); b.note('knights', 'city-oath');
    b.put('fountain', 0, fn.x, fn.y, 0); b.c.patch(fn.x, fn.y, 200, G_HOLY, [G_PAVE]); b.ring('fountain', 'saint', () => rng.int(0, 2), 6, 0.6); b.pack('fountain', ['armor*3', 'wraith*3'], { k0: 0.4 }); b.pack('fountain', ['penitent*3'], { k0: 0.5 }); b.pack('alms', ['organ*2', 'zombie*3'], { k0: 0.3 }); b.chest('alms', 2); b.note('alms', 'city-alms');
    b.pack('bridge', ['deadknight*2', 'penitent', 'organ'], { k0: 0.3 }); b.pack('tocrypt', ['hand*6'], { k0: 0.4 }); b.pack('tocathedral', ['armor*2', 'deadknight*2'], { k0: 0.4, rank: 1 }); b.pack('cisternway', ['shrinebearer'], { k0: 0.4 });
    // 噴水と城門を行き来する弔いの列。左右の路地へは入らない。
    const start = b.off('gate', a, 157), end = b.off('fountain', a + Math.PI, 268);
    b.z.marks.set('cortege', start); b.z.marks.set('altar', end);
    for (let i = 0; i <= 23; i++) b.clear.push({ x: start.x + (end.x - start.x) * i / 23, y: start.y, r: i && i < 23 ? 82 : 118 });
    b.pack(start, ['penitent', 'deadknight', 'deadknight', 'organ'], { guard: 'city/mourners', rank: 1, name: '葬列長クレマン' });
    b.spot('cortege', start, '車の後ろから鐘の舌を外す', { id: 'clapper', unless: 'salvage:city', r: 28 });
    b.packOn('knights', 'bridge', 0.5, ['organ*2']); b.packOn('canal', 'weavers', 0.5, ['zombie*6']); b.packOn('fountain', 'tocathedral', 0.5, ['armor*2', 'penitent']);
    // 閉ざした一角：残った者は、まだ中にいる。小窓からしか話さない。
    b.empty('ward', 0.9);
    b.c.patch(wd.x, wd.y, 180, G_HOLY, [G_PAVE]);
    // パン焼き場と名簿の蔵の両方に通用口がある。片方を壁で埋めると、開通処理が中の小窓まで剥がす。
    const cuts = ['bakers', 'nameway'].map(id => {
      const points = b.link('ward', id);
      const gap = (p: { x: number; y: number }) => Math.abs(Math.hypot(p.x - wd.x, p.y - wd.y) - 205);
      const q = points.reduce((a, b) => gap(a) < gap(b) ? a : b);
      return Math.atan2(q.y - wd.y, q.x - wd.x);
    }).sort((a, b) => a - b);
    for (const [a, e] of [[cuts[0], cuts[1]], [cuts[1], cuts[0] + Math.PI * 2]]) {
      const span = e - a - 0.84;
      if (span > 0.19) b.wall('sanctumwall', b.arc(wd, 205, a + 0.42, e - 0.42, Math.max(1, Math.round(span / 0.36))), { v: 0 });
    }
    b.put('oratory', 0, wd.x - 30, wd.y - 90, 0);
    b.brazier(wd.x + 70, wd.y + 40);
    b.brazier(wd.x - 80, wd.y + 50);
    // 声は左、受け渡しは右。両方とも台の手前を目標にし、石壁の中へ歩かせない。
    b.put('cityset', CITYSET.wicket, wd.x, wd.y - 43, 0);
    b.spot('trade', { x: wd.x + 28, y: wd.y - 7 }, '小窓の皿に残滓を置く', { data: 'ward', r: 30 });
    b.spot('npc', { x: wd.x - 30, y: wd.y - 7 }, '話す', { data: 'warder', r: 30 });
    b.spot('npc', { x: wd.x + 10, y: wd.y + 100 }, '話す', { data: 'nun', r: 28 });
  },
};

/** 大聖堂の地下：積まれた聖者の間へ。散らされた遺品を、元の台に納めるまで扉は開かない。 */
export const CRYPT: SiteDef = {
  id: 'crypt', name: '大聖堂の地下', land: 'city', level: 27, biome: B_HIGH, barrier: 'cliff', indoor: true, dark: 0.9, wall: WALL_ASHLAR, floor: G_PAVE, road: G_PAVE,
  exits: [{ at: 'in', to: 'city', label: '町へ戻る', look: 'stair', arrive: 'crypt' }, down('vault', 'cryptmid', 'reliquary', '札の間へ下りる')],
  stages: { in: [2060, 3700, 140], stair: [2060, 3260, 190], west: [1300, 3000, 210], relic0: [620, 2700, 200], ossu: [780, 1940, 220], altars: [2060, 2500, 260, 1.1], east: [2840, 3040, 210], relic1: [3500, 2660, 200], wells: [3380, 1880, 210], relic2: [1500, 1560, 200], choir: [2640, 1600, 220], door: [2060, 1300, 150], vault: [2060, 680, 320] },
  links: [['in', 'stair', 44], ['stair', 'west', 40], ['stair', 'east', 40], ['stair', 'altars', 48], ['west', 'relic0', 38], ['relic0', 'ossu', 36], ['ossu', 'altars', 40], ['ossu', 'relic2', 38], ['east', 'relic1', 38], ['relic1', 'wells', 36], ['wells', 'altars', 40], ['wells', 'choir', 38], ['choir', 'relic2', 38], ['altars', 'door', 48, 0.02], ['relic2', 'door', 36], ['choir', 'door', 36], ['door', 'vault', 54, 0.01]],
  ground(b) { for (const id of Object.keys(CRYPT.stages)) { const s = b.stage(id); b.c.patch(s.x, s.y, s.r * 0.9, id === 'ossu' || id === 'vault' ? G_GRAVE : G_RUIN, [G_PAVE]); } },
  build(b) {
    const { rng } = b, al = b.stage('altars'), vt = b.stage('vault'), st = b.stage('stair');
    b.post({ x: st.x + 70, y: st.y + 60 }); b.note({ x: st.x - 80, y: st.y + 30 }, 'crypt-list');
    for (const id of ['west', 'east', 'ossu', 'wells', 'choir', 'relic0', 'relic1', 'relic2'] as const) { const s = b.stage(id); b.ring(id, 'tomb', () => rng.int(0, 7), 5, 0.7); b.ring(id, 'colonnade', () => rng.int(0, 1), 3, 0.9); b.brazier(s.x + s.r * 0.4, s.y - s.r * 0.35, 170); }
    b.pack('west', ['hand*6'], { k0: 0.2 }); b.pack('east', ['wraith*4'], { k0: 0.2 }); b.put('ossuary', 0, b.stage('ossu').x, b.stage('ossu').y - 60, 0); b.pack('ossu', ['skeleton*4', 'penitent'], { k0: 0.3 }); b.pack('ossu', ['armor*3'], { k0: 0.4, rank: 2 }); b.pack('wells', ['hand*7'], { k0: 0.3 }); b.pack('choir', ['wraith*6'], { k0: 0.3 }); b.pack('choir', ['deadknight*3'], { k0: 0.4, rank: 1 });
    (['relic0', 'relic1', 'relic2'] as const).forEach((id, i) => { const s = b.stage(id); b.empty(id, 0.4); b.spot('relic', { x: s.x, y: s.y }, ['聖者の兜を拾う', '聖者の灯を拾う', '聖者の剣を拾う'][i], { id, data: id, r: 30, look: offering(i) }); b.pack(id, [['deadknight*2', 'penitent'], ['armor*2', 'organ'], ['wraith*3', 'hand*5']][i], { k0: 0.4 }); b.pack({ x: s.x, y: s.y + 40 }, [['deadknight', 'hand*5'], ['wraith*4', 'organ'], ['penitent*2', 'armor*2']][i], { wake: id, r: 110, rank: 1 }); });
    for (let i = 0; i < 3; i++) { const x = al.x + (i - 1) * 120, y = al.y - 20; b.put('altar', 0, x, y, 0); b.light(x, y, 130, 12, [0.8, 0.85, 1], { fire: false, k: 0.6, flicker: 0 }); b.spot('altar', { x, y: y + ALTAR_STEP }, '遺品を納める', { id: `altar${i}`, data: `altar${i}`, r: 30, look: offering(i, true) }); }
    // 戻す場所を違えた時、品の名を覚えている者が出て来る。
    for (let i = 0; i < 3; i++) {
      const p = b.stage('relic' + i), a = b.dir('relic' + i, 'altars');
      b.put('cityhold', [T.helm, T.lamp, T.sword][i], p.x - Math.cos(a) * 92, p.y - Math.sin(a) * 92, a - Math.PI / 2);
      b.pack({ x: al.x + (i - 1) * 135, y: al.y + 105 }, [['hand*6', 'armor'], ['wraith*2', 'organ'], ['deadknight', 'penitent*2']][i],
        { name: ['兜を盗んだ手', '油を売った女', '剣を抜いた近衛兵'][i], rank: 2, wake: 'thief' + i, guard: 'thief:' + i, r: 75 });
    }
    b.empty('altars', 0.6); b.pack('altars', ['armor*2', 'penitent'], { k0: 0.7 }); for (const id of ['west', 'wells'] as const) b.chest(id, 1); for (const id of ['ossu', 'choir'] as const) b.chest(id, 2); b.pots('east', 6); b.note('choir', 'crypt-hand');
    b.pack('door', ['deadknight*2', 'organ'], { k0: 0.1 }); b.shutGate('door', 'vault', 'barricade', 0.35, 0);
    b.empty('vault', 1); arena(b, 'vault', 'reliquary', b.dir('door', 'vault'));
    b.pack({ x: vt.x, y: vt.y }, ['reliquary'], { boss: 'reliquary', r: 4 });
  },
};

/** 大聖堂：参道と二つの主。大司教を越えた奥に、最初の番人がいる。 */
export const CATHEDRAL: SiteDef = {
  id: 'cathedral', name: '大聖堂', land: 'city', level: 29, biome: B_FARM, barrier: 'town', dark: 0.4, road: G_PAVE,
  exits: [{ at: 'in', to: 'city', label: '町へ戻る', look: 'gate', arrive: 'cathedral' }],
  stages: { in: [2060, 3760, 170], steps: [2060, 3240, 260, 1.2], cloister: [1160, 2960, 230], sacristy: [640, 2300, 210], library: [1100, 1640, 210], almonry: [2980, 2960, 230], bells: [3480, 2280, 210], garden: [3040, 1620, 220], nave: [2060, 2200, 340], choir: [2060, 1460, 140], apse: [2060, 720, 340] },
  links: [['in', 'steps', 80, 0.02], ['steps', 'cloister', 50], ['cloister', 'sacristy', 46], ['sacristy', 'library', 44], ['library', 'nave', 46], ['steps', 'almonry', 50], ['almonry', 'bells', 46], ['bells', 'garden', 44], ['garden', 'nave', 46], ['steps', 'nave', 74, 0.01], ['nave', 'choir', 62, 0.01], ['choir', 'apse', 60, 0.01]],
  ground(b) { for (const id of ['steps', 'nave', 'choir', 'apse']) { const s = b.stage(id); b.c.patch(s.x, s.y, s.r * 0.95, G_HOLY, [G_PAVE]); } for (const id of ['cloister', 'sacristy', 'library', 'almonry', 'bells']) { const s = b.stage(id); b.c.patch(s.x, s.y, s.r * 0.8, G_RUIN, [G_PAVE]); } },
  build(b) {
    const st = b.stage('steps'), nv = b.stage('nave'), ap = b.stage('apse'), ch = b.stage('choir'), up = b.dir('steps', 'nave');
    b.post(b.off('in', up + 1.6, 100)); b.note(b.off('in', up - 1.4, 100), 'cathedral-word');
    for (const o of [-1, 1]) { for (let i = 0; i < 4; i++) { const x = st.x + o * 130, y = st.y - 150 + i * 100; if (b.z.fits(x, y, 14)) b.put('saint', i % 3, x, y, 0); } b.brazier(st.x + o * 80, st.y); }
    b.pack('steps', ['armor*3', 'deadknight*2'], { k0: 0.3 }); b.pack('steps', ['wraith*3', 'hand*4'], { k0: 0.5 }); b.pack('steps', ['deadknight*3', 'penitent'], { k0: 0.5, rank: 1 });
    b.graves(b.stage('cloister'), 5, 4, 0.05, 0.3); b.ring('cloister', 'colonnade', 0, 8, 0.85); b.pack('cloister', ['wraith*3', 'deadknight*2'], { k0: 0.3 }); b.pack('sacristy', ['armor*3'], { k0: 0.3, rank: 2 }); b.chest('sacristy', 2); b.note('sacristy', 'cathedral-vest'); b.pack('library', ['wraith*3', 'organ'], { k0: 0.3 }); b.chest('library', 2); b.note('library', 'cathedral-rule');
    b.pack('almonry', ['hand*5', 'zombie*3'], { k0: 0.3 }); b.chest('almonry', 1); b.put('belltower', 0, b.stage('bells').x, b.stage('bells').y - 60, 1.57); b.pack('bells', ['bell', 'penitent*2'], { k0: 0.3 }); b.chest('bells', 2); b.pack('garden', ['organ', 'hand*5'], { k0: 0.3, rank: 2 }); b.chest('garden', 1); b.pots('almonry', 7);
    b.packOn('cloister', 'sacristy', 0.5, ['skeleton*4', 'hand*3']); b.packOn('bells', 'garden', 0.5, ['armor*3']); b.packOn('sacristy', 'library', 0.5, ['deadknight*2', 'organ']);
    // 弔鐘に答えるのは、ここまでで穢れを宿した土地の者だけ。
    const bell = b.stage('bells');
    b.spot('bell', { x: bell.x, y: bell.y + 14 }, '弔鐘を撞く', { id: 'vespers', r: 36 });
    for (let i = 0; i < 3; i++) {
      const c = b.off('bells', i * 2.09 + 0.3, 115);
      b.pack(c, [['horse', 'skeleton*3'], ['wraith', 'boglight*2'], ['werewolf', 'dog*3']][i], {
        wake: 'march' + i, guard: 'march:' + i, r: 66, rank: 2,
        name: ['火を運んだ馬', '灯を消さない客', '館を出た猟犬'][i],
      });
    }
    // 身廊：柱の列の間で、大司教が待つ。
    b.empty('nave', 1); arena(b, 'nave', 'bishop', up);
    b.pack({ x: nv.x, y: nv.y }, ['bishop'], { boss: 'bishop', r: 4 });
    b.shutGate('choir', 'apse', 'barricade', 0.3, 0); b.brazier(ch.x - 60, ch.y); b.brazier(ch.x + 60, ch.y);
    // 奥：棺のない門。最初の番人は、ここから動いたことがない。
    b.empty('apse', 1); const away = b.dir('choir', 'apse'); b.face('cathedral', 0, b.off('apse', away, 500), away + Math.PI); arena(b, 'apse', 'firstkeeper', away);
    b.pack({ x: ap.x, y: ap.y - 40 }, ['firstkeeper'], { boss: 'firstkeeper', r: 4 });
  },
};

export const CITY_SITES: readonly SiteDef[] = [CITY, CRYPT, CATHEDRAL,
  smallSite({ id: 'cistern', name: '聖都の水槽', land: 'city', level: 27, look: 'crypt', foes: [['leech*5', 'worm'], ['hand*5', 'boglight'], ['armor*3'], ['penitent*2', 'wraith*3']], last: ['armor*2', 'organ'], note: 'cistern-mark' }),
];
