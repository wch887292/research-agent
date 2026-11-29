# 科研辅助 Agent

> 面向科研团队的智能体平台：文献检索/简报/文献库/AI 综述/Idea 生成/反馈学习 + 激光加工、增材制造领域专属。

维护者：[@wch887292](https://github.com/wch887292)

## 当前真实状态（请先读这一段）

工程骨架（M1）在 2026-10-16 完成，**业务功能尚未实现**。截至 v0.2.0：

| 项 | 状态 |
|---|---|
| Monorepo 骨架（npm workspaces）、配置层、日志、错误处理 | ✅ 已就绪并加固 |
| `/api/health`、`/api/health/live`、`/api/health/ready` | ✅ 可用 |
| 前端骨架页 + `/api` 代理 | ✅ 可用 |
| FR1 文献检索与每日简报（7 子项） | ❌ 未开始（M2） |
| FR2 多人文献库（5 子项） | ❌ 未开始（M2） |
| FR3 Idea 生成（4 子项） | ❌ 未开始（M3） |
| FR4 闭环反馈（4 子项） | ❌ 未开始（M3） |
| FR5 领域专属（6 子项） | ❌ 未开始（M3–M4） |

> v0.2.0 的定位是**工程加固版**：不新增业务功能，只把地基做扎实（配置校验、健康探针、请求追踪、日志脱敏、CI、容器化、文档）。业务功能按 M2 起的里程碑推进。

## 技术栈

| 层级 | 技术 | 说明 |
|---|---|---|
| 前端 | React 18 + Vite 5 + React Router 6 + Zustand + TanStack Query + Ant Design 5 | 已装 |
| 后端 | Node.js 20 + TypeScript 5 + Express 4 + Zod + Pino | 已装 |
| 数据库 | PostgreSQL 16 + pgvector + tsvector | M2 接入（依赖未预装，见下） |
| 队列 | BullMQ 5 + Redis 7 | M2 接入 |
| 对象存储 | MinIO（S3 兼容） | M3 接入 |
| LLM | OpenAI 兼容接口 | 网关与模型通过环境变量配置，默认占位 |
| Embedding | bge-m3（OpenAI 兼容） | 配置已就位 |
| 容器化 | Docker Compose | 已提供 |
| CI | GitHub Actions | 已提供 |

**依赖瘦身说明**：v0.1.0 曾预装 `pg / ioredis / bullmq / minio / jsonwebtoken / bcryptjs`，但代码里一次都没 import。v0.2.0 把这 6 个包（及对应 @types）移除，`package.json` 只保留真正在用的依赖。M2 接入数据库/队列时再按需装回，命令写在 `docs/05-工程加固与运行手册.md`。

## 快速启动

前置：Node.js ≥ 20。

```bash
git clone https://github.com/wch887292/research-agent.git
cd research-agent
npm install

# 配一份本地环境变量（.env 不进版本库）
cp apps/server/.env.example apps/server/.env      # Windows: Copy-Item

# 一条命令同时起前后端
npm run dev
```

- 前端：<http://localhost:5174>
- 后端：<http://localhost:8802/api/health>

也可以分开起：`npm run dev:server` / `npm run dev:web`。

## 常用命令

| 命令 | 作用 |
|---|---|
| `npm run dev` | 同时启动前后端（任一退出则整体退出） |
| `npm run typecheck` | 全仓类型检查 |
| `npm run build` | 编译后端 + 构建前端 |
| `npm run smoke` | 端到端烟测（需前后端已在跑） |
| `npm run check` | 类型检查 → 构建 → 烟测，一条龙 |

## 健康检查口径

| 端点 | 用途 | 行为 |
|---|---|---|
| `GET /api/health` | 基本信息 / 兼容 M1 | 返回 status、version、env、uptime |
| `GET /api/health/live` | 存活探针（K8s liveness） | 进程活着就 200，不做外部调用 |
| `GET /api/health/ready` | 就绪探针（K8s readiness） | 按 `CHECK_POSTGRES/CHECK_REDIS/CHECK_MINIO` 探测依赖，任一不通返回 503 |

依赖探测默认全关（`false`），因为当前代码还没连这些中间件；M2 接入后把开关打开即可。

## 目录结构

```
research-agent/
├── apps/
│   ├── server/                    # 后端 Express + TypeScript
│   │   ├── src/
│   │   │   ├── index.ts           # 入口：中间件装配、路由挂载、优雅退出
│   │   │   ├── config.ts          # 环境变量 + Zod 校验 + 生产环境硬约束
│   │   │   ├── routes/health.ts   # 健康检查三口径
│   │   │   ├── middleware/        # request-id / not-found / error-handler
│   │   │   └── lib/logger.ts      # Pino（含密钥脱敏）
│   │   ├── .env.example
│   │   ├── package.json
│   │   └── tsconfig.json
│   └── web/                       # 前端 Vite + React
│       ├── src/{main.tsx,App.tsx,index.css}
│       ├── index.html
│       ├── vite.config.ts
│       └── package.json
├── docs/                          # 技术文档（商业投标材料不在公开仓库内）
│   └── 05-工程加固与运行手册.md
├── db/migrations/                 # 数据库迁移（M1 占位）
├── deploy/docker/                 # Dockerfile.server / Dockerfile.web / nginx.conf
├── scripts/
│   ├── dev.mjs                    # 并行启动前后端
│   └── m1-smoke.ts                # 端到端烟测
├── .github/workflows/ci.yml       # CI：类型检查 + 构建 + 烟测
├── docker-compose.yml
├── package.json
└── README.md
```

## 部署

```bash
# 需要有真实 LLM_API_KEY 与随机 JWT_SECRET（生产环境缺一不可启动）
export LLM_API_KEY=sk-xxx
export JWT_SECRET=$(node -e "console.log(require('crypto').randomBytes(32).toString('hex'))")
docker compose up -d --build
# 访问 http://localhost:8080
```

详见 `docs/05-工程加固与运行手册.md`。

## 路线图

| 里程碑 | 周 | 关键交付 |
|---|---|---|
| M1 需求确认 | 2 | 工程骨架 + 需求确认（已完成） |
| **v0.2.0 工程加固** | — | 配置校验、健康探针、请求追踪、日志脱敏、CI、容器化（本次） |
| M2 核心原型 | 4 | FR1 检索简报 + FR2 文献库可演示 |
| M3 内测版 | 4 | FR3 Idea + FR4 反馈闭环 + FR5 第一阶段 |
| M4 正式版 | 4 | 性能安全测试 + FR5 第二阶段 + 部署包 |
| M5 验收 | 2 | UAT + 整改 + 培训 + 验收报告 |

> 本仓库只包含通用工程骨架与技术文档。需求规格、报价与投标响应等商业材料不在此仓库内。

## License

MIT
