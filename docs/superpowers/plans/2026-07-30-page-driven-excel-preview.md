# Page-driven Excel Preview Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the current page preview the sole Excel row source, show exact template structure differences with per-module confirmation, and enlarge the Excel preview table.

**Architecture:** Fix nested-carousel parsing at the page-data registry boundary, then extend the template matcher to return a page-centric match and structured differences. The preview renders only current page rows, decorates them with template A/B/C values, displays non-exporting removed-row notices, and gates template-authorized export on confirmation of every changed module.

**Tech Stack:** Chrome Extension Manifest V3, vanilla JavaScript, HTML/CSS, JSZip-based OOXML export, Node.js assertion tests.

## Global Constraints

- Do not push to GitHub until the user explicitly confirms.
- Current page snapshot rows are the only rows eligible for Excel preview and final export.
- Uploaded templates may only supply A/B/C text.
- Keep A/H–K merge behavior and L3 through the last row formula `=$L$2`.
- Remove the redundant “LIP文案模板.xlsx” action; retain the existing document-template workflow.

---

### Task 1: Correct nested-carousel row identity

**Files:**
- Modify: `content.js`
- Modify: `tests/run-tests.cjs`

**Interfaces:**
- Consumes: diagnostic position entries whose IDs end in `lbtwo{outer}lb{suffix}` and `twopop{outer}pop{inner}`.
- Produces: `combineCarouselPositions(entries)` output with one row per actual nested carousel content and its corresponding touchpoint.

- [ ] **Step 1: Add a failing 4+3 nested-carousel fixture**

Create entries where `lbtwo0lb00/lb01` map to `twopop0pop0`, through four inner rows in outer group 0, and three inner rows in outer group 1. Assert seven combined rows and assert every pair of content parts plus its touchpoint appears in the same `combinedPositionIds`.

- [ ] **Step 2: Run the focused test and verify failure**

Run: `node tests/run-tests.cjs`

Expected: FAIL because the greedy numeric parser splits content-part suffixes into extra inner rows.

- [ ] **Step 3: Implement two-pass nested-index parsing**

In `combineCarouselPositions`, first collect known inner indices from `twopop(\d+)pop(\d+)`. For each `lbtwo(\d+)lb(.+)`, choose the longest known inner-index prefix for the same outer group and treat the remainder as a content-part suffix. Fall back conservatively only when no matching touchpoint index exists.

- [ ] **Step 4: Verify nested-carousel tests**

Run: `node tests/run-tests.cjs`

Expected: PASS with exactly seven rows for the 4+3 fixture and unchanged behavior for plain `lb` carousels.

- [ ] **Step 5: Commit**

```powershell
git add content.js tests/run-tests.cjs
git commit -m "fix: align nested carousel rows with page preview"
```

### Task 2: Return page-centric template differences

**Files:**
- Modify: `shared/template-matcher.js`
- Modify: `tests/run-tests.cjs`

**Interfaces:**
- Consumes: `{ imported, currentRows, mappingIdsForRow }`.
- Produces: `{ resolved, pageRows, differences, compatibilityCount, missingGroups }`, where `pageRows` contains every current page row once and `differences` contains module-scoped `added` and `removed` entries.

- [ ] **Step 1: Add failing matcher tests**

Add cases for a module changing from six template rows to seven page rows and from three template rows to two page rows. Assert the added/removed item name, stable group identity, page/template counts, and that later modules remain correctly matched.

- [ ] **Step 2: Run tests and verify failure**

Run: `node tests/run-tests.cjs`

Expected: FAIL because the matcher currently reports only unmatched template rows and does not return current-page additions.

- [ ] **Step 3: Implement structured difference output**

Build group comparisons after direct/stable-ID matching. Pair only within the resolved module. Return unmatched current rows as `added`, unmatched template rows as `removed`, and include `groupKey`, module names, item names, template count, and page count. Never use module-order fallback when a module’s row count differs.

- [ ] **Step 4: Run all matcher tests**

Run: `node tests/run-tests.cjs`

Expected: PASS, including the existing “one module changes without shifting later modules” regression.

- [ ] **Step 5: Commit**

```powershell
git add shared/template-matcher.js tests/run-tests.cjs
git commit -m "feat: report exact template structure differences"
```

### Task 3: Add module difference confirmation to Excel preview

**Files:**
- Modify: `preview.html`
- Modify: `preview.js`
- Modify: `tests/run-tests.cjs`

**Interfaces:**
- Consumes: `SycmTemplateMatcher.resolveTemplateRows(...).differences`.
- Produces: compact difference summary, row badges, non-exporting removed-row notices, module jump buttons, `confirmedDifferenceGroups`, and export authorization gated by all changed groups.

