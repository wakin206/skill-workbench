/**
 * skill-workbench 后端（零依赖 node:http 服务）。
 *
 * 启动时全量扫描本地 skill，对外提供只读清单 + 用户标注读写 API，
 * 并托管 web/ 下的静态前端。用 `node --experimental-strip-types` 直接运行，无需 install。
 */
import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { extname, normalize, join } from 'node:path';
import { scanLocalSkills, readSkillContent } from './scanners/local.ts';
import {
  getSkills,
  getMeta,
  setMeta,
  getCategories,
  setCategories,
  type SkillRecord,
  type Category,
} from './store.ts';

const PORT = Number(process.env.PORT ?? 8787);
const WEB_DIR = fileURLToPath(new URL('../../web/', import.meta.url));

/* --------------------------- 视图模型 --------------------------- */

function isNonReadableId(id: string): boolean {
  return /^skill_\d+$/i.test(id);
}

type Enriched = SkillRecord & {
  alias: string | null;
  notes: string;
  tags: string[];
  categoryId: string | null;
  displayName: string;
  nonReadableId: boolean;
  missingVersion: boolean;
  conflict: boolean;
  conflictGroup: string | null;
};

function enrich(skills: SkillRecord[]): Enriched[] {
  // 同名冲突检测：name 归一化后多于一处即冲突
  const byName = new Map<string, number>();
  for (const s of skills) {
    const key = s.name.trim().toLowerCase();
    byName.set(key, (byName.get(key) ?? 0) + 1);
  }
  return skills.map((s) => {
    const meta = getMeta(s.id);
    const conflict = (byName.get(s.name.trim().toLowerCase()) ?? 1) > 1;
    const displayName = meta.alias && meta.alias.trim() ? meta.alias.trim() : s.name;
    return {
      ...s,
      alias: meta.alias ?? null,
      notes: meta.notes ?? '',
      tags: meta.tags ?? [],
      categoryId: meta.categoryId ?? null,
      displayName,
      nonReadableId: isNonReadableId(s.id),
      missingVersion: s.version === null,
      conflict,
      conflictGroup: conflict ? s.name : null,
    };
  });
}

function matchesQuery(s: Enriched, q: string): boolean {
  if (!q) return true;
  const needle = q.toLowerCase();
  return [s.displayName, s.name, s.id, s.description ?? '', s.notes, s.tags.join(' ')]
    .join(' ')
    .toLowerCase()
    .includes(needle);
}

/* --------------------------- HTTP helpers --------------------------- */

function sendJson(res: any, status: number, obj: unknown): void {
  const body = JSON.stringify(obj);
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'access-control-allow-origin': '*',
  });
  res.end(body);
}

function readBody(req: any): Promise<string> {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (c: string) => {
      data += c;
      if (data.length > 1e6) req.destroy();
    });
    req.on('end', () => resolve(data));
    req.on('error', reject);
  });
}

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.png': 'image/png',
};

function serveStatic(res: any, pathname: string): void {
  const rel = pathname === '/' ? '/index.html' : pathname;
  // 防目录穿越
  const safe = normalize(rel).replace(/^(\.\.[/\\])+/, '');
  const filePath = join(WEB_DIR, safe);
  if (!filePath.startsWith(WEB_DIR) || !existsSync(filePath) || statSync(filePath).isDirectory()) {
    res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
    res.end('Not found');
    return;
  }
  const type = MIME[extname(filePath)] ?? 'application/octet-stream';
  res.writeHead(200, { 'content-type': type });
  res.end(readFileSync(filePath));
}

/* ------------------------------ 路由 ------------------------------ */

