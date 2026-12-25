// 農地と古戦場の、主の間。物の形は fieldhold（world/land/fieldhold.ts・art/land/fieldhold.ts）。
import type { Arena } from './index';
import type { Build, Pt } from '../site';
import type { Prop } from '../../zone';
import { FIELDHOLD as F } from '../../land/fieldhold';
import { footlight, seenFrom } from './view';

/** 入口から奥へ u、右手へ v の所に置く道具。turn は、部屋の入口の側を向いた時を 0 とする回り。 */
function floor(b: Build, id: string, a: number) {
  const s = b.stage(id), c = Math.cos(a), n = Math.sin(a), at = (u: number, v: number): Pt => ({ x: s.x + c * u - n * v, y: s.y + n * u + c * v });
  const set = (v: number, u: number, w: number, turn = 0, o: Partial<Prop> = {}): Prop => b.face('fieldhold', v, at(u, w), a + Math.PI + turn, o);
  /** 折れる物。r は、打つ形に掛かる太さ。 */
  const post = (v: number, u: number, w: number, turn = 0, r = 16): Prop => set(v, u, w, turn, { breaks: v + 1, r });
  return { s, at, set, post };
}

/** 狼煙の砦：外されなかった方の扉が残る内門と、その手前の格子の列。突進を、立っている門柱へ誘い込める。 */
const warden: Arena = (b, id, a) => {
  const { at, set, post } = floor(b, id, a);
  set(F.GATEHOUSE, 206, -168, 0.62);
  // 入って来る者を狭める、二重の門の名残。右の格子はもう落ちている。
  post(F.GATEPOST, -148, -62); post(F.GATEPOST, -156, 64, 0.1); post(F.GRILLE, -150, -128, 0, 26); set(F.GRILLE_DOWN, -140, 134, 0.2, { low: true }); post(F.WINDLASS, -104, -176, 0.3);
  // 門柱は、互い違いに。陰に入れば矢も突進も防げる。
  post(F.GATEPOST, -34, -104, 0.2); post(F.GATEPOST, 22, 92, -0.15); post(F.GATEPOST, 128, -52, 0.1); post(F.GRILLE, 92, 176, -0.9, 26); post(F.WINDLASS, 176, 118, -0.7); set(F.GATEPOST_DOWN, -40, 168, 0.7, { low: true });
  for (const [u, v] of [[-70, 218], [30, -226], [212, 58]] as const) { const p = set(F.BEACON, u, v); b.light(p.x, p.y, 235, 60); }
  for (const [u, v] of [[150, -110], [118, -140], [166, -76], [60, -150]] as const) { const p = at(u, v); b.relic('remains', p.x, p.y); } b.pots(at(-60, 210), 4, 20);
};

/** 千の剣の野：骸の抜けた塚から、大剣の列が渦の腕になって外へ延びる。列は地を走る剣を止めるが、骸はその剣を引き寄せる。 */
const swordheap: Arena = (b, id, a) => {
  const { s } = floor(b, id, a), c = { x: s.x, y: s.y - 40 }, pol = (q: number, d: number): Pt => ({ x: c.x + Math.cos(q) * d, y: c.y + Math.sin(q) * d });
  b.put('fieldhold', F.OPENBARROW, c.x, c.y, 0);
  // 四方へ抜ける道を残し、その間に二本ずつ。外へ行くほど渦に遅れて寝る。
  [0.62, 2.3, 3.6, 5.5].forEach((q0, i) => { for (let k = 0; k < (i === 1 ? 3 : 2); k++) { const q = q0 + k * 0.3 - (i % 2) * 0.12, p = pol(q, 165 + k * 88 + i * 9); b.put('fieldhold', F.BLADEWALL, p.x, p.y, q + 1.2 - k * 0.25, { breaks: F.BLADEWALL_DOWN, r: 24 }); } });
  b.put('landmark', 6, pol(4.42, 300).x, pol(4.42, 300).y, 0);
  for (const [q, d] of [[1.02, 345], [3.5, 356], [5.1, 236], [0.28, 372]] as const) { const p = pol(q, d); b.put('fieldhold', F.STANDARD, p.x, p.y, q); }
  for (const [q, d] of [[2.86, 292], [5.95, 300], [2.62, 216]] as const) { const p = pol(q, d); b.put('fieldhold', F.HELMCAIRN, p.x, p.y, q * 2); }
  for (const [q, d] of [[0.95, 226], [2.05, 352], [3.3, 240], [5.72, 392]] as const) { const p = pol(q, d); b.brazier(p.x, p.y, 230); }
  // 塚に近いほど密に、同じ渦に沿って小さな剣が刺さる。骸の体も剣なので、画面で骸の背になる所だけは空ける。
  const lair = { x: s.x, y: s.y + 80 }; footlight(b, lair);
  for (let i = 0; i < 74; i++) { const t = b.rng.range(0, 1), q = (i % 4) * 1.571 + 0.62 + t * 1.15 + b.rng.range(-0.22, 0.22), p = pol(q, 115 + t * t * 330), o = seenFrom(lair, p); if ((Math.abs(o.sx) > 100 || o.sy > 30 || o.sy < -230) && b.z.fits(p.x, p.y, 8)) b.decor('fieldhold', F.SWORDTUFT, p.x, p.y); }
};

