# Preview State Consistency Hardening Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fix preview/export state inconsistencies without changing page parsing, module counts, carousel relationships, metrics, or A～L data semantics.

**Architecture:** Extract pure preview-state helpers into `shared/preview-state.js` so identity, authorization, selection and refresh comparisons can be tested without a browser. Keep `content.js` and all carousel/data algorithms unchanged; `preview.js` delegates only UI state decisions to the helpers.

**Tech Stack:** Chrome Extension Manifest V3, vanilla JavaScript, Node.js assertion tests, Chrome read-only page inspection.

## Global Constraints

- Do not change `combineCarouselPositions`, `diagnosticRows`, metric calculations, or A～L mappings.
- Current page preview rows remain the sole export baseline.
- Preserve both final-export authorization paths.
- Preserve template mapping and A～L data semantics; UI and workbook presentation may change when required for correctness.
- No GitHub push before explicit confirmation.

---

### Task 1: Capture the real-page and automated baselines

**Files:**
- Modify: `tests/run-tests.cjs`

**Interfaces:**
- Consumes: current V2.6.7 source and the Chrome tab titled “7.11冠美”.
- Produces: baseline evidence for module hierarchy and unchanged parser tests.

- [ ] **Step 1: Inspect the real page read-only**

Use the Chrome control skill to inspect `floorId-*`, `data-spmd`, `pop`, `lbtwo`, and `twopop` structure in the “7.11冠美” tab. Record counts only; do not click controls that mutate data.

- [ ] **Step 2: Run all existing tests 20 times**

Run: `1..20 | % { node tests/run-tests.cjs }`

Expected: zero failures.

- [ ] **Step 3: Add invariant source assertions**

Assert the hardening commit does not modify or remove the two-pass parser markers, independent touchpoint rows, fixed headers, D～L mapping, and UV formula.

### Task 2: Add pure state guards and wire the preview

**Files:**
- Create: `shared/preview-state.js`
- Modify: `preview.html`
- Modify: `preview.js`
- Modify: `manifest.json`
- Modify: `tests/run-tests.cjs`

**Interfaces:**
- Produces:
  - `groupRows(rows): rows with stable groupKey`
  - `captureSelection(rows): ordered stable identity records`
  - `compareSelection(capture, rows): { ok, added, removed, reordered, moved }`
  - `canAuthorizeTemplate({ matched, pending }): boolean`
  - `editableValue(row, key): string`

- [ ] **Step 1: Write failing tests**

Cover adjacent same-name/same-metric modules, refresh add/remove/reorder/move, zero-match authorization, selection changes, and explicitly blank A/B/C.

- [ ] **Step 2: Run tests and verify failure**

Run: `node tests/run-tests.cjs`

Expected: FAIL because `SycmPreviewState` is not defined.

- [ ] **Step 3: Implement pure helpers**

Use stable block and row IDs first, with the existing metric grouping only as fallback for old snapshots. Preserve ordered selection identity and distinguish missing custom properties from explicit empty strings.

- [ ] **Step 4: Load helper before preview.js**

Add `shared/preview-state.js` to `preview.html` and extension packaging.

- [ ] **Step 5: Wire stable grouping and blank values**

Replace preview-local metric grouping and `custom || default` reads with helper calls.

- [ ] **Step 6: Wire authorization and selection invalidation**

Store `templateMatchedCount`, require it to remain greater than zero, and invalidate authorization on select-all, group or row selection changes.

- [ ] **Step 7: Guard manual and final refresh**

Capture authorized selected identities. After refresh compare the new current rows before export. On any difference, stop, invalidate authorization and display exact changed row/module names.

- [ ] **Step 8: Run tests**

Run: `node tests/run-tests.cjs`

Expected: all previous and new tests pass.

- [ ] **Step 9: Commit**

```powershell
git add shared/preview-state.js preview.html preview.js manifest.json tests/run-tests.cjs
git commit -m "fix: harden preview and export state consistency"
```

### Task 3: Harden UI safety, errors, and release V2.6.8

**Files:**
- Modify: `preview.js`
- Modify: `README.md`
- Modify: `使用说明.md`
- Modify: `manifest.json`
- Modify: `content.js`
- Modify: `tests/run-tests.cjs`
- Create: `C:\Users\huangxiangdong\Documents\Codex\2026-07-29\ni\outputs\生意参谋装修诊断导出插件-v2.6.8.zip`

**Interfaces:**
- Consumes: Task 2 state helpers.
- Produces: safe difference rendering, recoverable errors, V2.6.8 ZIP.

- [ ] **Step 1: Add failing safety assertions**

Assert no template/module values are interpolated into `innerHTML`, removed-module jump buttons are disabled, and final export uses `try/catch/finally`.

- [ ] **Step 2: Replace unsafe difference markup**

Create nodes and assign all external text with `textContent`.

- [ ] **Step 3: Add export error recovery**

Catch refresh, validation and workbook errors; always restore button availability according to current authorization.

- [ ] **Step 4: Update version and documentation**

Set manifest/content guard to `2.6.8` and document state-consistency behavior without changing data rules.

- [ ] **Step 5: Run full verification**

Run all tests 20 times, syntax checks and `git diff --check`.

- [ ] **Step 6: Reinspect “7.11冠美”**

Repeat read-only structure counts and confirm parser-related source and audit values remain unchanged.

- [ ] **Step 7: Commit and package**

Commit locally, create a runtime-only ZIP, validate version/root manifest/required files/no docs or tests, and report without pushing.
