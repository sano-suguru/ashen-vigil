// 文字を重ねない本番動画は、PNG 圧縮や Base64 エンコードを省き、RGBA データを 1 フレームずつ受信する。
// Vite のループバック接続で、要求した 1 フレームだけを受け付ける。コマンドやファイル名は受け付けない。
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

  async read(page, tick, { width, height }, subject) {
    if (this.#pending) throw new Error('映像の転送中です。撮影は一つずつ実行してください');
    const slot = this.#pending = {
      origin: new URL(page.url()).origin, path: '/__pixels/' + randomUUID(), size: width * height * 4,
    };
    try {
      const frame = await page.evaluate(async ([tick, path, subject]) => {
        const { pixels, ...result } = window.__av.capture.pixels(tick, subject);
        // 配列をそのまま返すと DevTools でも全ピクセルをコピーするため、転送に時間がかかる。
        const res = await fetch(path, { method: 'POST', body: new Blob([pixels]), signal: AbortSignal.timeout(60000) });
        if (!res.ok) throw new Error('画素の転送に失敗しました。解像度を確認してください');
        return result;
      }, [tick, slot.path, subject]);
      if (!slot.complete) throw new Error('描画した画像の一部が届きませんでした');
      return { ...frame, image: slot.data };
    } finally {
      this.#pending = undefined;
    }
  }
}
