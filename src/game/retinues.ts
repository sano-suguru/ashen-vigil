// 先頭の列を追って来る小勢。一晩のうちに同じ列は二度出さない。
// 主力が早く着くほど良い群れと、後ろから崩すべき列を分ける。
import type { Game } from './game';

export type Mix = readonly (readonly [string, number])[];
export interface Company {
  name: string;
  hint: string;
  mix: Mix;
  /** 主力一体分に代わる数。小さいものほど多い。 */
  size: number;
  land?: string;
  min?: number;
}

const crews = {
  rats: { name: '墓鼠', hint: '死体を食べると仲間の傷まで治る。骸を先に使え。', mix: [['rat', 4], ['zombie', 1]], size: 1.6 },
  outriders: { name: '骸の馬', hint: '馬は助走をつけて来る。走り抜けるまで道を空けろ。', mix: [['horse', 1], ['skeleton', 3]], size: 0.86 },
  standard: { name: '旗持ち', hint: '角笛を吹かせると周囲の足が速まる。旗を折れ。', mix: [['banner', 1], ['skeleton', 5]], size: 0.89, min: 3 },
  fallen: { name: '屍騎士', hint: '盾を上げたら背に回れ。下ろす時に薙いでくる。', mix: [['deadknight', 1], ['skeleton', 2]], size: 0.61, min: 6 },
  crossbow: { name: '大盾の弩兵', hint: '大盾は射た後に下がる。弦を巻く間に詰めろ。', mix: [['pavise', 1], ['skeleton', 3]], size: 0.76, min: 4 },
  chase: { name: '骸の犬', hint: '犬は柵を越えて来る。内側に油火を置け。', mix: [['dog', 3], ['horse', 1]], size: 1.08 },
  scavengers: { name: '屍喰い鴉', hint: '地上の列を追って鴉が飛ぶ。見張り台まで引き込め。', mix: [['crow', 4], ['hanged', 1]], size: 1.27 },
  highwind: { name: '石落とし', hint: '足元の影を避け、次の石を拾う隙に斬れ。', mix: [['kite', 1], ['crow', 3]], size: 0.92, land: 'high' },
  hunters: { name: '人狼', hint: '飛びかかる直前に横へ。遠くで吠えたら犬が来る。', mix: [['werewolf', 1], ['dog', 5]], size: 0.62, min: 14 },
  corpses: { name: '膨れ屍', hint: '死に際に爆ぜる。向こう側へ突き飛ばせ。', mix: [['bloated', 1], ['zombie', 2]], size: 0.82, min: 7 },
  carts: { name: '骸の荷車', hint: '荷車は走るほど速くなる。横へ抜けて背後を取れ。', mix: [['cart', 1], ['zombie', 4]], size: 0.62, min: 4 },
  breach: { name: '門破り', hint: '壁を狙って走る。横合いから体勢を崩せ。', mix: [['rammer', 1], ['zombie', 2]], size: 0.63, min: 4 },
  volleys: { name: '骸の射手', hint: '弓兵は列の後ろで止まる。射線を塞ぐか斬り込め。', mix: [['archer', 1], ['skeleton', 1]], size: 0.94, min: 3 },
  blight: { name: '迷い火', hint: '足元の印を重ねてから、穢れが残る前に離れろ。', mix: [['boglight', 1], ['hanged', 2]], size: 0.66, land: 'marsh' },
  rope: { name: '吊られ屍', hint: '縄に引かれて列に呑まれる。肩が動いたら横へ。', mix: [['hanged', 2], ['zombie', 1]], size: 0.74, min: 5 },
  lost: { name: '死霊', hint: '壁を抜けて来る。聖灯の下へ戻れ。', mix: [['wraith', 1], ['zombie', 2]], size: 0.74, min: 6 },
  holes: { name: '墓蟲', hint: '道を外れて土が動く。灯の近くで待ち受けろ。', mix: [['worm', 1], ['beetle', 2]], size: 0.79, min: 10 },
  foundry: { name: '火掻き', hint: '火掻きを倒せば、そばの火も消える。', mix: [['coal', 1], ['skeleton', 2]], size: 0.68, land: 'high' },
  choir: { name: '苦行僧', hint: 'ひざまずいて周囲を守る。祈る者から崩せ。', mix: [['penitent', 1], ['hand', 3]], size: 0.81, land: 'city' },
  skitter: { name: '骸喰い虫', hint: '骸喰い虫の背は刃を弾く。打ち砕け。', mix: [['beetle', 1]], size: 1.38, min: 6 },
} satisfies Record<string, Company>;

