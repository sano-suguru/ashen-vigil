// npm run dev の後に node tools/screens/check-layers.mjs。ゲームを進めずに、仕上げ前の画素を検査する。
import { chromium } from 'playwright';

const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  // ゲームの描画ループを動かさず、開発サーバーから同じシェーダーを読み込む。
  await page.route('**/layers.html', route => route.fulfill({ contentType: 'text/html', body: '<link rel="icon" href="data:,">' }));
  await page.goto((process.env.BASE_URL || 'http://localhost:5173') + '/layers.html');
  await page.evaluate(async () => {
    const { Post } = await import('/src/render/post.ts');
    const post = Post.create();
    if (!post) throw new Error('WebGL2 の仕上げを作れない');
    const { gl, surfaces, emission } = post;
    const check = (name, out, x, y, expected) => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, out.fb);
      const pixel = new Uint8Array(4);
      gl.readPixels(x, y, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
      const error = gl.getError();
      if (error || pixel.some((v, i) => Math.abs(v - expected[i]) > 1))
        throw new Error(`${name}：期待 ${expected}、実際 ${pixel}、WebGL エラー ${error}`);
    };

    // 同じ灯りを二つ重ねても芯は明るくならない。違う色は成分ごとに明るい方を取る。
    const light = post.target('light', 9, 7);
    const warm = [4.5, 3.5, 3, 0, 1, 0.5, 0, 0.4];
    const cool = [4.5, 3.5, 3, 0, 0, 0.25, 1, 0.4];
    post.lightMap(light, [...warm, ...warm, ...cool], [0.1, 0.1, 0.1], null, 0);
    check('灯りの重なり', light, 4, 3, [143, 85, 143, 255]);
    check('灯りの外', light, 0, 0, [26, 26, 26, 255]);

    const nrm = post.target('nrm', 9, 7), mark = post.target('mark', 9, 7);
    const src = document.createElement('canvas');
    src.width = src.height = 4;
    const c = src.getContext('2d');
    c.fillStyle = 'rgb(128,204,200)';
    c.fillRect(1, 2, 1, 1);
    const part = { sx: 1, sy: 2, sw: 1, sh: 1 };
    surfaces.start(nrm, 0.5, 159);
    surfaces.draw(src, 2, 4, 4, 4, 'normal', part);
    check('人物の印', nrm, 1, 2, [128, 204, 200, 255]);
    check('地面', nrm, 1, 4, [159, 0, 255, 255]);
    surfaces.markTarget(mark);
    surfaces.draw(src, 2, 4, 4, 4, 'mark', part, false, 0.5);
    check('薄れた目印', mark, 1, 2, [64, 102, 100, 128]);
    surfaces.draw(src, 2, 4, 2, 4, 'erase', part);
    check('手前の物', mark, 1, 2, [0, 0, 0, 0]);
    check('隠れない目印', mark, 2, 2, [64, 102, 100, 128]);

    const emis = post.target('emis', 9, 7);
    emission.rect(1, 1, 1, 1, [200, 0, 0], 1);
    emission.rect(1, 1, 1, 1, [0, 200, 0], 0.5);
    emission.additive();
    emission.rect(1, 1, 1, 1, [0, 0, 200], 0.5);
    emission.draw(emis);
    check('光る物の重ね順', emis, 1, 1, [100, 100, 100, 255]);
    emission.draw(emis);
    check('光が消えた後', emis, 1, 1, [0, 0, 0, 0]);
    post.resize();
    if (gl.isTexture(emis.tex) || gl.isFramebuffer(light.fb)) throw new Error('変更前の描き先が残っている');
  });
  console.log('仕上げ前の画素と描き先の解放を確認しました。');
} finally {
  await browser.close();
}
