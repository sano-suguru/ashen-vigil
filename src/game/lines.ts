// 住民の名前とつぶやき。崩壊後の世界に合わせて書き下ろしたもの。
import type { Job } from '../art/kinds';
import type { Rng } from '../core/rng';

export const MALE_NAMES = [
  'ハインツ', 'ヨハン', 'ゴットフリート', 'ルーカス', 'マティアス', 'オスヴァルト', 'ベルント', 'コンラート', 'ディートマル', 'エミール',
  'フリッツ', 'グスタフ', 'ヘルマン', 'イーヴォ', 'ヤコプ', 'クレメンス', 'ルドルフ', 'ニクラス', 'オットー', 'パウル',
  'ラインハルト', 'ジーモン', 'テオ', 'ウルリヒ', 'ヴァルター', 'アルブレヒト', 'ブルーノ', 'カスパー', 'リーンハルト', 'ゼップ',
];
export const FEMALE_NAMES = [
  'マルタ', 'エルザ', 'ゲルトルート', 'アンナ', 'ブリギッテ', 'クララ', 'ドロテア', 'エーディト', 'フリーダ', 'グレーテ',
  'ヘドヴィヒ', 'イルゼ', 'ユッタ', 'カタリーナ', 'リーゼル', 'マグダ', 'ネーレ', 'オティリエ', 'ローザ', 'ゾフィー',
  'テクラ', 'ウルスラ', 'ヴェローナ', 'アガーテ', 'ベルタ', 'ツェツィーリエ', 'エメリヒ', 'ハンナ', 'イダ', 'ミナ',
];

export const JOB_NAMES: Record<Job, string> = {
  farmer: '農夫',
  gatherer: '採集人',
  hunter: '狩人',
  carpenter: '大工',
  blacksmith: '鍛冶屋',
  priest: '司祭',
  watchman: '見張り',
  gravekeeper: '墓守',
  herbalist: '薬師',
  peddler: '行商人',
  bellringer: '鐘つき',
  exorcist: '祓い手',
  knight: '騎士',
  none: '',
};

export function personLabel(age: number, job: Job, sex: 'm' | 'f'): string {
  if (age < 15) return sex === 'm' ? '少年' : '少女';
  if (job === 'none') return age >= 55 ? '老人' : '村人';
  return JOB_NAMES[job];
}

/** 集落の騎士についての言葉。その集落に騎士がいる時だけ言う（§31）。 */
const KNIGHT_HERE_LINE = '騎士様がいなければ、とうに終わっていた。';
/** 主人公が戦えることを前提にした見張りの言葉。主人公が騎士か、「戦う」がその見張りより高い時だけ言う（§31）。 */
const SPEAR_LINE = '槍はあんたほど上手くは振れないがね。';
/** 子ども・老人が主人公にせがむ言葉。{you} を主人公の呼び方に替える（§31）。 */
const TALES_LINE = '{you}、外の話を聞かせて。';

const COMMON_DAY = [
  '今日も鐘が鳴った。まだ生きてる。',
  '井戸の水が冷たい。昔と変わらないのはそれだけだ。',
  '日が高いうちに、できることをしておかないと。',
  '昨日の夜の音が、まだ耳に残ってる。',
  KNIGHT_HERE_LINE,
  '空が灰色だ。灰が降ってたあの年を思い出す。',
  '前は市が立つ日があったんだよ。信じられるかい。',
  '腹が減った。でも、文句を言える身でもない。',
  '柵の向こうは見ないようにしてる。',
  '祈ったところで、と思う日もある。それでも祈る。',
];
const COMMON_NIGHT = ['扉に閂を。早く。', '灯りを絶やすな。', '…聞こえる。外を何かが歩いてる。', '朝まで、朝までだ。'];
const HUNGRY = ['腹が鳴って眠れない。', '蓄えはあとどれだけある？', 'パンの匂いを忘れそうだ。'];
const HURT = ['傷が熱い。', '司祭様に診てもらわないと。', '腕が上がらない…'];
const GRIEF = ['あいつの分まで生きる。そう決めた。', '墓に花を。せめてそれくらいは。', '昨日まで隣にいたのに。'];

