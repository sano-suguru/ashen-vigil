// 枠とアイコン、起動画面と手帳の地図を HTML / CSS に渡す。描画用の canvas は作らない。
// PNG（RGBA8、各行のフィルターなし、DEFLATE の非圧縮ブロック）。ゲーム中の毎フレームの画像には使わない。
const crcTable = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let i = 0; i < 8; i++) n = (n >>> 1) ^ ((n & 1) ? 0xedb88320 : 0);
  return n;
});

function png({ width, height, data }: ImageData): Uint8Array<ArrayBuffer> {
  const row = width * 4, size = (row + 1) * height;
  const bytes = new Uint8Array(8 + 3 * 12 + 13 + 6 + size + Math.ceil(size / 65535) * 5);
  const view = new DataView(bytes.buffer);
  bytes.set([137, 80, 78, 71, 13, 10, 26, 10]);
  let p = 8;
  function chunk(tag: string, write: () => void): void {
    const start = p + 4;
    p = start;
    for (const c of tag) bytes[p++] = c.charCodeAt(0);
    write();
    view.setUint32(start - 4, p - start - 4);
    let crc = -1;
    for (let i = start; i < p; i++) crc = crcTable[(crc ^ bytes[i]) & 255] ^ (crc >>> 8);
    view.setUint32(p, ~crc);
    p += 4;
  }
  chunk('IHDR', () => {
    view.setUint32(p, width);
    view.setUint32(p + 4, height);
    bytes.set([8, 6, 0, 0, 0], p + 8);
    p += 13;
  });
  chunk('IDAT', () => {
    bytes.set([0x78, 1], p);
    p += 2;
    let a = 1, b = 0, j = 0;
    for (let i = 0; i < size; i++) {
      if (i % 65535 === 0) {
        const n = Math.min(65535, size - i);
        bytes[p++] = i + n === size ? 1 : 0;
        view.setUint16(p, n, true);
        view.setUint16(p + 2, ~n, true);
        p += 4;
      }
      const v = i % (row + 1) === 0 ? 0 : data[j++];
      bytes[p++] = v;
      a = (a + v) % 65521;
      b = (b + a) % 65521;
    }
    view.setUint32(p, (b << 16) | a);
    p += 4;
  });
  chunk('IEND', () => {});
  return bytes;
}

/** 小さな枠とアイコンは CSS から何度も参照する。 */
export function pixelURL(img: ImageData): string {
  return 'data:image/png;base64,' + btoa(String.fromCharCode(...png(img)));
}

/** 地図は大きいので文字列にせず、その一枚を読み終えたら解放する。 */
export function setMap(el: HTMLImageElement, img: ImageData): void {
  const url = URL.createObjectURL(new Blob([png(img)], { type: 'image/png' }));
  el.onload = el.onerror = () => URL.revokeObjectURL(url);
  el.src = url;
}
