// これまでの早送りで見せる、昔の集落の姿（設計書 §33 の 31・C3b の続き）。
// 世界が始まってから建った建物は、建った日（builtDay）から見せる。世界の一日目より前のことは誰も記録していないので、
// 一日目にあった建物を「真ん中の古い物から外の新しい物へ」と順に建ったことにして、昔ほど小さな集落に見せる（ユーザーと決めた）。
// ここは画面を持たない決まりだけ（描く時に main.ts が建物の一覧を差し替える）。
import type { Game } from './game';
import type { Building, BuildingType, Settlement } from './types';
import { AGE_DAYS } from './time';
import { isWall } from './buildings';

/** 一日目の集落が、何年かけて今の姿まで育ったことにするか（一つの世代ほど）。 */
export const PAST_YEARS = 30;

/**
 * 建った順の重み（小さいほど古い）。聖堂を囲んで家が建ち、井戸と畑、倉と鍛冶場、見張りと篝火、最後に柵、石壁の順。
 * 柵や石壁は輪ごとにまとめて建つので、距離や揺らぎを足さない。
 */
const AGE_WEIGHT: Record<BuildingType, number> = {
  chapel: -10, graveplot: 0.05, house: 0, well: 0.1, farm: 0.2, noticeboard: 0.3, storehouse: 0.35, smithy: 0.4,
  ashstele: 0.45, watchtower: 0.55, brazier: 0.55, palisade: 0.7, palisade_gate: 0.7, stonewall: 1.1, stonewall_gate: 1.1,
  cathedral: -10, citywall: 1.1, walltower: 1.1, citygate: 1.1, townhouse: 0, markethall: 0.3, fountain: 0.1, stall: 0.3, sanctumwall: 1.1, oratory: -1, belltower: -1, saint: 0, ossuary: -1, cryptgate: 0, tomb: 0, barricade: 0.3, gibbet: 0.3, grandstair: 0, colossus: -1, colonnade: 0, wayshrine: 0, pyre: 0.3, // 聖都の試作
  hedge: 0.35, // 柵を立てる前の数人の村が、家の後にめぐらす
  fencestep: 1.05, // 柵が叩かれた後に足すので、柵より後（石壁よりは前）
  handcart: 0.15, // 開拓者が引いてきて、倉庫か礼拝堂が建つまで置く
  burnthouse: -9, wreckcart: -9, wallstub: -9, deadstock: -9, // 落ちた町の跡（集落を開く前からある）
};

