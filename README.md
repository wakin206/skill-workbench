# Skill 管理工作台 (skill-workbench)

本地优先的 skill 更新与管理工作台：定期收集获取 skill、查看详情、添加分类/备注/标签、点击安装到本地。

## 技术栈

- 前端：Vite + React + TypeScript
- 后端：Fastify + TypeScript (Node 22)
- 存储：node:sqlite（Node 22 内置，免原生编译）
- 包管理：pnpm workspace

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

> 后端使用 node:sqlite，需 Node 22 的 --experimental-sqlite（已写进 server 的 dev/start script）。
