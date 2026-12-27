// 主の場所の脇の間：主を支えていた者が、いまも同じ仕事を続けている。倒しておくと、主は初めから弱っている。
// 通らなくても先へ進めるので、手強い主の前に寄るか、まっすぐ行くかを選べる。
import type { SiteDef } from '../site';
import { dressRoom, type Look } from './byway';

export interface Wing { at: string; stage: [number, number, number]; look: Look; foes: readonly string[]; owner: string; last: readonly string[]; /** 倒した時に出す一行。 */ fell: string }
export const WINGS: Record<string, Wing> = {
  gallows: { at: 'ash', stage: [470, 990, 230], look: 'camp', foes: ['rat*6', 'crow*3'], owner: '斧研ぎのルーベン', last: ['deadknight', 'hanged*3'], fell: '斧を研ぐ者は、もういない。' },
  fort: { at: 'gate', stage: [2590, 1270, 230], look: 'camp', foes: ['skeleton*3', 'pavise'], owner: '閂番の兵長', last: ['deadknight', 'pavise', 'archer*2'], fell: '内側の閂を支える者は、もういない。' },
  swords: { at: 'ditch', stage: [670, 3550, 230], look: 'camp', foes: ['skeleton*6'], owner: '剣を立てる司祭', last: ['deadknight', 'banner', 'skeleton*5'], fell: '塚に剣を足す者は、もういない。' },
  bridge: { at: 'gate', stage: [2950, 1590, 230], look: 'camp', foes: ['horse*2', 'skeleton*3'], owner: '蹄鉄打ちのカスパル', last: ['deadknight', 'horse*2', 'archer*3'], fell: '騎手の馬の蹄を打つ者は、もういない。' },
  abbey: { at: 'locks', stage: [1230, 670, 230], look: 'grove', foes: ['hanged*4', 'leech*3'], owner: '綱を引き続ける男', last: ['bell', 'hanged*4'], fell: '鐘の綱を引く者は、もういない。' },
  inn: { at: 'lane', stage: [2150, 2990, 230], look: 'town', foes: ['leech*5', 'zombie*4'], owner: '薬を運ぶ使い走り', last: ['bloated', 'zombie*6', 'dog*2'], fell: '面の医者へ薬を運ぶ者は、もういない。' },
  tree: { at: 'nests', stage: [470, 1390, 230], look: 'grove', foes: ['leech*5', 'tree*2'], owner: '水をやる女', last: ['hanged', 'tree*2', 'crow*6'], fell: '根に水をやる者は、もういない。' },
  chapel: { at: 'porch', stage: [990, 3590, 230], look: 'grove', foes: ['boglight*3'], owner: '油を運ぶ者', last: ['wraith', 'hanged*2', 'boglight*2'], fell: '灯守りへ油を運ぶ者は、もういない。' },
  quarry: { at: 'lip', stage: [1030, 2110, 230], look: 'mine', foes: ['climber*3'], owner: '飯を落とす係', last: ['armor', 'coal*2', 'zombie*3'], fell: '底へ飯を落とす者は、もういない。' },
  valley: { at: 'neck', stage: [2950, 1750, 230], look: 'camp', foes: ['skeleton*5', 'kite*2'], owner: '名札を綴る書記', last: ['climber', 'banner', 'skeleton*4'], fell: '王冠の下に名を足す者は、もういない。' },
  tower: { at: 'door', stage: [2070, 710, 230], look: 'crypt', foes: ['wraith*4'], owner: '暦を直す弟子', last: ['wraith', 'climber*2', 'wraith*3'], fell: '星の記録を書き直す者は、もういない。' },
  manor: { at: 'stairs', stage: [3270, 1030, 230], look: 'cellar', foes: ['coal*3'], owner: '鞭持ちの犬番', last: ['climber', 'armor*2'], fell: '犬に客を回す者は、もういない。' },
  crypt: { at: 'relic2', stage: [1230, 1110, 230], look: 'crypt', foes: ['hand*6'], owner: '骨を混ぜる堂守', last: ['deadknight', 'hand*5'], fell: '骨を混ぜる手は、もう動かない。' },
  cathedral: { at: 'choir', stage: [1590, 1350, 230], look: 'crypt', foes: ['penitent*3'], owner: '閂を磨く司祭', last: ['deadknight', 'organ', 'wraith*2'], fell: '門の閂を磨く者は、もういない。' },
};
/** 主の体力から、初めに欠けている割合。 */
export const WING_CUT = 0.15;
export function withWing(d: SiteDef): SiteDef {
  const w = WINGS[d.id]; if (!w) return d;
  return {
    ...d, stages: { ...d.stages, wing: w.stage }, links: [...d.links, [w.at, 'wing', 44]],
    build(b) {
      d.build(b);
      const s = b.stage('wing'), a = b.dir(w.at, 'wing');
      dressRoom(b, 'wing', w.look); b.empty('wing', 0.4);
      b.pack(b.off('wing', a + Math.PI, s.r * 0.6), w.foes, { r: 50 });
      b.pack({ x: s.x, y: s.y }, w.last, { rank: 2, r: 70, name: w.owner, guard: `${d.id}/wing` });
      b.chest(b.off('wing', a, s.r * 0.66), 3); b.note(b.off('wing', a + 0.9, s.r * 0.6), `${d.id}-wing`);
    },
  };
}
