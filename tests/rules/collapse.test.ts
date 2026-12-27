import { expect, test } from 'vitest';
import { MARSHHOLD as M } from '../../src/world/land/marshhold';
import { HIGHHOLD as H } from '../../src/world/land/highhold';
import { propScale } from '../../src/world/zone';
import { collapse } from '../../src/render/collapse';
import { Sheet } from '../../src/render/cels';
import { model } from '../../src/render/stack';

test('鏡、骨、灯台、衝立は元の高さから落ち、カメラの向きが変わっても上端が切れない', () => {
  for (const [kind,v,material] of [
    ['highhold',H.LENS,'glass'], ['highhold',H.RIB,'bone'],
    ['marshhold',M.stand,'wax'], ['marshhold',M.screen,'stone'],
  ] as const) {
    const m = model(kind,v,false), strike = collapse(kind,v,material)!;
    const max = m.h*propScale(kind,v);
    for (const angle of [0.39,2.36,4.72]) {
      const tops = [];
      for(let f=0;f<strike.n;f++) {
        const s=new Sheet(angle,strike.reach(46),strike.up,strike.down);
        strike.air!(s,f,46,1);
        const top=s.px.findIndex(c=>!!c);
        expect(top===-1||top>=s.w).toBe(true);
        tops.push(top<0 ? 0 : s.oy-Math.floor(top/s.w));
      }
      expect(tops[0]).toBeGreaterThan(max*0.75);
      expect(tops.at(-1)!).toBeLessThan(tops[0]*0.65);
    }
    expect(collapse(kind,v,material)).toBe(strike);
  }
});
