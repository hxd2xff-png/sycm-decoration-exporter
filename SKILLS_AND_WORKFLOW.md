# 技能与工作方式

## 本项目使用过的工作方式

- `completion-quality-gate`：区分已验证事实、推断与未知项，交付前检查遗漏。
- `systematic-debugging` / Root Cause Analysis：先复现和追踪数据流，再提出修复。
- `brainstorming`：涉及功能和行为变更时先确认设计。
- `writing-plans`：复杂改动先写实施计划。
- `executing-plans`：在当前任务中分批执行、测试和提交。
- `using-git-worktrees`：历史上使用独立工作树保护主分支。
- `Frontend Responsive Design Standards`：Excel 预览窗口采用响应式、紧凑布局。
- Chrome/Browser 控制：读取用户已经登录的真实生意参谋与店铺预览页面。
- Excalidraw：确认 Excel 预览布局和轮播口径交互设计。
- Spreadsheet/XLSX 验证：检查固定 A～L 列、合并单元格、公式及 XML 包完整性。

## 重要说明

上述技能本身属于 Codex 的全局通用能力，不是该仓库独占文件，因此没有从 `C:\Users\huangxiangdong\.codex\skills` 删除或移动，避免破坏其他任务。

本文件保存了本项目应继续遵循的技能选择和工作流程。项目专属设计、实施计划和决策均位于：

- `docs/plans/`
- `docs/superpowers/plans/`
- `PROJECT_CONTEXT.md`

## 后续任务启动顺序

1. 阅读 `PROJECT_CONTEXT.md`。
2. 检查当前 Git 分支和工作树状态。
3. 运行现有自动化测试。
4. 如果是问题排查，先复现和定位根因，不直接改代码。
5. 如果是功能变更，先确认设计和影响边界。
6. 修改后同时验证页面预览、Excel 预览、模板和成品导出。
7. 未获明确授权时只本地提交，不 Push GitHub。

