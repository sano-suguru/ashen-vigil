// Steam のトレーラーを撮って一本にする（tools/README.md「トレーラー」）。
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { Film } from './lib/film.mjs';
import { contact } from './lib/sheet.mjs';
import { CUTS } from './trailer/edit.mjs';
import { assemble } from './trailer/assemble.mjs';

const args = process.argv.slice(2), flag = (n) => args.includes(`--${n}`), opt = (n) => { const i = args.indexOf(`--${n}`); return i < 0 ? null : args[i + 1]; };
const pick = (list) => list.split(',').map((id) => CUTS.find((c) => c.id === id) ?? (() => { throw new Error(`カット「${id}」がない（tools/trailer/edit.mjs）`); })());
const OUT = 'tools/out/trailer', TAKES = `${OUT}/takes`, LOOK = `${OUT}/look`; mkdirSync(TAKES, { recursive: true }); mkdirSync(LOOK, { recursive: true });
const film = await Film.open();
const each = async (list, run) => { const left = [...list]; await Promise.all(Array.from({ length: +(opt('jobs') ?? 3) }, async () => { for (let c; (c = left.shift());) { const t = Date.now(); await run(c); console.log(`${c.id} ${((Date.now() - t) / 1000).toFixed(0)} 秒`); } })); };
try {
  if (flag('look')) {
    const at = opt('at')?.split(',').map(Number), step = +(opt('step') ?? 15);
    await each(pick(opt('look')), async (c) => {
      const r = await film.take({ ...c, secs: +(opt('secs') ?? c.to) }, at ? { at } : { every: step });
      if (at) for (const f of r.frames) writeFileSync(`${LOOK}/${c.id}-${f.t.toFixed(2)}.png`, f.png); else contact(`${LOOK}/${c.id}.jpg`, r.frames, { cols: 4, w: 720 });
      if (flag('log')) { const n = {}; for (const e of r.events) if (e.t >= 0) (n[e.k] ??= []).push(+e.t.toFixed(2)); console.log(c.id, JSON.stringify(n)); }
    });
  } else {
    if (!flag('edit')) await each(opt('only') ? pick(opt('only')) : CUTS, (c) => film.take({ ...c, secs: c.to }, { out: TAKES }));
    for (const c of CUTS) { const f = `${TAKES}/${c.id}.json`; if (!existsSync(f) || JSON.parse(readFileSync(f)).secs < c.to - 1e-6) throw new Error(`「${c.id}」が撮れていないか短い。--only ${c.id} で撮る`); }
    await assemble(film, { takes: TAKES, out: `${OUT}/lychgate-trailer.mp4` });
  }
} finally { await film.close(); }
if (film.errors.length) process.exitCode = 1;
