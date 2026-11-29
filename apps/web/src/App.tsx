import { useEffect, useState } from 'react';
import axios from 'axios';

interface Health {
  status: string;
  service: string;
  version: string;
  env: string;
  timestamp: string;
}

export function App() {
  const [health, setHealth] = useState<Health | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    axios
      .get<Health>('/api/health')
      .then((r) => setHealth(r.data))
      .catch((e) => setErr(String(e?.message ?? e)));
  }, []);

  return (
    <div style={{ maxWidth: 960, margin: '0 auto', padding: '40px 24px' }}>
      <h1>科研辅助 Agent · M1 骨架</h1>
      <p style={{ color: '#6b7280' }}>
        开源工程骨架 · M1 阶段仅提供配置层、健康检查与前端连通性验证
      </p>

      <section
        style={{
          marginTop: 24,
          padding: 20,
          background: '#fff',
          border: '1px solid #e5e7eb',
          borderRadius: 8,
        }}
      >
        <h2>后端连通性（M1 烟测）</h2>
        {err && <p style={{ color: '#dc2626' }}>后端未连通：{err}</p>}
        {health && (
          <ul>
            <li>状态：{health.status}</li>
            <li>服务：{health.service}</li>
            <li>版本：{health.version}</li>
            <li>环境：{health.env}</li>
            <li>时间戳：{health.timestamp}</li>
          </ul>
        )}
        {!err && !health && <p>正在请求后端 /api/health…</p>}
      </section>

      <section
        style={{
          marginTop: 24,
          padding: 20,
          background: '#fff',
          border: '1px solid #e5e7eb',
          borderRadius: 8,
        }}
      >
        <h2>M1 交付状态</h2>
        <ul>
          <li>✅ Monorepo 骨架（pnpm/npm workspaces）</li>
          <li>✅ 后端 Express + TypeScript + Zod 配置层</li>
          <li>✅ 前端 Vite + React 18 + Axios + React Router</li>
          <li>✅ 端到端烟测（前端 → /api/health → 后端响应）</li>
          <li>⏳ 数据库 ER 图 v1（db/migrations/）</li>
          <li>⏳ FR1.1 关键词配置最小闭环（M2 启动）</li>
        </ul>
      </section>
    </div>
  );
}
