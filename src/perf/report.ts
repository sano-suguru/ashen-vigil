// 重さの記録を、ステージングの Worker へ送る（設計書 §43）。画面のある所（main.ts）からだけ読む。
// 送るのは、ステージング向けに組み立てた時（VITE_PERF_REPORT=1。.github/workflows/deploy-staging.yml）だけ。
// 開発サーバー・テスト・手元の組み立てでは、設定が入っていても何も測らず、送らない。
// 手元に溜め、1 分に 1 回と、ページを閉じる・隠す時に navigator.sendBeacon でまとめて送る。

import { PerfRecorder, type PerfBatch } from './record';
import type { Renderer } from '../render/renderer';

export type { FrameCtx } from './record';

/** Worker の受け口（worker/index.ts の PERF_PATH と同じ）。 */
const ENDPOINT = '/__perf';
const SETTING = 'lychgate-perf';
const EVERY_MS = 60_000;

/** この組み立てが記録を送るか。 */
export const available = import.meta.env.VITE_PERF_REPORT === '1';

/** 設定（初めは入れておく）。 */
export function loadSetting(): boolean {
  try {
    return localStorage.getItem(SETTING) !== '0';
  } catch {
    return true;
  }
}

export function saveSetting(on: boolean): void {
  try { localStorage.setItem(SETTING, on ? '1' : '0'); } catch { /* なし */ }
}

let current: { rec: PerfRecorder; renderer: Renderer; timer: number; off: () => void } | null = null;

/** 測り始める（送らない組み立てなら null）。 */
export function start(renderer: Renderer): PerfRecorder | null {
  if (!available) return null;
  if (current) return current.rec;
  const rec = new PerfRecorder({
    sid: Math.random().toString(36).slice(2, 10),
    build: String(import.meta.env.VITE_BUILD ?? '').slice(0, 12),
    screen: () => ({ gpu: renderer.gpuName, fx: renderer.usingPost ? renderer.fxLevel : 'off', w: innerWidth, h: innerHeight, dpr: renderer.scale }),
    send,
    now: () => performance.now(),
  });
  renderer.setMarks(rec.render);
  const flush = () => rec.flush();
  const onHide = () => {
    if (document.hidden) { rec.flush(); rec.skip(); }
  };
  addEventListener('pagehide', flush);
  document.addEventListener('visibilitychange', onHide);
  const timer = window.setInterval(flush, EVERY_MS);
  current = {
    rec, renderer, timer,
    off: () => { removeEventListener('pagehide', flush); document.removeEventListener('visibilitychange', onHide); },
  };
  return rec;
}

/** 止める。溜めた分は送る（止めるまでは送ってよいと言われていた分）。 */
export function stop(): void {
  if (!current) return;
  current.rec.flush();
  clearInterval(current.timer);
  current.off();
  current.renderer.setMarks(null);
  current = null;
}

function send(batch: PerfBatch): void {
  try {
    // text/plain で送る（JSON の型だと、ブラウザによっては sendBeacon が断る）。
    navigator.sendBeacon(ENDPOINT, new Blob([JSON.stringify(batch)], { type: 'text/plain' }));
  } catch { /* 送れなくても遊ぶのは止めない */ }
}
