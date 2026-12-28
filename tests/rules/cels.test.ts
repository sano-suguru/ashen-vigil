// 技・当たり・飛ぶ物・残る物・予兆の絵に、何も描かれないコマがないこと。
// 太さや位置の計算が NaN になると、エラーにならずに一コマだけ絵が消える（踏み込み斬りの刃が、丸ごと描かれていなかったことがある）。
import { afterAll, expect, test, vi } from 'vitest';
import { Sheet, clearCels, type Cel } from '../../src/render/cels';
import { STEEL, STRIKES, SWINGS, type Strike } from '../../src/render/strikes';
import { BOONS, billCel, glassCel } from '../../src/render/boons';
import { guardPoint, bellCord, heels, lastBreath, liveCoals } from '../../src/render/tokens';
import { mandible } from '../../src/render/alchemy-art';
import { LOOKS } from '../../src/render/omens';
import * as HZ from '../../src/render/hazards';

afterAll(clearCels);
/** 塗られた画素の数。 */
const inked = (s: Sheet): number => { let n = 0; for (const v of s.px) if (v) n++; return n; };
function blank(name: string, k: Strike, r: number, angle = 0.4): string[] {
  const out: string[] = [];
  for (let f = 0; f < k.n; f++) {
    let n = 0;
    for (const draw of [k.ground, k.air]) if (draw) { const s = new Sheet(angle, k.reach(r), k.up, k.down ?? 0); draw(s, f, r, 1); n += inked(s); }
    if (n < 6) out.push(`${name} ${f}`);
  }
  return out;
}
test('踏み込み斬りと返し刃は、狭い間合いで斜めに向けても最後の刃先まで残る', () => {
  for (const id of ['lunge', 'riposte']) {
    const strike = STRIKES[id];
    const bad: string[] = [];
    for (const r of id === 'lunge' ? [30,34,38,46,50,60,72,84,96] : [22]) {
      for (let i = 0; i < strike.turn; i++) bad.push(...blank(`${id}/${r}/${i}`,strike,r,i*Math.PI*2/strike.turn));
    }
    expect(bad).toEqual([]);
  }
});
test('柵で止まった短い余震も、打ち払う手甲も、どの方向でも最後の動きまで残る', () => {
  const bad: string[] = [];
  for (const id of ['tremorDust','clearBlades']) {
    const k = BOONS[id];
    for (const r of id === 'tremorDust' ? [10,22,39,60] : [85]) {
      for (let i = 0; i < k.turn; i++) bad.push(...blank(`${id}/${r}/${i}`,k,r,i*2*Math.PI/k.turn));
    }
  }
  expect(bad).toEqual([]);
});
test('技と当たりと得物の振りは、どのコマにも絵がある', () => {
  const bad = [...Object.entries({ ...STRIKES, ...BOONS }).flatMap(([id, k]) => blank(id, k, 60)), ...Object.entries(SWINGS).flatMap(([id, l]) => l.flatMap((k, i) => blank(`${id}/${i}`, k, 48)))];
  expect(bad).toEqual([]);
});
test('予兆の部品は、満ちるどの段でも、縁と中のどちらかに絵がある', () => {
  const bad: string[] = [];
  for (const [id, L] of Object.entries(LOOKS)) for (let k = 0; k < 4; k++) { let n = 0; for (const edge of [true, false]) { const s = new Sheet(0.4, L.size + 4, 26); L.draw(s, k, 1, edge); n += inked(s); } if (n < 4) bad.push(`${id} ${k}`); }
  expect(bad).toEqual([]);
});
test('矢羽根と束ねた穂先が真横でも潰れず、鏃に付いた火口、聖印と腐敗の殻が混ざらない', () => {
  // 焼いた後の GPU 領域に頼らず、実際の描画に使った画素を軸の垂直方向に測る。
  clearCels();
  const bake = vi.spyOn(Sheet.prototype, 'bake');
  try {
    for (const id of ['arrow', 'boundSpears']) for (let i=0; i<32; i++) {
      const angle = i * Math.PI / 16;
      const plain = HZ.flyCel(id, 'pierce', angle, 0.1);
      const s = bake.mock.instances.at(-1);
      if (!(s instanceof Sheet)) throw new Error('画素を描いたシートが見つからない');
      const [u,v] = s.at([1,0,0]);
      const colors: readonly number[] = id === 'arrow' ? [0xe8e2d0,0xb8b09a] : STEEL;
      let lo = Infinity, hi = -Infinity;
      for (let j=0; j<s.px.length; j++) if (colors.includes(s.px[j] & 0xffffff)) {
        const d = ((Math.floor(j/s.w)-s.oy)*u - (j%s.w-s.ox)*v) / Math.hypot(u,v);
        lo = Math.min(lo,d); hi = Math.max(hi,d);
      }
      expect(hi-lo+1, `${id} ${i}`).toBeGreaterThan(id === 'arrow' ? 4 : 14);
      const tiles = new Set([plain]);
      for (const type of ['fire','holy','taint']) {
        const c = HZ.flyCel(id,type,angle,0.1);
        expect(c?.glow).toBeTruthy();
        tiles.add(c);
      }
      expect(tiles.size).toBe(4);
    }
  } finally {
    bake.mockRestore();
    clearCels();
  }
});

