// 32 ビット浮動小数の、ステレオの WAV を読み書きする。混ぜる間に丸めと音割れを起こさないため。
import { readFileSync, writeFileSync } from 'node:fs';

export function writeWav(path, data, rate) {
  const h = Buffer.alloc(44), n = data.byteLength;
  h.write('RIFF', 0); h.writeUInt32LE(36 + n, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(3, 20); h.writeUInt16LE(2, 22); h.writeUInt32LE(rate, 24); h.writeUInt32LE(rate * 8, 28); h.writeUInt16LE(8, 32); h.writeUInt16LE(32, 34); h.write('data', 36); h.writeUInt32LE(n, 40);
  writeFileSync(path, Buffer.concat([h, Buffer.from(data.buffer, data.byteOffset, n)]));
}
/** writeWav で書いた物だけを読む。 */
export function readWav(path) { const b = readFileSync(path); return new Float32Array(Uint8Array.from(b.subarray(44)).buffer); }
