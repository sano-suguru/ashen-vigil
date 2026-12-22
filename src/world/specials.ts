// 手で作った特別な場所（設計書 §16・§17）。12 か所のうち、世界ごとに 4 か所（ときどき 3 か所か 5 か所）を置く（設計書 §3）。
// ほかに、始まる前の歴史から必ず置く場所が 2 つ（名のある騎士の墓・疫病の出どころ）。
// それぞれ固有の形（目印のモデル）・祭壇の主・言い伝え・報酬を持つ。
import type { UndeadKind } from '../art/kinds';
import { B_FARM, B_FOREST, B_SWAMP, B_ASH, B_HIGH, B_BATTLE, type Biome } from './terrain';

export type SpecialId =
  | 'bell' | 'gallows' | 'bridge' | 'giant' | 'lamp' | 'manor' | 'swords' | 'hangtree' | 'quarry' | 'stars' | 'inn' | 'beacon'
  | 'knightgrave' | 'origin';

export type Rarity = 'common' | 'uncommon' | 'rare';
export const RARITY_WEIGHT: Record<Rarity, number> = { common: 6, uncommon: 3, rare: 1 };
export const RARITY_NAMES: Record<Rarity, string> = { common: 'よくある', uncommon: 'たまに', rare: 'まれ' };

export type RelicId = 'headsman' | 'ribshield' | 'bannermail' | 'knightsword' | 'lostshield';
export type BlessingId = 'bell' | 'bridge' | 'lamp' | 'hangtree' | 'quarry' | 'beacon';

export interface BossDef {
  name: string;
  hp: number;
  dmg: number;
  speed: number;
  /** 半分を切った時に呼ぶ配下。 */
  summon: UndeadKind;
  summonN: number;
  /** 骸骨兵のような構え（崩さないと斬れない）。 */
  guard?: number;
  /** 描く大きさ。 */
  scale: number;
  /** ドット絵の色合い（掛ける色と、足す色）。 */
  tint: [number, number, number];
  glow?: [number, number, number];
}

export interface SpecialDef {
  id: SpecialId;
  name: string;
  /** 合う土地（川の上は 'river'）。 */
  biomes: (Biome | 'river')[];
  rarity: Rarity;
  r: number;
  boss: BossDef;
  reward: { kind: 'gear'; relic: RelicId } | { kind: 'blessing'; id: BlessingId } | { kind: 'record'; iron?: number; food?: number; stars?: boolean };
  /** 報酬の一言（手帳と浄化の時に出す）。 */
  rewardText: string;
  /** 言い伝え。{town} は近くの滅んだ町、{knight} は名のある騎士。 */
  lore: string;
  /** 浄化した時にわかる続き。 */
  after: string;
}