/** 崩れた大橋の向こう岸：橋の欄干が岸の中まで続き、駆ける道を三筋に分ける。渡さなかった火薬が、その間に積まれたまま。 */
const rider: Arena = (b, id, a) => {
  const { at, set, post, s } = floor(b, id, a), side = 1.5708;
  set(F.BRIDGEGATE, -196, 0, Math.PI); // 札は橋を渡って来た者へ向く
  for (const [u, v, t] of [[-96, -92, 0.03], [22, -104, -0.05], [172, -128, 0.12], [-52, 104, -0.04], [70, 96, 0.06]] as const) post(F.PARAPET, u, v, side + t, 26);
  set(F.PARAPET_DOWN, 98, -112, side, { low: true }); set(F.PARAPET_DOWN, 176, 90, side + 0.5, { low: true });
  for (const [u, v, t] of [[-38, -176, 0.4], [104, 6, 1.7], [118, 178, 2.6], [-118, 172, 4]] as const) post(F.KEGS, u, v, t, 18);
  for (const [u, v, t] of [[-30, 10, 1.5], [36, -26, 1.62], [-104, 34, 1.4], [150, -44, 1.9], [30, 182, 0.4]] as const) { const p = at(u, v); b.decor('fieldhold', F.DECK, p.x, p.y, a + t); }
  for (const [u, v, r] of [[-30, 0, 120], [90, 40, 90], [30, 175, 60]] as const) { const p = at(u, v); b.z.scorches.push({ x: p.x, y: p.y, r, age: 40 }); }
  b.put('wreckcart', 0, at(212, 176).x, at(212, 176).y, a + 0.6); b.put('wreckcart', 0, at(-20, 252).x, at(-20, 252).y, a + 2.2);
  for (const [u, v] of [[-150, -120], [-20, -240], [226, -190], [150, 254]] as const) { const p = at(u, v); b.brazier(p.x, p.y, 225); }
  for (let i = 0; i < 9; i++) { const p = at(b.rng.range(-60, 230), b.rng.range(-230, 230)); if (b.z.fits(p.x, p.y, 10)) b.relic(b.rng.pick(['charbeam', 'ashbed', 'remains', 'wheel'] as const), p.x, p.y); } b.wall('stonewall', b.arc(s, 318, a - 1.15, a - 0.32, 4)); b.wall('stonewall', b.arc(s, 318, a + 0.32, a + 1.15, 4));
};

/** 砦の地下牢：両脇に牢の並ぶ廊下。突き当たりに、空の釘だけが残る鍵の板。廊下に立つ檻と柱は、投げられた鎖をからめ取る。 */
const turnkey: Arena = (b, id, a) => {
  const { at, set, post } = floor(b, id, a), side = 1.5708;
  set(F.CELLBLOCK, -96, 226, side); set(F.CELLBLOCK, 112, 222, side + 0.06); set(F.CELLBLOCK, 22, -232, -side);
  set(F.KEYBOARD, 268, 6); set(F.WARDERDESK, -162, -176, -0.7); b.light(at(-150, -168).x, at(-150, -168).y, 200, 40);
  for (const [u, v] of [[-100, 123], [-26, -96], [104, 88], [92, -58]] as const) post(F.CHAINPOST, u, v, u * 0.03);
  for (const [u, v] of [[-128, -70], [-8, 132], [178, -124]] as const) post(F.CAGE, u, v, v * 0.004); set(F.CAGE_DOWN, 164, 100, 0.8, { low: true });
  for (const [u, v] of [[-162, 172], [210, 158], [128, -196], [-76, -190], [8, 176]] as const) { const p = at(u, v); b.brazier(p.x, p.y, 235); }
  footlight(b, b.stage(id));
  for (let i = 0; i < 12; i++) { const p = at(b.rng.range(-220, 220), b.rng.range(-170, 170)); if (b.z.fits(p.x, p.y, 9)) b.relic(b.rng.pick(['remains', 'candles', 'emptysack', 'blackwater'] as const), p.x, p.y); }
};

