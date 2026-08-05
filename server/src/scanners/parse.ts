/**
 * SKILL.md 元数据解析（纯函数，无 IO / 无 DB 副作用，便于单测）
 *
 * 社区里的 SKILL.md 大致两类写法：
 *   1. YAML frontmatter —— 主流，但 description 可能是块标量（`|` / `>`）的多行文本
 *   2. 自由 markdown  —— 只有 H1 + `**Version:**` 这类行内元数据，没有 frontmatter
 * 两类都要能提取出可直接展示的一句话摘要。
 */

/** 列表卡片展示用的摘要长度上限。完整正文由详情接口从 SKILL.md 现读，不落库。 */
export const SUMMARY_MAX = 200;

export type ParsedMeta = {
  name?: string;
  description?: string;
  version?: string;
  author?: string;
  license?: string;
};

/* ------------------------------------------------------------------ *
 * 文本清洗
 * ------------------------------------------------------------------ */

/** 去掉行内 markdown 修饰，让摘要在纯文本环境（列表卡片、tooltip）下可读 */
export function stripInlineMd(s: string): string {
  return s
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '') // 图片 / 徽章
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1') // 链接只留文字
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/(^|[^*])\*([^*]+)\*/g, '$1$2')
    .replace(/~~([^~]+)~~/g, '$1')
    .replace(/[─━—]{3,}/g, ' ') // 部分 skill 用长横线做视觉分隔
    .replace(/\s+/g, ' ')
    .trim();
}

const SENTENCE_END = /[。.！!？?]$/;

/**
 * 折叠成单行摘要并截断。尽量断在句读处，避免把词切成两半。
 * 返回 null 表示没有可用描述——调用方据此写 NULL，以便前端区分
 * 「作者没写描述」和「解析失败」。
 */
export function toSummary(text: string | undefined | null): string | null {
  const flat = stripInlineMd(text ?? '');
  if (!flat) return null;
  if (flat.length <= SUMMARY_MAX) return flat;

  const head = flat.slice(0, SUMMARY_MAX);
  const cut = Math.max(
    head.lastIndexOf('。'),
    head.lastIndexOf('！'),
    head.lastIndexOf('？'),
    head.lastIndexOf('. '),
    head.lastIndexOf('，'),
    head.lastIndexOf('、'),
    head.lastIndexOf('；'),
    head.lastIndexOf(', '),
    head.lastIndexOf('; ')
  );
  // 断点太靠前会丢掉大半信息，那还不如硬截
  const body = cut > SUMMARY_MAX * 0.4 ? head.slice(0, cut + 1).trimEnd() : head.trimEnd();
  // 正好断在句末就是个完整句子，不必再加省略号
  return SENTENCE_END.test(body) ? body : body.replace(/[，、,;；:：\s]+$/, '') + '…';
}

/* ------------------------------------------------------------------ *
 * YAML frontmatter
 * ------------------------------------------------------------------ */

/**
 * 极简 YAML frontmatter 解析：只认顶层 key，够本项目用且零依赖。
 * 支持 `key: value`、带引号的值，以及块标量 `|` `|-` `|+` `>` `>-` `>+`。
 * 嵌套结构（对象 / 数组）一律忽略——元数据字段用不到。
 */
