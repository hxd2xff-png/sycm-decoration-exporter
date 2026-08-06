# Carousel Overcount and Popup Stability Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Remove duplicate ordinary-carousel metrics and keep an independently measured popup stable when dynamic hotspots overlap it.

**Architecture:** Preserve DOM-derived rows and ordering, but replace ordinary-carousel row metrics with the official `lhzlbN` aggregate plus only the policy-eligible `popN`. Restrict media-hotspot association to metricless media placeholders so an already measured popup cannot absorb a transient carousel hotspot.

**Tech Stack:** Chrome MV3 JavaScript, Node.js assertion test harness.

## Global Constraints

- Keep manifest version `2.6.19`.
- Preserve A-M columns, dynamic module ordering, nested carousel rules, popup rows, and zero/missing-value rules.
- Do not package until the user confirms after implementation.
- Do not delete old packages or push GitHub.

---

### Task 1: Popup association stability

**Files:**
- Modify: `tests/run-tests.cjs`
- Modify: `content.js`

**Interfaces:**
- Consumes: `associateMediaHotspots(entries)`.
- Produces: metric-bearing media rows that remain independent; metricless media rows may still inherit an overlapping hotspot.

- [ ] Add a test with popup media `clickUv=172` and overlapping hotspot `clickUv=20`; expect two rows and popup `172`.
- [ ] Run `node tests/run-tests.cjs`; expect the new test to fail because the rows are currently combined.
- [ ] Skip association when `entryHasMetrics(media)` is true.
- [ ] Run `node tests/run-tests.cjs`; expect the popup test and existing metricless-media association test to pass.

### Task 2: Ordinary-carousel official metric replacement

**Files:**
- Modify: `tests/run-tests.cjs`
- Modify: `content.js`

**Interfaces:**
- Consumes: `alignOfficialCarouselMetrics(pageEntries, availableEntries, policy)`.
- Produces: `lhzlbN` plus optional `popN`, without adding page `lb...` component metrics.

- [ ] Change fixed-carousel expectations so default merge uses canonical plus touchpoint, while merge-off policies use canonical only.
- [ ] Run `node tests/run-tests.cjs`; expect failure against the current additive implementation.
- [ ] Restore replacement alignment with `combineOfficialContentAndTouchpoint(canonical.position, touchpoint?.position)`.
- [ ] Run `node tests/run-tests.cjs`; expect all assertions to pass.

### Task 3: Full and target-module verification

**Files:**
- Verify: `content.js`
- Verify: `tests/run-tests.cjs`

**Interfaces:**
- Consumes: target module fixture and full source tree.
- Produces: fresh evidence for correctness and package readiness.

- [ ] Run `node tests/run-tests.cjs`.
- [ ] Run syntax checks for `content.js`, `background.js`, and `preview.js`.
- [ ] Run `git diff --check`.
- [ ] Recalculate the target fixture and confirm popup remains `172` rather than `192`, and carousel rows do not include page component metrics twice.
- [ ] Commit the tested implementation without packaging or pushing.
