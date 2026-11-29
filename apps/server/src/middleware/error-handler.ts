import type { ErrorRequestHandler } from 'express';
import { ZodError } from 'zod';
import { config } from '../config.js';
import { logger } from '../lib/logger.js';

type HttpishError = Error & { status?: number; code?: string; expose?: boolean };

export const errorHandler: ErrorRequestHandler = (err, req, res, _next) => {
  const requestId = req.id;

  // 1) 入参校验失败：400 + 逐条字段错误
  if (err instanceof ZodError) {
    logger.warn({ requestId, issues: err.issues.length, path: req.path }, '入参校验失败');
    res.status(400).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: '请求参数不合法',
        details: err.issues.map((i) => ({ path: i.path.join('.') || '(root)', message: i.message })),
        requestId,
      },
    });
    return;
  }

  // 2) JSON 解析失败（body-parser 抛出，带 status 400）
  const e = err as HttpishError;
  const status = Number(e.status) >= 400 && Number(e.status) <= 599 ? Number(e.status) : 500;

  if (status >= 500) {
    logger.error({ requestId, err, path: req.path, method: req.method, status }, '请求处理失败');
  } else {
    logger.warn({ requestId, message: e.message, path: req.path, method: req.method, status }, '请求被拒绝');
  }

  // 3) 对外只暴露安全信息：5xx 一律不回内部细节，也不回堆栈
  const message =
    status < 500 && e.expose !== false && e.message
      ? e.message
      : status < 500
        ? '请求不合法'
        : '服务内部错误';

  res.status(status).json({
    error: {
      code: e.code || (status === 500 ? 'INTERNAL_ERROR' : 'BAD_REQUEST'),
      message,
      requestId,
      ...(config.env === 'development' && status >= 500 && e.stack ? { stack: e.stack } : {}),
    },
  });
};
