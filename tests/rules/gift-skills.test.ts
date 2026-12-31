import { describe, expect, test } from 'vitest';
import { arena, wear } from '../helpers/game';
import { affects } from '../../src/game/accessories';
import { fitGift, improves, missingSkills } from '../../src/game/gift-skills';
import { SKILLS } from '../../src/game/skills';
import { setSkill, skillSlots } from '../../src/game/learn';

function blank(level = 20) {
  const g = arena({origin:'knight'});
  g.level = level;
  wear(g,'sword');
  g.skillBar.fill(null);
  return g;
}

describe('装備と技の取り合わせ', () => {
  test('エコーで後に使う技を足す時、先に必要な一つを外さない。二つ選んだら案内を消す', () => {
    const g = blank(1);
    wear(g,'ring','ring1',{ virtues:['echo'] });
    const q = missingSkills(g)[0];
    expect(q.id).toBe('echo');
    expect(q.choices).toContain('smite');
    expect(q.choices).not.toContain('bash');
    expect(q.choices).not.toContain('lunge');
    expect(fitGift(g,q,'smite',1,null)).toBe(true);
    expect(improves(g,'echo',1)).toBe(false);
    const next = missingSkills(g)[0];
    expect(next.choices).not.toContain('smite');
    expect(fitGift(g,next,'lance',1,'smite')).toBe(false);
    expect(fitGift(g,next,'lance',0,null)).toBe(true);
    expect(g.skillBar.slice(0,2)).toEqual([{id:'lance'},{id:'smite'}]);
    expect(missingSkills(g)).toEqual([]);
    expect(fitGift(g,next,'torch',0,'lance')).toBe(false);
  });

  test('同じ細工を重ねても一つだけ。現物・選択・習得・欄を入れる直前に照合する', () => {
    const g = blank(1);
    const a = wear(g,'ring','ring1',{ virtues:['pyre'] });
    wear(g,'ring','ring2',{ virtues:['pyre'] });
    const list = missingSkills(g);
    expect(list).toHaveLength(1);
    const q = list[0];
    expect(q.source).toBe(a);
    expect(q.choices).toEqual(['torch']);
    for (const bad of [-1, 0.1, 2, 3, 4, 5, 6]) expect(fitGift(g,q,'torch',bad,null)).toBe(false);
    for (const bad of ['firewalk','keg','smite','']) expect(fitGift(g,q,bad,1,null)).toBe(false);
    g.flags['learn:keg']=1;
    expect(missingSkills(g)[0].choices).toEqual(['torch','keg']);
    setSkill(g,0,'raise');
    expect(fitGift(g,q,'torch',0,null)).toBe(false);
    delete g.gear.ring1;
    expect(fitGift(g,q,'torch',1,null)).toBe(false);
    const updated = missingSkills(g)[0];
    expect(updated.source).toBe(g.gear.ring2);
    expect(fitGift(g,updated,'torch',1,null)).toBe(true);
    expect(g.skillBar).toEqual([{id:'raise'},{id:'torch'},null,null,null,null]);
    expect(missingSkills(g)).toEqual([]);
  });

  test.each([
    ['sword','bash'], ['spear','pierce'], ['great','wave'],
    ['bow','volley'], ['mace','crush'], ['rite','sending'],
  ])('十字撃ちの候補は装備する %s の技と武器を選ばない力に限る', (base,first) => {
    const g = blank();
    wear(g,base);
    wear(g,'helm','head',{ virtues:['cross'] });
    const q = missingSkills(g)[0];
    expect(q.choices).toEqual(expect.arrayContaining([first,'lance']));
    for (const id of q.choices) {
      expect([base,'taint','prayer','fire']).toContain(SKILLS[id].fam);
      expect(affects(SKILLS[id],'cross')).toBe(true);
    }
    expect(fitGift(g,q,first,3,null)).toBe(true);
    expect(missingSkills(g)).toEqual([]);
    expect(g.skillBar[3]).toEqual({id:first});
  });

  test('持ち替えと振り直しを見積もる。表示しても技や乱数を動かさない', () => {
    const g = blank();
    wear(g,'helm','head',{ virtues:['cross'] });
    wear(g,'ring','ring1',{ virtues:['contagion'] });
    const spear = wear(g,'spear');
    const sword = wear(g,'sword');
    const rng = g.rng.state;
    const projected = {...g.gear, weapon:spear};
    const [cross, infection] = missingSkills(g,projected);
    expect(cross.choices).toContain('pierce');
    expect(infection.choices).toContain('pierce');
    expect(missingSkills(g,projected,[{id:'pierce'}])).toEqual([]);
    expect(missingSkills(g,projected,[],{deep:1}).map(it=>it.id)).toEqual(['cross']);
    expect(fitGift(g,cross,'pierce',1,null)).toBe(false);
    expect(g.gear.weapon).toBe(sword);
    expect(g.skillBar.every(s=>!s)).toBe(true);
    expect(g.rng.state).toBe(rng);
  });

  test('蘇生する杖で骸を起こせる。杖を外したら召喚を案内し、骸起こしで三品とも用が足りる', () => {
    const g = blank();
    wear(g,'helm','head',{virtues:['drummer']});
    wear(g,'ring','ring1',{virtues:['exchange']});
    wear(g,'charm','amulet',{virtues:['mourner']});
    wear(g,'rite','weapon',{virtues:['ferry']});
    expect(missingSkills(g)).toEqual([]);
    wear(g,'sword');
    const list = missingSkills(g);
    expect(list.map(q=>q.id).sort()).toEqual(['drummer','exchange','mourner']);
    expect(list[0].choices).toEqual(['raise','warden']);
    expect(fitGift(g,list[0],'raise',1,null)).toBe(true);
    expect(missingSkills(g)).toEqual([]);
  });

  test('病を作れる仮面と銀匙、火を残す靴、出血する吸血の組み合わせを判別する', () => {
    const g = blank();
    wear(g,'ring','ring1',{virtues:['bloom','contagion']});
    wear(g,'ring','ring2',{virtues:['pyre']});
    const needs=()=>missingSkills(g).map(it=>it.id).sort();
    // 脱皮は敵から受けていない病をうつせない。
    wear(g,'robe','body',{virtues:['molt']});
    wear(g,'helm','head',{unique:'censer'});
    expect(needs()).toEqual(['bloom','contagion','pyre']);
    setSkill(g,0,'smoke');
    expect(needs()).toEqual(['pyre']);
    wear(g,'boots','feet',{virtues:['stubble']});
    expect(needs()).toEqual([]);
    wear(g,'helm','head');
    expect(needs()).toEqual(['bloom','contagion']);
    wear(g,'ring','ring2',{unique:'lastmeal'});
    expect(needs()).toEqual([]);
    wear(g,'ring','ring2',{virtues:['bite']});
    expect(needs()).toEqual(['bite','bloom','contagion']);
    setSkill(g,0,'bash');
    expect(needs()).toEqual(['bloom']);
  });

  test('欄を外せば衣が切れる。棺覆いを着たままでは衣一つで骸の護りを引き出せない', () => {
    const g = blank();
    wear(g,'helm','head',{virtues:['gravewax']});
    setSkill(g,0,'shroud');
    g.toggle('shroud',{ r:42, hit: {dmg:10, type:'taint'}, hp:0 });
    expect(missingSkills(g)).toEqual([]);
    wear(g,'robe','body',{unique:'pall'});
    const q = missingSkills(g)[0];
    expect(q.id).toBe('gravewax');
    expect(q.choices).not.toContain('corpseburst');
    expect(fitGift(g,q,'bash',0,'shroud')).toBe(true);
    expect(g.toggles.shroud).toBeUndefined();
    expect(missingSkills(g)).toEqual([]);
  });

  test.each(['echo','snatch','bite','stitch','sentry','cross','radius','miniature','setpiece','martyr','pawned','brand','bellrope','gravewax'])(
    '%s の候補から実際に選び、成立する所まで進める', id => {
      const g=blank();
      wear(g,'ring','ring1',{virtues:[id]});
      let candidates=missingSkills(g);
      expect(candidates).toHaveLength(1);
      let slot=0;
      while (candidates.length && slot<skillSlots(g.level)) {
        const q=candidates[0];
        for (const name of q.choices) expect(affects(SKILLS[name],id)).toBe(true);
        expect(fitGift(g,q,q.choices[0],slot++,null)).toBe(true);
        candidates=missingSkills(g);
      }
      expect(candidates).toEqual([]);
      expect(slot).toBe(id==='echo' ? 2 : 1);
    });
});
