// ステージングのエントリーポイント。招待リンク（?key=合言葉）を開いた人にだけ、ゲームのページを見せる。
// assets/ 以外はすべてキーを確かめ、assets/ のファイルだけ Cloudflare がそのまま配信する（wrangler.jsonc の run_worker_first）。
// assets/ のファイル名には推測できない文字が付き、その名前はキーを通ったあとのページにしか書かれていない。
// 合言葉は GitHub の Secrets（STAGING_KEY）に置き、公開の Actions が Worker の secret に入れる。リポジトリには書かない。変えれば全員を締め出せる。
// 合言葉は 16 文字以上の英数字・-・_ だけ（例：openssl rand -hex 16）。URL にそのまま載せられ、総当たりで当てられない長さにするため。

// 使う所だけの型（Workers の型名を使わない：テスト tests/rules/report.test.ts がブラウザの型のまま import するため）。
interface Env {
  STAGING_KEY?: string;
  ASSETS: { fetch(request: Request): Promise<Response> };
  /** 開発者に送る記録の溜め場所（wrangler.jsonc の analytics_engine_datasets）。 */
  REPORT?: Dataset;
  /** 記録を読む API トークン（Account Analytics の読み取りだけ。公開の Actions が secret に入れる）と、そのアカウント（wrangler.jsonc の vars）。 */
  CLOUDFLARE_ANALYTICS_TOKEN?: string;
  CLOUDFLARE_ACCOUNT_ID?: string;
}

type Dataset = { writeDataPoint(point: { indexes?: string[]; blobs?: string[]; doubles?: number[] }): void };

const COOKIE = 'lychgate_key';
const ONE_YEAR = 60 * 60 * 24 * 365;
// 公開の Actions（.github/workflows/deploy-staging.yml）も同じ形で合言葉を確かめる。変える時は両方を直す。
const KEY_SHAPE = /^[A-Za-z0-9_-]{16,}$/;

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const key = env.STAGING_KEY;
    // 合言葉が置かれていない時や、短い・URL に載せられない合言葉の時は、誰にも見せない。
    if (!key || !KEY_SHAPE.test(key)) return page(503, 'まだ準備中です。');

    const url = new URL(request.url);
    const given = url.searchParams.get('key');
    const remembered = same(readCookie(request, COOKIE) ?? '', key);
    if (url.pathname === REPORT_PATH) {
      // 記録を受けるのは、招待を通った人（Cookie）からだけ。集計を返すのは、合言葉を添えた時（Cookie か ?key=）だけ。
      if (!remembered && !(given !== null && same(given, key))) return json(403, { error: '招待リンクから開いてください。' });
      if (request.method === 'POST' && remembered) return receive(request, env);
      if (request.method === 'GET') return summary(url, env);
      return json(405, { error: 'POST か GET で。' });
    }
    if (given !== null) {
      if (!same(given, key)) {
        // 古いリンクを開いても、もう Cookie にキーを持っている人は締め出さない。
        if (remembered) {
          url.searchParams.delete('key');
          return new Response(null, { status: 302, headers: { Location: url.pathname + url.search, 'X-Robots-Tag': 'noindex' } });
        }
        return page(403, '招待リンクが古いか、間違っています。');
      }
      // キーを Cookie に保存し、アドレス欄からキーを消した URL へ移す。
      url.searchParams.delete('key');
      return new Response(null, {
        status: 302,
        headers: {
          Location: url.pathname + url.search,
          'Set-Cookie': `${COOKIE}=${key}; Path=/; Max-Age=${ONE_YEAR}; HttpOnly; Secure; SameSite=Lax`,
          'X-Robots-Tag': 'noindex',
        },
      });
    }

    if (!remembered) {
      return page(403, '招待リンクから開いてください。');
    }
    const res = await env.ASSETS.fetch(request);
    const out = new Response(res.body, res);
    out.headers.set('X-Robots-Tag', 'noindex');
    out.headers.set('Cache-Control', 'no-store');
    return out;
  },
};

// ---- 開発者に送る記録（送る側は src/report） ----
// 一回の送信は { v: 1, sid, build, <種類>: … }。種類ごとに読む関数を足す（いまは perf：負荷の記録。src/perf）。
// Analytics Engine の 1 データポイントの形式（データセット lychgate_report）。一点ずつ書けて SQL で集計でき、無料の範囲で足りるので使う。blob1 が種類で、列の意味は種類で変わる。index1 はセッションの ID、blob2 はビルド。
//   perf.frame（重かったフレーム）
//     blob2 ビルド  blob3 GPU  blob4 エフェクトの段階  blob5 何をしている間か  blob6 描画でいちばん重い段  blob7 ゲームでいちばん重いシステム
//     blob8 描画の段（名前:ms,…）  blob9 ゲームのシステム（同じ形）  blob10 night・day
//     double 1 フレームの間（ms）  double2 こちらの処理  double3 描画の計  double4 ゲームの計  double5 描画でいちばん重い段  double6 ゲームでいちばん重いシステム
//     double7 カメラを回してからの秒  double8 保存してからの秒  double9 カメラが動いたか  double10 ゲームの tick の数  double11 開いてからの秒
//     double12・13 ウィンドウの幅と高さ  double14 デバイスピクセル比  double15 夜か
//   perf.hist（ふだんのフレームの時間の分布。1 回の送信に 1 データポイント）  blob2〜4 は perf.frame と同じ
//     double1〜11 バケットごとのフレームの数（src/perf/record.ts の BUCKETS）  double12〜14 は frame と同じ  double15 上限で捨てた重いフレームの数

