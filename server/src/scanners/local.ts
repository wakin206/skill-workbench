/**
 * 本地 skill 扫描器（Phase A：每次启动全量刷新，覆盖式写入 data/skills.json）。
 *
 * 仅读取 ~/.workbuddy/skills 下的目录，解析每个 SKILL.md 的元数据与体量，
 * 不修改任何源文件（R1 的延伸：扫描只读）。
 */
import { readdirSync, readFileSync, existsSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';
import { parseSkillMd } from './parse.ts';
import { setSkills, type SkillRecord } from '../store.ts';

const SKILLS_ROOT = join(homedir(), '.workbuddy', 'skills');

export type ScanStats = { found: number; scanned: number; skipped: number };

export function scanLocalSkills(): ScanStats {
  if (!existsSync(SKILLS_ROOT)) {
    return { found: 0, scanned: 0, skipped: 0 };
  }

  const entries = readdirSync(SKILLS_ROOT).filter((n) => {
    const p = join(SKILLS_ROOT, n);
    return statSync(p).isDirectory() && !n.startsWith('_') && n !== 'node_modules';
  });

  const records: SkillRecord[] = [];
  let skipped = 0;

  for (const id of entries) {
    const skillMd = join(SKILLS_ROOT, id, 'SKILL.md');
    if (!existsSync(skillMd)) {
      skipped++;
      continue;
    }

    let raw: string;
    let meta;
    try {
      raw = readFileSync(skillMd, 'utf8');
      meta = parseSkillMd(raw);
    } catch {
      // 单文件解析失败不应中断整轮扫描
      skipped++;
      continue;
    }

    const buf = Buffer.from(raw, 'utf8');
    records.push({
      id,
      name: meta.name ?? id,
      description: meta.description ?? null,
      version: meta.version ?? null,
      author: meta.author ?? null,
      license: meta.license ?? null,
      source: 'local',
      installed: true,
      rawPath: skillMd,
      bytes: buf.length,
      lines: raw.split('\n').length,
      lastFetchedAt: new Date().toISOString(),
    });
  }

  setSkills(records);
  return { found: entries.length, scanned: records.length, skipped };
}

/** 读取某个 skill 的 SKILL.md 原文（详情接口用，只读） */
export function readSkillContent(rawPath: string): string | null {
  try {
    return readFileSync(rawPath, 'utf8');
  } catch {
    return null;
  }
}
