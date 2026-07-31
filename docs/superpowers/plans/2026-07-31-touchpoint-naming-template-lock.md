# Touchpoint Naming and Template Policy Lock Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 统一触点行默认名称，并在模板上传后锁定模板轮播口径，同时保留所有结构差异提醒。

**Architecture:** 在 `content.js` 的统一轮播行生成层设置默认 B 列名称；在 `preview.js` 状态层维护模板口径锁定，继续复用现有稳定 ID 差异比较。

**Tech Stack:** Chrome Extension MV3、原生 JavaScript、Node.js assert、OOXML。

## Global Constraints

- 不依赖固定模块名称、数量或序号。
- 没有真实触点不得生成触点行。
- 预览、模板和成品使用相同快照。
- 结构差异提醒不得被模板锁定绕过。
- 未经确认不得推送 GitHub。

### Task 1: 触点行命名

**Files:** `content.js`, `tests/run-tests.cjs`

- [ ] 增加普通触点、一级触点、二级触点及无触点轮播测试。
- [ ] 运行测试确认当前名称不符合规则。
- [ ] 修改统一行生成名称，保持内容行和稳定 ID 不变。
- [ ] 运行完整测试。

### Task 2: 模板口径锁定

**Files:** `preview.js`, `preview.html`, `preview.css`, `shared/preview-state.js`, `tests/run-tests.cjs`

- [ ] 增加模板锁定状态与授权门禁测试。
- [ ] 上传模板读取口径后刷新快照，再锁定开关并继续差异匹配。
- [ ] 增加解除锁定操作，解除时清空模板授权。
- [ ] 确认模板锁定不跳过新增、减少、移动和换序比较。
- [ ] 运行完整测试。

### Task 3: 发布验证

**Files:** `manifest.json`, `README.md`, `使用说明.md`, `PROJECT_CONTEXT.md`, `outputs/`

- [ ] 更新版本和说明。
- [ ] 执行语法、数据、模板和 XLSX 全套测试。
- [ ] 构建根目录包含 `manifest.json` 的 ZIP 并计算 SHA-256。
- [ ] 本地提交，等待用户确认后再 push。
