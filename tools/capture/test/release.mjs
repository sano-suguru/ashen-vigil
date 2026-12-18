// 本番用エントリーポイントを Vite でビルドし、開発用の操作・記録・保存処理が含まれないことを検証する。
import assert from 'node:assert/strict';
import { build } from 'vite';

const result = await build({ mode: 'production', logLevel: 'error', build: { write: false } });
const outputs = [result].flat().flatMap(b => b.output);
const chunks = outputs.filter(x => x.type === 'chunk');
assert.ok(chunks.length > 0);
assert.deepEqual(outputs.filter(x => x.fileName.endsWith('.html')).map(x => x.fileName), ['index.html']);
for (const chunk of chunks) {
  for (const [name, part] of Object.entries(chunk.modules)) {
    if (part.renderedLength > 0) assert.doesNotMatch(name.replaceAll('\\', '/'), /\/(src\/capture\/|tools\/capture\/|deep-clone\.ts|game\/capture-event\.ts)/);
  }
  assert.doesNotMatch(chunk.code, /\b(__av|onCapture|captureImpact|captureBuildings|captureComboHits|lordAwake|copyResidentMemory|copyFlowMemory|resumePathJob|pathJobState|newCameraMotion|saveMotion|prepareCameras)\b/);
}
console.log(JSON.stringify({ success: true, chunks: chunks.length }));
