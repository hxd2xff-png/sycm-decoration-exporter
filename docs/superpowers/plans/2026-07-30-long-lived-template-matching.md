# Long-Lived Template Matching Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** Make edited Excel templates reusable across dates without allowing a changed module to shift text or metrics into later modules.

**Architecture:** Extend the very-hidden mapping sheet with stable module/position metadata while retaining the original two columns for backward compatibility. During upload, resolve exact IDs first, then recover unmatched rows only inside an anchored module; derive module boundaries from A-column merges for old templates and reject unsafe cross-module ordinal matching.

**Tech Stack:** Chrome Extension Manifest V3, browser JavaScript, JSZip, SpreadsheetML `.xlsx`, Node.js assertion tests.

## Global Constraints

- A/B/C remain user-editable text columns; D-L remain plugin-supplied metrics.
- Existing templates with only `模板行` and `数据ID` in the hidden sheet must remain importable.
- Matching fallbacks must never cross a large-module boundary.
- If a module's row count changes, do not ordinal-fill that module.
- L3 through the last exported row must retain formula `=$L$2`.
- Build version is `2.6.4`.
- Do not push GitHub until the user explicitly confirms.

---

### Task 1: Mapping Metadata Round Trip

**Files:**
- Modify: `xlsx-export.js`
- Test: `tests/run-tests.cjs`

**Interfaces:**
- Consumes: `exportXlsx({ mapping })`, where every mapping entry already has `templateRow` and `rowId`.
- Produces: mapping entries with optional `stableBlockId`, `stablePositionId`, `groupIndex`, `itemIndex`, and `groupSize`; `importTemplate()` returns those fields for new and old templates.

- [x] **Step 1: Add failing source and workbook assertions**

Add assertions that the hidden mapping sheet contains headers `稳定大模块ID`, `稳定位置ID`, `大模块序号`, `模块内序号`, and `模块行数`; assert `importTemplate` derives module metadata from `A<n>:A<m>` merge ranges when optional mapping columns are absent.

- [x] **Step 2: Run the tests to verify failure**

Run: `node tests/run-tests.cjs`

Expected: FAIL because `buildMappingSheet` only emits columns A-B or because old-template group metadata is not derived.

- [x] **Step 3: Extend mapping serialization**

Make `buildMappingSheet(mapping)` write:

```js
["模板行", "数据ID", "稳定大模块ID", "稳定位置ID", "大模块序号", "模块内序号", "模块行数"]
```

Write the corresponding mapping values to columns A-G and change the mapping sheet dimension to `A1:G${mapping.length + 1}`.

- [x] **Step 4: Add old-template metadata derivation**

Implement:

```js
const templateGroupMetadata = (mainXml, templateRows) => Map<number, {
  groupIndex: number,
  itemIndex: number,
  groupSize: number
}>;
```

Use A-column merge ranges as group tokens. Treat an unmerged row as a one-row group. When C-G are absent, return derived `groupIndex`, `itemIndex`, and `groupSize` and empty stable IDs.

- [x] **Step 5: Run syntax and unit tests**

Run:

```powershell
node --check xlsx-export.js
node tests\run-tests.cjs
```

Expected: PASS.

- [x] **Step 6: Commit**

```powershell
git add xlsx-export.js tests/run-tests.cjs
git commit -m "Add durable template mapping metadata"
```

### Task 2: Module-Scoped Compatibility Matching

**Files:**
- Modify: `preview.js`
- Create: `shared/template-matcher.js`
- Modify: `preview.html`
- Test: `tests/run-tests.cjs`

**Interfaces:**
- Consumes: rows returned by `SycmXlsxExporter.importTemplate()` and current `state.rows`.
- Produces: `{ templateRow, currentRow }` resolutions using exact ID, stable module/position, or safe module-local ordinal fallback.

- [x] **Step 1: Replace the obsolete global-fallback assertion**

Remove the test that requires:

```js
const allowOrdinalFallback = imported.length === state.rows.length
```

Add assertions for `allowGroupOrdinalFallback`, `anchorsAreConsistent`, equality of template/current module counts, equality of module row counts before item-ordinal fallback, and `stableBlockId`/`stablePositionId` matching.

- [x] **Step 2: Run the tests to verify failure**

Run: `node tests/run-tests.cjs`

Expected: FAIL until module-scoped matching contracts are present.

- [x] **Step 3: Write metadata when downloading a template**

For every selected row, write:

```js
{
  templateRow,
  rowId,
  stableBlockId,
  stablePositionId,
  groupIndex,
  itemIndex,
  groupSize
}
```

Compute indexes from the selected rows and their `groupKey` values.

- [x] **Step 4: Resolve direct matches and module anchors**

Build ordered current groups from `groups()`. Resolve every historical ID with `mappingIdsForRow`. For each template group, collect the current group indexes reached by direct matches. Permit group-order fallback only when every direct anchor keeps the same group index and the template/current group counts are equal.

- [x] **Step 5: Resolve unmatched rows inside one module**

Choose a current module in this order:

```text
direct-match anchor
stableBlockId
safe group ordinal
```

Within that module, choose a row by unique `stablePositionId`; otherwise use `itemIndex` only when template and current module row counts are equal. Exclude rows already used by another template row.

- [x] **Step 6: Add module-level mismatch reporting**

When rows remain unresolved, show the affected A-column module names and the message `已阻止跨模块错配`. Keep final export limited to successfully matched rows.

- [x] **Step 7: Run syntax and unit tests**

Run:

```powershell
node --check preview.js
node tests\run-tests.cjs
```

Expected: PASS.

- [x] **Step 8: Commit**

```powershell
git add preview.js tests/run-tests.cjs
git commit -m "Match reusable templates within module boundaries"
```

### Task 3: Version, Regression Verification, and Package

**Files:**
- Modify: `manifest.json`
- Modify: `content.js`
- Modify: `README.md`
- Modify: `使用说明.md`
- Test: `tests/run-tests.cjs`
- Create: `..\..\outputs\生意参谋装修诊断导出插件-v2.6.4.zip`

**Interfaces:**
- Consumes: completed mapping and matching behavior from Tasks 1-2.
- Produces: locally testable V2.6.4 source and installation ZIP.

- [x] **Step 1: Add V2.6.4 regression assertions**

Assert manifest version and the content-script reinjection guard are both `2.6.4`; retain tests for A/H-K merges, L-column formulas, fixed D-L headers, and two final-export authorization paths.

- [x] **Step 2: Update version and documentation**

Set `manifest.json` version and both `content.js` guard strings to `2.6.4`. Document that old templates are grouped from A-column merges and that changed module row counts are reported rather than shifted.

- [x] **Step 3: Run complete verification**

Run:

```powershell
node --check content.js
node --check preview.js
node --check xlsx-export.js
node tests\run-tests.cjs
git diff --check
```

Expected: all checks pass with no whitespace errors.

- [x] **Step 4: Build the installation ZIP**

Create `生意参谋装修诊断导出插件-v2.6.4.zip` from the tracked extension source, excluding `.git`, `docs`, `tests`, and prior output archives. Verify the ZIP contains `manifest.json`, `content.js`, `preview.js`, `xlsx-export.js`, `vendor/`, and `shared/`.

- [x] **Step 5: Commit the release candidate locally**

```powershell
git add manifest.json content.js README.md 使用说明.md tests/run-tests.cjs
git commit -m "Release v2.6.4 template compatibility fix"
```

- [x] **Step 6: Stop before GitHub push**

Report the local commit, test result, and ZIP path. Do not run `git push` or create/push tag `v2.6.4` until the user confirms.