test('飛ぶ物・残る物・印は、どのコマにも絵がある', () => {
  const all: [string, (f: number) => Cel | null][] = [
    ...['arrow', 'greatarrow', 'foearrow', 'spear', 'shadowSpear', 'boundSpears', 'pinion', 'jaw', 'moth', 'raven', 'bone', 'quill', 'blood', 'mote', 'wick', 'shard', 'oil', 'torch', 'keg'].map((l): [string, (f: number) => Cel | null] => [l, (f) => HZ.flyCel(l, 'pierce', 0.4, f * 0.07)]),
    ...(['fire', 'rot', 'oil', 'holy', 'blood', 'caltrops', 'ghost'] as const).map((l): [string, (f: number) => Cel | null] => [`patch ${l}`, (f) => HZ.patchCel(l, 30, 1, 0.3 + f * 0.1, 1, false)]),
    ...['rune', 'snare', 'jaw', 'saw', 'bloodyJaw'].map((l): [string, (f: number) => Cel | null] => [`trap ${l}`, (f) => HZ.trapCel(l, 26, f / 7)]),
    ...['holy', 'fire', 'taint'].map((l): [string, (f: number) => Cel | null] => [`lantern ${l}`, (f) => HZ.lanternCel(l, f)]),
    ...['steel', 'holy', 'taint'].map((l): [string, (f: number) => Cel | null] => [`mark ${l}`, (f) => HZ.markCel(l, f)]),
    ...(['blade', 'cloth', 'dirt', 'leaf', 'rust', 'claw', 'cord', 'mist'] as const).map((l): [string, (f: number) => Cel | null] => [`glint ${l}`, (f) => HZ.glintCel(f % 5, l)]),
    ['鎌脚', f => mandible(0.18, f ? (f - 1) / 23 + 0.01 : -1, true)], ['沼の殻', f => mandible(f * Math.PI / 4, -1, false)],
    ['鐘綱', f => bellCord(f % 2 === 0, f*0.4)], ['残り火', f => liveCoals(f/8)], ['吐息', f => lastBreath(f/9)], ['折り返し', f => heels(f*0.4)],
    ['bill', billCel], ['glass', (f) => glassCel(f % 2 === 0, f * 9)], ['stuck', (f) => HZ.stuckCel(f)], ['影の槍', f => HZ.stuckCel(f,true)], ['迎撃', f => guardPoint(f,f%5/9)], ['smoke', (f) => HZ.smokeCel(f, f, 1)], ['fire', (f) => HZ.fireCel(f, f, 20)], ['bell', (f) => HZ.bellCel(0.4, f * 0.2)], ['keg', (f) => HZ.kegCel(0.4, f)], ['shroud', (f) => HZ.shroudCel(40, f)], ['hem', (f) => HZ.hemCel(f)], ['ward', (f) => HZ.wardCel(true, f)], ['ward back', (f) => HZ.wardCel(false, f)],
  ];
  const bad = all.flatMap(([id, make]) => Array.from({ length: 8 }, (_, f) => f).filter((f) => !make(f)).map((f) => `${id} ${f}`));
  expect(bad).toEqual([]);
});

test('戻る血の刃。短くても、縦に戻っても、血が集まってから手元へ着くまでの姿が残る', () => {
  expect(blank('雫', STRIKES['clot:martyr'], 12)).toEqual([]);
  const s = STRIKES['ray:martyr'], bad: string[] = [];
  for (const r of [8, 14, 32, 80, 145, 320, 540]) {
    for (let i = 0; i < s.turn; i += r > 160 ? s.turn / 8 : 1) bad.push(...blank(`${r}/${i}`, s, r, i * Math.PI * 2 / s.turn));
  }
  expect(bad).toEqual([]);
});