export const SPECIALS: Record<Exclude<SpecialId, 'knightgrave' | 'origin'>, SpecialDef> = {
  bell: {
    id: 'bell', name: '鐘の沈んだ修道院', biomes: [B_SWAMP], rarity: 'uncommon', r: 140,
    boss: { name: '溺れた鐘守り', hp: 1.0, dmg: 1.0, speed: 0.9, summon: 'zombie', summonN: 3, scale: 1.1, tint: [0.7, 0.9, 0.95], glow: [80, 140, 150] },
    reward: { kind: 'blessing', id: 'bell' }, rewardText: '近くの集落では、夜襲の兆しが早くわかり、大きな群れが来にくくなる。',
    lore: '{town}の修道士たちは、疫病が届いた夜から鐘を鳴らし続けた。沼が修道院を呑んでも、鐘の音は止まなかったという。',
    after: '沈んだ鐘を引き上げると、底に修道士たちの名が刻まれていた。鐘はもう一度、生者のために鳴る。',
  },
  gallows: {
    // 村ほどの大きさ：真ん中の丘を柵と堀が囲み、まわりに晒しの道と手前の野が要る（設計書 §60）。
    id: 'gallows', name: '処刑場の丘', biomes: [B_FARM], rarity: 'common', r: 300,
    boss: { name: '首切り役人', hp: 1.15, dmg: 1.35, speed: 0.85, summon: 'zombie', summonN: 2, scale: 1.15, tint: [1.05, 0.7, 0.66] },
    reward: { kind: 'gear', relic: 'headsman' }, rewardText: '処刑人の大剣：重く振りは遅いが、一太刀が深い。',
    // 山羊の頭をした者が、首を刎ねられた役人だったことは、倒して浄めた後の続き（after）で明かす（設計書 §51）。
    lore: '{town}の領主は、疫病を「罪の報い」と呼び、噛まれた者の首をこの丘で刎ねさせた。役人は最後の一人まで刎ね、それきり誰も役人を見ていない。',
    after: '役人は最後に、自分の首を台に載せさせていた。その大斧は、刃こぼれ一つしていなかった。数えきれぬ首を落とした重みが、まだ柄に残っている。',
  },
  bridge: {
    id: 'bridge', name: '崩れた大橋', biomes: ['river'], rarity: 'common', r: 120,
    boss: { name: '橋守りの骸骨騎士', hp: 0.95, dmg: 1.1, speed: 1.0, summon: 'skeleton', summonN: 2, guard: 140, scale: 1.05, tint: [1.15, 1.12, 1.0] },
    reward: { kind: 'blessing', id: 'bridge' }, rewardText: '橋が渡れるようになり、川向こうへの近道になる。',
    lore: '{town}へ通じる大橋は、逃げる人々を通さぬよう、橋守りが自ら落とした。対岸に残された者たちの叫びを、橋守りは死んでも聞いている。',
    after: '崩れた石の上に、板を渡せるだけの足場が残っていた。橋は再び、両岸をつなぐ。',
  },
  giant: {
    id: 'giant', name: '巨人の骨の谷', biomes: [B_HIGH], rarity: 'rare', r: 150,
    boss: { name: '骨を纏う者', hp: 1.6, dmg: 1.2, speed: 0.8, summon: 'skeleton', summonN: 3, scale: 1.35, tint: [1.2, 1.15, 1.0] },
    reward: { kind: 'gear', relic: 'ribshield' }, rewardText: '巨人の肋の盾：どんな打撃も受け止めるが、重くて身をかわしにくい。',
    lore: '崩れる前の世より古い、巨人の骨が谷に横たわっている。{town}の者は骨に触れることを禁じていた。死者は、その禁を知らない。',
    after: '肋骨の一本が、ちょうど盾ほどの形に欠け落ちていた。古い骨は鉄より固い。',
  },
  lamp: {
    id: 'lamp', name: '灯りの消えない礼拝堂', biomes: [B_FOREST], rarity: 'rare', r: 130,
    boss: { name: '灯守りの尼僧', hp: 1.05, dmg: 0.95, speed: 1.2, summon: 'wraith', summonN: 2, scale: 1.0, tint: [1.2, 1.2, 1.25], glow: [255, 220, 150] },
    reward: { kind: 'blessing', id: 'lamp' }, rewardText: '近くの集落に、死霊が入りにくくなる。',
    lore: '森の奥の礼拝堂では、灯守りの尼僧が誓いを立てた。「灯を絶やさぬかぎり、この森に死霊は入らぬ」。灯はいまも燃えている。尼僧の亡骸が、それを守っている。',
    after: '灯は消えなかった。尼僧の誓いは死者の手を離れ、生者のものになった。',
  },
  manor: {
    id: 'manor', name: '焼けた領主の館', biomes: [B_ASH], rarity: 'uncommon', r: 140,
    boss: { name: '焦げた領主', hp: 1.25, dmg: 1.15, speed: 0.95, summon: 'skeleton', summonN: 2, scale: 1.15, tint: [0.55, 0.45, 0.4], glow: [220, 110, 40] },
    reward: { kind: 'record', iron: 40 }, rewardText: '館の武器庫に、鉄の山が埋もれている（鉄 40）。',
    lore: '{town}の領主は、民を門の外に締め出して館に籠もった。死者が来る前に、火が来た。灰の野は、あの夜の火がいまも燻っている跡だという。',
    after: '焼け落ちた書斎から、領主の日記の燃え残りが出てきた。「門を開けておけば」――そこで頁は焦げて読めない。',
  },
  swords: {
    id: 'swords', name: '千の剣の野', biomes: [B_BATTLE], rarity: 'common', r: 150,
    boss: { name: '名もなき軍の旗手', hp: 1.2, dmg: 1.05, speed: 1.0, summon: 'skeleton', summonN: 3, guard: 90, scale: 1.1, tint: [0.95, 0.85, 0.7] },
    reward: { kind: 'gear', relic: 'bannermail' }, rewardText: '旗手の鎧：傷を通しにくく、息が早く戻る。',
    lore: '大きな戦いで倒れた兵は、誰にも弔われず、剣を墓標にして野に残された。旗手だけが、いまも軍旗を掲げて立っている。',
    after: '旗手の鎧の内に、{knight}の紋が縫い込まれていた。この軍を率いたのは、あの騎士だった。',
  },
  hangtree: {
    id: 'hangtree', name: '首吊りの巨木', biomes: [B_FOREST], rarity: 'uncommon', r: 130,
    boss: { name: '枝に吊られた者たち', hp: 1.1, dmg: 0.9, speed: 1.15, summon: 'wraith', summonN: 3, scale: 1.05, tint: [0.75, 0.8, 0.85] },
    reward: { kind: 'blessing', id: 'hangtree' }, rewardText: '近くの集落の木材と獣が増える。',
    lore: '{town}が落ちた冬、逃げ場を失った人々は森の巨木に縄をかけた。巨木はそれから、一枚の葉もつけていない。',
    after: '縄を切り、吊られた者たちを下ろした。春には、巨木に芽が吹くかもしれない。',
  },
  quarry: {
    id: 'quarry', name: '石切り場の奈落', biomes: [B_HIGH], rarity: 'uncommon', r: 140,
    boss: { name: '坑夫頭', hp: 1.3, dmg: 1.1, speed: 0.9, summon: 'zombie', summonN: 4, scale: 1.15, tint: [0.85, 0.78, 0.68] },
    reward: { kind: 'blessing', id: 'quarry' }, rewardText: '近くの集落の石が増える。',
    lore: '{town}の聖堂の石は、すべてこの穴から切り出された。死者が来た時、坑夫たちは穴の底へ逃げ、二度と上がってこなかった。',
    after: '奈落の底に、切りかけの石材が整然と積まれていた。坑夫たちの仕事は、ここで止まっていた。',
  },
  stars: {
    id: 'stars', name: '星見の塔', biomes: [B_HIGH], rarity: 'rare', r: 120,
    boss: { name: '星読み', hp: 0.9, dmg: 1.0, speed: 1.3, summon: 'wraith', summonN: 2, scale: 1.0, tint: [0.75, 0.8, 1.2], glow: [120, 140, 255] },
    reward: { kind: 'record', stars: true }, rewardText: '塔の上の地図に、すべての墓所と廃村が記されている。',
    lore: '星読みは疫病の来る年を言い当て、塔に籠もった。{town}の誰も、その言葉を信じなかった。',
    after: '塔の上の机に、星読みの地図が広げられていた。死者の湧く場所すべてに、黒い印がつけてある。',
  },
  inn: {
    id: 'inn', name: '沈んだ宿場', biomes: [B_SWAMP], rarity: 'common', r: 130,
    boss: { name: '宿の主', hp: 1.0, dmg: 1.0, speed: 1.0, summon: 'zombie', summonN: 3, scale: 1.05, tint: [0.9, 0.85, 0.75] },
    reward: { kind: 'record', food: 30 }, rewardText: '宿の地下蔵に、手つかずの食料が眠っている（食料 30）。',
    lore: '{town}へ向かう街道の宿場。泊まり客を守ろうと、主は戸を閉ざした。沼の水が上がってきても、戸は開かなかった。',
    after: '地下蔵の樽は、水の上に浮いて無事だった。主が最後まで守っていたのは、客のための食料だった。',
  },
  beacon: {
    id: 'beacon', name: '狼煙の砦', biomes: [B_FARM, B_ASH], rarity: 'common', r: 130,
    boss: { name: '砦の隊長', hp: 1.1, dmg: 1.1, speed: 1.0, summon: 'skeleton', summonN: 2, guard: 70, scale: 1.1, tint: [0.85, 0.88, 0.95] },
    reward: { kind: 'blessing', id: 'beacon' }, rewardText: '狼煙が見える集落の様子が、毎日手帳に届く。',
    lore: '砦の狼煙は、町が落ちるたびに一本ずつ上げられた。{town}の分が上がった後、狼煙を上げる者はいなくなった。いまの煙は、死者が焚いている。',
    after: '狼煙台に新しい薪を積んだ。今度の煙は、生き残りどうしの便りになる。',
  },
};

