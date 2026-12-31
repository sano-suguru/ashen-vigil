import { expect, test } from 'vitest';
import { arena, run } from '../helpers/game';
import { Game } from '../../src/game/game';
import { type Item, type SlotName } from '../../src/game/types';
import { makeItem, plain, inspected, selectable, SLOTS } from '../../src/game/gear';
import { ORIGINS } from '../../src/game/origins';
import { quickScrap } from '../../src/game/leads';
import { temper } from '../../src/game/craft';
import { fitOutfit, forgetOutfit, recordOutfit, renameOutfit, reservations, type Outfit } from '../../src/game/outfits';
import { setSkill } from '../../src/game/learn';
import { pointTotal } from '../../src/game/talents';
import { statsFor } from '../../src/game/hero';
import { loadGame, saveGame } from '../../src/game/save';
import { deepen } from '../../src/game/spots';

function wear(g: Game, base: string, slot: SlotName = 'weapon', affixes: Item['affixes'] = []) {
  const it = makeItem(g.rng,{ base, rank:0, level:1, source:'starter' });
  it.affixes = affixes;
  g.addItem(it); g.equip(it,slot);
  return it;
}
const ids = (g: Game) => [...g.items, ...Object.values(g.gear)].map(q => q.id).sort((a,b) => a-b);

test.each(Object.keys(ORIGINS) as Game['origin'][])('出自 %s の支度を、後で見つけた鎧や指輪を残して呼び戻す', origin => {
  const g = arena({origin}), first = g.gear.weapon!, bar = g.skillBar.slice();
  expect(recordOutfit(g,5,'　')).toBe(true);
  expect(g.outfits.map(q=>q?.name ?? '')).toEqual(['','','','','','支度 6']);
  const other = wear(g,first.base==='bow'?'sword':'bow');
  const gloves = wear(g,'gauntlets','hands'), ring = wear(g,'ring','ring1');
  g.level = 4;
  setSkill(g,2,'nova');
  setSkill(g,3,other.base==='bow'?'longshot':'bash');
  const before = ids(g);
  expect(g.changeOutfit(5)).toBe(true);
  expect(g.gear.weapon).toBe(first);
  expect(g.gear.hands).toBe(gloves);
  expect(g.gear.ring1).toBe(ring);
  expect(g.skillBar).toEqual([...bar.slice(0,2),{id:'nova'},null,null,null]);
  expect(ids(g)).toEqual(before);
  expect(g.items).toContain(other);
  expect(g.changeOutfit(5)).toBe(false);
  g.equip(other);
  expect(g.skillBar[3]?.id).toBe(other.base==='bow'?'longshot':'bash');
});

test('同名品と空きのあった左右の指輪も現物で戻る。二本の指を交換しても増減しない', () => {
  const g = arena();
  const left = wear(g,'ring','ring1');
  expect(recordOutfit(g,0,'左だけ')).toBe(true);
  const right = wear(g,'ring','ring1');
  g.equip(left,'ring2');
  expect(recordOutfit(g,1,'両方')).toBe(true);
  const before = ids(g);
  for (let j=0; j<24; j++) {
    expect(g.changeOutfit(j%2)).toBe(true);
    expect(g.gear.ring1).toBe(j%2?right:left);
    expect(g.gear.ring2).toBe(j%2?left:right);
    expect(ids(g)).toEqual(before);
  }
  // 実際にもう一方が空なら片方だけに戻す。
  delete g.gear.ring1;
  g.items.push(right);
  expect(g.changeOutfit(0)).toBe(true);
  expect(g.gear.ring1).toBe(left);
  expect(g.gear.ring2).toBeUndefined();
  expect(ids(g)).toEqual(before);
});

test('装備を鍛えても登録を保つ。二つの支度と手動保護は、消しても互いに巻き込まない', () => {
  const g = arena(), a = g.gear.weapon!, b = g.gear.head!;
  expect(recordOutfit(g,2,'門前')).toBe(true);
  expect(recordOutfit(g,4,'坑道')).toBe(true);
  const alt = wear(g,'bow');
  const other = wear(g,'hood','head');
  g.store.iron = g.store.dust = 500;
  g.level = 15;
  expect(temper(g,a)).toBe(true);
  expect(fitOutfit(g,2)!.gear.weapon).toBe(a);
  expect(a.level).toBe(15);
  expect(reservations(g,a)).toEqual(['門前','坑道']);
  const saved = { ...g.store };
  g.salvage(a);
  expect(g.store).toEqual(saved);
  expect(g.items).toContain(a);
  expect(recordOutfit(g,2,'籠城')).toBe(true);
  expect(reservations(g,a)).toEqual(['坑道']);
  expect(reservations(g,alt)).toEqual(['籠城']);
  b.lock = true;
  forgetOutfit(g,4);
  expect(reservations(g,a)).toEqual([]);
  g.salvage(b);
  expect(g.items).toContain(b);
  g.salvage(a);
  expect(g.items).not.toContain(a);
  expect(g.gear.head).toBe(other);
});

