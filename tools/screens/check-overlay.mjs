// npm run dev の後、文字のアトラスと HTML に渡す画像を実際のブラウザで検査する。
import { chromium } from 'playwright';

const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  await page.route('**/text.html', r => r.fulfill({ contentType: 'text/html', body: '<link rel="stylesheet" href="/src/loading.css">' }));
  await page.goto((process.env.BASE_URL || 'http://localhost:5173') + '/text.html');
  const ms = await page.evaluate(async () => {
    const { Renderer } = await import('/src/render/renderer.ts');
    const { setMap } = await import('/src/ui/png.ts');
    const { iconURL, iconPixels } = await import('/src/ui/pixelart.ts');
    const r = new Renderer(document.createElement('canvas'));
    const { post, overlay: text } = r, { scene, gl } = post;
    let out = post.target('text', 256, 144);
    const pixels = () => {
      scene.flush();
      const data = new Uint8Array(out.w * out.h * 4);
      gl.bindFramebuffer(gl.FRAMEBUFFER, out.fb);
      gl.readPixels(0, 0, out.w, out.h, gl.RGBA, gl.UNSIGNED_BYTE, data);
      if (gl.getError()) throw new Error('文字の描画で WebGL エラー');
      return data;
    };
    await document.fonts.load('112px Shinonome');
    text.font = '112px Shinonome';
    text.textBaseline = 'top';
    const draw = () => {
      scene.begin(out);
      text.fillStyle = '#ff0000';
      text.fillText('夜', 0, 0);
      text.fillStyle = '#00ff00';
      text.fillText('夜', 112, 0);
    };
    let uploads = 0;
    const send = gl.texSubImage2D.bind(gl);
    gl.texSubImage2D = (...args) => { uploads++; send(...args); };
    draw();
    const expected = pixels();
    const same = () => {
      if (pixels().some((v, i) => expected[i] !== v)) throw new Error('アトラスの再利用で字が変化した');
    };
    draw();
    same();
    if (uploads !== 1 || !expected.some((v, i) => v && i % 4 === 0) || !expected.some((v, i) => v && i % 4 === 1))
      throw new Error('同じ字の色違いの再利用に失敗');
    draw();
    // まだ描き終わっていない「夜」を追い出す。新しい字は画面外。
    for (let i = 0; i < 180; i++) text.fillText(String.fromCodePoint(0x4e00 + i), 300, 0);
    same();
    if (text.pages.length !== 2 || text.pages.some(p => [...p.glyphs.keys()].some(k => k.endsWith('夜'))))
      throw new Error('古いページを使い回していない');
    draw();
    same();
    const old = text.pages.map(p => p.texture);
    r.resize();
    if (old.some(t => gl.isTexture(t))) throw new Error('古い文字のテクスチャが残っている');

    text.font = '14px Shinonome';
    const line = '今夜は火を絶やさないように。';
    const measure = () => {
      scene.begin(null);
      const t = performance.now();
      text.fillText(line, 0, 0);
      scene.flush();
      return performance.now() - t;
    };
    const start = uploads, cold = measure(), count = uploads;
    const warm = Array.from({ length: 100 }, measure).reduce((a, b) => a + b) / 100;
    if (uploads !== count || gl.getError()) throw new Error('同じ行を描き直す度に転送している');

    // 125% のピクセル比。半角を挟むと次の全角の左端はピクセルの途中になる。
    const expectedText = document.createElement('canvas');
    expectedText.width = 256;
    expectedText.height = 144;
    const pen = expectedText.getContext('2d');
    pen.font = text.font = '35px Shinonome';
    pen.textBaseline = 'top';
    const mixed = '話す F 火';
    for (const x of [0, 0.25, 0.5, 0.75]) {
      pen.clearRect(0, 0, 256, 144);
      pen.fillText(mixed, x, 0);
      const ref = pen.getImageData(0, 0, 256, 144).data;
      out = post.target('text', 256, 144);
      scene.begin(out);
      text.fillStyle = '#000000';
      text.fillText(mixed, x, 0);
      const actual = pixels();
      if (actual.some((v, i) => Math.abs(v - ref[i]) > 20)) throw new Error('半角の後で字がずれた');
    }

    // 検査用にだけ読み戻し、透明な所も含め元のピクセルと照合する。地図はブロックの境をまたぐ。
    const check = async (el, src) => {
      await el.decode();
      const c = document.createElement('canvas');
      c.width = el.naturalWidth;
      c.height = el.naturalHeight;
      const ctx = c.getContext('2d');
      ctx.drawImage(el, 0, 0);
      if (c.width !== src.width || c.height !== src.height ||
          ctx.getImageData(0, 0, c.width, c.height).data.some((v, i) => v !== src.data[i]))
        throw new Error('HTML に渡した画像のピクセルが変化した');
    };
    // 行き先の印。GPU に送る作業用のピクセルは残さず、同じ印ならアトラスから描く。
    if (iconPixels('wood') === iconPixels('wood')) throw new Error('アイコンのピクセル配列が残っている');
    const badge = () => {
      scene.begin(out);
      r.markBadge(['wood', 'food'], 128, 120, true);
      return pixels();
    };
    const first = badge(), sent = uploads;
    if (!first.some(v => v) || badge().some((v, i) => v !== first[i]) || uploads !== sent)
      throw new Error('行き先の印を再利用できない');
    r.resetPictures();
    if (badge().some((v, i) => v !== first[i]) || uploads !== sent + 2)
      throw new Error('世界を替えた後の印の描き直しに失敗');

    const img = new Image();
    img.src = iconURL('cursor');
    await check(img, iconPixels('cursor'));
    const map = new ImageData(560, 280);
    map.data.forEach((_, i) => { map.data[i] = i % 4 === 3 ? 255 : i % 251; });
    const el = new Image();
    setMap(el, map);
    await check(el, map);
    // 起動画面の地図のピクセル数は、CSS で拡大しても変えない。
    const { LoadMap } = await import('/src/ui/loadmap.ts');
    const { AW, AH } = await import('/src/ui/atlas.ts');
    const host = document.createElement('div');
    host.className = 'loading-map';
    host.style.width = '768px';
    document.body.append(host);
    const loading = new LoadMap(host);
    loading.sink(300, 300, 0);
    const lamp = host.querySelector('.loading-map-lamp');
    await lamp.decode();
    if (lamp.naturalWidth !== AW || lamp.naturalHeight !== AH)
      throw new Error(`起動画面の地図の大きさが変わった：${lamp.naturalWidth}×${lamp.naturalHeight}`);
    return { cold, warm, uploads: count - start };
  });
  console.log('文字の色・ページの再利用と解放・アイコンと地図を確認。短い一行の初回と再利用時（ms）', ms);
} finally {
  await browser.close();
}
