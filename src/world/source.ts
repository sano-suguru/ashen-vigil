// 穢れの元（設計書 §51）：祭壇に代わり、その場所がもともと持つ物を穢れた姿にする。
// 廃村は、穢れの元を町の種類の目印から、穢し方を落ち方から決める（二つに分けると、作るのは目印と穢し方の数だけで済む）。
// 遊んでいる間に落ちた集落の跡には町の種類がないので、最後に人が籠もる聖堂の跡を穢れの元にする。
import type { FallCause, TownKind } from './history';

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

/** 死に方の言葉。同じ落ち方の場所が並んでも同じ名にならないよう、世界の中で順に使う（§15 の 4）。 */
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

/** 落ちた集落の、最後の死因の言葉から落ち方を読む（設計書 §51。記録に落ち方そのものは持たないので）。 */
export function causeOfFall(lastCause: string, deaths: number): FallCause {
  if (deaths === 0) return 'abandoned';
  if (/感染|病/.test(lastCause)) return 'plague';
  if (/飢え/.test(lastCause)) return 'famine';
  if (/火|焼/.test(lastCause)) return 'fire';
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