test('切り替える際に体力の途中経過を経ず、回復も補充も行わない。未使用点は増えた分も含めて保つ', () => {
  const g = arena(), h = g.hero;
  g.talents = { marrow:2 }; g.points = 1; g.level=18;
  wear(g,'ring','ring2',[['hp',50],['dodge',1]]);
  g.refresh();
  expect(recordOutfit(g,0,'大盾')).toBe(true);
  const first = g.stats.hp;
  wear(g,'ring','ring2');
  wear(g,'ring','ring1',[['hp',50],['dodge',1]]);
  // 両方の品を記録する。片側だけに体力を付けた二組。
  wear(g,'ring','ring1');
  g.changeOutfit(0);
  expect(recordOutfit(g,0,'大盾')).toBe(true);
  const left = wear(g,'ring','ring1',[['hp',50],['dodge',1]]);
  wear(g,'ring','ring2');
  h.hp = first; h.dodges = 2;
  expect(g.stats.hp).toBe(first);
  expect(g.changeOutfit(0)).toBe(true);
  expect(g.items).toContain(left);
  expect(h.hp).toBe(first);
  expect(h.dodges).toBe(2);
  g.talents = { breath:2, stride:1 }; g.points=3; g.refresh();
  h.hp = 20; h.dodges = 0; h.flasks=0; h.spirit=0;
  h.cds['volley'] = 22;
  const old = g.talents;
  const stats = fitOutfit(g,0)!, expected = statsFor(g,stats.gear,stats.talents);
  expect(g.talents).toBe(old);
  expect(g.changeOutfit(0,false)).toBe(false);
  expect(g.changeOutfit(0)).toBe(true);
  expect(g.stats).toEqual(expected.stats);
  expect(g.talents).toEqual({marrow:2});
  expect(pointTotal(g)).toBe(6);
  expect(g.points).toBe(4);
  expect([h.hp,h.dodges,h.flasks,h.spirit,h.cds['volley']]).toEqual([20,0,0,0,22]);
});

test('支度でも持ち替えの最中は元の武器の間隔が残る。手放した武器の追撃を残さない', () => {
  const g = arena({origin:'hunter'}), h = g.hero, bow = g.gear.weapon!;
  recordOutfit(g,0,'塀の裏');
  wear(g,'mace');
  recordOutfit(g,1,'門の内');
  g.changeOutfit(0);
  for (let i=0; i<20 && !g.shots.length; i++) run(g,1,{attack:true});
  expect(g.shots).toHaveLength(1);
  const flying = g.shots[0];
  h.buffs.retort = 2;
  expect(g.changeOutfit(1)).toBe(true);
  expect(h.act?.kind).toBe('regrip');
  expect(h.buffs.retort).toBeUndefined();
  expect(flying.hit.kit?.weaponId).toBe(bow.id);
  expect(g.changeOutfit(0)).toBe(true);
  expect(g.gear.weapon).toBe(bow);
  run(g,5,{attack:true});
  expect(g.shots).toHaveLength(1);
});

test('古い支度に後で覚えた同じ技を残さない。装備中の技を外す時だけ切り替えの力を止める', () => {
  const g = arena();
  setSkill(g,0,'torch');
  recordOutfit(g,0,'炬火');
  g.level=10;
  setSkill(g,3,'torch');
  const stale = { r:20, hp:1, tick:0.5, hit:{ type:'holy' as const, dmg:2 } };
  g.toggles.torch = stale;
  g.toggles.mire = stale;
  expect(g.changeOutfit(0)).toBe(true);
  expect(g.skillBar.map(q=>q?.id??null)).toEqual(['torch','smite',null,null,null,null]);
  expect(g.toggles.mire).toBeUndefined();
  expect(g.toggles.torch).toBe(stale);
});

function beforeSave() {
  const g = new Game({seed:42,origin:'knight'});
  g.enter('home');
  g.talents = {marrow:2, plate:1}; g.points=6; g.refresh();
  expect(recordOutfit(g,1,'　盾で押し返す　')).toBe(true);
  wear(g,'bow');
  expect(recordOutfit(g,5,'矢で射抜く')).toBe(true);
  return g;
}

test('深い夜と読み込みで、登録した個体・左右・振り方・空き・分解保護を維持する', () => {
  const g = beforeSave(), first = g.outfits[1]!.slots.weapon!;
  const save=saveGame(g);
  forgetOutfit(g,1);
  expect(g.reserved.has(first)).toBe(false);
  const q=loadGame(save)!;
  expect(q.reserved.has(first)).toBe(true);
  deepen(q);
  const out=loadGame(saveGame(q))!;
  expect(out.outfits[1]?.name).toBe('盾で押し返す');
  expect(out.changeOutfit(1)).toBe(true);
  expect(out.gear.weapon?.id).toBe(first);
  expect(out.talents).toEqual({marrow:2,plate:1});
  expect(out.reserved).toEqual(q.reserved);
  expect(ids(out)).toEqual(ids(g));
});

