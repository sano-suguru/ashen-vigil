// npm run dev の後に node tools/screens/check-layers.mjs。ゲームを進めずに、仕上げ前の画素を検査する。
import { chromium } from 'playwright';

const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  // ゲームの描画ループを動かさず、開発サーバーから同じシェーダーを読み込む。
  await page.route('**/layers.html', route => route.fulfill({ contentType: 'text/html', body: '<link rel="icon" href="data:,">' }));
  await page.goto((process.env.BASE_URL || 'http://localhost:5173') + '/layers.html');
  await page.evaluate(async () => {
    const { Post, figures, resetAtlases, TexturePage, resetBakes, getBaked, setSnow, flameSprite } = await import('/tools/screens/layer-modules.js');
    const post = Post.create();
    if (!post) throw new Error('WebGL2 の仕上げを作れない');
    const { gl, surfaces, emission } = post;
    const check = (name, out, x, y, expected) => {
      surfaces.flush();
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
    // 高さは地面の描き先では下から、仕上げの絵では上から数える。
    // 半分に縮める時、元の 2×2 の左上を使う（点の粗さで縮めた場面と揃える）。
    const height = gl.createTexture(), pixels = new Uint8Array(18 * 14 * 4);
    for (let y = 0; y < 14; y++) for (let x = 0; x < 18; x++)
      pixels.set([159 + x * 4, (13 - y) * 8, 255, 255], (y * 18 + x) * 4);
    gl.bindTexture(gl.TEXTURE_2D, height);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 18, 14, 0, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    surfaces.start(nrm, 0.5, 159);
    surfaces.lift(height);
    for (let y = 0; y < 7; y++) for (let x = 0; x < 9; x++)
      check('地面の高さ', nrm, x, y, [159 + x * 8, y * 16, 255, 255]);
    gl.deleteTexture(height);

    resetAtlases(post);
    // ページの途中に入れた死者。半分に縮めても左上の光る目を拾う。
    surfaces.start(nrm, 0.5, 159);
    figures.allocate(5, 3);
    const eye = figures.allocate(2, 2);
    const face = eye.image();
    face.data.fill(255);
    face.data[3] = 254;
    eye.put(face);
    // 前の処理が二番目の読み口で面の向きを読んだままでも、同じ描き先に書ける。
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, nrm.tex);
    surfaces.draw(eye, 0, 0, 2, 2, 'normal', 'dead');
    check('死者の光る目', nrm, 0, 0, [128, 204, 200, 255]);
    surfaces.draw(eye, 2, 0, 4, 4, 'normal', 'dead');
    check('死者の体', nrm, 2, 0, [128, 204, 215, 255]);
    surfaces.draw(eye, 6, 0, 4, 4, 'normal', 'eyes');
    check('這い出す体', nrm, 4, 0, [128, 214, 230, 255]);
    check('這い出す目', nrm, 3, 0, [128, 204, 200, 255]);
    surfaces.draw(eye, 10, 0, 4, 4, 'normal');
    check('住民', nrm, 6, 0, [128, 204, 230, 255]);

    const normal = new TexturePage(4, 4);
    normal.put(1, 2, 2, 1, new Uint8ClampedArray([128,204,200,255, 255,0,0,255]));
    const part = { normal, sx: 1, sy: 2, sw: 1, sh: 1 };
    surfaces.start(nrm, 0.5, 159);
    surfaces.draw(part, 2, 4, 4, 4, 'normal');
    check('人物の印', nrm, 1, 2, [128, 204, 200, 255]);
    check('地面', nrm, 1, 4, [159, 0, 255, 255]);
    surfaces.markTarget(mark);
    surfaces.draw(part, 2, 4, 4, 4, 'mark', undefined, 0.5);
    check('薄れた目印', mark, 1, 2, [64, 102, 100, 128]);
    surfaces.draw(part, 2, 4, 2, 4, 'erase');
    check('手前の物', mark, 1, 2, [0, 0, 0, 0]);
    check('隠れない目印', mark, 2, 2, [64, 102, 100, 128]);

    // 崖の切り抜きと、手前の建物から抜いた主人公の印。
    const path = new Path2D();
    path.rect(0, 0, 2, 4);
    surfaces.start(nrm, 1, 159);
    surfaces.clips.push(path);
    surfaces.draw(eye, 0, 0, 4, 4, 'normal');
    surfaces.clips.pop();
    check('崖の前', nrm, 1, 1, [128, 204, 230, 255]);
    check('崖の裏', nrm, 2, 1, [159, 0, 255, 255]);
    const hole = post.target('hole', 4, 4);
    post.work.begin(hole);
    post.work.fillRect(2, 0, 2, 4);
    post.work.flush();
    surfaces.draw(part, 0, 0, 4, 4, 'normal', undefined, 1, hole);
    check('主人公の形に抜いた所', nrm, 1, 1, [128, 204, 230, 255]);
    check('手前の建物', nrm, 2, 1, [128, 204, 200, 255]);
    normal.dispose();
    for (let i = 0; i < 4; i++) {
      const { tile } = flameSprite(i);
      post.work.begin(nrm);
      tile.draw(post.work, 0, -9);
      post.work.flush();
      const a = new Uint8Array(4);
      gl.readPixels(4, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, a);
      if (a[3] !== 41) throw new Error('松明の根元の光が違う');
    }
    setSnow(3);
    const house = getBaked('house', 1, 0);
    const tex = eye.normal.tex;
    if (!gl.isTexture(tex) || !gl.isTexture(house.normal.tex)) throw new Error('まとめ絵がない');
    resetBakes(post);
    if (gl.isTexture(tex) || gl.isTexture(house.normal.tex) || eye.touch()) throw new Error('前の世界のまとめ絵が残っている');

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
