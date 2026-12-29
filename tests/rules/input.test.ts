import { expect, test, vi } from 'vitest';
import { Input } from '../../src/input';

function mouse(body: (input: Input, canvas: EventTarget, win: EventTarget) => void): void {
  const win = new EventTarget(), canvas = new EventTarget();
  vi.stubGlobal('window', win);
  try { body(new Input(canvas as HTMLCanvasElement), canvas, win); }
  finally { vi.unstubAllGlobals(); }
}

test('建築の短いクリックは、手を離し別の施設へ移っても最初に指した所に一度だけ届く', () => {
  mouse((input, canvas, win) => {
    for (const button of [0,2]) {
      canvas.dispatchEvent(Object.assign(new Event('mousedown'), {button,clientX:104,clientY:162}));
      win.dispatchEvent(Object.assign(new Event('mouseup'), {button}));
      canvas.dispatchEvent(Object.assign(new Event('mousemove'), {clientX:224,clientY:319}));
      expect([input.mouseX,input.mouseY]).toEqual([224,319]);
      expect(input.lmb || input.rmb).toBe(false);
      expect(button ? input.rmbPressed : input.lmbPressed).toEqual({x:104,y:162});
      input.endFrame();
      expect(input.lmbPressed ?? input.rmbPressed).toBeNull();
    }
  });
});

test('画面を離れた時の押し残しで攻撃や撤去をしない', () => {
  mouse((input, canvas, win) => {
    for (const button of [0,2]) canvas.dispatchEvent(Object.assign(new Event('mousedown'), {button,clientX:104,clientY:162}));
    canvas.dispatchEvent(Object.assign(new Event('wheel'), {deltaY:20}));
    win.dispatchEvent(Object.assign(new Event('keydown'), {code:'KeyF'}));
    expect(input.wheel).toBe(1);
    expect(input.wasPressed('KeyF')).toBe(true);
    const cleared=vi.fn();
    input.onClear=cleared;
    win.dispatchEvent(new Event('blur'));
    expect(input.lmb || input.rmb).toBe(false);
    expect(input.lmbPressed ?? input.rmbPressed).toBeNull();
    expect(cleared).toHaveBeenCalledOnce();
    expect(input.isDown('KeyF') || input.wasPressed('KeyF')).toBe(false);
    expect(input.wheel).toBe(0);
  });
});

test('絞り込みの開閉・音量・ページ番号を操作しても、既定の装備や鍛冶が決定されない', () => {
  mouse((input, _canvas, win) => {
    const use = vi.fn(() => true);
    input.onKey = use;
    for (const [tagName, type] of [['SELECT', 'select-one'], ['INPUT', 'range'], ['INPUT', 'text']]) {
      Object.assign(win, { tagName, type });
      for (const code of ['Enter', 'NumpadEnter', 'Space', 'PageDown', 'ArrowDown', 'Digit1', 'Home', 'End']) {
        const event = Object.assign(new Event('keydown', { cancelable: true }), { code });
        win.dispatchEvent(event);
        expect(event.defaultPrevented || input.wasPressed(code) || input.isDown(code)).toBe(false);
      }
    }
    expect(use).not.toHaveBeenCalled();
    win.dispatchEvent(Object.assign(new Event('keydown'), {code:'Escape'}));
    expect(use).toHaveBeenCalledWith('Escape');
    Object.assign(win, { tagName: 'BUTTON' });
    win.dispatchEvent(Object.assign(new Event('keydown'), {code:'Enter'}));
    expect(use).toHaveBeenCalledWith('Enter');
  });
});
