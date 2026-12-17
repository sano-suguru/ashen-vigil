#!/usr/bin/env node
import { parse, describe } from './commands.mjs';
import { scenes } from './files.mjs';
import { send, start, status } from './client.mjs';

async function main({ request, once }) {
  switch (request.cmd) {
    case 'status': return status();
    case 'start': return start();
    case 'stop': return (await status()).running ? send(request) : { success: true, running: false };
    case 'help': return { success: true, ...describe(request) };
    case 'scenes': return { success: true, ...(request.scene ? describe(request) : { scenes: scenes() }) };
  }
  if (['analyze', 'verify', 'sheet', 'history'].includes(request.cmd) || (request.cmd === 'recipe' && request.id)) {
    const { metadata } = await import('./api.mjs');
    return { success: true, ...await metadata(request) };
  }
  if (once) {
    const { Studio } = await import('./api.mjs');
    const studio = await Studio.open();
    try { return await studio.run(request); }
    finally { await studio.close(); }
  }
  try { return await send(request); }
  catch (error) {
    if (!['ENOENT', 'ECONNREFUSED'].includes(error.code)) throw error;
    throw new Error('撮影環境が起動していません。start を実行するか、単発の命令には --once を付けてください');
  }
}

const t = performance.now();
let result;
try { result = await main(parse(process.argv.slice(2))); }
catch (error) { result = { success: false, error: error.message }; }
if (!result.success) process.exitCode = 1;
process.stdout.write(JSON.stringify({ ...result, elapsedMs: Math.round((performance.now() - t) * 10) / 10 }) + '\n');
