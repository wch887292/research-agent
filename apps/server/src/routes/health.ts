import { Router } from 'express';
import net from 'node:net';
import { URL } from 'node:url';
import { config } from '../config.js';
import { logger } from '../lib/logger.js';

/**
 * 健康检查分三个口径（K8s / Docker / 负载均衡都靠这三个）：
 *   GET /api/health        存活 + 基本信息（兼容 M1 旧接口）
 *   GET /api/health/live   存活探针：进程还在就算 ok，不做任何外部调用
 *   GET /api/health/ready  就绪探针：按 CHECK_* 开关探测外部依赖，任一不可用返回 503
 */

export const healthRouter = Router();

const SERVICE = 'research-agent-server';
const VERSION = '0.2.0';
const STARTED_AT = Date.now();

type ProbeTarget = { name: string; host: string; port: number };

type ProbeResult = { name: string; status: 'up' | 'down'; latencyMs: number; error?: string };

function redisTarget(): ProbeTarget | null {
  try {
    const u = new URL(config.redisUrl);
    const port = u.port ? Number(u.port) : 6379;
    return { name: 'redis', host: u.hostname, port };
  } catch {
    return null;
  }
}

function probe({ name, host, port }: ProbeTarget, timeoutMs = 800): Promise<ProbeResult> {
  return new Promise((resolve) => {
    const started = Date.now();
    const socket = new net.Socket();
    const finish = (status: 'up' | 'down', error?: string) => {
      socket.destroy();
      resolve({ name, status, latencyMs: Date.now() - started, ...(error ? { error } : {}) });
    };
    socket.setTimeout(timeoutMs);
    socket.once('connect', () => finish('up'));
    socket.once('timeout', () => finish('down', `连接超时 ${timeoutMs}ms`));
    socket.once('error', (err: Error) => finish('down', err.message));
    socket.connect(port, host);
  });
}

healthRouter.get('/', (_req, res) => {
  res.json({
    status: 'ok',
    service: SERVICE,
    version: VERSION,
    env: config.env,
    uptimeSec: Math.round((Date.now() - STARTED_AT) / 1000),
    timestamp: new Date().toISOString(),
  });
});

healthRouter.get('/live', (_req, res) => {
  res.json({ status: 'alive', uptimeSec: Math.round((Date.now() - STARTED_AT) / 1000) });
});

healthRouter.get('/ready', async (_req, res) => {
  const targets: ProbeTarget[] = [];
  if (config.checks.postgres) {
    targets.push({ name: 'postgres', host: config.postgres.host, port: config.postgres.port });
  }
  if (config.checks.redis) {
    const t = redisTarget();
    if (t) targets.push(t);
  }
  if (config.checks.minio) {
    targets.push({ name: 'minio', host: config.minio.endpoint, port: config.minio.port });
  }

  const results = await Promise.all(targets.map((t) => probe(t)));
  const down = results.filter((r) => r.status === 'down');
  const ready = down.length === 0;

  if (!ready) {
    logger.warn({ down: down.map((d) => d.name) }, '就绪探针失败：外部依赖不可用');
  }

  res.status(ready ? 200 : 503).json({
    status: ready ? 'ready' : 'degraded',
    checked: results.length,
    checks: results,
    note: results.length === 0 ? '未开启任何依赖探测（CHECK_POSTGRES / CHECK_REDIS / CHECK_MINIO 全为 false）' : undefined,
    uptimeSec: Math.round((Date.now() - STARTED_AT) / 1000),
  });
});
