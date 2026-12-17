// 開発者に送る記録（設計書 §43）。
// 負荷の記録：重かったフレームだけ中身をコピーし、ふだんのフレームは分布の数だけ数える。
// ステージングの Worker が、招待を通った人の記録だけを受けて溜める。
import { describe, expect, it } from 'vitest';
import { BUCKETS, HEAVY_MS, MAX_FRAMES, PerfRecorder, bucketOf, type FrameCtx, type PerfPart } from '../../src/perf/record';
import { Game } from '../../src/game/game';
import worker from '../../worker/index';

const ctx: FrameCtx = { phase: 'play', night: false, sinceRotate: 600, sinceSave: 3, moving: true };

/** 時計を手で進める記録係。 */
function recorder() {
  const sent: PerfPart[] = [];
  let clock = 0;
  const rec = new PerfRecorder({
    screen: () => ({ gpu: 'テストの GPU', fx: 'high', w: 1280, h: 800, dpr: 2 }),
    now: () => clock,
  });
  /** 取り出して、送ったことにする。 */
  const flush = () => { const p = rec.take(); if (p) sent.push(JSON.parse(JSON.stringify(p))); };
  /** start の時刻にフレームを始め、work だけ処理して終える。 */
  const frame = (start: number, work: number, c: FrameCtx | null = ctx) => {
    clock = start;
    rec.frameStart(start);
    rec.render.ms.set('地面', work * 0.6);
    rec.game.ms.set('住民', work * 0.3);
    rec.game.begins = 2;
    clock = start + work;
    rec.frameEnd(c);
  };
  return { rec, sent, frame, flush };
}

describe('負荷の記録', () => {
  it('重いフレームだけ中身をコピーし、ふだんのフレームは分布に数える', () => {
    const { sent, frame, flush } = recorder();
    let t = 1000;
    for (let i = 0; i < 10; i++) { frame(t, 5); t += 16.6; }
    frame(t, 70); // このフレームが重い（次のフレームの始まりまで 80ms）
    t += 80;
    frame(t, 5);
    flush();
    expect(sent).toHaveLength(1);
    const b = sent[0];
    expect(b.hist.reduce((a, n) => a + n, 0)).toBe(11);
    expect(b.hist[bucketOf(16.6)]).toBe(10);
    expect(b.frames).toHaveLength(1);
    const f = b.frames[0];
    expect(f.gap).toBeCloseTo(80);
    expect(f.work).toBeCloseTo(70);
    expect(f.render[0]).toEqual(['地面', 42]);
    expect(f.game[0]).toEqual(['住民', 21]);
    expect(f.updates).toBe(2);
    expect(f.phase).toBe('play');
    expect(b.gpu).toBe('テストの GPU');
  });

  it('取り出した後は空になり、数えたフレームがなければ何も出さない', () => {
    const { sent, frame, flush } = recorder();
    frame(100, 5);
    frame(117, 5);
    flush();
    flush();
    expect(sent).toHaveLength(1);
  });

  it('隠れていたフレーム・止めた後の間・長すぎる間は数えない', () => {
    const { rec, sent, frame, flush } = recorder();
    frame(100, 5, null); // 隠れていた
    frame(300, 5);
    rec.skip();
    frame(500, 5);
    frame(9000, 5); // タブを隠していた間
    frame(9016, 5);
    flush();
    expect(sent[0].hist.reduce((a, n) => a + n, 0)).toBe(1);
    expect(sent[0].frames).toHaveLength(0);
  });

  it('重いフレームが多すぎる時は、重いほうを残す', () => {
    const { sent, frame, flush } = recorder();
    let t = 100;
    for (let i = 0; i < MAX_FRAMES + 10; i++) {
      const gap = HEAVY_MS + 1 + i;
      frame(t, 5);
      t += gap;
    }
    frame(t, 5);
    flush();
    const b = sent[0];
    expect(b.frames).toHaveLength(MAX_FRAMES);
    expect(b.dropped).toBe(10);
    expect(Math.min(...b.frames.map((f) => f.gap))).toBeCloseTo(HEAVY_MS + 11);
  });

  it('分布の箱は BUCKETS で分かれ、最後の箱はそれより長いもの', () => {
    expect(bucketOf(1)).toBe(0);
    expect(bucketOf(BUCKETS[0])).toBe(1);
    expect(bucketOf(1000)).toBe(BUCKETS.length);
  });

  it('ゲームの各仕組みの時間を、区切りがある時だけ測る', () => {
    const g = new Game(1);
    g.update(1 / 60, null); // timing がない時（sim・テスト）は測らない
    const { rec } = recorder();
    g.timing = rec.game;
    rec.game.reset();
    g.update(1 / 60, null);
    g.update(1 / 60, null);
    expect(rec.game.begins).toBe(2);
    expect(rec.game.ms.has('住民')).toBe(true);
    expect(rec.game.ms.has('アンデッド')).toBe(true);
  });
});

