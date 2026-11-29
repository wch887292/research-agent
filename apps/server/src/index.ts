/**
 * 科研辅助 Agent 后端服务（research-agent / v0.2.0）
 * 入口：中间件装配、健康检查挂载、优雅退出
 */
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import { config } from './config.js';
import { healthRouter } from './routes/health.js';
import { requestId } from './middleware/request-id.js';
import { notFound } from './middleware/not-found.js';
import { errorHandler } from './middleware/error-handler.js';
import { logger } from './lib/logger.js';

const app = express();

// 不暴露技术栈
app.disable('x-powered-by');
// 部署在 Nginx / 网关后面时才信任 X-Forwarded-*
if (config.trustProxy) app.set('trust proxy', 1);

app.use(requestId);
app.use(helmet());
app.use(
  cors({
    origin(origin, callback) {
      // 同源请求（curl、服务端调用）没有 Origin 头，直接放行
      if (!origin) return callback(null, true);
      if (config.corsOrigins.includes(origin)) return callback(null, true);
      return callback(new Error(`CORS 拒绝：${origin} 不在允许列表内`));
    },
    credentials: true,
  }),
);
app.use(express.json({ limit: '10mb' }));
app.use(
  morgan('tiny', {
    stream: { write: (line: string) => logger.info({ http: line.trim() }, 'access') },
  }),
);

app.use('/api/health', healthRouter);
// 后续模块路由在此挂载：
// app.use('/api/auth', authRouter);
// app.use('/api/library', libraryRouter);
// app.use('/api/search', searchRouter);
// app.use('/api/briefings', briefingsRouter);

app.use(notFound);
app.use(errorHandler);

const server = app.listen(config.port, () => {
  logger.info(
    { port: config.port, env: config.env, corsOrigins: config.corsOrigins },
    '科研 Agent 后端已启动',
  );
});

let shuttingDown = false;
const shutdown = (signal: string) => () => {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info({ signal }, '收到终止信号，开始关闭');
  server.close(() => {
    logger.info('HTTP 服务已关闭，进程退出');
    process.exit(0);
  });
  // 兜底：10 秒内没关干净就强退，避免容器卡在 terminating
  setTimeout(() => process.exit(1), 10_000).unref();
};
process.on('SIGINT', shutdown('SIGINT'));
process.on('SIGTERM', shutdown('SIGTERM'));

process.on('unhandledRejection', (reason) => {
  logger.error({ reason }, '未处理的 Promise 拒绝');
});
process.on('uncaughtException', (err) => {
  logger.fatal({ err }, '未捕获异常，进程退出');
  process.exit(1);
});
