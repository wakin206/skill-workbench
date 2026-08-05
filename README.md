# Skill 管理工作台 (skill-workbench)

本地优先的 skill 更新与管理工作台：定期收集获取 skill、查看详情、添加分类/备注/标签、点击安装到本地。

仓库：<https://github.com/wakin206/skill-workbench>

## 技术栈

- 前端：Vite + React + TypeScript
- 后端：Fastify + TypeScript，**由 Node 原生 strip-types 直接运行 `.ts`，不使用 tsx**
- 存储：node:sqlite（Node 内置，免原生编译）
- 包管理：pnpm workspace (pnpm 11)

### 环境要求

| 依赖 | 版本 | 说明 |
| --- | --- | --- |
| Node | ≥ 22（推荐 24） | Node 23.6+ 默认支持类型擦除；22 需显式加 `--experimental-strip-types` |
| pnpm | 11.x | 构建脚本放行走 `pnpm-workspace.yaml` 的 `allowBuilds` 字段 |

## 架构

```
浏览器(localhost) → 前端 SPA(web) → 后端 API(server, Fastify) → SQLite
                                            ├─ 调度器 node-cron（Phase B）
                                            └─ 数据源适配器（本地扫描 / 远端，Phase B）
                                  后端读取/写入 ~/.workbuddy/skills/<id>/
```

## 当前进度

- [x] Phase 0 仓库骨架（本文件）
- [ ] Phase A 后端 + 本地扫描 + API + 前端列表
- [ ] Phase B 排行榜 + 定时抓取 + 远端安装
- [ ] Phase C skill 创建 + 对外开放

## 本地运行

```bash
pnpm install
pnpm --filter server dev      # 后端 http://127.0.0.1:8787
pnpm --filter web dev         # 前端 http://localhost:5173
```

验证后端：

```bash
curl http://127.0.0.1:8787/api/health    # {"ok":true,"ts":...}
curl http://127.0.0.1:8787/api/skills    # 本地已装 skill 列表
```

> 后端使用 node:sqlite 与类型擦除，相关 flag 已写进 server 的 dev/start script，无需手动加。
> 数据库文件落在 `server/data/skill-workbench.db`，已被 gitignore。

## 协作约定

- **分支**：`main` 受保护，不直接推。改动一律开分支 → PR → 合并。
  - 命名：`feat/xxx`、`fix/xxx`、`chore/xxx`、`docs/xxx`
- **提交信息**：Conventional Commits，模板见 `.gitmessage.txt`
  ```bash
  git config commit.template .gitmessage.txt   # 仓库内启用
  ```
- **PR / Issue**：使用 `.github/` 下的模板，勾选影响面与验收清单