export function parseFrontmatter(block: string): Record<string, string> {
  const out: Record<string, string> = {};
  const lines = block.split(/\r?\n/);

  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(/^([A-Za-z_][A-Za-z0-9_-]*):[ \t]*(.*)$/);
    if (!m) continue;
    const key = m[1];
    const raw = m[2].trim();

    if (/^[|>][-+]?$/.test(raw)) {
      // 块标量：后续所有缩进行都属于该值，遇到顶格行结束
      const buf: string[] = [];
      let j = i + 1;
      for (; j < lines.length; j++) {
        const line = lines[j];
        if (line.trim() === '') {
          buf.push('');
          continue;
        }
        if (!/^[ \t]/.test(line)) break;
        buf.push(line.trim());
      }
      i = j - 1;
      while (buf.length && buf[buf.length - 1] === '') buf.pop();
      out[key] = buf.join('\n');
      continue;
    }

    out[key] = raw.replace(/^["']|["']$/g, '');
  }
  return out;
}

/**
 * 多行文本取第一个非空段落。
 * 块标量描述几乎都是「一句话摘要 + 空行 + 详细说明 / 触发场景列表」的结构，
 * 取首段比整体折叠更接近作者想表达的摘要。
 */
export function firstParagraph(text: string): string {
  return (
    text
      .split(/\n\s*\n/)
      .map((p) => p.trim())
      .find(Boolean) ?? ''
  );
}

/* ------------------------------------------------------------------ *
 * 无 frontmatter 时的正文回退
 * ------------------------------------------------------------------ */

const DESC_HEADING = /^#{2,4}\s*(description|overview|about|intro(duction)?|简介|描述|说明|概述)\s*$/i;

/** 判断该行是否为「非描述正文」——标题、元数据行、列表、表格、徽章等 */
function isNoise(line: string): boolean {
  const t = line.trim();
  if (!t) return true;
  if (t.startsWith('#')) return true;
  if (t.startsWith('<')) return true; // HTML 注释 / 标签
  if (/^\*\*[^*]+:?\*\*:?\s*\S*$/.test(t)) return true; // **Version:** 1.5.0 这类元数据行
  if (/^[-*+]\s/.test(t) || /^\d+[.)]\s/.test(t)) return true; // 列表
  if (t.startsWith('|')) return true; // 表格
  if (/^[:\-|\s]{3,}$/.test(t)) return true; // 分隔线 / 表格对齐行
  if (t.startsWith('>')) return true; // 引用块
  if (/^!\[/.test(t)) return true; // 徽章图片
  return false;
}

/** 从 from 行开始，跳过噪声与代码块后，收集一个完整段落 */
function collectParagraph(lines: string[], from: number): string {
  let i = from;
  let inCode = false;

  for (; i < lines.length; i++) {
    const t = lines[i].trim();
    if (t.startsWith('```') || t.startsWith('~~~')) {
      inCode = !inCode;
      continue;
    }
    if (inCode) continue;
    if (!isNoise(lines[i])) break;
  }

  const buf: string[] = [];
  for (; i < lines.length; i++) {
    const t = lines[i].trim();
    if (!t || t.startsWith('#') || t.startsWith('```')) break;
    buf.push(t);
  }
  return buf.join(' ').trim();
}

/** 无 frontmatter 时从正文里找描述：优先 Description 小节，其次首个正文段落 */
export function extractBodyDescription(content: string): string {
  const lines = content.split(/\r?\n/);

  for (let i = 0; i < lines.length; i++) {
    if (!DESC_HEADING.test(lines[i].trim())) continue;
    const p = collectParagraph(lines, i + 1);
    if (p) return p;
  }
  return collectParagraph(lines, 0);
}

/* ------------------------------------------------------------------ *
 * 对外入口
 * ------------------------------------------------------------------ */

/** 抓取 `**Key:** value` 形式的行内元数据 */
function inlineMetaLine(content: string, key: string): string | undefined {
  const m = content.match(new RegExp(`^\\*\\*${key}:?\\*\\*:?[ \\t]*(.+)$`, 'im'));
  return m?.[1]?.trim().replace(/\s+$/, '') || undefined;
}

export function parseSkillMd(content: string): ParsedMeta {
  const fm = content.match(/^---\r?\n([\s\S]*?)\r?\n---/);

  if (fm) {
    const f = parseFrontmatter(fm[1]);
    const desc = f.description ? firstParagraph(f.description) : '';
    return {
      name: f.name || f.title || undefined,
      description: toSummary(desc) ?? undefined,
      version: f.version || undefined,
      author: f.author || undefined,
      license: f.license || undefined,
    };
  }

  const h1 = content.match(/^#\s+(.+)$/m)?.[1]?.trim();
  return {
    name: h1 ? stripInlineMd(h1) : undefined,
    description: toSummary(extractBodyDescription(content)) ?? undefined,
    version: inlineMetaLine(content, 'Version'),
    author: inlineMetaLine(content, 'Author'),
    license: inlineMetaLine(content, 'License'),
  };
}
