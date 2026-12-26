// 組み立て：カットを並べ、音を混ぜ、音楽を敷き、Steam の形式で書き出す。
import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { FPS, HEIGHT, RATE, WIDTH } from '../lib/film.mjs';
import { readWav, writeWav } from '../lib/wav.mjs';
import { CUTS, DRONE, LOUD, SCORE } from './edit.mjs';

const frames = (s) => Math.round(s * FPS), ff = (...a) => execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...a], { stdio: ['ignore', 'inherit', 'inherit'] });
/** 動画の中での、カットの頭の秒。 */
export function starts() { let k = 0; return Object.fromEntries(CUTS.map((c) => { const t = k / FPS; k += frames(c.to) - frames(c.from); return [c.id, t]; }).concat([['end', k / FPS]])); }

/** ebur128 で測る。LUFS と、標本の間の山（dBTP）。 */
export function loudness(path) {
  const t = spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-i', path, '-map', '0:a', '-af', 'ebur128=peak=true', '-f', 'null', '-']).stderr.toString(), s = t.slice(t.lastIndexOf('Summary:')), n = (r) => +r.exec(s)[1];
  return { lufs: n(/I:\s+(-?[\d.]+) LUFS/), range: n(/LRA:\s+(-?[\d.]+) LU/), peak: n(/Peak:\s+(-?[\d.]+) dBFS/) };
}

export async function assemble(film, { takes, out }) {
  const at = starts(), secs = at.end, n = Math.round(secs * RATE), mix = new Float32Array(n * 2);
  for (const c of CUTS) {
    const data = readWav(`${takes}/${c.id}.wav`), gain = c.gain ?? 1, tail = Math.round((c.tail ?? 0.5) * RATE), a = Math.round(c.from * RATE), body = Math.round((frames(c.to) - frames(c.from)) / FPS * RATE), o = Math.round(at[c.id] * RATE), IN = RATE * 0.012;
    for (let i = 0; i < body + tail; i++) {
      // 切り替わりで打撃の余韻と環境音を断たないよう、次のカットの頭へこぼして消す。
      const k = gain * Math.min(1, i / IN) * (i < body ? 1 : (1 - (i - body) / tail) ** 2);
      for (let q = 0; q < 2; q++) if (o + i < n && (a + i) * 2 + q < data.length) mix[(o + i) * 2 + q] += data[(a + i) * 2 + q] * k;
    }
  }
  const cue = (c) => ({ ...c, t: at[c.on] + c.at }), music = await film.score({ notes: SCORE.map(cue), drone: DRONE.map(cue), secs });
  const FADE = 0.9 * RATE; for (let i = 0; i < n * 2; i++) mix[i] = (mix[i] + (music[i] ?? 0)) * Math.min(1, (n - (i >> 1)) / FADE);
  const raw = `${takes}/mix.wav`, done = `${takes}/master.wav`; writeWav(raw, mix, RATE);
  // 音量は全体に同じ倍率を掛け、落差を残す。はみ出す山だけを抑える。抑えた分だけ下がるので、測って掛け直す。
  let gain = LOUD.lufs - loudness(raw).lufs; const limit = 10 ** ((LOUD.peak - 0.4) / 20);
  for (let i = 0; i < 3; i++) { ff('-i', raw, '-af', `volume=${gain}dB,aresample=192000,alimiter=limit=${limit}:attack=2:release=80:level=0,aresample=${RATE}`, '-c:a', 'pcm_f32le', done); gain += LOUD.lufs - loudness(done).lufs; }
  const ins = CUTS.flatMap((c) => ['-i', `${takes}/${c.id}.mkv`]), trims = CUTS.map((c, i) => `[${i}:v]trim=start_frame=${frames(c.from)}:end_frame=${frames(c.to)},setpts=PTS-STARTPTS[v${i}]`).join(';');
  ff(...ins, '-i', done, '-filter_complex', `${trims};${CUTS.map((_, i) => `[v${i}]`).join('')}concat=n=${CUTS.length}:v=1:a=0,fade=t=out:st=${(secs - 0.5).toFixed(3)}:d=0.5,scale=out_color_matrix=bt709:out_range=tv:flags=accurate_rnd+full_chroma_int,format=yuv420p[v]`,
    '-map', '[v]', '-map', `${CUTS.length}:a`, '-r', String(FPS), '-c:v', 'libx264', '-preset', 'slow', '-crf', '18', '-maxrate', '20M', '-bufsize', '40M', '-profile:v', 'high', '-level', '4.2', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv', '-c:a', 'aac', '-b:a', '320k', '-ar', String(RATE), '-ac', '2', '-movflags', '+faststart', out);
  writeFileSync(`${takes}/starts.json`, JSON.stringify(at));
  const l = loudness(out), v = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', out])), [p, s] = v.streams;
  if (p.width !== WIDTH || p.height !== HEIGHT || s.channels !== 2) throw new Error('書き出した形式が違う');
  console.log(`${out}　${(+v.format.duration).toFixed(2)} 秒　${(v.format.size / 1e6).toFixed(0)} MB　${p.width}x${p.height} ${p.r_frame_rate} ${p.codec_name}　${s.codec_name} ${s.sample_rate}　${l.lufs} LUFS　LRA ${l.range}　山 ${l.peak} dBTP`);
}
