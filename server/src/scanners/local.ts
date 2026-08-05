import { readdirSync, readFileSync, existsSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';
import { db } from '../db.js';

const SKILLS_ROOT = join(homedir(), '.workbuddy', 'skills');

type ParsedMeta = { name?: string; description?: string; version?: string };

// 兼容两种 skill 元数据格式：YAML frontmatter 或自由标题
function parseSkillMd(content: string): ParsedMeta {
  const fm = content.match(/^---\n([\s\S]*?)\n---/);
  if (fm) {
    const block = fm[1];
    const get = (k: string) =>
      block.match(new RegExp(`^${k}:\\s*(.+)$`, 'm'))?.[1]?.trim().replace(/^["']|["']$/g, '');
    return { name: get('name'), description: get('description'), version: get('version') };
  }
  const h1 = content.match(/^#\s+(.+)$/m)?.[1]?.trim();
  const ver = content.match(/\*\*Version:\*\*\s*([^\n]+)/)?.[1]?.trim();
  return { name: h1, version: ver };
}

export type ScanStats = { found: number; added: number; updated: number };

// 扫描本地已装 skill 目录，upsert 进 skills 表（Phase A 简化：每次启动全量刷新）
export function scanLocalSkills(): ScanStats {
  if (!existsSync(SKILLS_ROOT)) {
    return { found: 0, added: 0, updated: 0 };
  }
  const entries = readdirSync(SKILLS_ROOT).filter((n) => {
    const p = join(SKILLS_ROOT, n);
    return statSync(p).isDirectory() && !n.startsWith('_') && n !== 'node_modules';
  });

  let added = 0;
  let updated = 0;
  const now = new Date().toISOString();

  for (const id of entries) {
    const skillMd = join(SKILLS_ROOT, id, 'SKILL.md');
    if (!existsSync(skillMd)) continue;
    const meta = parseSkillMd(readFileSync(skillMd, 'utf8'));
    const name = meta.name ?? id;

    const existing = db.prepare('SELECT id FROM skills WHERE id = ?').get(id) as
      | { id: string }
      | undefined;

    if (existing) {
      db.prepare(
        `UPDATE skills SET name=?, display_name=?, description=?, version=?, raw_path=?, last_fetched_at=?, updated_at=? WHERE id=?`
      ).run(name, name, meta.description ?? '', meta.version ?? null, skillMd, now, now, id);
      updated++;
    } else {
      db.prepare(
        `INSERT INTO skills (id, name, display_name, description, version, source, installed, raw_path, last_fetched_at, created_at, updated_at)
         VALUES (?,?,?,?,?, 'local', 1, ?, ?, ?, ?)`
      ).run(id, name, name, meta.description ?? '', meta.version ?? null, skillMd, now, now, now);
      added++;
    }
  }
  return { found: entries.length, added, updated };
}
