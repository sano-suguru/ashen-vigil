// 穢れの元：祭壇に代わり、その場所がもともと持つ物を穢れた姿にする。
// 廃村は、穢れの元を町の種類の目印から、穢し方を落ち方から決める（二つに分けると、作るのは目印と穢し方の数だけで済む）。
// 遊んでいる間に落ちた集落の跡には町の種類がないので、最後に人が籠もる聖堂の跡を穢れの元にする。
import type { FallCause, TownKind } from './history';
import type { SpecialId } from './specials';
import type { SiteKind } from '../game/types';
import { B_FARM, B_FOREST, B_SWAMP, B_ASH, B_HIGH, B_BATTLE, type Biome } from './terrain';

export type SourceCore = TownKind | 'chapel';

export interface MiasmaSource {
  core: SourceCore;
  cause: FallCause;
  /** 呼び名（「病み死者の水車」）。 */
  name: string;
}

/** 穢れの元になる物の名（町の種類の目印の姿に合わせる。art/landmarks.ts の townmark）。 */
const CORE_NAME: Record<SourceCore, string> = {
  mill: '水車', inn: '宿', smith: '炉', market: '市の泉', abbey: '鐘楼', fort: '物見の塔',
  quarry: '滑車の櫓', charcoal: '炭焼き窯', ferry: '渡し舟', chapel: '聖堂',
};

/** 死に方の言葉。同じ落ち方の場所が並んでも同じ名にならないよう、世界の中で順に使う。 */
const CAUSE_WORDS: Record<FallCause, readonly string[]> = {
  plague: ['病み死者の', '膿んだ'],
  horde: ['骨積みの', '破られた'],
  fire: ['燻る', '焼け焦げた'],
  famine: ['鴉の', '飢え死にの'],
  abandoned: ['置き去りの', '閉ざされた'],
};

/** 穢れの元を作る。used：この世界で、同じ落ち方の穢れの元がもういくつあるか。 */
export function makeSource(core: SourceCore, cause: FallCause, used: number): MiasmaSource {
  const words = CAUSE_WORDS[cause];
  return { core, cause, name: words[used % words.length] + CORE_NAME[core] };
}

/** 落ちた集落の、最後の死因の言葉から落ち方を読む（記録に落ち方そのものは持たないので）。 */
export function causeOfFall(lastCause: string, deaths: number): FallCause {
  if (deaths === 0) return 'abandoned';
  if (/感染|病/.test(lastCause)) return 'plague';
  if (/飢え/.test(lastCause)) return 'famine';
  if (/火|焼/.test(lastCause)) return 'fire';
  if (/老衰|去った/.test(lastCause)) return 'abandoned'; // 襲われず、静かに絶えた
  return 'horde';
}

/** 調べた時の言葉：その穢れの元のまわりで何が起きたか（跡と合わせる）。 */
const CAUSE_TELL: Record<FallCause, string> = {
  plague: '移るのを恐れた生き残りが、死者を布に包んでここへ運び、積み上げた。黒い水がにじみ出ている。',
  horde: '最後に人々が立て籠もり、破られた所。積んだ家具の向こうに、骨が折り重なっている。',
  fire: '逃げ込んだ人ごと焼けた。灰はいまも燻り、焦げた骸が抱き合ったまま残っている。',
  famine: '最後の食べ物を奪い合った所。空の樽のまわりに、食い荒らされた骸が転がっている。',
  abandoned: '動けない者たちが残され、内から戸を閉ざした。鳴らし続けた鐘の綱が、まだ垂れている。',
};

export function sourceTell(src: MiasmaSource): string {
  return CAUSE_TELL[src.cause];
}

/**
 * 特別な場所・歴史の場所・墓所は、真ん中に立つ目印そのものが穢れの元。祭壇は置かない。
 * 墓所の目印は、土地で形の変わる納骨堂・霊廟。
 * 崩れた大橋は目印が川の上にあるので、鎮める所（sourceX/sourceY）だけ岸辺に置く。
 */
export function markSource(s: { kind: SiteKind }): boolean {
  return s.kind === 'special' || s.kind === 'knightgrave' || s.kind === 'origin' || s.kind === 'graveyard';
}

/** 墓所の形（土地による）。目印（landmark）のモデルの並びも、この順に特別な場所の目印の後に続く。 */
export const GRAVE_FORMS = ['rows', 'grove', 'sunken', 'ossuary', 'charred'] as const;
export type GraveForm = (typeof GRAVE_FORMS)[number];

export function graveForm(b: Biome): GraveForm {
  if (b === B_SWAMP) return 'sunken';
  if (b === B_HIGH) return 'ossuary';
  if (b === B_FOREST) return 'grove';
  if (b === B_ASH || b === B_BATTLE) return 'charred';
  return 'rows';
}

/** 墓所の名（「〇〇の墓所」の〇〇の後ろ）。 */
export const GRAVE_NAMES: Record<GraveForm, string> = { rows: '墓所', grove: '森の墓地', sunken: '沈む墓所', ossuary: '岩の納骨堂', charred: '焼けた墓所' };

/** 墓所の穢れの元の呼び名。墓所の死者の骨を納めた堂が穢れ、戸口から骨があふれている。 */
const GRAVE_SOURCE_NAME: Record<GraveForm, string> = {
  rows: '骨のあふれる霊廟', grove: '根に裂かれた霊廟', sunken: '沈みかけた霊廟', ossuary: '骨を吐く納骨堂', charred: '煤けた納骨堂',
};

/** 祭壇でなく穢れの元（町の目印・聖堂の跡・場所の目印）を持つ場所か。 */
export function hasSourceThing(s: { kind: SiteKind; source?: MiasmaSource }): boolean {
  return !!s.source || markSource(s);
}

/**
 * 穢れの元がモデル（場所の目印・町の目印）で、描く側でモデルを明るく見せる物か。丸い光は置かない。
 * 遊んでいる間に落ちた集落の聖堂の跡は建物として描くので、祭壇と同じ丸い光を残す（崩れた大橋の岸辺も）。
 */
export function litByShape(s: { kind: SiteKind; source?: MiasmaSource; x: number; y: number; sourceX: number; sourceY: number }): boolean {
  // 崩れた大橋は、目印（川の上）を明るくしても、鎮める岸辺には何もない。岸辺に丸い光を残して、鎮める所を示す。
  if (markSource(s)) return s.sourceX === s.x && s.sourceY === s.y;
  return !!s.source && s.source.core !== 'chapel';
}

/** 目印の穢れの元の呼び名（手で作った場所ごとに、死に方の言葉と物の名を組む）。 */
const MARK_SOURCE_NAME: Record<SpecialId, string> = {
  bell: '傾いだ鐘楼', gallows: '吊るし続けた絞首台', bridge: '途切れたアーチ', giant: '巨人の肋骨', lamp: '消えない灯塔',
  manor: '煙を吐く塔', swords: '破れた軍旗', hangtree: '吊られた者たちの巨木', quarry: '奈落の滑車の塔', stars: '星読みの塔',
  inn: '沈んだ宿', beacon: '消えない狼煙', knightgrave: '騎士の石棺', origin: '黒い井戸',
};

export function markSourceName(s: { kind: SiteKind; special?: string; biome?: number }): string {
  if (s.kind === 'graveyard') return GRAVE_SOURCE_NAME[graveForm((s.biome ?? B_FARM) as Biome)];
  return s.special ? MARK_SOURCE_NAME[s.special as SpecialId] : '目印';
}
