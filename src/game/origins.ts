// 出自。違うのは最初の装備と技だけで、後からどの戦い方にも移れる（設計書「ビルド」）。
import type { SlotName } from './types';
export type OriginId = 'knight' | 'watch' | 'cleanser' | 'sexton' | 'herbalist' | 'hunter';
export interface Origin { name: string; desc: string; gear: readonly (readonly [string, SlotName])[]; skills: readonly string[]; look: number }
export const ORIGINS: Record<OriginId, Origin> = {
  knight: { name: '騎士', desc: '剣と盾。守りながら近くで斬る。誓いを立てた相手の名は、覚えていない。', gear: [['sword', 'weapon'], ['helm', 'head']], skills: ['lunge', 'smite'], look: 0 },
  watch: { name: '見張り', desc: '槍。間合いの外から突く。最後の夜、鐘を鳴らしたのは誰だったか。', gear: [['spear', 'weapon'], ['leather', 'body']], skills: ['pierce', 'torch'], look: 1 },
  cleanser: { name: '祓い手', desc: '祭具。離れて光を放つ。祓った数より、祓えなかった数を覚えている。', gear: [['rite', 'weapon'], ['hood', 'head']], skills: ['sending', 'smite'], look: 2 },
  sexton: { name: '墓守', desc: '鈍器。振る間は怯まず、体勢を崩し、骸を起こす。掘った穴の一つが、自分の物だった。', gear: [['mace', 'weapon'], ['boots', 'feet']], skills: ['crush', 'raise'], look: 3 },
  herbalist: { name: '薬師', desc: '両手の斧と油。遅く重い一打と、燃える床。効かない薬だと、知っていて売った。', gear: [['great', 'weapon'], ['robe', 'body']], skills: ['wave', 'oil'], look: 4 },
  hunter: { name: '狩人', desc: '弓。罠を置き、近づかせない。最後に射た物を、獣だと思っていた。', gear: [['bow', 'weapon'], ['boots', 'feet']], skills: ['volley', 'lance'], look: 5 },
};
export const ORIGIN_IDS = Object.keys(ORIGINS) as OriginId[];
