// tools/capture/frame.html 専用。遊ぶページからは読み込まない。入力・音・自動保存・実時間のループを起動しない。
import '../loading.css';
import '../style.css';
import { Renderer } from '../render/renderer';
import { UI } from '../ui/ui';
import { Session } from './session';

if (import.meta.env.DEV) {
  const renderer = new Renderer(document.querySelector('canvas.view')!);
  document.fonts.addEventListener('loadingdone', () => renderer.clearOverlay());
  const ui = new UI(document.getElementById('app')!, (img, box) => renderer.overlay.minimap(img, box, renderer.scale));
  renderer.uiScale = ui.scale;
  await Promise.all(['28px Shinonome', '16px Misaki', '20px K12x10'].map(font => document.fonts.load(font)));
  Object.assign(window, { __av: { capture: new Session(renderer, ui) } });
}
