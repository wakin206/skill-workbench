/**
 * 文件型存储（替代 SQLite）。
 *
 * 设计取舍：沙箱内 node:sqlite 无法打开数据库文件，且 pnpm 符号链接多次被环境破坏，
 * 因此后端改为零依赖的 JSON 文件存储。对单用户本地工具而言，读写几个小 JSON 文件
 * 完全够用，且保证 `node --experimental-strip-types` 直接可跑、无需 install。
 *
 * 数据分三份文件，互不污染（关键规则见产品设计的 R2：重扫只刷新 skills，不碰用户元信息）：
 *   data/skills.json     扫描得到的 skill 清单（每次启动全量刷新）
 *   data/meta.json       用户对单个 skill 的标注（alias / notes / tags / categoryId）
 *   data/categories.json 分类定义（首次运行注入默认值）
 */
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const DATA_DIR = fileURLToPath(new URL('../data/', import.meta.url));

export type SkillRecord = {
  id: string;
  name: string;
  description: string | null;
  version: string | null;
  author: string | null;
  license: string | null;
  source: string;
  installed: boolean;
  rawPath: string;
  bytes: number;
  lines: number;
  lastFetchedAt: string;
};

export type SkillMeta = {
  alias?: string;
  notes?: string;
  tags?: string[];
  categoryId?: string;
};

export type Category = { id: string; name: string; color: string };

const DEFAULT_CATEGORIES: Category[] = [
  { id: 'doc', name: '文档写作', color: '#3B82F6' },
  { id: 'ctx', name: '上下文与成本', color: '#8B5CF6' },
  { id: 'data', name: '数据查询', color: '#10B981' },
  { id: 'mem', name: '记忆与存储', color: '#F59E0B' },
];

const SKILLS_FILE = 'skills.json';
const META_FILE = 'meta.json';
const CATEGORIES_FILE = 'categories.json';

function ensureDir(): void {
  if (!existsSync(DATA_DIR)) mkdirSync(DATA_DIR, { recursive: true });
}

function readJson<T>(file: string, fallback: T): T {
  const p = `${DATA_DIR}/${file}`;
  try {
    if (!existsSync(p)) return fallback;
    return JSON.parse(readFileSync(p, 'utf8')) as T;
  } catch {
    return fallback;
  }
}

function writeJson(file: string, value: unknown): void {
  ensureDir();
  writeFileSync(`${DATA_DIR}/${file}`, JSON.stringify(value, null, 2), 'utf8');
}

/* ----------------------------- skills ----------------------------- */

export function getSkills(): SkillRecord[] {
  return readJson<SkillRecord[]>(SKILLS_FILE, []);
}

export function setSkills(skills: SkillRecord[]): void {
  writeJson(SKILLS_FILE, skills);
}

/* ------------------------------ meta ------------------------------ */

export function getMetaMap(): Record<string, SkillMeta> {
  return readJson<Record<string, SkillMeta>>(META_FILE, {});
}

export function getMeta(id: string): SkillMeta {
  return getMetaMap()[id] ?? {};
}

/** 合并更新单个 skill 的元信息，返回合并后的完整元信息（R1：绝不回写 SKILL.md） */
export function setMeta(id: string, partial: Partial<SkillMeta>): SkillMeta {
  const map = getMetaMap();
  const next: SkillMeta = { ...(map[id] ?? {}), ...partial };
  // 清理空值，保持文件整洁
  if (next.alias === '') delete next.alias;
  if (next.notes === '') delete next.notes;
  if (Array.isArray(next.tags) && next.tags.length === 0) delete next.tags;
  if (next.categoryId === '') delete next.categoryId;
  map[id] = next;
  writeJson(META_FILE, map);
  return next;
}

/* --------------------------- categories --------------------------- */

export function getCategories(): Category[] {
  const stored = readJson<Category[]>(CATEGORIES_FILE, []);
  if (stored.length === 0) {
    writeJson(CATEGORIES_FILE, DEFAULT_CATEGORIES);
    return DEFAULT_CATEGORIES;
  }
  return stored;
}

export function setCategories(categories: Category[]): void {
  writeJson(CATEGORIES_FILE, categories);
}

/* ----------------------- 上次扫描变更（更新中心） ----------------------- */

export type ChangeSet = {
  scannedAt: string;
  added: string[];
  removed: string[];
  versionChanged: { id: string; from: string | null; to: string | null }[];
};

const LAST_CHANGES_FILE = 'last_changes.json';

export function getLastChanges(): ChangeSet | null {
  return readJson<ChangeSet | null>(LAST_CHANGES_FILE, null);
}

export function setLastChanges(changes: ChangeSet): void {
  writeJson(LAST_CHANGES_FILE, changes);
}
