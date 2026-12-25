// 農地と古戦場の、主の間。物の形は fieldhold（world/land/fieldhold.ts・art/land/fieldhold.ts）。
import type { Arena } from './index';
import type { Build, Pt } from '../site';
import type { Prop } from '../../zone';
import { FIELDHOLD as F } from '../../land/fieldhold';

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
  [0.62, 2.3, 3.84, 5.5].forEach((q0, i) => { for (let k = 0; k < (i === 1 ? 3 : 2); k++) { const q = q0 + k * 0.3 - (i % 2) * 0.12, p = pol(q, 165 + k * 88 + i * 9); b.put('fieldhold', F.BLADEWALL, p.x, p.y, q + 1.2 - k * 0.25, { breaks: F.BLADEWALL_DOWN, r: 24 }); } });
  b.put('landmark', 6, pol(4.42, 300).x, pol(4.42, 300).y, 0);
  for (const [q, d] of [[1.02, 345], [3.5, 356], [5.1, 236], [0.28, 372]] as const) { const p = pol(q, d); b.put('fieldhold', F.STANDARD, p.x, p.y, q); }
  for (const [q, d] of [[2.86, 292], [5.95, 300], [2.62, 216]] as const) { const p = pol(q, d); b.put('fieldhold', F.HELMCAIRN, p.x, p.y, q * 2); }
  for (const [q, d] of [[0.95, 226], [2.05, 352], [4.0, 206], [5.72, 392]] as const) { const p = pol(q, d); b.brazier(p.x, p.y, 230); }
  // 塚に近いほど密に、同じ渦に沿って小さな剣が刺さる。
  for (let i = 0; i < 74; i++) { const t = b.rng.range(0, 1), q = (i % 4) * 1.571 + 0.62 + t * 1.15 + b.rng.range(-0.22, 0.22), p = pol(q, 115 + t * t * 330); if (b.z.fits(p.x, p.y, 8)) b.decor('fieldhold', F.SWORDTUFT, p.x, p.y); }
};

export const FIELD_ARENAS: Readonly<Record<string, Arena>> = { warden, swordheap };
