/**
 * 端到端烟测：后端 /api/health 三分支 + 404 JSON + 请求追踪头 + 前端 Vite 代理
 * 跑法：npm run smoke（需 apps/server 与 apps/web 已 npm install，且两端 dev 在跑）
 * 设计：零第三方依赖，用 Node 20 内置 fetch，CI 里不装额外包也能跑。
 */

const SERVER = process.env.SERVER_URL ?? 'http://localhost:8802';
const WEB = process.env.WEB_URL ?? 'http://localhost:5174';

type Result = { name: string; ok: boolean; detail: string };

async function probe(
  name: string,
  url: string,
  assert: (res: Response, body: unknown) => string | true,
): Promise<Result> {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
    const text = await res.text();
    let body: unknown = text;
    try {
      body = JSON.parse(text);
    } catch {
      /* 非 JSON 就留原文 */
    }
    const verdict = assert(res, body);
    return { name, ok: verdict === true, detail: verdict === true ? text.slice(0, 300) : `${verdict}` };
  } catch (e) {
    return { name, ok: false, detail: (e as Error).message };
  }
}

async function main() {
  const results: Result[] = [];

  results.push(
    await probe('后端 /api/health', `${SERVER}/api/health`, (res, body) => {
      const b = body as { status?: string; service?: string };
      if (res.status !== 200) return `HTTP ${res.status}`;
      if (b?.status !== 'ok') return `status=${String(b?.status)}`;
      return b?.service ? true : '缺少 service 字段';
    }),
  );

  results.push(
    await probe('存活探针 /api/health/live', `${SERVER}/api/health/live`, (res, body) => {
      const b = body as { status?: string };
      return res.status === 200 && b?.status === 'alive' ? true : `HTTP ${res.status} status=${String(b?.status)}`;
    }),
  );

  results.push(
    await probe('就绪探针 /api/health/ready', `${SERVER}/api/health/ready`, (res, body) => {
      const b = body as { status?: string };
      // 未开启依赖探测时返回 ready；开启且依赖不可用返回 503 degraded —— 都算探针本身工作正常
      if (res.status !== 200 && res.status !== 503) return `HTTP ${res.status}`;
      return b?.status === 'ready' || b?.status === 'degraded' ? true : `status=${String(b?.status)}`;
    }),
  );

  results.push(
    await probe('请求追踪头 X-Request-Id', `${SERVER}/api/health`, (res) => {
      const id = res.headers.get('x-request-id');
      return id && id.length >= 8 ? true : `缺失或过短: ${String(id)}`;
    }),
  );

  results.push(
    await probe('未知路由返回 JSON 404', `${SERVER}/api/__not_exists__`, (res, body) => {
      const b = body as { error?: { code?: string } };
      if (res.status !== 404) return `HTTP ${res.status}`;
      return b?.error?.code === 'NOT_FOUND' ? true : `非标准 404 结构: ${JSON.stringify(body).slice(0, 120)}`;
    }),
  );

  results.push(
    await probe('前端 Vite 代理 → 后端', `${WEB}/api/health`, (res, body) => {
      const b = body as { status?: string };
      return res.status === 200 && b?.status === 'ok' ? true : `HTTP ${res.status} status=${String(b?.status)}`;
    }),
  );

  let allOk = true;
  for (const r of results) {
    console.log(`${r.ok ? '✅' : '❌'} ${r.name}: ${r.detail}`);
    if (!r.ok) allOk = false;
  }
  console.log(allOk ? '\n全部通过' : '\n存在失败项');
  process.exit(allOk ? 0 : 1);
}

main();