/** 0..1 の揺らぎ（建物ごとに決まる）。 */
function jitter(id: number): number {
  const x = Math.sin(id * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

/**
 * 一日目からある建物の、建った順（0 がいちばん古く、1 が一日目の直前）。聖堂はいつも 0。
 * 家などは集落の真ん中に近いほど古い（真ん中から外へ広がった）。同じ種類・同じ距離でも少し前後する。
 */
export function pastRanks(s: Settlement, bs: Building[]): Map<number, number> {
  let far = 1;
  for (const b of bs) far = Math.max(far, Math.hypot(b.x - s.x, b.y - s.y));
  const score = (b: Building) => {
    const w = AGE_WEIGHT[b.type];
    // 柵と石壁は、ほかのどの建物（距離と揺らぎを足しても 1.25 まで）よりも後に建つ。
    if (isWall(b.type)) return 1 + w + (b.ring ?? 0) * 0.05 + (b.ringLv ?? 0) * 0.1;
    return w + (Math.hypot(b.x - s.x, b.y - s.y) / far) * 0.5 + jitter(b.id) * 0.2;
  };
  const sorted = bs.map((b) => ({ b, k: score(b) })).sort((a, c) => a.k - c.k);
  const out = new Map<number, number>();
  const n = Math.max(1, sorted.length - 1);
  // 同じ重みの物（同じ輪の柵）は同じ順にする。
  let prevK = NaN, prevR = 0;
  sorted.forEach(({ b, k }, i) => {
    const r = b.type === 'chapel' ? 0 : k === prevK ? prevR : i / n;
    out.set(b.id, r);
    prevK = k;
    prevR = r;
  });
  return out;
}

/** 一日目からある建物が建ったことにする日。 */
function pastDay(rank: number): number {
  return 1 - (1 - rank) * PAST_YEARS * AGE_DAYS;
}

/**
 * 建物ごとに、景色に現れる日（これまでの早送りの初めに一度だけ作る）。
 * 世界が始まってから建った物は建った日、世界が始まってから開かれた集落の物は開かれた日、一日目からある物は建った順から決めた日。
 * まだ建てている途中の物は、昔の景色には出さない（いまの景色にだけ出る）。
 */
export function pastPlan(g: Game): Map<number, number> {
  const plan = new Map<number, number>();
  for (const s of g.settlements) {
    const bs = [...g.bOf(s), ...g.gone.filter((b) => b.sid === s.id)];
    const ranks = pastRanks(s, bs.filter((b) => b.builtDay == null));
    for (const b of bs) {
      // 一日目からある聖堂は、どの昔にもある（集落は聖堂のまわりにできた）。
      const first = b.type === 'chapel' ? -Infinity : pastDay(ranks.get(b.id) ?? 0);
      const at = b.progress < 1 ? Infinity : b.builtDay ?? (s.foundedDay > 1 ? s.foundedDay : first);
      plan.set(b.id, at);
    }
  }
  return plan;
}

/** 鍛冶場の、日 day の段（段のない建物は、いまのまま）。 */
function pastTier(b: Building, day: number): number | undefined {
  if (b.tier == null || !b.tierDays) return b.tier;
  let n = b.tier;
  for (const d of b.tierDays) if (d > day) n--;
  return Math.max(1, n);
}

/** 建物 b の集落が、日 day までに落ちていたか（これまでの早送りで、落ちた後の年の集落は壊れたまま、灯りも煙もない）。 */
export function fellBy(g: Game, b: Building, day: number): boolean {
  const s = g.settlement(b.sid);
  return !!s?.fallen && (s.fallenDay ?? -Infinity) <= day;
}

/**
 * 日 day の景色に描く建物の一覧（今の建物の中から、その日にもう建っていた物）。
 * 取り払われた物（Game.gone）は、取り払われる前の年に描く。墓地と灰の碑は、その日までに葬られた人の数で描く。
 * いつ壊れ・傷んだかは記録していないので、昔の景色では壊れも傷みもない姿で描く（いまの年になった時に、いまの姿に戻る）。
 * ただし落ちた後の年の集落は、壊れた姿のまま。どれもコピーを返し、元の建物は変えない。
 */
export function buildingsAt(g: Game, plan: Map<number, number>, day: number): Building[] {
  // いまの年（早送りの終わり）は、いまの景色そのまま（建てている途中の物も）。
  if (day >= g.clock.day) return g.buildings;
  // 騎士（-1）や名の分からない骨（-2）は葬った日が分からないので、昔の景色には出さない（いまの年に現れる）。
  const by = (ids: number[]) => ids.filter((id) => id >= 0 && (g.resident(id)?.deathDay ?? -Infinity) <= day);
  const out: Building[] = [];
  for (const b of g.buildings) {
    if ((plan.get(b.id) ?? -Infinity) > day) continue;
    const graves = b.graves?.length ? by(b.graves) : b.graves;
    const names = b.names?.length ? by(b.names) : b.names;
    // 落ちた後の年の集落は、いまの壊れた姿のまま（灯りも灯らない）。
    const worn = !fellBy(g, b, day) && (b.broken || b.hp < b.maxHp || !!b.emptyDays || b.clawedDay != null);
    // 鍛冶場の段と壁の継ぎはぎは、その年までに増えた分だけ（増えた日を記録している）。
    const tier = pastTier(b, day), patched = !!b.patched && (b.patchedDay ?? -Infinity) <= day;
    if (graves?.length === b.graves?.length && names?.length === b.names?.length && !worn && !b.upgrade && tier === b.tier && patched === !!b.patched) { out.push(b); continue; }
    out.push(worn
      ? { ...b, graves, names, tier, patched, upgrade: undefined, plug: undefined, broken: false, hp: b.maxHp, emptyDays: 0, clawedDay: undefined }
      : { ...b, graves, names, tier, patched, upgrade: undefined });
  }
  // 取り払われた物は、取り払われる前の年に描く。
  for (const b of g.gone) {
    if ((plan.get(b.id) ?? -Infinity) > day || b.goneDay! <= day) continue;
    const graves = b.graves && by(b.graves), names = b.names && by(b.names);
    const tier = pastTier(b, day), patched = !!b.patched && (b.patchedDay ?? -Infinity) <= day;
    out.push(fellBy(g, b, day) ? { ...b, graves, names, tier, patched, upgrade: undefined, plug: undefined } : { ...b, graves, names, tier, patched, upgrade: undefined, plug: undefined, broken: false, hp: b.maxHp, emptyDays: 0, clawedDay: undefined });
  }
  return out;
}
