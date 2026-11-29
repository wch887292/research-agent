import pino from 'pino';
import { config } from '../config.js';

/**
 * 日志脱敏：密钥、口令、令牌一律不进日志。
 * redact 的路径对 pino 的任意层级生效（'*.' 前缀匹配所有对象）。
 */
export const logger = pino({
  level: config.logLevel,
  redact: {
    paths: [
      'req.headers.authorization',
      'req.headers.cookie',
      '*.password',
      '*.passwordHash',
      '*.apiKey',
      '*.secret',
      '*.secretKey',
      '*.accessKey',
      '*.token',
      '*.refreshToken',
    ],
    censor: '[REDACTED]',
  },
  base: { service: 'research-agent-server', env: config.env },
  transport:
    config.env === 'development'
      ? { target: 'pino-pretty', options: { colorize: true, translateTime: 'SYS:HH:MM:ss' } }
      : undefined,
});
