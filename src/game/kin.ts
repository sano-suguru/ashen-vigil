// 家の名。親から子へ受け継ぐ。材料は、その家の始まりの人の仕事・土地・生まれ。
// 呼び方は「粉挽きのハンス」「葦沼のマルタ」「ハルデのヨハン」。同じ名前の人を見分け、血筋を見せるため。夫婦はそれぞれ自分の家の名のまま。
import type { Job } from '../art/kinds';
import { Rng } from '../core/rng';
import { B_FARM, B_FOREST, B_SWAMP, B_ASH, B_HIGH, B_BATTLE, type Biome } from '../world/terrain';
import type { Resident } from './types';
import type { Game } from './game';

/** 仕事から付いた家の名。 */
export const HOUSE_BY_JOB: Partial<Record<Job, readonly string[]>> = {
  farmer: ['麦打ち', '鋤', '粉挽き', '畝'],
  gatherer: ['籠編み', '柴刈り', '石拾い'],
  hunter: ['弓張り', '罠掛け', '鹿追い'],
  carpenter: ['槌', '鉋', '梁組み'],
  blacksmith: ['鞴', '鉄打ち', '鋲'],
  priest: ['燭', '香炉', '聖句'],
  watchman: ['角笛', '物見', '門番'],
  gravekeeper: ['墓掘り', '土盛り'],
  herbalist: ['薬摘み', '苦草'],
  peddler: ['荷駄', '天秤'],
  bellringer: ['鐘撞き', '鐘綱'],
  exorcist: ['祓い', '清め塩'],
  knight: ['剣持ち', '盾持ち', '拍車'],
};

/** 土地から付いた家の名（集落の名前の頭とは重ねない）。 */
export const HOUSE_BY_BIOME: Record<Biome, readonly string[]> = {
  [B_FARM]: ['麦畑', '柳堤', '小川端', '水車', '生垣', '牧草'],
  [B_FOREST]: ['樫森', '黒木立', '梟谷', '苔沢', '樵道', '朽木'],
  [B_SWAMP]: ['葦沼', '鷺池', '蒲原', '沼端', '泥橋', '柳沼'],
  [B_ASH]: ['灰野', '煤原', '錆谷', '焼け丘', '黒川'],
  [B_HIGH]: ['岩峰', '鷹巣', '白峠', '雪谷', '石段', '風穴'],
  [B_BATTLE]: ['骨野', '旗原'],
};

/** 仕事の名を家の名にする確率（残りは土地）。 */
const BY_JOB = 0.55;

/**
 * 家を新しく興す人の家の名。仕事か土地から選び、同じ集落に暮らす人の家の名とはなるべく重ねない。
 * 世界の成り行き（g.rng）を変えないよう、その人の ID から作る乱数で決める。
 */
export function newHouse(g: Game, r: Resident): string {
  const rng = new Rng((g.world.seed ^ Math.imul(r.id + 1, 0x9e3779b1)) >>> 0);
  const s = g.settlement(r.sid);
  const biome = g.world.biomeAt(s?.x ?? r.x, s?.y ?? r.y);
  const byJob = HOUSE_BY_JOB[r.job];
  const pool = byJob && rng.chance(BY_JOB) ? byJob : HOUSE_BY_BIOME[biome] ?? HOUSE_BY_BIOME[B_FARM];
  const taken = new Set(s ? g.residents.filter((o) => o.alive && o.sid === s.id && o !== r).map((o) => o.house) : []);
  const free = pool.filter((h) => !taken.has(h));
  return rng.pick(free.length ? free : pool);
}

/** 滅んだ町から来た人は、確率 p でその町の呼び名（種類つき。「フェルス砦」）を家の名にする（よそへ出た人が生まれの町で呼ばれる）。 */
export function fromTown(g: Game, r: Resident, town: string, p: number): void {
  const rng = new Rng((g.world.seed ^ Math.imul(r.id + 7, 0x85ebca6b)) >>> 0);
  if (rng.chance(p)) r.house = town;
}

/** 親の家の名を受け継ぐ（父がいれば父の、いなければ母の）。 */
export function inherit(father: Resident | null, mother: Resident | null, r: Resident): void {
  const h = father?.house || mother?.house;
  if (h) r.house = h;
}

/** 家の名を添えた呼び方（「粉挽きのハンス」）。人物の表示・墓碑・手帳の見出しに使う（知らせや台詞は、長くなるので名前だけ）。 */
export function fullName(r: Pick<Resident, 'name' | 'house'>): string {
  return r.house ? `${r.house}の${r.name}` : r.name;
}
