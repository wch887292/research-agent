import type { RequestHandler } from 'express';
import { randomUUID } from 'node:crypto';
import { logger } from '../lib/logger.js';

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      id?: string;
    }
  }
}

/**
 * 请求追踪：优先沿用上游（Nginx / 网关）传来的 X-Request-Id，
 * 没有就生成一个，并写回响应头，便于"用户报错 → 日志定位"一条线串起来。
 */
export const requestId: RequestHandler = (req, res, next) => {
  const incoming = req.header('x-request-id');
  const id = incoming && incoming.length <= 128 ? incoming : randomUUID();
  req.id = id;
  res.setHeader('X-Request-Id', id);

  const startedAt = Date.now();
  res.on('finish', () => {
    // 只记 4xx/5xx 的明细，2xx 交给 access 日志，避免刷屏
    if (res.statusCode >= 400) {
      logger.warn(
        { requestId: id, method: req.method, path: req.path, status: res.statusCode, ms: Date.now() - startedAt },
        '请求异常结束',
      );
    }
  });

  next();
};
