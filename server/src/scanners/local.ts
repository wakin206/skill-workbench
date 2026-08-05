import { readdirSync, readFileSync, existsSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';
import { db } from '../db.ts';
import { parseSkillMd } from './parse.ts';

const SKILLS_ROOT = join(homedir(), '.workbuddy', 'skills');

export type ScanStats = { found: number; added: number; updated: number; skipped: number };

// 扫描本地已装 skill 目录，upsert 进 skills 表（Phase A 简化：每次启动全量刷新）
export function scanLocalSkills(): ScanStats {
  if (!existsSync(SKILLS_ROOT)) {
    return { found: 0, added: 0, updated: 0, skipped: 0 };
  }
  const entries = readdirSync(SKILLS_ROOT).filter((n) => {
    const p = join(SKILLS_ROOT, n);
    return statSync(p).isDirectory() && !n.startsWith('_') && n !== 'node_modules';
  });

  let added = 0;
  let updated = 0;
  let skipped = 0;
  const now = new Date().toISOString();

  for (const id of entries) {
    const skillMd = join(SKILLS_ROOT, id, 'SKILL.md');
    if (!existsSync(skillMd)) {
      skipped++;
      continue;
    }

    let meta;
    try {
      meta = parseSkillMd(readFileSync(skillMd, 'utf8'));
    } catch {
      // 单个 skill 解析失败不应中断整轮扫描
      skipped++;
      continue;
    }

    const name = meta.name ?? id;
    // 描述取不到时写 NULL 而非空串，便于前端区分「作者没写」和「解析失败」
    const description = meta.description ?? null;

    const existing = db.prepare('SELECT id FROM skills WHERE id = ?').get(id) as
      | { id: string }
      | undefined;

    if (existing) {
      db.prepare(
        `UPDATE skills
            SET name=?, display_name=?, description=?, version=?, author=?, license=?,
                raw_path=?, last_fetched_at=?, updated_at=?
          WHERE id=?`
      ).run(
        name,
        name,
        description,
        meta.version ?? null,
        meta.author ?? null,
        meta.license ?? null,
        skillMd,
        now,
        now,
        id
      );
      updated++;
    } else {
      db.prepare(
        `INSERT INTO skills (id, name, display_name, description, version, author, license,
                             source, installed, raw_path, last_fetched_at, created_at, updated_at)
         VALUES (?,?,?,?,?,?,?, 'local', 1, ?,?,?,?)`
      ).run(
        id,
        name,
        name,
        description,
        meta.version ?? null,
        meta.author ?? null,
        meta.license ?? null,
        skillMd,
        now,
        now,
        now
      );
      added++;
    }
  }
  return { found: entries.length, added, updated, skipped };
}
