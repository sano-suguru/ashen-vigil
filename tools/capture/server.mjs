import { createServer } from 'node:http';
import { validate } from './commands.mjs';
import { Studio } from './api.mjs';
import { socket, maxMs } from './client.mjs';
import { sourceVersion } from './files.mjs';

let studio, busy = 'start', idle, closing = false, last;
const idleMs = Number(process.env.CAPTURE_IDLE_MS || 3600000);
const server = createServer(handle);

function details(stale = false) {
  return { success: true, running: true, pid: process.pid, timeoutMs: maxMs, idleMs, busy, stale, healthy: !!studio?.runtime.healthy, ...last };
}

async function stop() {
  if (closing) return;
  closing = true;
  clearTimeout(idle);
  server.close();
  await studio?.close();
}

function expire(delay = idleMs) {
  clearTimeout(idle);
  if (!(idleMs > 0)) return;
  idle = setTimeout(async () => {
    // コマンド完了後も再生は続くため、タイムアウト時に再生停止からの経過時間を確認する。ブラウザが応答しなければ終了する。
    const guard = setTimeout(stop, maxMs);
    idle = guard;
    const elapsed = await studio.runtime.call('playbackIdleMs').catch(() => idleMs);
    if (closing || busy || idle !== guard) return; // 確認中に次のコマンドを受信した場合などは終了処理を中止する。
    if (elapsed < idleMs) expire(idleMs - elapsed);
    else await stop();
  }, delay);
}

async function reset() {
  await studio?.close();
  if (closing) throw new Error('撮影環境は終了中です');
  const opened = await Studio.open();
  // 起動中に停止リクエストを受信した場合も、起動後にブラウザと Vite を終了する。
  if (closing) {
    await opened.close();
    throw new Error('起動中に撮影環境が終了しました');
  }
  studio = opened;
  last = await studio.run({ cmd: 'status' });
}

async function execute(command) {
  if (closing) throw new Error('撮影環境は終了中です');
  if (command.cmd === 'status') {
    if (!busy && studio?.runtime.healthy) last = await studio.runtime.call('info').then(info => ({ ...last, ...info }));
    return details(studio?.runtime.version !== sourceVersion());
  }
  if (busy) throw new Error(`${busy} を実行中です。並行操作はできません。status で確認してからもう一度実行してください`);
  if (command.cmd === 'stop') {
    await stop();
    return { success: true, running: false };
  }
  busy = command.cmd;
  clearTimeout(idle);
  async function run() {
    if ((command.cmd === 'reset' || !studio?.runtime.healthy) && studio?.runtime.version !== sourceVersion()) throw new Error('ゲーム・アセット・撮影コードが変更されました。start で新しい版を起動して restore してください');
    if (command.cmd === 'reset') {
      await reset();
      return last;
    }
    if (!studio.runtime.healthy) {
      await reset();
      if (!command.scene && !['load', 'restore', 'pick', 'replay'].includes(command.cmd)) throw new Error('ブラウザを再起動しました。load か restore でシーンを開いてください');
    }
    const result = await studio.run(command);
    last = await studio.run({ cmd: 'status' });
    return result;
  }
  let timer;
  try {
    const timeout = new Promise((_, reject) => {
      timer = setTimeout(() => {
        void stop();
        reject(new Error('コマンドの制限時間を超えたため終了しました。start で再起動し、区間を短くしてください'));
      }, maxMs);
    });
    return await Promise.race([run(), timeout]);
  } finally {
    clearTimeout(timer);
    busy = null;
    if (!closing) expire();
  }
}

async function handle(req, res) {
  res.setHeader('content-type', 'application/json');
  try {
    if (req.method !== 'POST' || req.url !== '/') throw new Error('撮影コマンドを送ってください');
    const data = [];
    let length = 0;
    for await (const chunk of req) {
      if ((length += chunk.length) > 2 ** 20) throw new Error('入力は 1 MiB 以内に分けてください');
      data.push(chunk);
    }
    const command = JSON.parse(Buffer.concat(data).toString());
    if (!command?.cmd) throw new Error('cmd を指定してください');
    res.setHeader('x-capture-timeout-ms', maxMs);
    res.flushHeaders();
    res.end(JSON.stringify(await execute(validate(command))));
  } catch (e) {
    res.end(JSON.stringify({ success: false, error: e.message }));
  }
}

for (const signal of ['SIGTERM', 'SIGINT']) process.once(signal, () => void stop());
try {
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(socket, resolve);
  });
  await reset();
  busy = null;
  expire();
  if (process.connected) process.send(details());
  else console.error(JSON.stringify(details()));
} catch (e) {
  if (process.connected) process.send({ success: false, error: e.message });
  console.error(e);
  await stop();
  process.exitCode = 1;
}
