# tools 1:1 Preview and Cookie Migration Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Migrate the tools.zip page-template reader, preview-window behavior, Excel synchronization, and cookie access into the current extension while preserving the original observable behavior.

**Architecture:** Keep the original page-context injection and cookie acquisition paths as compatibility adapters. Normalize their result into one immutable page snapshot consumed by both the existing preview window and XLSX exporter; do not replace the current carousel/metric policy layer or create a second data source.

**Tech Stack:** Chrome MV3 JavaScript, extension content scripts/service worker, existing Node assertion test runner, JSZip.

## Global Constraints

- Preserve the original tools.zip behavior for page template extraction, preview opening, cookie access, import/export messaging, and page-context data capture.
- Preview and Excel must consume the same normalized snapshot object.
- Preserve current A-M mapping, carousel policy, official metric alignment, product-detail exclusion, zero-value, and missing-value behavior unless a 1:1 compatibility test proves the original behavior requires otherwise.
- Keep all changes local; do not push or upload data.
- Do not copy unrelated JD/Douyin material upload/delete or remote module-update behavior unless a test proves it is required by the requested preview/data flow.

### Task 1: Capture the original tools data contracts

**Files:**
- Create: `shared/tools-compat.js`
- Test: `tests/run-tests.cjs`

**Interfaces:**
- `readToolsPageGlobals(documentLike)` returns `{ pageinfo, globalData, globalInfo, tokenValue, cookie }`.
- `createPageSnapshot(rawToolsData, existingPageData)` returns the single snapshot consumed by preview and export.

- [ ] Add fixtures for `gmpageinfo`, `#crx`, `#detoken`, and `document.cookie` matching the original injected nodes.
- [ ] Add assertions that missing nodes remain `null`/empty and are not fabricated.
- [ ] Implement the adapter with the original field names and JSON parsing behavior.
- [ ] Run `node tests/run-tests.cjs` and verify the new contract tests pass.

### Task 2: Migrate page-context injection and cookie access

**Files:**
- Modify: `manifest.json`
- Modify: `content.js`
- Modify: `page-hook.js`
- Modify: `background.js`
- Create: `shared/tools-page-bridge.js`
- Test: `tests/run-tests.cjs`

**Interfaces:**
- `requestToolsPageSnapshot()` returns a Promise resolving to the normalized tools-compatible snapshot.
- `getToolsCookies(url)` returns the original cookie string plus explicit cookie metadata needed by the page request path.

- [ ] Add failing tests for page-context messages, cookie fallback, and timeout behavior.
- [ ] Add the original injection nodes/events without replacing current page hooks.
- [ ] Add `chrome.cookies` access and current-page cookie fallback using the exact tools message flow.
- [ ] Ensure malformed page globals or unavailable cookie APIs resolve to a diagnosable missing state rather than blocking preview/export.
- [ ] Run syntax checks and the full test suite.

### Task 3: Replace preview input with the shared snapshot

**Files:**
- Modify: `preview.js`
- Modify: `preview.html`
- Modify: `preview.css`
- Modify: `popup.js`
- Test: `tests/run-tests.cjs`

**Interfaces:**
- Preview receives `pageSnapshot` through the existing runtime message path.
- Preview refreshes from the same snapshot ID/version used by export.

- [ ] Add a fixture asserting preview rows, template metadata, and cookie-dependent fields are derived from one snapshot.
- [ ] Port the original preview-window open/refresh/close messaging and interaction behavior.
- [ ] Keep the current preview layout shell where it does not affect original behavior.
- [ ] Verify preview refreshes after a new page capture and does not use stale global state.

### Task 4: Synchronize Excel export with preview data

**Files:**
- Modify: `xlsx-export.js`
- Modify: `content.js`
- Modify: `shared/data-model.js`
- Test: `tests/run-tests.cjs`

**Interfaces:**
- `buildExportRows(pageSnapshot)` consumes the exact snapshot rendered in preview.
- Export metadata includes `snapshotId` and source capture timestamp for consistency checks.

- [ ] Add a failing assertion that preview row payload and exported A-M rows are generated from the same snapshot ID.
- [ ] Route export through the normalized snapshot while retaining current metric alignment and exclusion policies.
- [ ] Add a consistency assertion for row count, source IDs, and key metric values between preview and XLSX input.
- [ ] Run the data-model, A-M mapping, and XLSX package tests.

### Task 5: Compatibility verification and handoff

**Files:**
- Verify: `manifest.json`, `content.js`, `background.js`, `page-hook.js`, `preview.js`, `xlsx-export.js`, `shared/data-model.js`, `shared/tools-compat.js`, `shared/tools-page-bridge.js`
- Modify: `README.md`

- [ ] Run `node --check` on all modified JavaScript files.
- [ ] Run `node tests/run-tests.cjs`.
- [ ] Run `git diff --check`.
- [ ] Verify the preview and Excel snapshot IDs match in an integration fixture.
- [ ] Document the migrated tools-compatible behavior and the exact cookie scope.
- [ ] Leave the ZIP package unchanged until the final local verification passes.
