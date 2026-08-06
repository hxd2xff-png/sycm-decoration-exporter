# General Official Metric Alignment Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Align page-defined logical rows with one-to-one official metrics across all modules, exclude product-ID-detail modules from Excel entirely, and enrich the downloadable diagnostic audit.

**Architecture:** Keep the page registry as the sole source of module and row structure. Apply a pure, block-local semantic resolver after carousel normalization; exclude a block only when its page positions are product-rank item-ID detail positions, and record both alignment and exclusion decisions in the audit without allowing API-only positions to create rows.

**Tech Stack:** Chrome MV3 JavaScript, Node.js assertion test runner.

## Global Constraints

- Preserve fixed Excel columns A-M and all existing carousel, popup, missing-value, and zero-value behavior.
- Do not match by page index, module index, page ID, or a fixed widget ID.
- Product-ID-detail modules, including H-L metrics, do not enter Excel.
- Do not push GitHub without explicit user confirmation.
- Do not delete or overwrite old output packages.

---

### Task 1: General semantic alignment

**Files:**
- Modify: `content.js`
- Test: `tests/run-tests.cjs`

**Interfaces:**
- Produces: `alignOfficialCarouselMetrics(pageEntries, availableEntries)` returning the page row collection with only one-to-one same-block `lhzlbX` aliases applied.

- [ ] Add failing tests proving ordinary and popup carousel groups both align to same-block `lhzlbX`, while standalone touchpoints, nested rows, cross-block positions, and API-only positions remain unchanged.
- [ ] Run `node tests/run-tests.cjs` and confirm failure comes from the popup-only guard.
- [ ] Replace the popup-gated resolver with the block-local one-to-one resolver.
- [ ] Run `node tests/run-tests.cjs` and confirm the alignment tests pass.

### Task 2: Exclude product-ID-detail modules

**Files:**
- Modify: `content.js`
- Test: `tests/run-tests.cjs`

**Interfaces:**
- Produces: `isProductIdDetailBlock(blockEntry)` and `exportableVisibleBlocks(registry)`.

- [ ] Add failing tests for `tbshopmod-items_rank_<widgetId>_<longItemId>` positions, a `_0` aggregate control, and ordinary numeric carousel IDs.
- [ ] Run `node tests/run-tests.cjs` and confirm the product module is still exported.
- [ ] Filter qualifying blocks before row normalization so their A-M rows and H-L values are all absent.
- [ ] Run `node tests/run-tests.cjs` and confirm unrelated modules retain their rows.

### Task 3: Full-page diagnostic evidence

**Files:**
- Modify: `content.js`
- Test: `tests/run-tests.cjs`
- Modify: `README.md`

**Interfaces:**
- Produces audit fields `officialMetricAlignments`, `excludedProductDetailModules`, and per-module API/page metric summaries.

- [ ] Add failing tests proving diagnostics record aligned source IDs, excluded widget/block IDs, exclusion reason, and sanitized D-L metric values without changing Excel rows.
- [ ] Run `node tests/run-tests.cjs` and confirm the new audit fields are absent.
- [ ] Populate the audit from the same normalized decisions used by Excel generation.
- [ ] Document the diagnostic fields and product-detail exclusion rule.
- [ ] Run the full syntax and regression verification suite.

### Task 4: Final verification

**Files:**
- Verify all modified files.

- [ ] Run `node --check background.js`, `node --check content.js`, `node --check preview.js`, and `node --check xlsx-export.js`.
- [ ] Run `node tests/run-tests.cjs`.
- [ ] Run `git diff --check` and inspect `git diff --stat` plus `git status --short`.
- [ ] Report the exact verification evidence and leave all changes local pending user approval for any GitHub push.