const followers: Record<string, readonly (keyof typeof crews)[]> = {
  herd: ['rats', 'outriders', 'standard', 'carts', 'fallen'],
  dogs: ['scavengers', 'rats', 'hunters', 'skitter'],
  breakers: ['volleys', 'standard', 'crossbow', 'foundry'],
  archers: ['chase', 'outriders', 'crossbow', 'fallen'],
  wraiths: ['rope', 'blight', 'scavengers', 'choir'],
  plague: ['rats', 'carts', 'skitter', 'holes'],
  crows: ['rats', 'chase', 'highwind', 'blight'],
  under: ['corpses', 'rats', 'rope', 'choir'],
  march: ['crossbow', 'breach', 'outriders', 'foundry'],
  hunt: ['outriders', 'scavengers', 'blight', 'highwind'],
  iron: ['breach', 'fallen', 'foundry', 'choir'],
};

export function reinforcements(g: Game, id: string, lv: number): Company[] {
  const possible: Company[] = (followers[id] ?? []).map(k => crews[k]);
  return g.rng.shuffle(possible.filter(c => (c.min ?? 1) <= lv && (!c.land || g.flags[`land:${c.land}`])));
}

/** 道は予告どおりに。二手に分かれる時も、予告に無かった出口からは来ない。 */
export function entry(kind: string, roads: number[], wave: number, unit: string, j: number): number {
  switch (kind) {
    case 'harvest':
      // 隊列の一歩外を走る鼠に陣を開かせ、反対から来た落穂拾いが袋を開ける。
      return roads[(wave + (unit === 'rat' ? 1 : 0)) % roads.length];
    case 'shoal':
      // 水を押す者と蛭は同じ道から。脇の道が開くと、飛ぶものと屍者が陸から来る。
      return roads[unit === 'boglight' || unit === 'zombie' ? roads.length - 1 : 0];
    case 'archers': // 弓兵の列へ出た時、もう一方から歩兵が灯まで通る。
      return roads[(wave + (unit === 'archer' || unit === 'pavise' ? 0 : 1)) % roads.length];
    case 'hunt':
    case 'dogs': return roads[(wave + (j & 1)) % roads.length];
    case 'march': return roads[unit === 'banner' || unit === 'deadknight' ? 0 : roads.length - 1];
    case 'wraiths': return roads[(wave + j) % roads.length];
    default: return roads[wave % roads.length];
  }
}

/** 散る屍者、束で突っ込む獣、車輪を先に出す攻城の列。時差は道を歩く秒数に合わせる。 */
export function delay(kind: string, unit: string, j: number): number {
  switch (kind) {
    case 'harvest':
      if (unit === 'rat') return 4.1 + Math.floor(j / 8) * 1.2 + (j % 8)*0.051;
      if (unit === 'pavise' || unit === 'harrow') return j*0.036;
      return j*0.094;
    case 'shoal':
      if (unit === 'leech') return 0.4 + (j % 6) * 0.11;
      if (unit === 'stilt' || unit === 'keel') return j * 0.033;
      return j * 0.12;
    case 'breakers': return j * 0.12 + (unit === 'cart' || unit === 'rammer' ? 0 : 3.7);
    case 'archers': return j * 0.1 + (unit === 'archer' || unit === 'pavise' ? 0 : 4);
    case 'dogs': return Math.floor(j / 7) * 1.6 + j % 7 * 0.05;
    case 'crows': return j * 0.14 + (unit === 'crow' ? 4.4 : 0);
    case 'plague': return j * 0.17 + (unit === 'bloated' ? 0 : 5);
    case 'under': return unit === 'worm' ? 5 + j * 0.21 : j * 0.11;
    case 'iron': return j * 0.16 + (unit === 'armor' ? 0 : 4.5);
    default: return j * 0.14;
  }
}
