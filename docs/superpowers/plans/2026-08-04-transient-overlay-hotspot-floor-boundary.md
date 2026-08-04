# Transient Overlay, Hotspot Ownership, and Floor Boundary Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ensure transient overlay content, visual-content hotspot metrics, and top-level page modules produce one stable page-driven dataset for preview and Excel export.

**Architecture:** Add small pure helpers to `content.js` for top-level floor filtering, position-to-block resolution, overlay accumulation, and media/hotspot association. Expose them only in test mode, then keep the existing `diagnosticRows` and carousel policy pipeline as the sole ViewModel producer.

**Tech Stack:** Chrome Extension Manifest V3, vanilla JavaScript, Node `vm`, `node:assert`, JSZip.

## Global Constraints

- Never hard-code a page, module ordinal, module count, metric value, or one shop's exact layout.
- Page preview, Excel preview, template, and final workbook must consume the same logical rows.
- Existing carousel ordering and touchpoint policy must remain unchanged.
- Metrics must come from the current diagnostic API response; DOM is used only for structure, mapping, and naming.

---

### Task 1: Top-level floor boundary

**Files:**
- Modify: `content.js`
- Test: `tests/run-tests.cjs`

**Interfaces:**
- Consumes: `collectEligibleDomFloors(root)`
- Produces: top-level `floors` plus excluded entries with reason `nested-floor`

- [ ] Add a fixture where one eligible `floorId-*` is nested inside another eligible floor.
- [ ] Run `node tests/run-tests.cjs` and verify the nested-floor assertion fails.
- [ ] Update floor filtering to reject a candidate whose nearest candidate floor ancestor is also inside the authoritative content flow.
- [ ] Run the complete test suite and verify existing zero-height lazy modules remain included.

### Task 2: Visual media and hotspot ownership

**Files:**
- Modify: `content.js`
- Test: `tests/run-tests.cjs`

**Interfaces:**
- Produces: `associateMediaHotspots(entries)` returning entries with hotspot metrics and IDs assigned to one media-content entry.
- Media detection uses stable suffix semantics and DOM media evidence; association also requires the same block and significant rectangle overlap.

- [ ] Add fixtures for an overlapping `tcdiy0video`/hotspot pair, a non-overlapping pair, and a cross-block pair.
- [ ] Verify tests fail because no association helper exists.
- [ ] Implement overlap scoring, media semantic naming, and metric-preserving merge without mutating input records.
- [ ] Insert association before carousel grouping and row generation.
- [ ] Verify one logical row is produced for the overlapping pair and unrelated pairs remain separate.

### Task 3: Transient overlay accumulation and portal mapping

**Files:**
- Modify: `content.js`
- Test: `tests/run-tests.cjs`

**Interfaces:**
- Produces: `createTransientPositionRegistry()` with `capture(entries)` and `reconcile(currentEntries)`.
- Produces: position resolution that can infer `floorId` from a position's API block prefix when `closest(floorId)` is absent.

- [ ] Add a test where a valid mapped overlay exists in scan 1 and disappears in scan 2.
- [ ] Verify the test fails because the second scan drops the entry.
- [ ] Implement a bounded registry keyed by position ID; retain only entries mapped to real page blocks.
- [ ] Refresh retained entries with the newest API record by ID so metrics never remain from an older response.
- [ ] Update stabilization to capture the union but keep forced page traversal limited to the initial open.
- [ ] Verify transient entries persist, unmapped overlays are excluded, and current API values win.

### Task 4: Full regression and package

**Files:**
- Modify: `manifest.json` only if the patch version is incremented
- Replace: `outputs/*.zip` with exactly one current package

- [ ] Run `node tests/run-tests.cjs`.
- [ ] Run syntax checks for `content.js`, `background.js`, `preview.js`, and `xlsx-export.js`.
- [ ] Inspect `git diff --check` and `git status --short`.
- [ ] Build a ZIP containing extension runtime files while excluding `.git`, tests, docs, and `outputs`.
- [ ] Verify the ZIP contains `manifest.json`, `content.js`, `preview.html`, and all referenced shared scripts.
