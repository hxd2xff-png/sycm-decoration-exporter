# Template Upload Selection Reset Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Reset Excel preview row selection after template upload so only successfully matched current-page rows are selected.

**Architecture:** Add a focused selection helper to the existing preview-state module, test it with matched and unmatched rows, and call it immediately after template resolution. Existing template matching, page capture, workbook generation, and metric semantics remain unchanged.

**Tech Stack:** Chrome Manifest V3 extension, browser JavaScript, Node.js assertion tests.

## Global Constraints

- Do not modify the page preview window.
- Do not modify data capture, module recognition, table formatting, or metric semantics.
- Template-matched rows default to selected; current rows absent from the template default to unselected.
- Do not preserve manual row selection from before upload.

---

### Task 1: Define and test template-driven row selection

**Files:**
- Modify: `shared/preview-state.js`
- Test: `tests/run-tests.cjs`

**Interfaces:**
- Consumes: current preview rows and the resolved template matches returned by `SycmTemplateMatcher.resolveTemplateRows`.
- Produces: `applyTemplateSelection(rows, resolved)` mutating only each row's `selected` boolean and returning the selected rows.

- [ ] **Step 1: Write the failing test**

Add assertions showing that a previously selected unmatched row becomes unselected, a previously unselected matched row becomes selected, and only matched current rows are returned.

- [ ] **Step 2: Run the test to verify it fails**

Run: `node tests/run-tests.cjs`

Expected: failure because `applyTemplateSelection` does not exist.

- [ ] **Step 3: Write the minimal helper**

Build a `Set` from `resolved.map(entry => entry.currentRow).filter(Boolean)`, set `row.selected = matchedRows.has(row)` for every current row, and return `rows.filter(row => row.selected)`.

- [ ] **Step 4: Run the test to verify it passes**

Run: `node tests/run-tests.cjs`

Expected: all tests pass.

### Task 2: Apply reset after template matching

**Files:**
- Modify: `preview.js`
- Test: `tests/run-tests.cjs`

**Interfaces:**
- Consumes: `SycmPreviewState.applyTemplateSelection(state.rows, resolved)`.
- Produces: template order, checkbox UI, and authorization capture based on the reset selection.

- [ ] **Step 1: Add a source-level regression assertion**

Assert that template upload calls `applyTemplateSelection` before computing `state.templateOrder` and `state.authorizedCapture`.

- [ ] **Step 2: Run the test to verify it fails**

Run: `node tests/run-tests.cjs`

Expected: failure because template upload does not call the helper.

- [ ] **Step 3: Integrate the helper**

Call the helper immediately after resolved template text mappings are established and before deriving `templateOrder`, matched counts, or authorization capture. Do not change matcher inputs, template format, workbook rows, or data fields.

- [ ] **Step 4: Run complete verification**

Run: `node --check preview.js; node --check shared/preview-state.js; node tests/run-tests.cjs; git diff --check`

Expected: syntax checks, all tests, and whitespace validation pass.