const REPORT_PATH = '/__report';
const DATASET = 'lychgate_report';
/** 一度に受ける重いフレームの数（src/perf/record.ts の MAX_FRAMES と同じ）。 */
const MAX_FRAMES = 40;
const BUCKETS = 11;
const MAX_BODY = 64 * 1024;

async function receive(request: Request, env: Env): Promise<Response> {
  if (!env.REPORT) return new Response(null, { status: 204 });
  if (Number(request.headers.get('Content-Length') ?? 0) > MAX_BODY) return json(413, { error: '大きすぎる。' });
  const text = await request.text();
  if (text.length > MAX_BODY) return json(413, { error: '大きすぎる。' });
  let b: Record<string, unknown>;
  try {
    b = JSON.parse(text);
  } catch {
    return json(400, { error: '読めない。' });
  }
  if (!b || typeof b !== 'object' || b.v !== 1) return json(400, { error: '形が違う。' });
  const sid = text_(b.sid, 16), build = text_(b.build, 12);
  if (b.perf && typeof b.perf === 'object') writePerf(env.REPORT, sid, build, b.perf as Record<string, unknown>);
  return new Response(null, { status: 204 });
}

/** 負荷の記録（src/perf/record.ts の PerfPart）。 */
function writePerf(ds: Dataset, sid: string, build: string, b: Record<string, unknown>): void {
  const gpu = text_(b.gpu, 120), fx = text_(b.fx, 8);
  const w = num(b.w, 20000), h = num(b.h, 20000), dpr = num(b.dpr, 8);
  const hist = Array.isArray(b.hist) ? b.hist : [];
  const counts = Array.from({ length: BUCKETS }, (_, i) => num(hist[i], 1e6));
  ds.writeDataPoint({
    indexes: [sid],
    blobs: ['perf.hist', build, gpu, fx],
    doubles: [...counts, w, h, dpr, num(b.dropped, 1e6)],
  });
  const frames = Array.isArray(b.frames) ? b.frames.slice(0, MAX_FRAMES) : [];
  for (const f of frames as Record<string, unknown>[]) {
    if (!f || typeof f !== 'object') continue;
    const r = segs(f.render), g = segs(f.game);
    const night = f.night === true;
    ds.writeDataPoint({
      indexes: [sid],
      blobs: ['perf.frame', build, gpu, fx, text_(f.phase, 8), r[0]?.[0] ?? '', g[0]?.[0] ?? '', segText(r), segText(g), night ? 'night' : 'day'],
      doubles: [
        num(f.gap, 60000), num(f.work, 60000), sum(r), sum(g), r[0]?.[1] ?? 0, g[0]?.[1] ?? 0,
        num(f.sinceRotate, 600), num(f.sinceSave, 600), f.moving === true ? 1 : 0, num(f.updates, 10000), num(f.t, 1e7),
        w, h, dpr, night ? 1 : 0,
      ],
    });
  }
}

/** 文字（制御文字を除く）。 */
function text_(v: unknown, max: number): string {
  return typeof v === 'string' ? v.replace(/[\u0000-\u001f]/g, '').slice(0, max) : '';
}

/** 段・システムの名前（区切りに使う , : と、制御文字を除く）。 */
function str(v: unknown, max: number): string {
  return typeof v === 'string' ? v.replace(/[\u0000-\u001f,:]/g, '').slice(0, max) : '';
}

function num(v: unknown, max: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(max, v)) : 0;
}

function segs(v: unknown): [string, number][] {
  if (!Array.isArray(v)) return [];
  const out: [string, number][] = [];
  for (const s of v.slice(0, 16)) {
    if (Array.isArray(s) && typeof s[0] === 'string') out.push([str(s[0], 24), num(s[1], 60000)]);
  }
  return out.sort((a, b) => b[1] - a[1]);
}

const segText = (s: [string, number][]) => s.map(([k, v]) => `${k}:${Math.round(v * 10) / 10}`).join(',');
const sum = (s: [string, number][]) => s.reduce((a, [, v]) => a + v, 0);

