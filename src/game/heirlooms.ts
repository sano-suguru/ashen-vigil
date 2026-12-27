// かつての持ち主の仕事と、その痕跡を残す書き置き。一度読めば、拾わなくても鍛冶場で形を起こせる。
// 細工まで写せない。狙う場所を覚えた後も、現地に残る一品と同じものにはならない。
import type { Game } from './game';
import { UNIQUES } from './uniques';

export interface Trace { id: string; place: string; note: string; line: string }
const at = (id: string, place: string, note: string, line: string): Trace => ({ id, place, note, line });
export const TRACES: readonly Trace[] = [
  at('furrow', 'orchard', 'orchard-row', '三列目の浅い溝に、鋤を打ち直した刃が噛んでいる。樹の根はそこで途切れる。'),
  at('poacher', 'sheepfold', 'shep-bell', '鈴を鳴らさずに外せるよう、人差し指の先に細い鉤が縫ってある。'),
  at('murder', 'gallows', 'gallows-pit', '鴉の止まる弦には、死刑囚の髪を撚り込んだ。結い方でどこの村の女か知れたという。'),
  at('hoarse', 'fort', 'fort-order', '退却の合図は短く二度。角の縁が欠け、下の歯が一本はまったままだ。'),
  at('hedge', 'swords', 'swords-list', '三行ぶんの間を稼いだのは槍兵だ。穂の根元に、血で黒くなった茨が絡む。'),
  at('tether', 'wagonyard', 'wagon-first', '荷押しの革手袋には帰り綱を巻く車が三つ。火傷をしたのは、手を放した者だ。'),
  at('slick', 'cellars', 'wine-count', '樽の印を削った跡に商人の指輪が落ちていた。石座の裏に火打ち金を仕込んである。'),
  at('magazine', 'bridge', 'bridge-fire', '火薬庫の鍵に焦げた紙が巻いてある。読める印は、通行料を免じる軍の割印だけだ。'),
  at('crown', 'barrows', 'barrow-name', '塚の外で七つの顎骨を輪につないだ。八人目が門をくぐると、歯が一斉に鳴った。'),
  at('lychkey', 'shutvillage', 'shut-door', '戸板から抜いた閂に墓地の紋。内からも外からも爪で削られている。'),
  at('procession', 'sunkway', 'sunk-boots', '沼を向いた靴底に小さな蹄鉄が打ってある。先頭の棺を担ぐ者の印だ。'),
  at('weather', 'marsh', 'marsh-dike', '堤の番は雨粒を銀の皿に受けた。首に下げた皿には、死ぬまでに溜まった水の線がある。'),
  at('vigil', 'watchpost', 'watch-fire', '三本の枝を足した燭台だ。小屋からは見えない側に、六本目の芯が立つ。'),
  at('moths', 'candlehouse', 'candle-ten', '店の勘定は銀貨十枚。釣りに出した銅の輪を、蛾が幾重にも包んでいた。'),
  at('thorncoat', 'tree', 'tree-letter', '折れた枝の裂け目から法衣の裾が出ている。裏地に縫い込んだ棘の列は肩まで続く。'),
  at('leechring', 'eelhouse', 'eel-rope', '引き揚げの朝、水面に銀の輪だけが浮いた。網を入れると底へ逃げた。'),
  at('bogheart', 'singinghole', 'sing-wall', '節を指でなぞると、岩の奥で何かが脈を打つ。削り取った欠片も同じ間を刻む。'),
  at('ballast', 'inndeep', 'id-boat', '川舟には重すぎる錨だ。柄に、海沿いの港で使われる深さの目盛りが切ってある。'),
  at('heel', 'windgraves', 'wind-flag', '風に旗を取られた騎士が片足で追った。残った靴の踵に、鳥の骨で作ったばねが見える。'),
  at('anvil', 'foundry', 'found-mold', '鋳場の金床をひとつ溶かして作った。歩くたび、鋳型の底の空気が震える。'),
  at('kiln', 'kilnunder', 'kiln-bread', 'パンを窯の奥まで押し込んだ跡だ。炭になった掌の下に、鉄の指がもう一揃いある。'),
  at('pyrewalk', 'high', 'high-pyre', '風下へ逃げた足跡が焼き場へ戻ってくる。戻る方には、底鋲の跡がない。'),
  at('mirror', 'tower', 'tower-lock', '鏡師は素手を使わなかった。手甲に残る切子は、どれも内側に空を映している。'),
  at('lastmeal', 'manormid', 'manormid-a', '皿は四十、匙は四十一。余った一本の先だけが青い。'),
  at('ribcage', 'valleymid', 'valleymid-a', '胸骨を外すと、中にもう一人分の肋骨。継ぎ目に目の細かい鎖が通してある。'),
  at('charnel', 'crypt', 'crypt-list', '鍵の歯を削って、棺ごとに合うようにした。一本回すと、奥の列まで蓋が動く。'),
  at('pall', 'laundry', 'wash-line', '乾かぬ布の端に、埋葬の日付が重なっている。最も古い日付は袖の内側だ。'),
  at('handbell', 'hospice', 'hosp-bed', '六番の寝台に真鍮の呼び鈴が残る。舌を抜いてあるのに看護人が戸を叩いた。'),
  at('roll', 'namestore', 'name-shelf', '兜に貼られた名簿を剥がすと、その下にも名簿。左右の縁に古い槍の傷がある。'),
  at('ringer', 'underbells', 'bell-rope', '鐘守の手甲に短い綱が結わえてある。床に倒れたままでも指二本で引ける長さだ。'),
  at('longnail', 'coffinshop', 'coffin-size', '代金代わりに預かった長釘が一本。棺を三つ重ねても、穂が出る。'),
  at('twin', 'tannery', 'tan-hide', '札を削った刃の跡が鎧にも続いている。傷口を縫ってあるのは、床に落ちた影の方だ。'),
];
export const traceOf: Record<string, Trace> = Object.fromEntries(TRACES.map(t => [t.id, t]));
export const beside: Record<string, Trace> = Object.fromEntries(TRACES.map(t => [t.note, t]));

export function traced(g: Game, id: string): boolean {
  const u = UNIQUES[id];
  if (!u) return false;
  return g.found.has(id) || !!(u.boss ? g.flags[`known:${u.boss}`] : g.flags[`read:${traceOf[id].note}`]);
}
