# V2.6.13 Full Bugfix Hardening Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 修复已确认的八类稳定性问题，同时保持现有动态模块取数、Excel A～L 列、默认轮播口径和普通模块顺序不变。

**Architecture:** 保留当前 `content.js → sycmExportSnapshot → preview.js → xlsx-export.js` 数据流。只在根因所在边界修复状态、身份、解析和排序，并用 `tests/run-tests.cjs` 锁定统一快照及 Excel 不变量。

**Tech Stack:** Chrome Extension Manifest V3、原生 JavaScript、Node.js `assert`/`vm` 测试、JSZip、OOXML。

## Global Constraints

- 不硬编码模块名称、模块编号、数量、轮播所在模块或二级轮播数量；每次取数都从当次页面和接口建立全新注册表。
- 页面预览、Excel 预览、文案模板和最终成品使用同一行 ID 和顺序。
- A～L 列含义及 A/H/I/J/K 合并规则不变；L3 起继续为 `=$L$2`。
- 默认轮播策略不变：触点数据合并到对应轮播内容。
- 普通非轮播模块不得因轮播排序修复增行、减行或移动。
- 未经用户明确确认不得推送 GitHub。

---

### Task 1: 固化现有数据和 Excel 回归基线

**Files:**
- Modify: `tests/run-tests.cjs`

**Interfaces:**
- Consumes: `SycmDataModel.normalizeRow`、`SycmXlsxExporter.buildSheet`、`exportableCarouselPositions`
- Produces: 普通模块、列映射、合并单元格和 L 列公式的不可变回归断言

- [ ] **Step 1: 增加基线测试**

加入多组参数化页面快照（1、3、27 个大模块，以及每个模块 0、1、多个子模块），断言输出行数始终等于当次动态逻辑行数。断言 D～L 的键顺序为 `itemClickUsers`、`itemPayUsers`、`itemClickRate`、`itemPayConversionRate`、`moduleClickUsers`、`modulePayUsers`、`moduleClickRate`、`moduleConversionRate`、`uv`；断言生成 XML 仍含 A/H/I/J/K 合并区域和 L3 的公式 `<f>$L$2</f>`。

- [ ] **Step 2: 运行测试确认当前基线通过**

Run: `node tests/run-tests.cjs`

Expected: PASS，证明后续失败来自新增缺陷用例而非既有基线。

- [ ] **Step 3: 提交基线**

```powershell
git add tests/run-tests.cjs
git commit -m "test: lock data and excel regression baseline"
```

### Task 2: 保留零值并恢复用户选择状态

**Files:**
- Modify: `shared/data-model.js:72-78`
- Modify: `shared/preview-state.js`
- Modify: `preview.js:329-374`
- Modify: `tests/run-tests.cjs`

**Interfaces:**
- Produces: `SycmPreviewState.captureSelection(rows)` 返回 `Map<rowIdentity, boolean>`
- Produces: `SycmPreviewState.restoreSelection(rows, previous)`，旧行恢复布尔值，新行默认 `true`

- [ ] **Step 1: 写零值和选择恢复失败测试**

测试接口显式传入四个比例 `0` 时 `normalizeRow` 保持 `0`；测试三行中取消一行，刷新后同 ID 行仍取消，新 ID 行默认选中。

- [ ] **Step 2: 运行测试确认失败**

Run: `node tests/run-tests.cjs`

Expected: FAIL，分别显示零值被回算或选择辅助函数不存在。

- [ ] **Step 3: 实施最小修复**

把四个比例回算条件从假值判断改为 `row.<rate> == null`。在 `refreshForPolicy()` 调用 `load()` 前保存选择映射，并让 `load()` 接受可选映射后调用 `restoreSelection`。

- [ ] **Step 4: 运行完整测试**

Run: `node tests/run-tests.cjs`

Expected: PASS。

- [ ] **Step 5: 提交**

```powershell
git add shared/data-model.js shared/preview-state.js preview.js tests/run-tests.cjs
git commit -m "fix: preserve zero metrics and row selections"
```

### Task 3: 修复轮播稳定 ID 与多位编号

