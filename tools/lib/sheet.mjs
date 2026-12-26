// 画像を、時刻を添えて一枚に並べる。
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/** frames は { t, png }。w は一コマの幅。 */
export function contact(path, frames, { cols = 4, w = 640 } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'lychgate-')); frames.forEach((f, i) => writeFileSync(join(dir, `${String(i).padStart(4, '0')}.png`), f.png));
  const step = frames.length > 1 ? frames[1].t - frames[0].t : 0, text = `drawtext=text='%{eif\\:floor((n*${step})*100+0.5)\\:d}':x=w*0.44:y=6:fontsize=22:fontcolor=white:box=1:boxcolor=black@0.7`;
  const r = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', '1', '-i', join(dir, '%04d.png'), '-vf', `scale=${w}:-1:flags=area,${text},tile=${cols}x${Math.ceil(frames.length / cols)}:padding=4`, '-frames:v', '1', '-q:v', '3', path], { stdio: 'inherit' });
  rmSync(dir, { recursive: true, force: true }); if (r.status) throw new Error('並べられなかった');
}
