// 敵 100 体と戦う時の、一更新の CPU 時間を測る。npm run sim:load -- [敵の数]
import { crowdLoad } from './lib/load';
for (const w of ['home', 'field'] as const) { const r = crowdLoad(w, 3600, +(process.argv[2] ?? 100)); console.log(`${w === 'home' ? '本拠地の大群' : '野の群れ'} 敵${r.foes}体：中央 ${r.p50.toFixed(2)}ms p99 ${r.p99.toFixed(2)}ms 最大 ${r.max.toFixed(2)}ms`); }
