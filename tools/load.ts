// 敵を補充しながら60秒戦う。操作を決める時間と、結果を数える時間は含めない。
import { crowdLoad, volleyLoad, type Load } from './lib/load';

const n = +(process.argv[2] ?? 100);
function report(place: string, r: Load): void {
  console.log(`${place} 敵${r.foes}体：中央 ${r.p50.toFixed(2)}ms p99 ${r.p99.toFixed(2)}ms 最大 ${r.max.toFixed(2)}ms`);
}
for (const w of ['home', 'field'] as const) {
  const place = w === 'home' ? '本拠地の大群' : '野の群れ';
  if (process.argv[3] === 'volley') {
    const r = volleyLoad(w, 3600, n);
    report(place, r);
    console.log(`連ね矢${r.volleys}回　矢${r.arrows}本　反射${r.rebounds}回　破片${r.splinters}個　召喚${r.summons}体`);
    console.log(`同時に存在する仲間は最大${r.companions}体、敵味方の弾は最大${r.peak}発。仲間と破片が同時に残った更新は${r.together}回。`);
  } else report(place, crowdLoad(w, 3600, n));
}
