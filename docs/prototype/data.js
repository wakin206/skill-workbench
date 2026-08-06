// 原型数据：来自本机 ~/.workbuddy/skills 的真实扫描结果（2026-08-05）
// 分类 / 别名 / 备注 / 标签为设计示意，用于验证布局承载能力

window.CATEGORIES = [
  { id: 'doc', name: '文档写作', color: '#378ADD' },
  { id: 'ctx', name: '上下文与成本', color: '#1D9E75' },
  { id: 'data', name: '数据查询', color: '#BA7517' },
  { id: 'mem', name: '记忆与存储', color: '#7F77DD' },
];

window.SKILLS = [
  {
    id: 'skill_2059464154913587200',
    name: 'a-stock-data',
    alias: 'A股全栈数据工具包',
    desc: 'A股全栈数据工具包 — 覆盖行情(mootdx+腾讯+百度K线)、研报(东财+同花顺+iwencai)、信号(同花顺热点+北向+龙虎榜+解禁+行业)、资金面(融资融券+大宗交易+股东户数+分红)。',
    version: '3.2.2', bytes: 63400, lines: 2096, category: 'data',
    tags: ['投资', '高频使用'], note: '选股前先跑这个，比手动查快很多。注意接口限流。',
    lastUsed: '2 天前', conflict: false,
  },
  {
    id: 'skill_2053082968316399616',
    name: 'lexiang-knowledge-base',
    alias: '乐享知识库',
    desc: '乐享知识库 MCP 全功能 Skill。当用户提到「乐享」「知识库」「个人知识库」，或提供 lexiangla.com 链接，或涉及知识库的搜索/写入/编辑/文件/配置等操作时使用。',
    version: '2.1.1', bytes: 4953, lines: 139, category: 'data',
    tags: ['知识库'], note: '',
    lastUsed: '未记录', conflict: false,
  },
  {
    id: 'agentmemory-mcp',
    name: 'agentmemory',
    alias: '',
    desc: 'Persistent cross-session memory for OpenClaw via agentmemory.',
    version: null, bytes: 15835, lines: 641, category: 'mem',
    tags: ['核心'], note: '跨会话记忆，四件套之一，别卸。',
    lastUsed: '今天', conflict: false,
  },
  {
    id: 'token-guard',
    name: 'token-guard',
    alias: '',
    desc: 'Prevents LLM API 429 (Rate Limit / Resource Exhausted) errors by intercepting requests before they are sent. Designed for users on free or low-cost API plans.',
    version: '1.5.0', bytes: 3559, lines: 125, category: 'ctx',
    tags: ['核心'], note: '',
    lastUsed: '今天', conflict: false,
  },
  {
    id: 'context-optimizer',
    name: 'context-optimizer',
    alias: '',
    desc: 'Advanced context management with auto-compaction and dynamic context optimization for DeepSeek and other long-context models.',
    version: null, bytes: 6365, lines: 176, category: 'ctx',
    tags: [], note: '',
    lastUsed: '未记录', conflict: true, conflictWith: 'context-optimizer-by-waleychenyue',
  },
  {
    id: 'context-optimizer-by-waleychenyue',
    name: 'context-optimizer',
    alias: '',
    desc: '智能上下文优化器。自动分析、精简和优化 OpenClaw 工作空间上下文文件，提取可复用组件为独立技能，大幅减少 token 消耗。',
    version: null, bytes: 3977, lines: 238, category: 'ctx',
    tags: [], note: '',
    lastUsed: '未记录', conflict: true, conflictWith: 'context-optimizer',
  },
  {
    id: 'openviking-korean',
    name: 'openviking-korean',
    alias: 'TokenSaver（韩英双语）',
    desc: 'TokenSaver v3.1 - 한영겸용 AI 토큰 절약. 한국어 95-96%, 영어 85-90% 비용 절감. Async + orjson + LRU 캐싱. JVM-free.',
    version: null, bytes: 2821, lines: 169, category: 'ctx',
    tags: [], note: '描述是韩语，实际是 token 节约工具。',
    lastUsed: '未记录', conflict: false,
  },
  {
    id: 'aihot',
    name: 'aihot',
    alias: '',
    desc: 'AI HOT 中文 AI 资讯查询 Skill。当用户想知道「今天 AI 圈有什么」「AI 日报」「AI 热点」「最近 AI」时触发。',
    version: null, bytes: 4666, lines: 127, category: 'data',
    tags: ['资讯'], note: '',
    lastUsed: '5 天前', conflict: false,
  },
  {
    id: 'pm-draft-doc',
    name: 'pm-draft-doc',
    alias: '',
    desc: '帮助产品经理快速起草结构严谨的产品文档，包括 PRD、需求说明书、设计方案、功能说明等。',
    version: '1.0.0', bytes: 1512, lines: 123, category: 'doc',
    tags: ['本职工作'], note: '',
    lastUsed: '3 天前', conflict: false,
  },
  {
    id: 'pm-competitive-analysis',
    name: 'pm-competitive-analysis',
    alias: '',
    desc: '帮助产品经理进行竞品调研、功能对比、产品选型推荐，输出结构化的分析报告。',
    version: '1.0.0', bytes: 1561, lines: 107, category: 'doc',
    tags: ['本职工作'], note: '',
    lastUsed: '未记录', conflict: false,
  },
  {
    id: 'pm-meeting-notes',
    name: 'pm-meeting-notes',
    alias: '',
    desc: '帮助产品经理将会议录音、草稿或口述内容整理为结构清晰、决策明确的正式会议纪要。',
    version: '1.0.0', bytes: 1663, lines: 114, category: 'doc',
    tags: ['本职工作'], note: '',
    lastUsed: '未记录', conflict: false,
  },
  {
    id: 'pm-project-plan',
    name: 'pm-project-plan',
    alias: '',
    desc: '帮助产品经理将项目目标拆解为里程碑、任务列表和排期计划，输出结构清晰的项目计划文档。',
    version: '1.0.0', bytes: 2045, lines: 131, category: 'doc',
    tags: ['本职工作'], note: '',
    lastUsed: '未记录', conflict: false,
  },
];

window.SKILL_MD_SAMPLE = `---
name: token-guard
description: Prevents LLM API 429 errors by intercepting requests before they are sent.
version: 1.5.0
license: MIT
---

# Token Guard

在请求发出前拦截，避免触发 429 限流。为使用免费或低价 API 套餐的用户设计，
目标是在有限配额下榨出最多的有效输出。

## 何时触发

- 任何 LLM API 调用之前
- 检测到上一次请求返回 429
- 单位时间内请求数接近配额上限

## 工作方式

1. 读取本地配额记录
2. 估算本次请求的 token 消耗
3. 超限时排队等待，而不是直接失败
`;