**Files:**
- Modify: `content.js:248-590`
- Modify: `tests/run-tests.cjs`

**Interfaces:**
- Produces: 角色化 `stablePositionId`
- Produces: `parseLegacyCarouselIdentity(suffix, knownLevel1, knownLevel2)` 的确定性解析结果
- 保留: `mappingAliases` 对旧模板 ID 的兼容

- [ ] **Step 1: 写稳定 ID 冲突测试**

构造关闭合并且触点单独成行的普通轮播和二级轮播，断言内容行、普通触点行、二级触点行的 ID 全部唯一，并且别名中包含旧稳定 ID。

- [ ] **Step 2: 写多位编号测试**

构造一级编号 `10`、二级编号 `12` 且同时存在 `pop10`、`twopop10pop12`、对应内容，断言归组为一级 10、二级 12；构造无触点证据的连续数字，断言不错误并入其他组。

- [ ] **Step 3: 运行测试确认失败**

Run: `node tests/run-tests.cjs`

Expected: FAIL，显示重复 ID 或多位编号归组错误。

- [ ] **Step 4: 实施角色化 ID 和最长前缀解析**

稳定 ID 使用 `carousel:<level1>:content:<level2|single>`、`carousel:<level1>:ordinary-touchpoint`、`carousel:<level1>:level2-touchpoint:<level2>`。解析时从已知编号集合按长度降序匹配；无证据的旧式格式沿用可证明的单数字兼容规则，否则作为独立候选。

- [ ] **Step 5: 运行完整测试并提交**

Run: `node tests/run-tests.cjs`

Expected: PASS。

```powershell
git add content.js tests/run-tests.cjs
git commit -m "fix: stabilize carousel identities and multi-digit parsing"
```

### Task 4: 保持混合模块的页面逻辑顺序

**Files:**
- Modify: `content.js:248-490`
- Modify: `tests/run-tests.cjs`

**Interfaces:**
- Produces: 每个轮播一级组的 `anchorIndex`
- 保留: 非轮播条目的原始 `index`

- [ ] **Step 1: 写混合排序失败测试**

构造“普通内容 A、轮播组 2、普通内容 B、轮播组 0、普通内容 C”，断言输出为“普通内容 A、轮播组 0、普通内容 B、轮播组 2、普通内容 C”；再参数化构造轮播位于第 1、任意中间和最后一个模块，以及同页 0、1、多个二级轮播，断言每个一级组内按一级触点、二级触点/内容策略和二级编号排列。

- [ ] **Step 2: 运行测试确认失败**

Run: `node tests/run-tests.cjs`

Expected: FAIL，当前全局轮播锚点会把普通内容 B/C 的相对区域破坏。

- [ ] **Step 3: 实施锚点槽位排序**

收集各组最小原始索引作为槽位并升序排列；轮播组按逻辑编号排序后依次分配槽位；组内以小数偏移保持角色和二级编号顺序。最终仍按 `sortIndex ?? index` 排序。

- [ ] **Step 4: 验证既有和新增轮播测试**

Run: `node tests/run-tests.cjs`

Expected: PASS，包括已有乱序普通轮播、二级轮播及新增混合内容测试。

- [ ] **Step 5: 提交**

```powershell
git add content.js tests/run-tests.cjs
git commit -m "fix: preserve mixed module ordering"
```

### Task 5: 动态指标重绘和扩展更新重连

**Files:**
- Modify: `content.js:1-10`
- Modify: `content.js:731-978`
- Modify: `tests/run-tests.cjs`

**Interfaces:**
- Produces: `activeMetricKey`，默认 `"clickCnt"`
- Produces: `renderActiveDiagnosticMetric(response)`
- Produces: `__SYCM_EXPORT_CONTENT_READY__ = { version, alive, port }`

- [ ] **Step 1: 写状态流和重连失败测试**

静态/VM 测试断言稳定化刷新、按钮切换、下拉切换均通过 `activeMetricKey` 走统一渲染；模拟旧初始化标记 `alive:false` 时脚本允许重建，`alive:true` 且版本一致时才跳过。

