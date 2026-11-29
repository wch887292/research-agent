/**
 * 一条命令同时起前后端：node scripts/dev.mjs
 * 不引 concurrently，避免为一个小功能多装一个依赖；任一端退出则整体退出。
 */
import { spawn } from 'node:child_process';

const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';

const tasks = [
  { name: 'server', args: ['--workspace', 'apps/server', 'run', 'dev'] },
  { name: 'web', args: ['--workspace', 'apps/web', 'run', 'dev'] },
];

const children = [];
let exiting = false;

function shutdown(code) {
  if (exiting) return;
  exiting = true;
  for (const c of children) {
    if (!c.killed) c.kill('SIGTERM');
  }
  setTimeout(() => process.exit(code), 300);
}

for (const t of tasks) {
  const child = spawn(npm, t.args, { stdio: 'inherit', shell: process.platform === 'win32' });
  children.push(child);
  child.on('exit', (code) => {
    console.log(`[dev] ${t.name} 退出，code=${code}`);
    shutdown(code ?? 0);
  });
}

process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));

console.log('[dev] 后端 http://localhost:8802  ·  前端 http://localhost:5174');
