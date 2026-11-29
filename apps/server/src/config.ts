import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { z } from 'zod';

/**
 * 配置层：所有环境变量在启动时一次性校验，校验失败直接退出，
 * 避免"跑到一半才发现密钥没配"。生产环境额外做强约束（见文件末尾）。
 */

/**
 * 加载 .env：不依赖启动时的工作目录。
 * 这样 `npm run dev:server`（cwd=apps/server）、`node apps/server/dist/index.js`（cwd=仓库根）、
 * 以及容器里（cwd=/app）三种方式都能读到同一份 .env。
 */
const here = dirname(fileURLToPath(import.meta.url));
const envCandidates = [
  resolve(process.cwd(), '.env'),
  resolve(process.cwd(), 'apps/server/.env'),
  resolve(here, '../.env'), // src/ 或 dist/ → apps/server/.env
  resolve(here, '../../.env'),
];
const envPath = envCandidates.find((p) => existsSync(p));
if (envPath) dotenv.config({ path: envPath });

const DEFAULT_JWT_SECRET = 'change_me_jwt_secret';

/** 环境变量里的布尔值兼容 1/true/yes/on 与 0/false/no/off */
const boolEnv = z
  .union([z.boolean(), z.string()])
  .optional()
  .transform((v) => {
    if (typeof v === 'boolean') return v;
    if (typeof v === 'string') return ['1', 'true', 'yes', 'on'].includes(v.trim().toLowerCase());
    return false;
  });

const schema = z.object({
  port: z.coerce.number().int().positive().max(65535).default(8802),
  env: z.enum(['development', 'test', 'production']).default('development'),
  logLevel: z
    .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
    .default('info'),
  /** 逗号分隔的允许来源；开发默认前端地址 */
  corsOrigins: z.string().default('http://localhost:5174'),
  /** 部署在 Nginx / 网关后面时置 true，才能拿到真实客户端 IP */
  trustProxy: boolEnv,

  /** 就绪探针要探测哪些外部依赖（M2 接入后按需打开，默认全关） */
  checks: z.object({
    postgres: boolEnv,
    redis: boolEnv,
    minio: boolEnv,
  }),

  postgres: z.object({
    host: z.string().default('localhost'),
    port: z.coerce.number().int().default(5432),
    db: z.string().default('research_agent'),
    user: z.string().default('research'),
    password: z.string().default('change_me'),
  }),
  redisUrl: z.string().default('redis://localhost:6379'),
  minio: z.object({
    endpoint: z.string().default('localhost'),
    port: z.coerce.number().int().default(9000),
    accessKey: z.string().default('minio'),
    secretKey: z.string().default('change_me'),
    bucket: z.string().default('research-agent'),
  }),
  llm: z.object({
    baseURL: z.string().default('https://your-llm-gateway.example.com/v1'),
    apiKey: z.string().default(''),
    model: z.string().default('gpt-4o-mini'),
  }),
  embedding: z.object({
    model: z.string().default('BAAI/bge-m3'),
    apiBase: z.string().default('https://your-llm-gateway.example.com/v1'),
    apiKey: z.string().default(''),
  }),
  jwt: z.object({
    secret: z.string().default(DEFAULT_JWT_SECRET),
    expiresIn: z.string().default('7d'),
  }),
});

const raw = schema.safeParse({
  port: process.env.PORT,
  env: process.env.NODE_ENV,
  logLevel: process.env.LOG_LEVEL,
  corsOrigins: process.env.CORS_ORIGINS,
  trustProxy: process.env.TRUST_PROXY,
  checks: {
    postgres: process.env.CHECK_POSTGRES,
    redis: process.env.CHECK_REDIS,
    minio: process.env.CHECK_MINIO,
  },
  postgres: {
    host: process.env.POSTGRES_HOST,
    port: process.env.POSTGRES_PORT,
    db: process.env.POSTGRES_DB,
    user: process.env.POSTGRES_USER,
    password: process.env.POSTGRES_PASSWORD,
  },
  redisUrl: process.env.REDIS_URL,
  minio: {
    endpoint: process.env.MINIO_ENDPOINT,
    port: process.env.MINIO_PORT,
    accessKey: process.env.MINIO_ACCESS_KEY,
    secretKey: process.env.MINIO_SECRET_KEY,
    bucket: process.env.MINIO_BUCKET,
  },
  llm: {
    baseURL: process.env.LLM_API_BASE,
    apiKey: process.env.LLM_API_KEY,
    model: process.env.LLM_MODEL,
  },
  embedding: {
    model: process.env.EMBEDDING_MODEL,
    apiBase: process.env.EMBEDDING_API_BASE,
    apiKey: process.env.EMBEDDING_API_KEY,
  },
  jwt: {
    secret: process.env.JWT_SECRET,
    expiresIn: process.env.JWT_EXPIRES_IN,
  },
});

if (!raw.success) {
  const detail = raw.error.issues
    .map((i) => `  - ${i.path.join('.') || '(root)'}: ${i.message}`)
    .join('\n');
  throw new Error(`[config] 环境变量校验失败：\n${detail}`);
}

const parsed = raw.data;

/** 生产环境硬约束：宁可起不来，也不要带着默认密钥上线 */
if (parsed.env === 'production') {
  const problems: string[] = [];
  if (parsed.jwt.secret === DEFAULT_JWT_SECRET) problems.push('JWT_SECRET 仍为默认值，必须换成随机串');
  if (!parsed.llm.apiKey) problems.push('LLM_API_KEY 未配置');
  if (parsed.corsOrigins.trim() === '*') problems.push('CORS_ORIGINS 不允许为 *，请列出具体域名');
  if (problems.length > 0) {
    throw new Error(`[config] 生产环境配置不合规，拒绝启动：\n${problems.map((p) => `  - ${p}`).join('\n')}`);
  }
}

const corsOrigins = parsed.corsOrigins
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

export const config = {
  port: parsed.port,
  env: parsed.env,
  logLevel: parsed.logLevel,
  corsOrigins,
  trustProxy: parsed.trustProxy,
  checks: parsed.checks,
  postgres: parsed.postgres,
  redisUrl: parsed.redisUrl,
  minio: parsed.minio,
  llm: parsed.llm,
  embedding: parsed.embedding,
  jwt: parsed.jwt,
} as const;

export type AppConfig = typeof config;
