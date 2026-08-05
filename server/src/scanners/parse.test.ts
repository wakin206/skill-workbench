import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  parseSkillMd,
  parseFrontmatter,
  firstParagraph,
  toSummary,
  stripInlineMd,
  extractBodyDescription,
  SUMMARY_MAX,
} from './parse.ts';

/* ---------------- 回归用例：issue #2 报告的两个真实场景 ---------------- */

test('块标量 description 取首段，不会退化成一个竖线', () => {
  const md = [
    '---',
    'name: agentmemory',
    'description: |',
    '  Persistent cross-session memory for OpenClaw via agentmemory.',
    '  ',
    '  Use when:',
    '  - User asks to install/configure agentmemory',
    '  - Agent needs to remember project context',
    '---',
    '',
    '# agentmemory Integration',
  ].join('\n');

  const meta = parseSkillMd(md);
  assert.equal(meta.name, 'agentmemory');
  assert.equal(meta.description, 'Persistent cross-session memory for OpenClaw via agentmemory.');
  assert.doesNotMatch(meta.description!, /^\|/);
});

test('无 frontmatter 时从 Description 小节回退提取', () => {
  const md = [
    '# TokenGuard — LLM API 429 Prevention Engine',
    '',
    '<!-- verified -->',
    '',
    '**Version:** 1.5.0  ',
    '**Author:** Aoineco & Co.  ',
    '**License:** MIT  ',
    '',
    '## Description',
    '',
    'Prevents LLM API 429 errors by intercepting requests before they are sent.',
    '',
    '## Problem',
  ].join('\n');

  const meta = parseSkillMd(md);
  assert.equal(meta.name, 'TokenGuard — LLM API 429 Prevention Engine');
  assert.equal(
    meta.description,
    'Prevents LLM API 429 errors by intercepting requests before they are sent.'
  );
  assert.equal(meta.version, '1.5.0');
  assert.equal(meta.author, 'Aoineco & Co.');
  assert.equal(meta.license, 'MIT');
});

/* ---------------- frontmatter 解析 ---------------- */

test('普通标量与引号剥离', () => {
  const f = parseFrontmatter(['name: foo', 'version: "1.2.3"', "license: 'MIT'"].join('\n'));
  assert.deepEqual(f, { name: 'foo', version: '1.2.3', license: 'MIT' });
});

test('折叠块标量 > 与保留块标量变体 |- 都能解析', () => {
  const f = parseFrontmatter(['a: >', '  line one', '  line two', 'b: |-', '  kept', 'c: tail'].join('\n'));
  assert.equal(f.a, 'line one\nline two');
  assert.equal(f.b, 'kept');
  assert.equal(f.c, 'tail'); // 块结束后顶格 key 能被正确接续
});

test('忽略嵌套结构，不误吞后续顶层 key', () => {
  const f = parseFrontmatter(['name: x', 'nested:', '  - item', 'version: 9'].join('\n'));
  assert.equal(f.name, 'x');
  assert.equal(f.version, '9');
});

test('首段提取跳过前导空行', () => {
  assert.equal(firstParagraph('\n\nhello world\n\nsecond'), 'hello world');
  assert.equal(firstParagraph(''), '');
});

/* ---------------- 摘要生成 ---------------- */

test('空内容返回 null 而非空串', () => {
  assert.equal(toSummary(''), null);
  assert.equal(toSummary(undefined), null);
  assert.equal(toSummary('   \n  '), null);
});

test('超长文本截断在句读处且不超上限', () => {
  const long = '这是一段很长的描述。'.repeat(40);
  const s = toSummary(long)!;
  assert.ok(s.length <= SUMMARY_MAX + 1, `实际长度 ${s.length}`);
  assert.match(s, /。$/); // 断在句号则视为完整句，不额外加省略号
});

test('无标点长文本硬截并加省略号', () => {
  const s = toSummary('a'.repeat(400))!;
  assert.ok(s.endsWith('…'));
  assert.ok(s.length <= SUMMARY_MAX + 1);
});

test('清洗行内 markdown 与视觉分隔线', () => {
  assert.equal(stripInlineMd('**粗** `code` [链接](http://x) ![img](y)'), '粗 code 链接');
  assert.equal(stripInlineMd('前 ────────── 后'), '前 后');
  assert.equal(stripInlineMd('<!-- 注释 -->可见'), '可见');
});

/* ---------------- 正文回退的边界 ---------------- */

test('跳过表格、列表、引用块，取真正的段落', () => {
  const md = [
    '# Title',
    '',
    '> 引用不算描述',
    '',
    '| a | b |',
    '|---|---|',
    '| 1 | 2 |',
    '',
    '- 列表项',
    '',
    '这才是正文描述。',
  ].join('\n');
  assert.equal(extractBodyDescription(md), '这才是正文描述。');
});

test('不把代码块内容当描述', () => {
  const md = ['# Title', '', '```bash', 'npm install foo', '```', '', '真正的描述在这里。'].join('\n');
  assert.equal(extractBodyDescription(md), '真正的描述在这里。');
});

test('完全没有可用描述时返回 undefined', () => {
  const meta = parseSkillMd('# Only A Title\n');
  assert.equal(meta.name, 'Only A Title');
  assert.equal(meta.description, undefined);
});
