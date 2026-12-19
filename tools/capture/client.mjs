// 制御用の TCP ポートは開かない。作業ツリーごとの Unix ソケット（Windows では名前付きパイプ）を使う。
import { spawn } from 'node:child_process';
import { request } from 'node:http';
import { closeSync, lstatSync, mkdirSync, openSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir, userInfo } from 'node:os';
import { fileURLToPath } from 'node:url';
import { hash, out, root } from './files.mjs';

const name = 'lychgate-' + hash([root, out, userInfo().username]).slice(0, 20);
const dir = join(tmpdir(), name);
export const socket = process.platform === 'win32' ? '\\\\.\\pipe\\' + name : join(dir, 'capture.sock');
export const maxMs = Number(process.env.CAPTURE_TIMEOUT_MS || 1800000);

function prepare() {
  if (process.platform === 'win32') return;
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const stat = lstatSync(dir);
  if (!stat.isDirectory() || stat.uid !== process.getuid() || (stat.mode & 0o077)) throw new Error('このユーザーだけが使える一時ディレクトリが必要です。TMPDIR を確認してください');
}

export function send(command) {
  prepare();
  return new Promise((resolve, reject) => {
    const req = request({ socketPath: socket, path: '/', method: 'POST', agent: false }, res => {
      // 別のシェルから送るコマンドにも、起動時に延長したタイムアウトを適用する。
      const timeout = Number(res.headers['x-capture-timeout-ms']);
      if (command.cmd !== 'status' && timeout > 0) res.setTimeout(timeout + 30000);
      const chunks = [];
      res.on('data', c => chunks.push(c));
      res.on('error', reject);
      res.on('end', () => {
        try { resolve(JSON.parse(Buffer.concat(chunks).toString())); }
        catch { reject(new Error('撮影環境からの応答が途中で切れました。status を確認してください')); }
      });
    });
    req.on('error', reject);
    req.setTimeout(command.cmd === 'status' ? 10000 : maxMs + 30000, () => req.destroy(new Error('応答がありません。status を確認してください')));
    req.end(JSON.stringify(command));
  });
}

export async function status() {
  try { return await send({ cmd: 'status' }); }
  catch (error) {
    if (!['ECONNREFUSED', 'ENOENT'].includes(error.code)) throw error;
    return { success: true, running: false, staleSocket: error.code === 'ECONNREFUSED' };
  }
}

export async function start() {
  prepare();
  const old = process.platform !== 'win32' && lstatSync(socket, { throwIfNoEntry: false });
  const state = await status();
  if (state.running) {
    if (state.busy) throw new Error(`${state.busy} を実行中です。status で終了を確認してください`);
    if (!state.stale && state.healthy) return state;
    const stopped = await send({ cmd: 'stop' });
    if (!stopped.success) return stopped;
  }
  if (state.staleSocket && old?.isSocket?.() && old.ino === lstatSync(socket, { throwIfNoEntry: false })?.ino) {
    unlinkSync(socket);
  }
  mkdirSync(out, { recursive: true });
  const log = join(out, 'session.log');
  const fd = openSync(log, 'a');
  try {
    return await new Promise((resolve, reject) => {
      const child = spawn(process.execPath, [fileURLToPath(new URL('server.mjs', import.meta.url))], {
        cwd: root, env: { ...process.env, CAPTURE_OUT: out }, detached: true, stdio: ['ignore', fd, fd, 'ipc'],
      });
      const timeout = setTimeout(() => {
        child.kill();
        if (child.connected) child.disconnect();
        reject(new Error(`撮影環境の起動が終わりません。 ${log}`));
      }, 150000);
      child.once('message', result => {
        clearTimeout(timeout);
        if (child.connected) child.disconnect();
        child.unref();
        resolve(result);
      });
      child.once('error', e => { clearTimeout(timeout); reject(e); });
      child.once('exit', () => { clearTimeout(timeout); reject(new Error(`撮影環境が終了しました。 ${log}`)); });
    });
  } finally { closeSync(fd); }
}