const JOB_LINES: Record<Job, string[]> = {
  farmer: ['土はまだ死んでない。', '冬が来る前に刈り取らないと。', '鍬が重い。土が重い。'],
  gatherer: ['森の奥には行かない。行けば戻れない。', '良い木だ。柵の杭になる。', '石は裏切らない。'],
  hunter: ['鹿の足跡だ。新しい。', '獣は死者を嗅ぎ分ける。賢いもんだ。', '矢はあと何本残ってたか。'],
  carpenter: ['釘が足りない。木の楔で間に合わせる。', '壊されたら、また建てる。それだけだ。', '柵はまだ薄い。'],
  blacksmith: ['鉄があれば、もっと打てるのに。', '火は絶やさない。'],
  priest: ['弔いを忘れてはならぬ。死者は待ってはくれぬ。', '主よ、この小さな灯を守りたまえ。', '傷を見せなさい。'],
  watchman: ['持ち場を離れるわけにはいかない。', SPEAR_LINE, '今夜も長くなる。'],
  gravekeeper: ['墓は眠る者の家だ。荒れていては、眠れまい。', '土の下の者たちとは、もう長い付き合いだ。', '皆、わしを避けて通る。それでいい。'],
  herbalist: ['沼の葉は苦いほど効く。', 'この葉を煎じれば、もう一人救える。', '霧の朝は摘みに出ない。帰り道が分からなくなる。'],
  peddler: ['向こうの村は塩が足りない。こっちは木が余ってる。', '道の上で夜を迎えるのが、一番怖い。', '次に戻る時、皆が生きていればいいが。'],
  bellringer: ['鐘が鳴れば、皆が戸を閉める。それが私の務めだ。', '鳴らせば、死者にも聞こえる。分かっていても鳴らす。', '縄の手触りで、明日の天気が分かる。'],
  exorcist: ['穢れは触れた者に移る。だから祓い手は長生きしない。', '骨の声を聞け。弔ってほしいと言っている。', '香の煙が絶えぬうちに。'],
  knight: ['誓ったのは、この柵の内の者たちにだ。', '夜は長い。だが、立っているのが務めだ。', '剣は聖堂からの預かり物だ。'],
  none: [TALES_LINE, 'お母さんが、柵に近づくなって。', '膝が痛む。年だねえ。'],
};

export interface LineContext {
  job: Job;
  age: number;
  night: boolean;
  hungry: boolean;
  hurt: boolean;
  grieving: boolean;
  /** その集落ならではの言葉（土地・性格・近くの歴史。設計書 §17）。 */
  local?: string[];
  /** 話し手の集落に騎士がいるか（主人公が誓っていれば主人公も数える）。 */
  knightHere?: boolean;
  /** 話しかけている主人公（§31）。無ければ、主人公に触れる言葉は言わない。 */
  hero?: {
    /** 住民が呼びかける時の呼び方（騎士なら「騎士様」、そうでなければ名前）。 */
    call: string;
    /** 騎士か、「戦う」が話し手より高いか。 */
    outfights: boolean;
  };
}

/** その場で言える言葉だけに絞り、主人公の呼び方を入れる（§31）。 */
function usable(list: string[], c: LineContext): string[] {
  const out: string[] = [];
  for (const line of list) {
    if (line === KNIGHT_HERE_LINE && !c.knightHere) continue;
    if (line === SPEAR_LINE && !c.hero?.outfights) continue;
    if (line === TALES_LINE) {
      if (c.hero) out.push(line.replace('{you}', c.hero.call));
      continue;
    }
    out.push(line);
  }
  return out;
}

export function pickLine(rng: Rng, c: LineContext): string {
  if (c.night) return rng.pick(COMMON_NIGHT);
  if (c.hurt && rng.chance(0.6)) return rng.pick(HURT);
  if (c.hungry && rng.chance(0.6)) return rng.pick(HUNGRY);
  if (c.grieving && rng.chance(0.5)) return rng.pick(GRIEF);
  if (c.local?.length && rng.chance(0.35)) return rng.pick(c.local);
  if (rng.chance(0.5)) {
    const job = usable(JOB_LINES[c.age < 15 || c.age >= 60 ? 'none' : c.job], c);
    if (job.length) return rng.pick(job);
  }
  return rng.pick(usable(COMMON_DAY, c));
}

/** 流れ者の身の上。 */
export const WANDERER_STORIES = [
  '南の町が落ちた。逃げてきたのは私だけだ。',
  '巡礼の途中で一行がやられた。ここに灯りが見えたんだ。',
  '粉挽きの村の生き残りだ。もう帰る場所はない。',
  '傭兵をしていた。雇い主はみんな死んだ。',
  '森で三月、獣のように生きてきた。',
  '修道院から来た。祈る者はもう、私しか残っていない。',
  '家族を探して歩いている。…いや、もう探していないのかもしれない。',
  '川沿いに北から下ってきた。上流の村はもう誰もいない。',
];