test('支度の改名では今の装備を上書きせず、袋と他の支度の保護は残す', () => {
  const g = beforeSave(), before = structuredClone(g.outfits[1]!);
  const first = g.items.find(q=>q.id===before.slots.weapon)!;
  expect(renameOutfit(g,0,'未記録')).toBe(false);
  expect(renameOutfit(g,1,'\u202e　盾で矢を返す　\u2069')).toBe(true);
  expect(g.outfits[1]).toEqual({...before,name:'盾で矢を返す'});
  expect(reservations(g,first)).toEqual(['盾で矢を返す']);
  expect(renameOutfit(g,1,'一二三四五六七八九十百千万　外')).toBe(true);
  expect(g.outfits[1]!.name).toBe('一二三四五六七八九十百千万');
  expect(reservations(g,g.gear.weapon!)).toEqual(['矢で射抜く']);
  expect(loadGame(saveGame(g))?.outfits).toEqual(g.outfits);
});

const broken: Record<string,(v:Outfit)=>void> = {
  missing: v=>{ v.slots.weapon=1300; },
  repeat: v=>{ v.slots.ring2=v.slots.head; },
  incompatible: v=>{ v.skills[0]='volley'; },
  locked: v=>{ v.skills[1]='riposte'; },
  duplicate: v=>{ v.skills[0]='smite'; },
  slot: v=>{ v.skills.push(null); },
  stolen: v=>{ v.talents={marrow:3,plate:2,breath:3,stride:2}; },
  over: v=>{ v.talents={marrow:4}; },
  invalid: v=>{ v.talents={stubborn:1}; },
  blank: v=>{ v.name=''; },
  badKey: v=>{ v.talents={constructor:1}; },
};
test.each(Object.keys(broken))('破損した支度から品や点を作らない。途中まで着替えもしない　%s', key => {
  const g = beforeSave();
  broken[key](g.outfits[1]!);
  const before = saveGame(g);
  expect(g.changeOutfit(1)).toBe(false);
  expect(saveGame(g)).toEqual(before);
  expect(loadGame(before)).toBeNull();
  expect(g.reserved.has(g.gear.weapon!.id)).toBe(true);
});

test('記録を重ねても品は増えない。全8部位が袋か装備欄の片方に一つだけ残る', () => {
  const g = beforeSave();
  for (let i=0; i<6; i++) {
    for (const {slot,kind} of SLOTS) {
      const it=makeItem(g.rng,{kind,level:14});
      g.addItem(it); g.equip(it,slot);
    }
    expect(recordOutfit(g,i,'遠征'+i)).toBe(true);
  }
  const before = ids(g), state = g.rng.state;
  for (let i=0;i<300;i++) {
    expect(g.changeOutfit(i%6)).toBe(true);
    expect(ids(g)).toEqual(before);
    expect(new Set(before).size).toBe(before.length);
    expect(pointTotal(g)).toBe(9);
  }
  expect(g.rng.state).toBe(state);
});

test('記録した並と良品は一括分解、確認済み、拾い物の各候補から外し、個別の保護を外しても残す', () => {
  const g = arena();
  const it = g.gear.weapon!;
  it.lock = true;
  const gloves = wear(g,'gauntlets','hands');
  gloves.rank = 1;
  gloves.virtues = ['wallop'];
  recordOutfit(g,0,'反撃');
  wear(g,'gauntlets','hands'); wear(g,'spear');
  it.lock = false;
  const candidates = () => [
    plain(it,g.reserved), inspected(gloves,g.reserved), selectable(gloves,g.reserved),
    quickScrap(it,g.wish,g.reserved),quickScrap(gloves,g.wish,g.reserved),
  ];
  expect(candidates()).toEqual([false,false,false,false,false]);
  forgetOutfit(g,0);
  expect(candidates()).toEqual([true,true,true,true,true]);
});

test('着替え前後で振った点を保つ選択。技への先行入力と待ち時間を取り違えない', () => {
  const g = arena(), h = g.hero;
  const first = g.gear.weapon;
  g.talents = {marrow:2}; g.points=8;
  expect(recordOutfit(g,0,'盾の間')).toBe(true);
  wear(g,'rite'); g.talents = {breath:3, stride:2, focus:1}; g.points=4;
  g.refresh();
  h.buffer = {kind:'skill',slot:0,t:0.15};
  h.cds['lunge'] = 7;
  expect(g.changeOutfit(0,false)).toBe(true);
  expect(g.gear.weapon).toBe(first);
  expect(g.points).toBe(4);
  expect(g.talents).toEqual({breath:3, stride:2, focus:1});
  expect(g.skillBar[0]?.id).toBe('lunge');
  expect(h.buffer).toBeNull();
  expect(h.cds['lunge']).toBe(7);
  expect(g.changeOutfit(0)).toBe(true);
  expect(g.points).toBe(8);
  expect(g.talents).toEqual({marrow:2});
});
