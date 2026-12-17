// 開発者に送る記録（設計書 §43）。記録の種類（いまは負荷の記録 src/perf だけ）をメモリに溜め、まとめて送る。
// 送るのは、ステージング向けにビルドした時（VITE_REPORT=1。.github/workflows/deploy-staging.yml）だけ。
// 開発サーバー・テスト・手元のビルドでは、設定が入っていても何も送らない。
// 1 分に 1 回と、ページを閉じる・隠す時に navigator.sendBeacon でまとめて送る。画面のある所（main.ts）からだけ import する。
// 記録の種類を足す時は、Source を一つ足し、Worker（worker/index.ts の receive）に読む処理を足す。
// 説明の一行（設定の画面。ui.ts）は、送っている中身と食い違わないよう一緒に直す。

/** Worker のエンドポイント（worker/index.ts の REPORT_PATH と同じ）。 */
const ENDPOINT = '/__report';
const SETTING = 'lychgate-report';
const EVERY_MS = 60_000;

/** このビルドが記録を送るか。 */
export const available = import.meta.env.VITE_REPORT === '1';

/** 記録の種類ごとの、溜めた分を取り出して空にする関数。送る物がなければ null。 */
export type Source = () => unknown;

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

let current: { flush: () => void; timer: number; off: () => void } | null = null;

/** 送り始める。sources は種類の名前ごとの取り出す関数（Worker の読む名前と同じにする）。 */
export function start(sources: Record<string, Source>): void {
  if (!available || current) return;
  // 開くたびに新しく決める、このセッションの ID（人とは結びつかない）。
  const sid = Math.random().toString(36).slice(2, 10);
  const build = String(import.meta.env.VITE_BUILD ?? '').slice(0, 12);
  const flush = () => {
    const parts: Record<string, unknown> = {};
    let any = false;
    for (const [k, take] of Object.entries(sources)) {
      const v = take();
      if (v != null) { parts[k] = v; any = true; }
    }
    if (any) send({ v: 1, sid, build, ...parts });
  };
  const onHide = () => { if (document.hidden) flush(); };
  addEventListener('pagehide', flush);
  document.addEventListener('visibilitychange', onHide);
  current = {
    flush,
    timer: window.setInterval(flush, EVERY_MS),
    off: () => { removeEventListener('pagehide', flush); document.removeEventListener('visibilitychange', onHide); },
  };
}

/** 止める。溜めた分は送る（止めるまでは送ってよいと言われていた分）。 */
export function stop(): void {
  if (!current) return;
  current.flush();
  clearInterval(current.timer);
  current.off();
  current = null;
}

function send(batch: object): void {
  try {
    // text/plain で送る（JSON の型だと、ブラウザによっては sendBeacon が断る）。
    navigator.sendBeacon(ENDPOINT, new Blob([JSON.stringify(batch)], { type: 'text/plain' }));
  } catch { /* 送れなくても遊ぶのは止めない */ }
}
