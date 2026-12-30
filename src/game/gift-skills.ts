// 「この技で発動する」と「この技で下準備できる」は別。敵や地形にもらう火・病、
// すでに場にいる仲間は数えず、自分の装備・技・能力から次の戦いで用意できる手を探す。
import { affects } from './accessories';
import type { Game } from './game';
import { familyOf, SLOTS } from './gear';
import { knows, setSkill, skillSlots } from './learn';
import { SKILLS, SKILL_IDS } from './skills';
import type { Item } from './types';
import { WEAPONS } from './weapons';

export interface Missing {
  id: string;
  source: Item;
  need: string;
  choices: string[];
}

const allies = ['raise','warden'];
const fire = ['torch','keg','firewalk'];
const rot = ['lance','mire','corpseburst','shadow','shroud'];
const cut = ['pierce','snare'];

export function missingSkills(g: Game, gear = g.gear, bar = g.skillBar, talents = g.talents): Missing[] {
  const gifts = new Map<string, Item>(), relics = new Set<string>();
  for (const {slot} of SLOTS) {
    const it=gear[slot];
    if (!it) continue;
    if (it.unique) relics.add(it.unique);
    for (const id of it.virtues) if (!gifts.has(id)) gifts.set(id,it);
  }
  const family = familyOf(gear.weapon);
  const unlocked = bar.slice(0,skillSlots(g.level)).flatMap(s=>s ? [s.id] : []);
  const equipped = (ids: string[]) => ids.some(id=>gifts.has(id));
  const using = (ids: string[]) => ids.some(id=>unlocked.includes(id));
  const canRot = gifts.has('blight') || relics.has('lastmeal') || using(rot) || relics.has('censer') && using(['smoke']);
  const canBleed = !!talents.deep || using(cut) || equipped(['butcher','caltrops','cleave','harpoon','switch','tripwire','razor']) ||
    relics.has('murder') || relics.has('hedge') && using(['flurry']) || relics.has('headsman') && using(['sweep']) ||
    relics.has('pricetag') && using(['lunge']) || equipped(['bite']) && unlocked.some(id=>affects(SKILLS[id],'bite')) ||
    equipped(['martyr']) && unlocked.some(id=>affects(SKILLS[id],'martyr'));
  const canBurn = using(fire) || equipped(['flame','trail','stubble','furnace','lining']) ||
    relics.has('riderboot') || relics.has('slick') && using(['oil']) || relics.has('furrow') && using(['wave']) ||
    relics.has('anvil') && using(['tremor']) || equipped(['brand']) && unlocked.some(id=>affects(SKILLS[id],'brand'));
  const applies = (id:string, name:string) => id==='gravewax' && name==='shroud' ? !relics.has('pall') : affects(SKILLS[name],id);
  const pool = SKILL_IDS.filter(id => knows(g,id) && (!(SKILLS[id].fam in WEAPONS) || SKILLS[id].fam===family));
  const result: Missing[]=[];
  for (const [id,source] of gifts) {
    const add = (need: string, ids: readonly string[]) => {
      const choices = ids.filter(i=>pool.includes(i) && !unlocked.includes(i));
      if (choices.length) result.push({id,source,need,choices});
    };
    switch (id) {
      case 'exchange': case 'drummer': case 'mourner':
        if (!using(allies) && !gifts.has('ferry')) add('共に戦う仲間を呼ぶ', allies);
        break;
      case 'pyre':
        if (!canBurn) add('敵に火をつける', fire);
        break;
      case 'bloom':
        if (!canRot) add('敵を腐らせる', rot);
        break;
      case 'contagion':
        if (!canRot && !canBleed) add('出血か腐敗を起こす', [...cut,...rot]);
        break;
      case 'cross': case 'echo': case 'setpiece': case 'brand': case 'martyr': case 'snatch': case 'bite': case 'stitch':
      case 'bellrope': case 'sentry': case 'gravewax': case 'pawned': case 'miniature': case 'radius': {
        const used=unlocked.filter(i=>applies(id,i)).length;
        if (used >= (id==='echo'?2:1)) break;
        const need=id==='echo' ? used ? 'つなぐ攻撃技をもう一つ選ぶ' : '違う攻撃技を二つ選ぶ' :
          id==='cross' ? '四方へ放てる技を選ぶ' : id==='setpiece' ? '仕掛ける技を選ぶ' :
          id==='stitch' ? '同じ敵に縫い返す技を選ぶ' : id==='bite' || id==='snatch' ? '直接当てる技を選ぶ' : id==='bellrope' ? '次まで1秒以上掛かる技を選ぶ' :
          id==='pawned' ? '気力を使う技を選ぶ' : 'この細工が働く技を選ぶ';
        add(need,pool.filter(i=>applies(id,i)));
        break;
      }
    }
  }
  return result;
}

/** 候補を入れるためにもう一方の攻撃技を外しては、エコーが使えない。 */
export function improves(g: Game, gift: string, slot: number): boolean {
  const old=g.skillBar[slot];
  return gift!=='echo' || !old || !affects(SKILLS[old.id],gift);
}

export function fitGift(g: Game, missing: Missing, id: string, slot: number, previous: string | null): boolean {
  if (!Number.isInteger(slot) || slot < 0 || slot >= skillSlots(g.level)) return false;
  if ((g.skillBar[slot]?.id ?? null)!==previous) return false;
  const now=missingSkills(g).find(e=>e.id===missing.id && e.source===missing.source);
  if (!now?.choices.includes(id) || !improves(g,now.id,slot)) return false;
  setSkill(g,slot,id);
  return g.skillBar[slot]?.id === id;
}