- [ ] **Step 2: 运行测试确认失败**

Run: `node tests/run-tests.cjs`

Expected: FAIL，当前稳定化刷新不重绘且字符串版本守卫无存活状态。

- [ ] **Step 3: 实施当前指标状态**

按钮和下拉只更新 `activeMetricKey`；首次渲染、接口刷新及稳定化刷新结束后统一调用 `renderActiveDiagnosticMetric(response)`。

- [ ] **Step 4: 实施连接存活守卫**

初始化时建立 `chrome.runtime.connect({ name: "sycm-content-lifecycle" })`；`onDisconnect` 把标记的 `alive` 设为 `false`。只有版本相同且 `alive === true` 才提前返回。

- [ ] **Step 5: 运行完整测试并提交**

Run: `node tests/run-tests.cjs`

Expected: PASS。

```powershell
git add content.js tests/run-tests.cjs
git commit -m "fix: redraw active metrics and recover extension context"
```

### Task 6: 明确标记接口无数据模块

**Files:**
- Modify: `content.js`
- Modify: `preview.js`
- Modify: `preview.css`
- Modify: `tests/run-tests.cjs`

**Interfaces:**
- Produces: 无接口数据结构行 `warningCode: "missing-api-data"`
- 保留: D～K 为 `null`

- [ ] **Step 1: 写无数据模块失败测试**

构造页面可见但没有接口指标的模块，断言保留一条结构行、D～K 全为空、带 `missing-api-data`，且不会复制相邻模块指标。

- [ ] **Step 2: 运行测试确认失败**

Run: `node tests/run-tests.cjs`

Expected: FAIL，当前没有明确警告码。

- [ ] **Step 3: 添加警告数据和紧凑提示**

在快照行上记录警告码和“页面存在，当前统计日期接口无数据”；Excel 预览对应行用提示色显示，但导出指标单元格仍为空。

- [ ] **Step 4: 运行测试并提交**

Run: `node tests/run-tests.cjs`

Expected: PASS。

```powershell
git add content.js preview.js preview.css tests/run-tests.cjs
git commit -m "fix: identify modules without api metrics"
```

### Task 7: 版本、安装包和全量验收

**Files:**
- Modify: `manifest.json`
- Modify: `README.md`
- Modify: `使用说明.md`
- Modify: `PROJECT_CONTEXT.md`
- Create: `outputs/sycm-decoration-exporter-v2.6.13.zip`

**Interfaces:**
- Produces: V2.6.13 可解压安装包

- [ ] **Step 1: 更新版本和说明**

把 manifest 和文档版本更新为 `2.6.13`，记录八项修复、解压后加载方法及插件更新后页面自动重连行为。

- [ ] **Step 2: 执行语法和完整测试**

```powershell
node --check background.js
node --check content.js
node --check preview.js
node --check xlsx-export.js
node tests/run-tests.cjs
git diff --check
```

Expected: 全部退出码为 0。

- [ ] **Step 3: 构建 ZIP 并校验结构**

打包项目运行文件，确保 ZIP 根目录直接包含 `manifest.json`，排除 `.git`、`node_modules`、`docs`、历史 `outputs` 和 `_project_archive`。计算 SHA-256。

- [ ] **Step 4: 在“7.11冠美”人工验收**

重新加载解压扩展，在“7.11冠美”上核对当次动态大模块数、子模块数、Excel 行数；切换点击量/点击人数/点击率后等待动态模块稳定，确认新增模块显示当前指标；核对普通轮播、二级轮播和 Excel 顺序一致；确认无数据模块提示不填充 D～K。“7.11冠美”只用于旧功能回归，不把其数量或版式设为其他页面的预期值。

- [ ] **Step 5: 提交发布文件**

```powershell
git add manifest.json README.md 使用说明.md PROJECT_CONTEXT.md outputs/sycm-decoration-exporter-v2.6.13.zip
git commit -m "chore: release v2.6.13"
```

- [ ] **Step 6: 停止在本地**

报告版本号、测试结果、ZIP 路径、Git 提交和 SHA-256；等待用户明确确认后才允许 push。
