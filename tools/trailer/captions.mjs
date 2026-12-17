// 透過字幕。字幕だけ変更した時にシーンを撮り直さずに済むよう、撮影・題字から分ける。
import { join } from 'node:path';

const CAPTIONS = [
  '死者が起き上がり、',
  '国は滅んだ。',
  '焼け残った聖堂のまわりに、生き残りたちが身を寄せている。',
  'あなたが倒れても、世は続く。',
  '次は、子か、縁者か、見知らぬ誰かとして。',
  '死者が起き上がり、国は滅んだ。',
];

export async function captions(page, dir) {
  await page.setViewportSize({ width: 1920, height: 1080 });
  const style = await page.addStyleTag({ content: `
    #app { display: none !important; }
    html, body { background: transparent !important; }
    #tr-cap { position: fixed; left: 0; right: 0; bottom: 120px; text-align: center; font: 42px/1 'Shinonome', monospace;
      color: #efe3c4; letter-spacing: 4px; text-shadow: 0 3px 0 #000, 0 0 18px rgba(0,0,0,.9), 0 0 4px #000; }
  ` });
  try {
    await page.evaluate(async () => {
      await document.fonts.load("42px 'Shinonome'");
      const cap = document.createElement('div');
      cap.id = 'tr-cap';
      document.body.append(cap);
    });
    for (const [i, text] of CAPTIONS.entries()) {
      await page.evaluate(text => { document.getElementById('tr-cap').textContent = text; }, text);
      await page.screenshot({ path: join(dir, i + '.png'), omitBackground: true });
    }
    return CAPTIONS.length;
  } finally {
    await page.evaluate(() => document.getElementById('tr-cap')?.remove());
    await style.evaluate(s => s.remove());
  }
}
