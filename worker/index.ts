// ステージングの入口。招待リンク（?key=合言葉）を開いた人にだけ、ゲームのページを見せる。
// 鍵を確かめるのは最初のページ（/ と /index.html）だけで、assets/ のファイルは Cloudflare がそのまま配る（wrangler.jsonc の run_worker_first）。
// assets/ のファイル名には推測できない文字が付き、その名前は鍵を通ったあとのページにしか書かれていない。
// 合言葉は `npx wrangler secret put STAGING_KEY` で Cloudflare に置き、リポジトリには書かない。変えれば全員を締め出せる。

interface Env {
  STAGING_KEY?: string;
  ASSETS: { fetch(request: Request): Promise<Response> };
}

const COOKIE = 'lychgate_key';
const ONE_YEAR = 60 * 60 * 24 * 365;

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const key = env.STAGING_KEY;
    // 合言葉が置かれていない時は、誰にも見せない。
    if (!key) return page(503, 'まだ準備中です。');

    const url = new URL(request.url);
    const given = url.searchParams.get('key');
    const remembered = same(readCookie(request, COOKIE) ?? '', key);
    if (given !== null) {
      if (!same(given, key)) {
        // 古いリンクを開いても、もう鍵を覚えている人は締め出さない。
        if (remembered) {
          url.searchParams.delete('key');
          return new Response(null, { status: 302, headers: { Location: url.pathname + url.search, 'X-Robots-Tag': 'noindex' } });
        }
        return page(403, '招待リンクが古いか、間違っています。');
      }
      // 鍵を Cookie に覚えさせ、アドレス欄から鍵を消した URL へ移す。
      url.searchParams.delete('key');
      return new Response(null, {
        status: 302,
        headers: {
          Location: url.pathname + url.search,
          'Set-Cookie': `${COOKIE}=${encodeURIComponent(key)}; Path=/; Max-Age=${ONE_YEAR}; HttpOnly; Secure; SameSite=Lax`,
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

function readCookie(request: Request, name: string): string | null {
  for (const part of (request.headers.get('Cookie') ?? '').split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return decodeURIComponent(v.join('='));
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
