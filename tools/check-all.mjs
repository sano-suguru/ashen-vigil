// 確かめの道具をまとめて、同時に走らせる。
// 使い方：npm run check:all            （型の確かめと、すべての check:* ）
//        npm run check:all -- stage3 stage5   （名前の一部で絞る）
// 時間のかかるものから順に、CPU の数まで同時に走らせる。通らなかったものだけ、出力をそのまま見せる。
import { spawn } from 'node:child_process';
import os from 'node:os';

// 名前・コマンド・おおよその時間（秒。長いものから始めるための目安）。
// check:stage5 は重いので、三つに分けて同時に走らせる（STAGE5_PART。tools/sim/stage5.ts）。
const ALL = [
  { name: 'check:stage3', args: ['run', '-s', 'check:stage3'], est: 16 },
  { name: 'check:stage5（第14節・第5段階の世界）', args: ['run', '-s', 'check:stage5'], env: { STAGE5_PART: 'gen5' }, est: 13 },
  { name: 'check:stage5（第14節・第4段階の世界）', args: ['run', '-s', 'check:stage5'], env: { STAGE5_PART: 'gen4' }, est: 11 },
  { name: 'check:stage5（第14節以外）', args: ['run', '-s', 'check:stage5'], env: { STAGE5_PART: 'main' }, est: 9 },
  { name: 'check:stage4', args: ['run', '-s', 'check:stage4'], est: 5 },
  { name: 'check:townland', args: ['run', '-s', 'check:townland'], est: 4 },
  { name: 'check:stage2', args: ['run', '-s', 'check:stage2'], est: 4 },
  { name: 'typecheck', args: ['run', '-s', 'typecheck'], est: 3 },
];

const filters = process.argv.slice(2);
const jobs = ALL.filter((j) => !filters.length || filters.some((f) => j.name.includes(f))).sort((a, b) => b.est - a.est);
if (!jobs.length) {
  console.error(`当てはまる確かめがない：${filters.join(' ')}（${ALL.map((j) => j.name).join('・')}）`);
  process.exit(2);
}
const width = Math.max(1, Math.min(jobs.length, os.availableParallelism?.() ?? os.cpus().length));
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
const t0 = Date.now();
console.log(`${jobs.length} 件を ${width} 本ずつ同時に走らせる：${jobs.map((j) => j.name).join('・')}`);

function run(job) {
  return new Promise((resolve) => {
    const start = Date.now();
    const child = spawn(npm, job.args, { stdio: ['ignore', 'pipe', 'pipe'], shell: process.platform === 'win32', env: { ...process.env, ...job.env } });
    let out = '';
    child.stdout.on('data', (d) => { out += d; });
    child.stderr.on('data', (d) => { out += d; });
    child.on('close', (code) => {
      const sec = ((Date.now() - start) / 1000).toFixed(1);
      console.log(`${code === 0 ? '○' : '×'} ${job.name}　${sec} 秒`);
      resolve({ job, code, out });
    });
  });
}

const queue = [...jobs];
const results = [];
await Promise.all(Array.from({ length: width }, async () => {
  while (queue.length) results.push(await run(queue.shift()));
}));

const failed = results.filter((r) => r.code !== 0);
for (const r of failed) {
  console.log(`\n---- ${r.job.name} の出力 ----`);
  // 長い出力は、× の行と最後の 30 行だけ。
  const lines = r.out.trimEnd().split('\n');
  const marks = lines.filter((l) => l.startsWith('×'));
  const tail = lines.slice(-30);
  console.log([...marks.filter((l) => !tail.includes(l)), ...tail].join('\n'));
}
console.log(`\n${failed.length ? `× が ${failed.length} 件（${failed.map((r) => r.job.name).join('・')}）` : 'すべて通った'}　全体 ${((Date.now() - t0) / 1000).toFixed(1)} 秒`);
process.exitCode = failed.length ? 1 : 0;
