## 变更说明
<!-- 这个 PR 做了什么、为什么做 -->

## 关联 Issue
<!-- Closes #xx 或 Refs #xx -->

## 改动类型
- [ ] feat 新功能
- [ ] fix 缺陷修复
- [ ] docs 文档
- [ ] style 格式
- [ ] refactor 重构
- [ ] perf 性能
- [ ] test 测试
- [ ] chore 杂项

## 影响面
- [ ] server（后端 API / 扫描器 / DB）
- [ ] web（前端界面）
- [ ] shared（共享类型）
- [ ] 依赖变更（package.json / pnpm-lock.yaml）
- [ ] 数据库结构变更（需说明迁移方式）

## 测试方式
<!-- 如何验证改动有效，给出具体步骤 -->

```bash
pnpm install
pnpm --filter server dev      # 后端 http://127.0.0.1:8787
pnpm --filter web dev         # 前端 http://localhost:5173
```

## 验收清单
- [ ] `pnpm install` 无警告
- [ ] 后端 `/api/health` 正常响应
- [ ] 前端 `pnpm --filter web build` 通过
- [ ] 自测覆盖主要路径
- [ ] 提交信息符合 Conventional Commits

## 备注
<!-- 其他需要 reviewer 知道的事 -->
