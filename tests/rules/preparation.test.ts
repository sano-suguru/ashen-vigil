import { expect, test, vi } from 'vitest';
import { arena, learn, wear } from '../helpers/game';
import { gearOf } from '../../src/render/look';
import { carvings, Preparation } from '../../src/render/prepare';
import { carve, posesFor, type Carving } from '../../src/art/actors';
import { fold } from '../../src/art/stack/poses';
import { shadeFigure } from '../../src/art/stack/kit';
import { handling } from '../../src/game/handling';
import { Game } from '../../src/game/game';

test('区画にいない主や討った主を除き、形態を変える主の後半と今の武器・技を含める', () => {
  const g = arena({origin:'knight'});
  wear(g,'sword','weapon',{make:2});
  learn(g,'bash');
  for (const id of ['warden','root']) g.zone.packs.push({boss:id,foes:[],x:500,y:500,r:18});
  g.flags['slain:root'] = 1;
  const list = carvings(g,gearOf(g));
  expect(new Set(list.map(v=>v.key)).size).toBe(list.length);
  expect(new Set(list.flatMap(v=>'id' in v ? [v.id] : []))).toEqual(new Set(['warden','warden:1']));
  const poses = list.flatMap(v=>'gear' in v ? [v.pose] : []);
  for (const a of handling('sword',g.gear.weapon).swings) expect(poses).toContain(a.pose);
  for (const p of ['bash','block','left','right','back','drink','kneel','down']) expect(poses).toContain(p);
});

test('翌日の大群は、現地の群れに混じらない巨体と指揮官も準備する', () => {
  const g = new Game({seed:42});
  g.enter('home');
  g.plan = {kind:'harvest',day:g.day+1,lead:'manor',roads:[0],big:true};
  const ids = carvings(g,gearOf(g)).flatMap(v=>'id' in v ? [v.id] : []);
  expect(ids).toContain('harrow');
  expect(ids).toContain('manor');
});

test('準備を待つ間に持ち替えた時、次の一枚から新しい装備を使う。転送した立体の画素も照合する', () => {
  const g = arena({origin:'knight'}), work = new Preparation();
  const sent: Carving[] = [];
  let reply: (a:unknown) => void;
  class Thread {
    set onmessage(fn:typeof reply) { reply = fn; }
    postMessage(job:Carving):void { sent.push(structuredClone(job)); }
  }
  vi.stubGlobal('Worker',Thread);
  try {
    work.refresh(g,true);
    wear(g,'bow');
    work.refresh(g);
    expect(sent).toHaveLength(1);
    const first = sent[0], body = carve(first), f = fold(body);
    const expected = shadeFigure(body,Math.PI/4);
    const received = structuredClone(f,{transfer:[f.cells.buffer,f.start.buffer,f.runs.buffer,f.fine.buffer]});
    expect(f.cells.byteLength).toBe(0);
    reply!({data:{key:first.key,f:received}});
    const actual = posesFor(first).draw(first.key,()=>{throw Error('転送済み');},m=>shadeFigure(m,Math.PI/4));
    expect(actual).toEqual(expected);
    expect(sent).toHaveLength(2);
    expect(sent[1]).toMatchObject({gear:{fam:'bow'}});
  } finally { vi.unstubAllGlobals(); }
});
