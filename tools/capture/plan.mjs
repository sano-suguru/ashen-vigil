// 丸め誤差の累積を避けるため、各出力フレームの時刻を 60 Hz の tick に変換し、該当する tick だけを描画する。
import { HZ, roundFrame, ticks } from '../../src/core/ticks.ts';
export { HZ, ticks };
export const MAX_TIME = 600;

export function range(value, key, min, max, int = false) {
  if (!Number.isFinite(value) || value < min || value > max || (int && !Number.isInteger(value))) {
    throw new Error(`${key} は ${min}〜${max} の${int ? '整数' : '数'}を指定してください`);
  }
  return value;
}

export function options(kind, args, scene) {
  const high = ['render', 'frames'].includes(kind) || args.full;
  const size = args.size ?? (high ? '1920x1080' : '640x360');
  if (typeof size !== 'string' || !/^\d+x\d+$/.test(size)) throw new Error('size には 1920x1080 のように幅と高さを指定してください');
  const [width, height] = size.split('x').map(Number);
  range(width, 'width', 160, 4096, true);
  range(height, 'height', 90, 4096, true);
  if ((width | height) & 1) throw new Error('幅と高さは偶数で指定してください');
  const fps = range(args.fps ?? (high ? 30 : 15), 'fps', 1, 60, true);
  const fx = args.fx ?? 'high';
  if (fx !== 'high' && fx !== 'low') throw new Error('fx には high または low を指定してください');
  if (scene.preset === 'title' && args.hud) throw new Error('題字には HUD を表示できません');
  const hud = !!args.hud || scene.preset === 'choose';
  const format = hud || scene.preset === 'title' ? 'page' : kind === 'preview' ? 'jpeg' : kind === 'render' ? 'rgba' : 'png';
  const movie = kind === 'render' || kind === 'preview';
  if (!movie && args.crf != null) throw new Error('crf は preview または render の動画で指定してください');
  const crf = movie ? range(args.crf ?? (kind === 'preview' ? 22 : 15), 'crf', 1, 51, true) : undefined;
  return { width, height, fps, fx, hud, format, crf };
}

/** speed は再生倍率か、シーン内の時刻と倍率を指定する配列。区間ごとの再生時間を累積し、シーンと動画の時刻を相互変換する。 */
function rateMap(speed = 1) {
  const curve = Array.isArray(speed) ? speed : [{ time: 0, speed }];
  if (!curve.length || curve.length > 256) throw new Error('speed の配列は 1〜256 件で指定してください');
  let last = -1;
  const keys = [];
  for (const key of curve) {
    const { time, speed } = key ?? {};
    if (Object.keys(key ?? {}).some(k => !['time', 'speed'].includes(k))) throw new Error('speed の各点には time と speed を指定してください');
    range(time, 'speed.time', 0, MAX_TIME);
    if (time <= last) throw new Error('speed.time は時刻が増える順に指定してください');
    range(speed, 'speed', 0.05, 60);
    last = time;
    keys.push({ time, speed });
  }
  if (keys[0].time !== 0) keys.unshift({ time: 0, speed: 1 });
  let video = 0;
  for (let i = 0; i < keys.length; i++) {
    if (i) video += (keys[i].time - keys[i - 1].time) / keys[i - 1].speed;
    keys[i].video = video;
  }
  return {
    toVideo(time) {
      const k = keys.findLast(k => k.time <= time);
      return k.video + (time - k.time) / k.speed;
    },
    toSource(video) {
      const k = keys.findLast(k => k.video <= video);
      return k.time + (video - k.video) * k.speed;
    },
  };
}

