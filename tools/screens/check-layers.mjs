// npm run dev の後に node tools/screens/check-layers.mjs。ゲームを進めずに、仕上げ前のピクセルを検査する。
import { chromium } from 'playwright';

const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  // ゲームの描画ループを動かさず、開発サーバーから同じシェーダーを読み込む。
  await page.route('**/layers.html', route => route.fulfill({ contentType: 'text/html', body: '<link rel="icon" href="data:,">' }));
  await page.goto((process.env.BASE_URL || 'http://localhost:5173') + '/layers.html');
  await page.evaluate(async () => {
    const { ChunkImage, MaskPath, Renderer, Post, figures, resetAtlases, TexturePage, resetBakes, getBaked, setSnow, flameSprite } = await import('/tools/screens/layer-modules.js');
    const post = Post.create();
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

    // 地面は初回だけ送る。雪の重ね描きで同じチャンクを再利用し、捨てたら GPU のテクスチャも解放する。
    const chunk = new ChunkImage({ width: 1, height: 1, data: new Uint8ClampedArray([12, 34, 56, 255]) });
    const groundTex = chunk.texture(gl);
    if (chunk.texture(gl) !== groundTex || chunk.pixels !== null) throw new Error('地面の再転送かピクセルの二重保持');
    const sample = post.target('sample', 1, 1);
    post.scene.begin(sample);
    post.scene.image(groundTex, 0, 0, 1, 1, 0, 0, 1, 1);
    post.scene.flush();
    check('地面の色', sample, 0, 0, [12, 34, 56, 255]);
    chunk.dispose(gl);
    if (gl.isTexture(groundTex)) throw new Error('地面のテクスチャが残っている');

    // 同じ灯りを二つ重ねても芯は明るくならない。違う色は成分ごとに明るい方を取る。
    const light = post.target('light', 9, 7);
    const warm = [4.5, 3.5, 3, 0, 1, 0.5, 0, 0.4];
    const cool = [4.5, 3.5, 3, 0, 0, 0.25, 1, 0.4];
    post.lightMap(light, [...warm, ...warm, ...cool], [0.1, 0.1, 0.1], null, 0);
    check('灯りの重なり', light, 4, 3, [143, 85, 143, 255]);
    check('灯りの外', light, 0, 0, [26, 26, 26, 255]);

    const nrm = post.target('nrm', 9, 7), mark = post.target('mark', 9, 7);
    // 高さは地面の描画先では下から、仕上げの画像では上から数える。
    // 半分に縮める時、元の 2×2 の左上を使う（点の粗さで縮めたシーンと揃える）。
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
    // 前の処理が二番目のテクスチャユニットで面の向きを読んだままでも、同じ描画先に書ける。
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
    const path = new MaskPath();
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

    // 浅い斜面がピクセルの角をかすめる。上下の行にわずかな色が混ざると、地面や人物の判定が変わる。
    const slope = new MaskPath();
    slope.moveTo(0, 0);
    slope.lineTo(5, 0);
    slope.lineTo(5, 2.5);
    slope.lineTo(0, 1.5);
    surfaces.start(nrm, 1, 159);
    surfaces.clips.push(slope);
    surfaces.draw(eye, 0, 0, 5, 4, 'normal');
    surfaces.clips.pop();
    check('斜面のすぐ上の人物', nrm, 2, 1, [128, 204, 230, 255]);
    check('斜面のすぐ下の地面', nrm, 2, 2, [159, 0, 255, 255]);
    // ほぼ水平な辺では、交点の隣のピクセルも角だけをかすめる。
    const shallow = new MaskPath();
    shallow.moveTo(0, 0);
    shallow.lineTo(20.92, 0);
    shallow.lineTo(20.92, 3);
    shallow.lineTo(0.92, 2);
    shallow.lineTo(0, 2);
    surfaces.start(nrm, 1, 159);
    surfaces.clips.push(shallow);
    surfaces.draw(eye, 0, 0, 5, 4, 'normal');
    surfaces.clips.pop();
    check('緩い斜面の下の地面', nrm, 1, 2, [159, 0, 255, 255]);

    // 同じページ内で合成し、左右を反転しても範囲外の色を拾わない。
    const strip = figures.allocate(2, 1), pair = figures.allocate(3, 1);
    const ink = strip.image();
    ink.data.set([255, 0, 0, 255, 0, 255, 0, 128]);
    strip.put(ink);
    pair.compose([{ tile: strip, x: 0, y: 0 }, { tile: strip, x: 1, y: 0 }]);
    const scene = post.scene;
    scene.begin(post.target('scene', 9, 7));
    scene.save();
    scene.transform(-1, 0, 0, 1, 6, 0);
    pair.draw(scene, 0, 0, 6, 2);
    scene.restore();
    const calls = scene.batch.calls;
    scene.fillStyle = '#0000ff';
    for (let i = 0; i < 2048; i++) scene.fillRect(1, 2, 1, 1);
    scene.flush();
    const out = post.target('scene', 9, 7);
    if (scene.batch.calls - calls !== 2) throw new Error('一度に送る四角の数が違う');
    check('半透明の縁', out, 0, 1, [0, 128, 0, 128]);
    check('合成の順番', out, 2, 1, [255, 0, 0, 255]);
    check('反転した先頭', out, 5, 0, [255, 0, 0, 255]);
    check('反転したテクスチャの外', out, 6, 0, [0, 0, 0, 0]);
    check('次のまとまり', out, 1, 2, [0, 0, 255, 255]);

    // テクスチャユニットに収まらない数のページを使い、境目にも半透明の画像を重ねる。
    const pages = Array.from({ length: 9 }, () => new TexturePage(1, 1));
    scene.begin(out);
    for (const [i, p] of pages.entries()) {
      p.put(0, 0, 1, 1, new Uint8ClampedArray([i === 8 ? 0 : 255, 0, i === 8 ? 255 : 0, 128]));
      scene.image(p.tex, 0, 0, 1, 1, i, 0, 2, 1);
    }
    scene.flush();
    check('ページを替えた時の順番', out, 8, 0, [64, 0, 128, 192]);
    for (const p of pages) p.dispose();
    // 同じ向きに重なる切り口は穴にならない。別の切り口を重ねた時は共通の所だけを残す。
    const gate = new MaskPath();
    gate.rect(0, 0, 3, 5);
    gate.rect(2, 1, 3, 3);
    const cover = new MaskPath();
    cover.moveTo(1, 0);
    cover.lineTo(5, 0);
    cover.lineTo(1, 4);
    scene.begin(out);
    scene.save();
    scene.clip(gate);
    scene.clip(cover);
    scene.fillStyle = '#ffffff';
    scene.fillRect(0, 0, 8, 6);
    scene.restore();
    scene.flush();
    check('重なった切り口', out, 2, 1, [255, 255, 255, 255]);
    check('斜めの縁', out, 3, 1, [128, 128, 128, 128]);
    check('門の外', out, 4, 0, [0, 0, 0, 0]);
    check('斜めの縁の外', out, 2, 3, [0, 0, 0, 0]);
    if (gl.getParameter(gl.UNPACK_ALIGNMENT) !== 4) throw new Error('切り抜きの転送設定が残っている');

    // 寄せ具合0.11の住民。出力の51.5は元画像の26とちょうど重なるので、左の25を選ぶ。
    const outline = figures.allocate(49, 1);
    const line = outline.image();
    line.data.set([220, 206, 170, 255], 25 * 4);
    outline.put(line);
    const silhouette = post.target('xray', 98, 1);
    scene.begin(silhouette);
    scene.fillRect(0, 0, 98, 1);
    scene.globalCompositeOperation = 'source-in';
    outline.draw(scene, 0.02, 0, 97.02, 1);
    scene.flush();
    check('隠れた住民の輪郭', silhouette, 51, 0, [220, 206, 170, 255]);
    check('輪郭の外', silhouette, 52, 0, [0, 0, 0, 0]);

    // 前のマスクをシーンに適用する前に、次の大きなマスクでテクスチャを作り直さない。
    const mock = { post, heroParts: [] };
    const wall = { color: strip.page.color, sx: strip.sx, sy: strip.sy, sw: 1, sh: 1 };
    scene.begin(out);
    for (const [x, w] of [[0, 2], [4, 65]]) {
      Renderer.prototype.drawHoled.call(mock, wall, x, 0, w, 2, 1, 0, 0, scene, false);
    }
    scene.flush();
    check('下書きを広げる前の建物', out, 0, 0, [255, 0, 0, 255]);
    check('下書きを広げた後の建物', out, 4, 0, [255, 0, 0, 255]);

    // 祭壇の主の色を明るくしても、アルファを乗算した色はアルファを超えない。
    const bright = figures.allocate(2, 1);
    bright.tinted(strip, [1.2, 1.15, 1]);
    scene.begin(out);
    bright.draw(scene, 0, 0);
    scene.flush();
    check('半透明の色替え', out, 1, 0, [0, 128, 0, 128]);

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
    if (!gl.isTexture(tex) || !gl.isTexture(house.normal.tex)) throw new Error('アトラスがない');
    resetBakes(post);
    if (gl.isTexture(tex) || gl.isTexture(house.normal.tex) || eye.touch()) throw new Error('前の世界のアトラスが残っている');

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
  console.log('ポストプロセス前のピクセルと描画先の解放を確認しました。');
} finally {
  await browser.close();
}
