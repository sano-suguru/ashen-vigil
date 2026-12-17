// 告知映像だけの題字と継承画面の拡大。元の撮影スクリプトと同じ 1920×1080 の座標で置く。
export async function cards(page, scene) {
  if (scene.preset === 'choose') {
    const zoom = Math.min(page.viewportSize().height / 1080, page.viewportSize().width / 1920);
    const style = await page.addStyleTag({ content: `
      #app > .ui > *:not(.modal) { visibility: hidden !important; }
      .modal { background: rgba(6, 6, 8, 0.62) !important; }
      .modal .panel { zoom: ${1.7 * zoom}; height: auto !important; min-height: 0 !important; animation: none !important; }
    ` });
    return { close: () => style.evaluate(s => s.remove()) };
  }
  await page.evaluate(async () => {
    const { makeLogo } = await import('/src/ui/logo.ts');
    await document.fonts.load("700 30px 'CinzelDeco'", 'LYCHGATE');
    const title = document.createElement('div');
    title.id = 'tr-title';
    const zoom = Math.min(innerWidth / 1920, innerHeight / 1080);
    title.innerHTML = `
      <style>
        #tr-title { position: fixed; inset: 0; z-index: 60; background: #050405; display: grid; place-items: center; overflow: hidden; }
        #tr-title > div { zoom: ${zoom}; width: 1920px; height: 1080px; position: relative; display: flex; flex-direction: column; align-items: center; justify-content: center; }
        #tr-title .logo, #tr-title .logo img { width: 1200px !important; height: 320px !important; margin: 0 !important; image-rendering: pixelated; display: block; }
        #tr-title .sub { font: 28px/1 'Shinonome', monospace; color: #b9a982; letter-spacing: 6px; margin-top: 18px; }
        #tr-title .embers { position: absolute; inset: 0; }
      </style>
      <div><canvas class="embers" width="1920" height="1080"></canvas><div class="sub">― 灰の世に生まれ、灰に還る ―</div></div>`;
    title.querySelector('.sub').before(makeLogo());
    document.body.append(title);
  });
  const close = () => page.evaluate(() => document.getElementById('tr-title')?.remove());
  try { await page.locator('#tr-title .logo img').evaluate(img => img.decode(), undefined, { timeout: 5000 }); }
  catch (error) { await close(); throw error; }
  return {
    show: tick => page.evaluate(t => {
      const title = document.getElementById('tr-title');
      const c = title.querySelector('.embers').getContext('2d');
      c.clearRect(0, 0, 1920, 1080);
      for (let i = 0; i < 70; i++) {
        const s = (i * 9301 + 49297) % 233280 / 233280, s2 = (i * 7919 + 104729) % 1000 / 1000;
        const sp = 60 + s2 * 90, y = 1080 + 40 - ((t * sp + s * 1400) % 1200);
        const x = s * 1920 + Math.sin(t * (0.6 + s2) + i) * 30;
        const a = Math.max(0, Math.min(1, (1080 - y) / 300)) * (1 - Math.max(0, (700 - y) / 700)) * (0.35 + s2 * 0.5);
        c.fillStyle = `rgba(230,${120 + s2 * 70 | 0},50,${a})`;
        const z = s2 > 0.7 ? 4 : 2;
        c.fillRect(Math.round(x / 2) * 2, Math.round(y / 2) * 2, z, z);
      }
      const alpha = x => String(Math.max(0, Math.min(1, x)));
      const logo = title.querySelector('.logo');
      logo.style.opacity = alpha((t - 0.15) / 0.6);
      logo.style.transform = `scale(${1.06 - 0.06 * Math.min(1, t / 2.5)})`;
      title.querySelector('.sub').style.opacity = alpha((t - 0.8) / 0.5);
    }, tick / 60),
    close,
  };
}
