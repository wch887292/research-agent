-- 科研辅助 Agent 数据库 Schema v1（M1 占位）
-- 后续在 M2 阶段补全：users / library_items / briefings / ideas / feedbacks / keyword_groups / tasks 等

-- 注意：所有表结构在 M2 起按 db/migrations/00X_*.sql 顺序演进
-- 启动顺序：先建库 research_agent，再按编号顺序执行迁移

-- 引用扩展
CREATE EXTENSION IF NOT EXISTS vector;     -- pgvector
CREATE EXTENSION IF NOT EXISTS pg_trgm;    -- 模糊匹配

-- 占位表：示例 health check 用
CREATE TABLE IF NOT EXISTS schema_migrations (
  version VARCHAR(64) PRIMARY KEY,
  applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  description TEXT
);

-- 记录当前 schema 版本
INSERT INTO schema_migrations (version, description) VALUES
  ('000_init', '初始化 pgvector + pg_trgm 扩展与 schema_migrations 表')
ON CONFLICT (version) DO NOTHING;