/** 丘の下の縄蔵：奥の綯い車から入口へ延びる、長い縄道。片側に干し竿、もう片側に綯い柱。櫓に吊った荷は、縄が切れれば真下へ落ちる。 */
const ropewife: Arena = (b, id, a) => {
  const { at, set, post } = floor(b, id, a), side = 1.5708;
  set(F.ROPEWHEEL, 214, -92, 0.12); set(F.MEASURES, -226, 118, 0.5 + Math.PI);
  for (const [u, v, t] of [[-120, -196, 0.06], [36, -224, -0.05], [186, 176, 0.5]] as const) set(F.HANKRACK, u, v, side + t);
  for (const [u, v] of [[-150, -56], [-52, 88], [66, -126], [148, 70]] as const) post(F.LOAD, u, v, u * 0.02, 18);
  for (const [u, v] of [[-86, -128], [22, 172], [-118, 158], [112, 8]] as const) post(F.WINDER, u, v, v * 0.03, 15); set(F.WINDER_DOWN, 58, 96, 0.9, { low: true });
  for (const [u, v, t] of [[92, 232, 0.3], [-30, 244, 1.4], [252, 74, 0.2]] as const) set(F.HEMPBALES, u, v, t);
  for (const [u, v] of [[-196, -120], [128, -178], [104, 176], [-66, 206]] as const) { const p = at(u, v); b.brazier(p.x, p.y, 235); }
  for (let i = 0; i < 10; i++) { const p = at(b.rng.range(-220, 220), b.rng.range(-190, 190)); if (b.z.fits(p.x, p.y, 9)) b.relic(b.rng.pick(['emptysack', 'sack', 'remains', 'candles'] as const), p.x, p.y); }
};

/** 剣塚の底：子どもが掘り広げた、低い穴蔵。上の野の剣が貫いた土の柱が、天井を支えている。入口の側には、値を付けた剣の売り台が並ぶ。 */
const swordchild: Arena = (b, id, a) => {
  const { at, set, post } = floor(b, id, a);
  { const p = set(F.DIGHOLE, 262, 96, 0.35); b.light(p.x, p.y, 260, 90); } set(F.NEST, 214, -128, -0.5);
  for (const [u, v] of [[-112, 92], [-52, -128], [84, 128], [128, -92], [8, 246]] as const) post(F.EARTHPIER, u, v, u * 0.05 + v, 19); set(F.EARTHPIER_DOWN, 150, 26, 1, { low: true });
  for (const [u, v, t] of [[-176, -118, 2.5], [-168, 172, 3.8], [40, -232, -1.4]] as const) post(F.SWORDRACK, u, v, t, 24); set(F.SWORDRACK_DOWN, -30, 150, 0.8, { low: true });
  for (const [u, v] of [[-206, 40], [-86, -226], [150, -186], [96, 226]] as const) { const p = at(u, v); b.brazier(p.x, p.y, 225); }
  // 拾いきれなかった剣は、奥の穴へ近いほど少ない。
  for (let i = 0; i < 26; i++) { const t = b.rng.range(0, 1), p = at(150 - t * 370, b.rng.range(-240, 240)); if (b.z.fits(p.x, p.y, 9)) b.decor('fieldhold', F.SWORDTUFT, p.x, p.y); }
};

/** 橋脚の内：人を積んだ壁が突き当たりにあり、そこから普請の途中で止まった物が残る。積みかけの切石のそばは、水が来ても乾いている。 */
const pierman: Arena = (b, id, a) => {
  const { at, set, post } = floor(b, id, a), side = 1.5708;
  set(F.WALLNICHE, 276, -14, -0.04); b.light(at(236, -14).x, at(236, -14).y, 190, 40);
  set(F.TREADCRANE, 96, -218, -0.5); { const p = set(F.SLUICE, 34, 262, side); b.light(p.x, p.y, 140, 50, [0.4, 0.62, 0.68]); }
  // 切石は四か所。隣から隣へ、水の輪が来る前に走り着ける間合いに置く。
  for (const [u, v, t] of [[-62, -116, 0.2], [-52, 106, 1.3], [118, 92, 0.5], [60, -104, 1]] as const) post(F.ASHLARS, u, v, t, 20);
  for (const [u, v, t] of [[-20, -178, 0.3], [-148, 96, -0.5], [186, -92, 0.2], [22, 196, 1.4]] as const) post(F.SHORING, u, v, t, 18); set(F.SHORING_DOWN, 196, 176, 0.7, { low: true });
  for (const [u, v] of [[-196, 60], [-60, -232], [212, 104], [-120, 200]] as const) { const p = at(u, v); b.brazier(p.x, p.y, 235); }
  // 人柱の体は切石と同じ色。真後ろに切石を積まず、手前から照らす。
  footlight(b, b.stage(id));
  for (let i = 0; i < 12; i++) { const p = at(b.rng.range(-220, 190), b.rng.range(-60, 230)); if (b.z.fits(p.x, p.y, 9)) b.relic(b.rng.pick(['blackwater', 'blackwater', 'remains', 'sack'] as const), p.x, p.y); }
};

export const FIELD_ARENAS: Readonly<Record<string, Arena>> = { warden, swordheap, rider, turnkey, ropewife, swordchild, pierman };