- [ ] **Step 1: Add failing preview source and behavior assertions**

Assert that the preview contains a difference panel, renders added and removed entries with exact names, includes `scrollIntoView` module navigation, has per-module confirmation controls, and disables template-authorized export while any changed group is unconfirmed.

- [ ] **Step 2: Run tests and verify failure**

Run: `node tests/run-tests.cjs`

Expected: FAIL because preview state has no structured differences or confirmation gate.

- [ ] **Step 3: Implement page-centric preview state**

Store template text only against matched current rows. Keep all current rows in their page order. Add `templateDifferences` and `confirmedDifferenceGroups`; reset both when a different template is uploaded or A/B/C is edited.

- [ ] **Step 4: Implement exact difference UI**

Render a compact summary with module name, template/page counts, and named added/removed items. Add green badges to current added rows and red, non-exporting notice rows for removed template entries. Add “前往模块” and “确认此模块” actions.

- [ ] **Step 5: Gate final export**

For template upload, enable `exportFinal` only when at least one row matched and every changed module is confirmed. Direct confirmation remains the other valid authorization path.

- [ ] **Step 6: Run tests**

Run: `node tests/run-tests.cjs`

Expected: PASS for both authorization paths and all difference behavior.

- [ ] **Step 7: Commit**

```powershell
git add preview.html preview.js tests/run-tests.cjs
git commit -m "feat: confirm page-template differences by module"
```

### Task 4: Compact the controls and enlarge the table

**Files:**
- Modify: `preview.css`
- Modify: `preview.html`
- Modify: `tests/run-tests.cjs`

**Interfaces:**
- Consumes: the existing workflow toolbar and new difference panel.
- Produces: a fluid preview layout whose controls occupy roughly half their former height and whose table uses the remaining viewport.

- [ ] **Step 1: Add failing layout assertions**

Assert the workflow uses a compact horizontal layout on wide screens, the difference panel is collapsible/compact, `.table-wrap` uses flex growth or a viewport calculation that leaves substantially more height, and no “LIP文案模板.xlsx” label exists.

- [ ] **Step 2: Run tests and verify failure**

Run: `node tests/run-tests.cjs`

Expected: FAIL because the existing workflow cards and margins consume excessive vertical space.

- [ ] **Step 3: Implement compact responsive layout**

Use a viewport-height body layout, compact header/workflow spacing, a single-row desktop workflow, and a growing table container. Preserve a stacked mobile layout and 44px minimum primary touch targets.

- [ ] **Step 4: Run tests**

Run: `node tests/run-tests.cjs`

Expected: PASS.

- [ ] **Step 5: Commit**

```powershell
git add preview.css preview.html tests/run-tests.cjs
git commit -m "style: enlarge excel preview workspace"
```

### Task 5: Regression verification and package V2.6.6

**Files:**
- Modify: `manifest.json`
- Modify: `README.md`
- Modify: `使用说明.md`
- Create: `C:\Users\huangxiangdong\Documents\Codex\2026-07-29\ni\outputs\生意参谋装修诊断导出插件-v2.6.6.zip`

**Interfaces:**
- Consumes: completed Tasks 1–4.
- Produces: tested unpacked extension and a V2.6.6 ZIP, without a GitHub push.

- [ ] **Step 1: Update version and instructions**

Set manifest version to `2.6.6` and document page-driven row counts, exact template differences, per-module confirmation, and the two final-export authorization paths.

- [ ] **Step 2: Run automated regression tests**

Run: `node tests/run-tests.cjs`

Expected: all assertions pass.

- [ ] **Step 3: Validate JavaScript syntax**

Run: `node --check content.js; node --check preview.js; node --check shared/template-matcher.js; node --check xlsx-export.js`

Expected: no output and exit code 0.

- [ ] **Step 4: Inspect the preview at target widths**

Load `preview.html` with representative fixture storage and verify widths 375, 768, 1024, and 1440 pixels: no overlapping controls, usable horizontal table scrolling, sticky headers, visible difference actions, and a substantially larger table area.

- [ ] **Step 5: Build the ZIP from tracked extension files**

Package the extension root while excluding `.git`, `.worktrees`, `docs`, and test-only files. Verify the archive contains `manifest.json` at its root.

- [ ] **Step 6: Commit locally**

```powershell
git add manifest.json README.md 使用说明.md
git commit -m "release: prepare v2.6.6"
```

- [ ] **Step 7: Stop before GitHub push**

Report the local commit, test result, and ZIP path. Wait for the user’s explicit confirmation before overwriting or pushing the GitHub repository.