export function schedule({ start, duration, end, fps, speed, every, stills }) {
  range(start, 'time', 0, MAX_TIME);
  range(fps, 'fps', 1, 60, true);
  const rate = rateMap(speed);
  if (duration !== undefined && end !== undefined) throw new Error('duration と end はどちらか一つを指定してください');
  const base = rate.toVideo(start);
  if (end !== undefined) {
    range(end, 'end', start + 1e-9, MAX_TIME);
    duration = rate.toVideo(end) - base;
  }
  range(duration, 'duration', 1 / HZ - 1e-9, MAX_TIME);
  const count = Math.max(1, roundFrame(duration * fps));
  const stop = rate.toSource(base + duration);
  range(stop, '終了時刻', start, MAX_TIME + 1e-8);
  const startTick = ticks(start), stopTick = ticks(stop);
  // スロー再生時に四捨五入で次のカットの先頭が入らないよう、最後の tick を制限する。
  const sample = video => Math.min(ticks(rate.toSource(base + video)), Math.max(startTick, stopTick - 1));
  const frame = i => sample(i / fps);
  let samples;
  if (every !== undefined) {
    range(every, 'every', 1 / HZ, MAX_TIME);
    const n = Math.ceil(duration / every - 1e-9);
    range(n, '比較枚数', 1, 100, true);
    samples = Array.from({ length: n }, (_, i) => sample(i * every));
  } else if (stills !== undefined) {
    range(stills, 'stills', 1, 100, true);
    samples = Array.from({ length: stills }, (_, i) => frame(Math.round((count - 1) * i / Math.max(1, stills - 1))));
  } else samples = Array.from({ length: count }, (_, i) => frame(i));
  // 描画区間は半開区間とする。fps によらず同じ状態で比較できるよう、最終フレームの後も stopTick まで進める。
  return { samples, startTick, stopTick, duration: count / fps, fps };
}

export function matchEvents(events, { event, then, within = 2, minKills = 0, minCount = 0, abstract = false, setup = false,
  near, sid, actor, targetId, kind }) {
  range(within, 'within', 0, MAX_TIME);
  range(minKills, 'minKills', 0, 10000, true);
  range(minCount, 'minCount', 0, 10000, true);
  const list = events.filter(e => (abstract || !e.abstract) && (setup || !e.setup) &&
    (!near || Math.hypot(e.x - near[0], e.y - near[1]) <= near[2]));
  // 後続イベントを探すため、リストを末尾から 1 回だけ走査する。同じ tick のイベントは記録順で区別する。
  // 2.05 秒に 60 を掛けると 123 をわずかに下回るため、間隔を秒に直して上限と比べる。
  const results = [];
  let next = Infinity;
  for (let i = list.length - 1; i >= 0; i--) {
    const e = list[i];
    if ((!event || e.type === event) && (e.kills ?? 0) >= minKills && (e.count ?? 0) >= minCount &&
        (sid == null || e.sid === sid) && (actor == null || e.actor === actor) &&
        (targetId == null || e.target === targetId) && (!kind || e.kind === kind) &&
        (!then || (next - e.tick) / HZ <= within)) results.push(e);
    if (e.type === then) next = e.tick;
  }
  return results.reverse();
}

export function summarize(events) {
  const counts = {};
  for (const { type, setup, abstract } of events) {
    if (!setup && !abstract) counts[type] = (counts[type] ?? 0) + 1;
  }
  return counts;
}

/** 画面内の敵が最も多い時点、指定イベントの発生時点、または指定時間内のイベント数が最大になる区間を探す。 */
export function highlight(events, peak, query) {
  if (peak) return peak.count < (query.minEnemies ?? 1) ? undefined
    : { tick: peak.tick, time: peak.tick / HZ, count: peak.count, type: 'peak' };
  const matches = matchEvents(events, query);
  if (!matches.length) return;
  let first = matches[0], group;
  if (query.cluster) {
    let start = 0, count = 0, left = 0;
    for (let i = 0; i < matches.length; i++) {
      while ((matches[i].tick - matches[left].tick) / HZ > (query.within ?? 2)) left++;
      if (count < i + 1 - left) { start = left; count = i + 1 - left; }
    }
    if (count < (query.minEvents ?? 1)) return;
    first = matches[start];
    const window = matches.slice(start, start + count);
    const x = window.reduce((s, e) => s + e.x, 0) / count;
    const y = window.reduce((s, e) => s + e.y, 0) / count;
    const radius = window.reduce((r, e) => Math.max(r, Math.hypot(e.x - x, e.y - y)), 0);
    group = { count, lastTick: window.at(-1).tick, center: [x, y], radius };
  }
  // 同じ tick のイベントを区別するため、絞り込み前の同種のイベントを記録順に数える。
  const occurrence = first.setup || first.abstract ? undefined :
    events.slice(0, events.indexOf(first) + 1).filter(e => e.type === first.type && !e.setup && !e.abstract).length;
  return { ...first, ...group, occurrence };
}
