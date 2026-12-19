// 旧コマンドからも共通の下見を呼ぶ。絞り込みと比較画像は npm run -s capture -- survey で。
import { Studio } from '../capture/api.mjs';

const studio = await Studio.open();
try {
  const seed = Number(process.env.SEED ?? 12345);
  await studio.run({ cmd: 'load', seed });
  const places = {};
  for (const kind of (await studio.run({ cmd: 'status' })).places) {
    const { places: list } = await studio.run({ cmd: 'survey', kind, limit: ['wild', 'road'].includes(kind) ? 15 : 200 });
    if (list.length) places[kind] = list;
  }
  console.log(JSON.stringify({ seed, places }));
} finally { await studio.close(); }