describe('ステージングの受け口', () => {
  const KEY = 'abcdefghijklmnop1234';
  function env() {
    const points: { indexes: string[]; blobs: string[]; doubles: number[] }[] = [];
    return {
      points,
      e: {
        STAGING_KEY: KEY,
        ASSETS: { fetch: async () => new Response('page') },
        REPORT: { writeDataPoint: (p: { indexes: string[]; blobs: string[]; doubles: number[] }) => points.push(p) },
      },
    };
  }
  const hist = [0, 50, 3, 0, 0, 0, 1, 0, 0, 0, 0];
  const batch = {
    v: 1, sid: 'abc', build: 'b1',
    perf: {
      gpu: 'ANGLE (Apple, ANGLE Metal Renderer: Apple M1)', fx: 'high', w: 1280, h: 800, dpr: 2, hist, dropped: 0,
      frames: [{ phase: 'play', night: true, sinceRotate: 0.5, sinceSave: 100, moving: true, updates: 3, gap: 80, work: 60, t: 12, render: [['地面', 30], ['物・人物', 20]], game: [['住民', 8]] }],
    },
  };
  const post = (cookie: string | null, body: unknown) => new Request('https://x.test/__report', {
    method: 'POST', body: JSON.stringify(body), headers: cookie ? { Cookie: `lychgate_key=${cookie}` } : {},
  });

  it('招待を通った人の記録を、分布と重いフレームに分けて溜める', async () => {
    const { e, points } = env();
    const res = await worker.fetch(post(KEY, batch), e as never);
    expect(res.status).toBe(204);
    expect(points).toHaveLength(2);
    expect(points[0].blobs[0]).toBe('perf.hist');
    expect(points[0].doubles.slice(0, 11)).toEqual(hist);
    const f = points[1];
    expect(f.blobs.slice(0, 7)).toEqual(['perf.frame', 'b1', 'ANGLE (Apple, ANGLE Metal Renderer: Apple M1)', 'high', 'play', '地面', '住民']);
    expect(f.blobs[7]).toBe('地面:30,物・人物:20');
    expect(f.doubles[0]).toBe(80);
    expect(f.doubles[2]).toBe(50);
    expect(f.indexes).toEqual(['abc']);
  });

  it('合言葉のない記録は受けない', async () => {
    const { e, points } = env();
    expect((await worker.fetch(post(null, batch), e as never)).status).toBe(403);
    expect((await worker.fetch(post('wrongwrongwrongwrong', batch), e as never)).status).toBe(403);
    expect(points).toHaveLength(0);
  });

  it('知らない種類の記録は溜めない', async () => {
    const { e, points } = env();
    expect((await worker.fetch(post(KEY, { v: 1, sid: 'abc', build: 'b1', other: { x: 1 } }), e as never)).status).toBe(204);
    expect(points).toHaveLength(0);
  });

  it('読めない記録・形の違う記録は捨てる', async () => {
    const { e, points } = env();
    expect((await worker.fetch(post(KEY, 'xx'), e as never)).status).toBe(400);
    expect((await worker.fetch(post(KEY, { ...batch, v: 2 }), e as never)).status).toBe(400);
    expect(points).toHaveLength(0);
  });

  it('集計のエンドポイントは、読む API トークンがまだない間はそう答える', async () => {
    const { e } = env();
    const res = await worker.fetch(new Request(`https://x.test/__report?key=${KEY}`), e as never);
    expect(res.status).toBe(503);
    expect(((await res.json()) as { error: string }).error).toContain('まだ API トークンがない');
    expect((await worker.fetch(new Request('https://x.test/__report'), e as never)).status).toBe(403);
  });
});