const server = createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', 'http://localhost');
  const { pathname } = url;
  const method = req.method ?? 'GET';

  if (!pathname.startsWith('/api/')) {
    return serveStatic(res, pathname);
  }

  try {
    /* 健康检查 */
    if (pathname === '/api/health' && method === 'GET') {
      return sendJson(res, 200, { ok: true, ts: Date.now() });
    }

    /* skill 清单（支持 ?q= &category= 过滤） */
    if (pathname === '/api/skills' && method === 'GET') {
      const q = url.searchParams.get('q') ?? '';
      const category = url.searchParams.get('category') ?? '';
      let list = enrich(getSkills());
      if (category) list = list.filter((s) => s.categoryId === category);
      list = list.filter((s) => matchesQuery(s, q));
      return sendJson(res, 200, list);
    }

    /* skill 详情（含 SKILL.md 原文）/ 标注更新（/meta） */
    const skillPath = pathname.match(/^\/api\/skills\/([^/]+)(\/meta)?$/);
    if (skillPath) {
      const id = decodeURIComponent(skillPath[1]);
      const isMeta = !!skillPath[2];
      if (method === 'GET' && !isMeta) {
        const skill = getSkills().find((s) => s.id === id);
        if (!skill) return sendJson(res, 404, { error: 'not found' });
        const enriched = enrich([skill])[0];
        const content = readSkillContent(skill.rawPath);
        return sendJson(res, 200, { skill: enriched, content });
      }
      if (method === 'PUT' && isMeta) {
        const body = JSON.parse((await readBody(req)) || '{}');
        const next = setMeta(id, {
          alias: body.alias,
          notes: body.notes,
          tags: Array.isArray(body.tags) ? body.tags.map(String) : undefined,
          categoryId: body.categoryId,
        });
        const skill = getSkills().find((s) => s.id === id);
        const merged = skill
          ? { ...enrich([skill])[0], ...next, alias: next.alias ?? null, tags: next.tags ?? [], categoryId: next.categoryId ?? null }
          : next;
        return sendJson(res, 200, merged);
      }
      return sendJson(res, 405, { error: 'method not allowed' });
    }

    /* 总览看板指标 */
    if (pathname === '/api/overview' && method === 'GET') {
      const list = enrich(getSkills());
      const byCategory = getCategories().map((c: Category) => ({
        id: c.id,
        name: c.name,
        color: c.color,
        count: list.filter((s) => s.categoryId === c.id).length,
      }));
      const attention = list
        .filter((s) => s.conflict || s.nonReadableId || s.missingVersion)
        .map((s) => {
          const reasons: string[] = [];
          if (s.conflict) reasons.push(`同名冲突：${s.conflictGroup}`);
          if (s.nonReadableId) reasons.push('目录名不可读（建议设别名）');
          if (s.missingVersion) reasons.push('缺失版本号');
          return { id: s.id, displayName: s.displayName, reasons };
        });
      return sendJson(res, 200, {
        total: list.length,
        categorized: list.filter((s) => s.categoryId).length,
        noted: list.filter((s) => s.notes.trim()).length,
        needsAttention: attention.length,
        byCategory,
        attention,
      });
    }

    /* 分类 CRUD */
    if (pathname === '/api/categories' && method === 'GET') {
      return sendJson(res, 200, getCategories());
    }
    if (pathname === '/api/categories' && method === 'POST') {
      const body = JSON.parse((await readBody(req)) || '{}');
      const cats = getCategories();
      const base = String(body.name ?? '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');
      let id = base || `cat-${Date.now()}`;
      let n = 1;
      while (cats.some((c) => c.id === id)) id = `${base}-${n++}`;
      const cat: Category = { id, name: body.name ?? id, color: body.color ?? '#64748B' };
      cats.push(cat);
      setCategories(cats);
      return sendJson(res, 201, cat);
    }
    const catOp = pathname.match(/^\/api\/categories\/([^/]+)$/);
    if (catOp) {
      const id = decodeURIComponent(catOp[1]);
      let cats = getCategories();
      const idx = cats.findIndex((c) => c.id === id);
      if (idx < 0) return sendJson(res, 404, { error: 'not found' });
      if (method === 'PUT') {
        const body = JSON.parse((await readBody(req)) || '{}');
        cats[idx] = { ...cats[idx], ...body, id };
        setCategories(cats);
        return sendJson(res, 200, cats[idx]);
      }
      if (method === 'DELETE') {
        cats = cats.filter((c) => c.id !== id);
        setCategories(cats);
        return sendJson(res, 200, { ok: true });
      }
    }

    return sendJson(res, 404, { error: 'unknown route' });
  } catch (err: any) {
    sendJson(res, 500, { error: String(err?.message ?? err) });
  }
});

/* ------------------------------ 启动 ------------------------------ */

const t0 = Date.now();
try {
  const stats = scanLocalSkills();
  console.log(`[scan] found=${stats.found} scanned=${stats.scanned} skipped=${stats.skipped} (${Date.now() - t0}ms)`);
} catch (err) {
  console.error('[scan] failed:', err);
}

server.listen(PORT, '127.0.0.1', () => {
  console.log(`skill-workbench on http://127.0.0.1:${PORT}`);
});
