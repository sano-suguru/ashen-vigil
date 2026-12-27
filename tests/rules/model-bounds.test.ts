import { expect, test } from 'vitest';
import { BOSS_ART, type BossPose } from '../../src/art/stack/boss';
import { Model } from '../../src/art/stack/kit';

test('主と大型の敵は、振り抜いた得物や冠の先まで立体の範囲に収まる', () => {
  const clipped: string[] = [];
  // 描画範囲の外側だけ、素材が置かれる点を拾う。床を貫く刃や地中にいる蟲の下は含めない。
  // 画素やボクセルの配列を毎回確保せず、絵で使うのと同じ単位と姿勢で確かめる。
  for (const [id, a] of Object.entries(BOSS_ART)) {
    for (const pose of Object.keys(a.n) as BossPose[]) {
      const r = a.r, edge = Math.ceil((a.span?.[pose] ?? a.half)*r), roof = Math.ceil(a.height*r);
      const m = new Model(r,a.mats,1,1);
      m.feature = () => {};
      let outside = false;
      m.fill = (_,lo,hi,material,_thin,accept) => {
        const x0 = Math.floor(lo[0]*r), x1 = Math.ceil(hi[0]*r);
        const y0 = Math.floor(lo[1]*r), y1 = Math.ceil(hi[1]*r);
        const z0 = Math.max(0,Math.floor(lo[2]*r)), z1 = Math.ceil(hi[2]*r);
        if (outside || x0>=-edge && x1<edge && y0>=-edge && y1<edge && z1<roof) return;
        for (let z=z0; z<=z1; z++) for (let y=y0; y<=y1; y++) {
          if (accept && !accept((y+0.5)/r,(z+0.5)/r)) continue;
          const row = z>=roof || y<-edge || y>=edge;
          for (let x=x0; x<=x1; x++) {
            if (!row && x>=-edge && x<edge) continue;
            if (material((x+0.5)/r,(y+0.5)/r,(z+0.5)/r)>0) { outside=true; return; }
          }
        }
      };
      for (let f=0; f<a.n[pose]!; f++) {
        if (pose==='down' && a.laid && !a.n.kneel && f) continue;
        outside = false;
        a.make(m,pose,f);
        if (outside) clipped.push(`${id}/${pose}/${f}`);
      }
    }
  }
  expect(clipped).toEqual([]);
});
