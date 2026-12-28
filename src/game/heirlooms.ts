// かつての持ち主の仕事と、その痕跡を残す書き置き。一度読めば、拾わなくても鍛冶場で形を起こせる。
// 細工まで写せない。狙う場所を覚えた後も、現地に残る一品と同じものにはならない。
import type { Game } from './game';
import { UNIQUES } from './uniques';

export interface Trace { id: string; place: string; note: string; line: string }
const at = (id: string, place: string, note: string, line: string): Trace => ({ id, place, note, line });
export const TRACES: readonly Trace[] = [
  at('furrow', 'orchard', 'orchard-row', '根に食い込んだままの刃。刃先を伝って、黒い油が溝にしたたる。'),
  at('winter', 'beehives', 'bee-chair', '椅子の背に括った小さな巣桶。焼けた杖を差し込むと、中で羽音がした。'),
  at('wellchain', 'drywell', 'well-rope', '井戸蓋から抜いた剣の先にも鉤がある。釣瓶の底に溜まっていたのは歯だ。'),
  at('poacher', 'sheepfold', 'shep-bell', '鈴を鳴らさずに外せるよう、人差し指の先に細い鉤が縫ってある。'),
  at('murder', 'gallows', 'gallows-pit', '弓弦に編んだ髪を鴉がつつく。引いてやると離れて、穴の縁に並んだ。'),
  at('pestle', 'gallowsmid', 'gallowsmid-b', '横穴に並んで続く二本の溝。片方は臼の幅だ。もう片方は、底に爪が残っている。'),
  at('hoarse', 'fort', 'fort-order', '角笛の欠けた吹き口に、折れた前歯が深く食い込んでいる。'),
  at('hedge', 'swords', 'swords-list', '剣の列の尽きた先に、茨の枯れた槍垣。'),
  at('tether', 'wagonyard', 'wagon-first', '荷車から伸びた綱は、手袋の掌に縫いつけた小さな滑車を通る仕掛けだ。手を開くと、綱が戻ってくる。'),
  at('slick', 'cellars', 'wine-count', '指輪の石を起こすと、裏に火打ち金。'),
  at('magazine', 'bridge', 'bridge-fire', '鍵の包み紙は煤けた通行証だ。御車を引く馬に限り、帰りの橋賃を免ずるとある。'),
  at('crown', 'barrows', 'barrow-name', '門の方へ傾けると、冠に植えた歯がかたかたと鳴り出す。'),
  at('lychkey', 'shutvillage', 'shut-door', '戸板から抜いた閂に墓地の紋。内からも外からも爪で削られている。'),
  at('procession', 'sunkway', 'sunk-boots', 'つま先に打った小さな蹄鉄は、棺を担ぐ者の印だ。'),
  at('weather', 'marsh', 'marsh-dike', '半ば泥に埋もれた番人の顎の下で、雨粒が銀の皿を打つ。溢れた水は襟の中へ。'),
  at('vigil', 'watchpost', 'watch-fire', '長い芯が煤を被っている。掻き出してみると、小屋からは見えない所にも火を灯していた。'),
  at('moths', 'candlehouse', 'candle-ten', '輪を抜いた蝋燭だけ、蛾が離れた。'),
  at('thorncoat', 'tree', 'tree-letter', '枝に掛かった法衣をほどく。裏地に縫い込まれた棘は、肩のあたりで骨を巻いている。'),
  at('leechring', 'eelhouse', 'eel-rope', '銀の輪が浮いている。網を入れた。底へ逃げた。'),
  at('bogheart', 'singinghole', 'sing-wall', '歌を彫った岩から、少しずつ血がにじむ。指を当てると、手首にもうひとつ脈を感じる。'),
  at('ballast', 'inndeep', 'id-boat', '瀬に埋まった大錨の爪に、白い海の貝がびっしりとついている。'),
  at('heel', 'windgraves', 'wind-flag', 'きつく畳んだ旗の芯は、踵に鳥の骨を仕込んだ長靴だった。'),
  at('anvil', 'foundry', 'found-mold', '木槌で叩いても音がしない。金床の印が入った鉄靴で床を踏んだ。鐘が鳴った。'),
  at('kiln', 'kilnunder', 'kiln-bread', '窯の奥から、パンを掴んだままの鉄の手甲が出てきた。'),
  at('pyrewalk', 'high', 'high-pyre', '風下へ逃げた足跡が焼き場へ戻ってくる。戻る方には、底鋲の跡がない。'),
  at('mirror', 'tower', 'tower-lock', '手甲に嵌めた鏡を覗くと、背後の戸が少し開いている。'),
  at('lastmeal', 'manormid', 'manormid-a', '皿は四十、匙は四十一。余った一本の先だけが青い。'),
  at('ribcage', 'valleymid', 'valleymid-a', '鎧の内張りに肋骨を通した鎖。息を吸うと先に広がる。'),
  at('charnel', 'crypt', 'crypt-list', '鍵を半回し。他の棺からも、かちり、かちりと順に音がした。'),
  at('pall', 'laundry', 'wash-line', '干し綱から下ろすと、首を通す所がある。襟を折り返すと埋葬の日付。違う色の糸で何度も縫い直してある。'),
  at('handbell', 'hospice', 'hosp-bed', '寝台の柵から、舌のない呼び鈴が下がっている。揺らした。廊下で靴が鳴る。'),
  at('roll', 'namestore', 'name-shelf', '兜の内に糊で固めた紙の層。湿らせて剥ぐと、古い名の脇に、誰と並んで立ったかまで記してある。'),
  at('ringer', 'underbells', 'bell-rope', '綱の切れ端は、手甲の指に食い込んだままだ。'),
  at('longnail', 'coffinshop', 'coffin-size', '台に残った長釘は、棺を通り抜けて床の下まで届いていた。'),
  at('twin', 'tannery', 'tan-hide', '革鎧の縫い目に指を入れて抜いた。指の影がまだ床に縫い付けられている。'),
];
export const traceOf: Record<string, Trace> = Object.fromEntries(TRACES.map(t => [t.id, t]));
export const beside: Record<string, Trace> = Object.fromEntries(TRACES.map(t => [t.note, t]));

export function traced(g: Game, id: string): boolean {
  const u = UNIQUES[id];
  if (!u) return false;
  return g.found.has(id) || !!(u.boss ? g.flags[`known:${u.boss}`] : g.flags[`read:${traceOf[id].note}`]);
}
