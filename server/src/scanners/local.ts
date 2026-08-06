/**
 * 本地 skill 扫描器（Phase A：每次启动全量刷新，覆盖式写入 data/skills.json）。
 *
 * 仅读取 ~/.workbuddy/skills 下的目录，解析每个 SKILL.md 的元数据与体量，
 * 不修改任何源文件（R1 的延伸：扫描只读）。
 */
import { readdirSync, readFileSync, existsSync, statSync, writeFileSync, mkdirSync, cpSync } from 'node:fs';
import { join, basename } from 'node:path';
import { homedir } from 'node:os';
import { execSync } from 'node:child_process';
import { parseSkillMd } from './parse.ts';
import { setSkills, getSkills, setLastChanges, type SkillRecord, type ChangeSet } from '../store.ts';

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

/* ----------------------- 重扫 + 变更检测（更新中心 M7） ----------------------- */

function slugify(s: string): string {
  return (
    s
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9一-龥]+/g, '-')
      .replace(/^-+|-+$/g, '') || `skill-${Date.now()}`
  );
}

/** 重新扫描，并与上一次结果做 diff，写回 last_changes.json */
export function rescanLocalSkills(): { stats: ScanStats; changes: ChangeSet } {
  const prev = new Map(getSkills().map((s) => [s.id, s]));
  const stats = scanLocalSkills(); // 覆盖式写入 skills.json
  const curr = getSkills();
  const added = curr.filter((s) => !prev.has(s.id)).map((s) => s.id);
  const removed = [...prev.keys()].filter((id) => !curr.some((s) => s.id === id));
  const versionChanged = curr
    .filter((s) => {
      const p = prev.get(s.id);
      return p && p.version !== s.version;
    })
    .map((s) => ({ id: s.id, from: prev.get(s.id)?.version ?? null, to: s.version }));
  const changes: ChangeSet = {
    scannedAt: new Date().toISOString(),
    added,
    removed,
    versionChanged,
  };
  setLastChanges(changes);
  return { stats, changes };
}

/* ----------------------- 创建向导（M9：生成新 SKILL.md） ----------------------- */

export type CreateInput = {
  dirName?: string;
  name: string;
  description?: string;
  version?: string;
  author?: string;
  license?: string;
};

function yamlVal(v?: string): string {
  if (v == null || v === '') return '';
  if (/[:#\-?\[\]{}&*!|>'"%@`\n]/.test(v) || v.trim() !== v) {
    return `"${v.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
  }
  return v;
}

function renderSkillMd(input: CreateInput): string {
  const out = ['---'];
  out.push(`name: ${yamlVal(input.name)}`);
  out.push(`description: ${yamlVal(input.description ?? '')}`);
  if (input.version) out.push(`version: ${yamlVal(input.version)}`);
  if (input.author) out.push(`author: ${yamlVal(input.author)}`);
  if (input.license) out.push(`license: ${yamlVal(input.license)}`);
  out.push('---');
  out.push('');
  out.push(`# ${input.name}`);
  out.push('');
  out.push(input.description || '（待补充描述）');
  out.push('');
  return out.join('\n');
}

/** 创建全新 skill 目录（不改动任何已有文件，符合 R1 的延伸：只新增不修改）。 */
export function createSkill(input: CreateInput): { id: string } {
  const id = (input.dirName && input.dirName.trim()) ? input.dirName.trim() : slugify(input.name);
  if (!/^[A-Za-z0-9_\-]+$/.test(id)) {
    throw new Error('目录名只能包含字母、数字、下划线和横线');
  }
  const dir = join(SKILLS_ROOT, id);
  if (existsSync(dir)) throw new Error(`目录已存在：${id}`);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'SKILL.md'), renderSkillMd(input), 'utf8');
  scanLocalSkills();
  return { id };
}

/* ----------------------- 一键安装（M8：从路径 / git URL） ----------------------- */

export function installFromSource(
  source: string
): { id: string | null; ok: boolean; message: string } {
  // 本地路径：直接复制目录
  if (existsSync(source) && statSync(source).isDirectory()) {
    const base = basename(source);
    const target = join(SKILLS_ROOT, base);
    if (existsSync(target)) return { id: null, ok: false, message: `已存在同名目录：${base}` };
    cpSync(source, target, { recursive: true });
    scanLocalSkills();
    return { id: base, ok: true, message: `已从本地路径安装：${base}` };
  }
  // git URL：尝试克隆（需要网络与 git，可能失败；best-effort）
  if (/^https?:\/\//.test(source) || source.endsWith('.git')) {
    try {
      const base = source.split(/[\\/]/).pop()!.replace(/\.git$/, '') || `skill-${Date.now()}`;
      const target = join(SKILLS_ROOT, base);
      if (existsSync(target)) return { id: null, ok: false, message: `已存在同名目录：${base}` };
      execSync(`git clone --depth 1 ${JSON.stringify(source)} ${JSON.stringify(target)}`, {
        stdio: 'pipe',
        timeout: 60000,
      });
      scanLocalSkills();
      return { id: base, ok: true, message: `已从 ${source} 克隆安装：${base}` };
    } catch (e: any) {
      return {
        id: null,
        ok: false,
        message: `git 克隆失败（可能无网络或仓库不可达）：${String(e?.message ?? e)}`,
      };
    }
  }
  return { id: null, ok: false, message: '无效的来源：请提供本地目录路径或 git URL' };
}