export const SPECIAL_IDS = Object.keys(SPECIALS) as (keyof typeof SPECIALS)[];

/** 歴史の場所の祭壇の主。 */
export const KNIGHTGRAVE_BOSS: BossDef = { name: '{knight}の成れの果て', hp: 1.3, dmg: 1.2, speed: 1.1, summon: 'skeleton', summonN: 2, guard: 110, scale: 1.1, tint: [0.8, 0.85, 1.0], glow: [150, 170, 230] };
export const ORIGIN_BOSS: BossDef = { name: '最初の死者', hp: 1.7, dmg: 1.3, speed: 1.0, summon: 'wraith', summonN: 3, scale: 1.3, tint: [0.7, 0.85, 0.55], glow: [150, 200, 80] };

/** 特別な場所でしか手に入らない武具。 */
export interface RelicDef {
  id: RelicId;
  slot: 'sword' | 'armor' | 'shield';
  name: string;
  desc: string;
  dmg?: number;
  guardDmg?: number;
  take?: number;
  block?: number;
  /** 振りの遅さ（攻撃の予備動作と硬直の倍率）。 */
  slow?: number;
  /** 回避のスタミナの倍率。 */
  dodgeCost?: number;
  /** スタミナの戻りの倍率。 */
  regen?: number;
  /** 死霊への攻撃の倍率。 */
  wraith?: number;
}

export const RELICS: Record<RelicId, RelicDef> = {
  headsman: { id: 'headsman', slot: 'sword', name: '処刑人の大剣', desc: '攻撃 +80%。振りが遅い。', dmg: 1.8, guardDmg: 1.6, slow: 1.4 },
  ribshield: { id: 'ribshield', slot: 'shield', name: '巨人の肋の盾', desc: '盾で受けた時のスタミナの減りがとても少ない。回避するとスタミナを多く使う。', block: 0.35, dodgeCost: 1.6 },
  bannermail: { id: 'bannermail', slot: 'armor', name: '旗手の鎧', desc: '受ける傷 -30%。スタミナが早く戻る。', take: 0.7, regen: 1.3 },
  knightsword: { id: 'knightsword', slot: 'sword', name: '騎士の剣', desc: '攻撃 +40%。骸骨兵の構えを大きく崩し、死霊を深く斬る。', dmg: 1.4, guardDmg: 1.9, wraith: 1.8 },
  lostshield: { id: 'lostshield', slot: 'shield', name: '騎士の盾', desc: '盾で受けた時のスタミナの減りが少なく、スタミナが早く戻る。（行方知れずの騎士の形見）', block: 0.55, regen: 1.15 },
};
