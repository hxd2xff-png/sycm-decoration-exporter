# Nested Carousel Level-one Touchpoints Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Export one independent level-one touchpoint row for every real `popX` in every module that contains a nested carousel.

**Architecture:** Keep `combineCarouselPositions(entries)` as the single per-module two-pass parser. Its first pass detects nested-carousel groups and indexes all `pop`, `lbtwo`, and `twopop` nodes; its second pass emits each real `popX` row immediately before that group’s nested content rows, without adding the `popX` metrics to child rows.

**Tech Stack:** Chrome Extension Manifest V3, vanilla JavaScript, Node.js assertion tests, JSZip OOXML exporter.

## Global Constraints

- Every page module executes the same two-pass parser independently.
- Never branch on module number, name, or a fixed carousel count.
- Emit a level-one touchpoint row only when the module contains a nested carousel.
- Level-one touchpoint metrics must not be duplicated into nested content rows.
- Keep template difference confirmation, A/H–K merge behavior, and L3+ formula `=$L$2`.
- Do not push GitHub until the user explicitly confirms.

---

### Task 1: Emit independent level-one touchpoint rows

**Files:**
- Modify: `content.js`
- Modify: `tests/run-tests.cjs`

**Interfaces:**
- Consumes: one module’s `entries`, including `popX`, `lbtwoXlb...`, and `twopopXpopY`.
- Produces: ordered logical rows with `一级轮播触点-X` immediately followed by its `二级轮播内容-X.Y` rows.

- [ ] **Step 1: Add a failing 1+4+1+3 test**

Build one module containing `pop0`, four nested contents under outer group 0, `pop1`, and three nested contents under outer group 1. Assert nine rows in the exact order:

```js
[
  "一级轮播触点-1",
  "二级轮播内容-1.1",
  "二级轮播内容-1.2",
  "二级轮播内容-1.3",
  "二级轮播内容-1.4",
  "一级轮播触点-2",
  "二级轮播内容-2.1",
  "二级轮播内容-2.2",
  "二级轮播内容-2.3"
]
```

- [ ] **Step 2: Add metric-isolation assertions**

Give `pop0` a unique click value. Assert the first row contains that value and each nested child contains only its `lbtwo` parts plus corresponding `twopop`, never the `pop0` value.

- [ ] **Step 3: Add multi-module and ordinary-carousel assertions**

Call the parser independently for two modules with the same nested structure and different values; assert no cross-module IDs or metrics. Also assert an ordinary `popX + lhzlbX` carousel still produces one ordinary content row rather than an extra level-one touchpoint row.

- [ ] **Step 4: Run tests and verify failure**

Run: `node tests/run-tests.cjs`

Expected: FAIL because the current nested branch ignores `group.topTouchpoint` and emits only seven child rows.

- [ ] **Step 5: Implement ordered touchpoint emission**

In the nested branch, before iterating the sorted inner groups, append a row created from `group.topTouchpoint` alone:

```js
mergeEntries(
  [group.topTouchpoint],
  group.topTouchpoint,
  `一级轮播触点-${index + 1}`,
  { level1Group: index, level1TouchpointOnly: true }
)
```

Do this only when `nestedDescendants.length > 0 && group.topTouchpoint`. Leave each nested child’s `sourceEntries` as only its contents and matching `twopop` entries.

- [ ] **Step 6: Give the touchpoint row a stable hierarchy identity**

Ensure downstream `stablePositionId` construction recognizes `level1TouchpointOnly` and generates `level1-touchpoint-${level1Group}` rather than sharing the child group identity.

- [ ] **Step 7: Run regression tests**

Run: `node tests/run-tests.cjs`

Expected: PASS for 1+4+1+3 ordering, metric isolation, multiple modules, ordinary carousels, template matching, and OOXML packaging.

- [ ] **Step 8: Commit**

```powershell
git add content.js tests/run-tests.cjs
git commit -m "feat: export nested carousel level-one touchpoints"
```

### Task 2: Release and package V2.6.7

**Files:**
- Modify: `manifest.json`
- Modify: `content.js`
- Modify: `README.md`
- Modify: `使用说明.md`
- Modify: `tests/run-tests.cjs`
- Create: `C:\Users\huangxiangdong\Documents\Codex\2026-07-29\ni\outputs\生意参谋装修诊断导出插件-v2.6.7.zip`

**Interfaces:**
- Consumes: Task 1 logical rows.
- Produces: installable V2.6.7 ZIP with manifest at archive root.

- [ ] **Step 1: Update version guards**

Set `manifest.json` version and `__SYCM_EXPORT_CONTENT_READY__` to `2.6.7`; update matching assertions.

- [ ] **Step 2: Update instructions**

Document that every module receives two-pass parsing and nested modules add one independent row per real first-level touchpoint.

- [ ] **Step 3: Run full verification**

Run:

```powershell
node tests/run-tests.cjs
node --check content.js
node --check preview.js
node --check shared/template-matcher.js
node --check xlsx-export.js
git diff --check
```

Expected: all tests pass, syntax checks emit no errors, and `git diff --check` reports no whitespace errors.

- [ ] **Step 4: Commit release metadata**

```powershell
git add manifest.json content.js README.md 使用说明.md tests/run-tests.cjs
git commit -m "release: prepare v2.6.7"
```

- [ ] **Step 5: Build the ZIP**

Run `git archive --format=zip` with the extension runtime files only: manifest, background/content/page-hook scripts, popup files, preview files, shared scripts, JSZip, and XLSX exporter.

- [ ] **Step 6: Validate the ZIP**

Open the archive read-only and assert:

- `manifest.json` is at the root.
- manifest version is `2.6.7`.
- `content.js`, `preview.html`, `shared/template-matcher.js`, and `vendor/jszip.min.js` exist.
- no `tests/` or `docs/` entries exist.

- [ ] **Step 7: Stop before GitHub push**

Report the commits, test result, and ZIP path. Wait for explicit user confirmation before pushing.

