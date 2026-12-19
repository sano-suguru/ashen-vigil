// 成功時には書き込みが確定した記録の番号だけを渡す。失敗時は本体が即時保存と同じ方法で書く。
import { writeAutosave } from './save-store';

self.onmessage = async ({ data }: MessageEvent<{ parts: string[]; active: number }>) => {
  try {
    const key = await writeAutosave(data.parts.join(''), data.active);
    self.postMessage(key);
  } catch {
    self.postMessage(undefined);
  }
};
