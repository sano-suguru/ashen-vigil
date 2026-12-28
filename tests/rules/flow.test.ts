import { expect, test } from 'vitest';
import { CELL } from '../../src/game/constants';
import { Flow } from '../../src/game/flow';
import { FREE, GATED, WALLED, Zone } from '../../src/world/zone';

test.each([true, false])('八方の歩数と壁の両脇の狭さを別々に数え、作りかけの地図には誘導しない（壁を壊せる %s）', walls => {
  const z = new Zone({ id:'fork', seed:1, name:'分かれ道', level:1 });
  z.nav.fill(FREE);
  // 最初の一歩だけ広げる。八方それぞれの手間を、回り道を含めずに読める。
  const f = new Flow(walls,0), x = 51*CELL, y = 36*CELL;
  const around = () => [-1,0,1].map(j => [-1,0,1].map(i => f.dist(x+i*CELL,y+j*CELL)));
  const field = [[7,5,7],[5,0,5],[7,5,7]];
  f.begin(z,x,y);
  f.step(z,8);
  expect(f.ready).toBe(false);
  f.step(z,1);
  expect(around()).toEqual(field);
  z.nav[z.cellOf(x+CELL,y)] = GATED;
  z.nav[z.cellOf(x-CELL,y)] = WALLED;
  f.begin(z,x,y);
  f.step(z,2);
  expect(f.busy).toBe(true);
  expect(around()).toEqual(field);
  f.step(z,3);
  expect(f.busy).toBe(false);
  const far = 65535;
  expect(around()).toEqual([[far,65,far],[walls?51:far,0,walls?39:far],[far,65,far]]);
});