/** 集計（開発者が読む）。?days=7（1〜90）・?build=ビルド で絞れる。種類ごとのフィールドに分けて返す（いまは perf）。 */
async function summary(url: URL, env: Env): Promise<Response> {
  const token = env.CLOUDFLARE_ANALYTICS_TOKEN, account = env.CLOUDFLARE_ACCOUNT_ID;
  if (!token || !account) return json(503, { error: 'まだ API トークンがない（CLOUDFLARE_ANALYTICS_TOKEN を Worker の secret に入れる。deploy-staging.yml の先頭を参照。アカウントは wrangler.jsonc の vars）。記録は溜めている。' });
  const sql = async (q: string): Promise<unknown> => {
    let res: Response;
    try {
      res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${account}/analytics_engine/sql`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: `${q} FORMAT JSON`,
      });
    } catch (e) {
      return { error: `つながらない：${String(e).slice(0, 200)}` };
    }
    if (!res.ok) return { error: `${res.status} ${(await res.text()).slice(0, 300)}` };
    return ((await res.json()) as { data?: unknown }).data ?? [];
  };
  const days = Math.max(1, Math.min(90, Math.floor(Number(url.searchParams.get('days') ?? 7)) || 7));
  const build = (url.searchParams.get('build') ?? '').replace(/[^A-Za-z0-9]/g, '').slice(0, 12);
  const where = (kind: string) => `blob1 = '${kind}' AND timestamp > NOW() - INTERVAL '${days}' DAY${build ? ` AND blob2 = '${build}'` : ''}`;
  const n = '_sample_interval';
  const buckets = Array.from({ length: BUCKETS }, (_, i) => `SUM(${n} * double${i + 1}) AS b${i}`).join(', ');
  const perf = {
    // GPU・エフェクトの段階ごとの、ふだんのフレームの時間の分布（b0 は 12ms 未満 … b10 は 200ms 以上。src/perf/record.ts の BUCKETS）。
    byGpu: `SELECT blob3 AS gpu, blob4 AS fx, count(DISTINCT index1) AS sessions, ${buckets} FROM ${DATASET} WHERE ${where('perf.hist')} GROUP BY gpu, fx ORDER BY sessions DESC LIMIT 50`,
    // 重かったフレームを、描画でいちばん重かった段ごとに。
    byRender: `SELECT blob6 AS segment, SUM(${n}) AS frames, avg(double5) AS avgMs, max(double5) AS maxMs, avg(double1) AS avgGap FROM ${DATASET} WHERE ${where('perf.frame')} GROUP BY segment ORDER BY frames DESC LIMIT 30`,
    // 重かったフレームを、ゲームでいちばん重かったシステムごとに。
    byGame: `SELECT blob7 AS segment, SUM(${n}) AS frames, avg(double6) AS avgMs, max(double6) AS maxMs, avg(double1) AS avgGap FROM ${DATASET} WHERE ${where('perf.frame')} GROUP BY segment ORDER BY frames DESC LIMIT 30`,
    // 重かったフレームの状況。outside は、こちらの処理の外（ブラウザ・GPU・GC）にかかった時間の平均。
    byContext: `SELECT blob5 AS phase, blob10 AS dayNight, SUM(${n}) AS frames, avg(double1) AS avgGap, avg(double1 - double2) AS outside, avg(double3) AS render, avg(double4) AS game, sumIf(${n}, double9 > 0) AS moving, sumIf(${n}, double7 < 2) AS afterRotate, sumIf(${n}, double8 < 2) AS afterSave, avg(double10) AS ticks FROM ${DATASET} WHERE ${where('perf.frame')} GROUP BY phase, dayNight ORDER BY frames DESC`,
    // 近ごろの重かったフレーム（中身のまま）。
    recent: `SELECT timestamp, blob2 AS build, blob3 AS gpu, blob4 AS fx, blob5 AS phase, blob10 AS dayNight, double1 AS gap, double2 AS work, double3 AS render, double4 AS game, double7 AS sinceRotate, double8 AS sinceSave, double9 AS moving, double10 AS ticks, double12 AS w, double13 AS h, double14 AS dpr, blob8 AS renderSegs, blob9 AS gameSegs FROM ${DATASET} WHERE ${where('perf.frame')} ORDER BY timestamp DESC LIMIT 50`,
  };
  const perfOut: Record<string, unknown> = {};
  await Promise.all(Object.entries(perf).map(async ([k, q]) => { perfOut[k] = await sql(q); }));
  return json(200, { days, build: build || null, perf: perfOut });
}

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body, null, 2), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'X-Robots-Tag': 'noindex', 'Cache-Control': 'no-store' },
  });
}

function readCookie(request: Request, name: string): string | null {
  for (const part of (request.headers.get('Cookie') ?? '').split(';')) {
    const [k, ...v] = part.trim().split('=');
    // 合言葉は URL に載せられる文字だけなので、そのまま比べる（読み替えないので、壊れた値でも例外にならない）。
    if (k === name) return v.join('=');
  }
  return null;
}

// 文字を比べる時間から合言葉を探られないよう、長さ以外は最後まで比べる。
function same(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function page(status: number, message: string): Response {
  return new Response(
    `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Lychgate</title><p style="font-family:sans-serif;padding:2em">${message}</p>`,
    { status, headers: { 'Content-Type': 'text/html; charset=utf-8', 'X-Robots-Tag': 'noindex', 'Cache-Control': 'no-store' } },
  );
}
