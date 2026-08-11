# Popup Carousel Official Metric Alignment Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Align page-defined carousel rows with official `lhzlbX` metrics only inside modules that contain an opening-screen popup.

**Architecture:** Keep page structure as the row source. Add a narrow post-combination metric overlay that detects popup-bearing modules, maps carousel group X to the same block's API `lhzlbX`, and preserves existing behavior when no canonical aggregate exists.

**Tech Stack:** Chrome Manifest V3 JavaScript, Node.js assertion-based regression tests.

## Global Constraints

- Preserve fixed Excel columns A-M.
- Preserve dynamic modules, ordinary and nested carousel ordering, popup rows, and zero/missing-value rules.
- Do not delete or overwrite old output packages.
- Do not push GitHub without explicit user confirmation.

---

### Task 1: Popup-bearing carousel metric overlay

**Files:**
- Modify: `content.js`
- Test: `tests/run-tests.cjs`

**Interfaces:**
- Consumes: combined page carousel entries plus the current block's raw API position entries.
- Produces: page carousel entries whose `position` comes from matching `lhzlbX` only when the module contains an opening-screen popup.

- [ ] **Step 1: Write the failing regression test**

Add a fixture containing `pop0/lb00video/lb01`, `pop1/lb10video/lb11`, `kpdiy0video`, and canonical API entries `lhzlb0/1`. Assert that group 0 and group 1 use the canonical click/pay metrics, include the canonical IDs in `combinedPositionIds`, and keep the popup entry independent. Add a control assertion that a module without a popup keeps its original combined metrics.

- [ ] **Step 2: Run the test to verify RED**

Run: `node tests/run-tests.cjs`

Expected: FAIL because popup-bearing carousel groups do not yet overlay `lhzlbX` metrics.

- [ ] **Step 3: Implement the minimal overlay**

Add a helper in `content.js` that detects popup suffixes, indexes canonical `lhzlbX` API positions by carousel index, and overlays only combined carousel rows with matching `hierarchy.level1Group`. Do not create rows from unmatched API entries.

- [ ] **Step 4: Run full verification**

Run syntax checks for `background.js`, `content.js`, `preview.js`, and `xlsx-export.js`; run `node tests/run-tests.cjs`; then run `git diff --check`.

Expected: all commands exit 0 and the regression suite reports all data model, A-M mapping, and XLSX package tests passed.
