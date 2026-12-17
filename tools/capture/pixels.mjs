// 文字を重ねない本番動画は、PNG の圧縮、文字列化、展開を挟まずに 1 コマずつ受け取る。
// Vite のループバック接続で、待っている画像 1 枚だけを書き込める。命令もファイル名も受け付けない。
import { randomUUID } from 'node:crypto';

export class PixelPipe {
  #pending;

  plugin() {
    return {
      name: 'lychgate-pixels',
      configureServer: ({ middlewares }) => {
        middlewares.use((req, res, next) => {
          const slot = this.#pending;
          if (!slot || req.url !== slot.path) return next();
          if (req.method !== 'POST' || req.headers.origin !== slot.origin ||
              req.headers['content-length'] !== String(slot.size) || slot.data) {
            req.resume();
            res.writeHead(400).end();
            return;
          }
          const data = slot.data = Buffer.allocUnsafe(slot.size);
          let written = 0;
          req.on('data', block => { written += block.copy(data, written); });
          req.on('end', () => {
            slot.complete = written === slot.size;
            res.writeHead(slot.complete ? 204 : 400).end();
          });
          req.on('error', () => res.destroy());
        });
      },
    };
  }

  async read(page, tick, { width, height }) {
    if (this.#pending) throw new Error('映像の転送中です。撮影は一つずつ実行してください');
    const slot = this.#pending = {
      origin: new URL(page.url()).origin, path: '/__pixels/' + randomUUID(), size: width * height * 4,
    };
    try {
      const frame = await page.evaluate(async ([tick, path]) => {
        const { pixels, ...result } = window.__av.capture.pixels(tick);
        // 配列のまま渡すと DevTools にも全画素が複製され、転送に時間がかかる。
        const res = await fetch(path, { method: 'POST', body: new Blob([pixels]), signal: AbortSignal.timeout(60000) });
        if (!res.ok) throw new Error('画素の転送に失敗しました。解像度を確認してください');
        return result;
      }, [tick, slot.path]);
      if (!slot.complete) throw new Error('描画した画像の一部が届きませんでした');
      return { ...frame, image: slot.data };
    } finally {
      this.#pending = undefined;
    }
  }
}
