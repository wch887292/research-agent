import type { RequestHandler } from 'express';

/** 统一的 404 出口：返回 JSON 而不是 Express 默认的 HTML 页 */
export const notFound: RequestHandler = (req, res) => {
  res.status(404).json({
    error: {
      code: 'NOT_FOUND',
      message: `未找到接口 ${req.method} ${req.path}`,
      requestId: req.id,
    },
  });
};
