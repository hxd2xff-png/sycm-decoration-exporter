# Carousel Display Order Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make ordinary and nested carousel rows follow the same front-to-back order in the page preview, Excel preview, template, and final workbook.

**Architecture:** `combineCarouselPositions()` remains the single canonical row builder. It assigns every carousel logical row a stable order derived from level-one and level-two carousel identifiers, while preserving the carousel cluster's original placement among non-carousel rows. All downstream views continue consuming the same snapshot rows without independent sorting.

**Tech Stack:** Chrome MV3, plain JavaScript, Node.js assertion tests.

## Global Constraints

- Do not change module or child-row counts.
- Do not change touchpoint merge/standalone/omit policies.
- Do not change A-L mappings, merged cells, or the L-column formula.
- Execute entirely in the current Codex task.

---

### Task 1: Canonical Carousel Sort Key

**Files:**
- Modify: `tests/run-tests.cjs`
- Modify: `content.js`

**Interfaces:**
- Consumes: `combineCarouselPositions(entries, policy)`.
- Produces: logical rows whose `hierarchy.sortIndex` follows carousel identifiers rather than interface return order.

- [ ] **Step 1: Write failing tests with shuffled input**

Add ordinary and nested carousel inputs whose `entry.index` and array order disagree with their `pop/lhzlb/lbtwo/twopop` identifiers. Assert ordinary output is `轮播内容-1、轮播内容-2、轮播内容-3`, nested output is ordered by level one then level two, and standalone touchpoints remain immediately before their matching content.

- [ ] **Step 2: Run the test and verify failure**

Run: `node tests/run-tests.cjs`

Expected: at least one shuffled-order assertion fails because the final `index` sort overrides group order.

- [ ] **Step 3: Implement one canonical carousel cluster ordering**

In `combineCarouselPositions()`, calculate the minimum original index across recognized carousel entries. Allocate monotonically increasing fractional `sortIndex` values from that anchor while iterating already numerically sorted level-one and level-two groups. Assign touchpoint rows immediately before their matching content row.

- [ ] **Step 4: Run syntax and regression tests**

Run:

```powershell
node --check content.js
node tests/run-tests.cjs
git diff --check
```

Expected: all tests pass and no whitespace errors are reported.

- [ ] **Step 5: Commit**

```powershell
git add content.js tests/run-tests.cjs
git commit -m "fix: keep carousel rows in visual order"
```

### Task 2: Release Documentation and Package

**Files:**
- Modify: `manifest.json`
- Modify: `content.js`
- Modify: `README.md`
- Modify: `使用说明.md`
- Modify: `tests/run-tests.cjs`

**Interfaces:**
- Produces: installable V2.6.12 package.

- [ ] **Step 1: Update release version and notes**

Set manifest and content-script guard to `2.6.12`. Document that all four outputs share the canonical ordinary/nested carousel order.

- [ ] **Step 2: Run full verification**

Run:

```powershell
node --check background.js
node --check content.js
node --check preview.js
node --check xlsx-export.js
node tests/run-tests.cjs
git diff --check
```

Expected: all checks pass.

- [ ] **Step 3: Commit and package exact HEAD**

Commit release changes, then use `git archive --format=zip` to create `outputs/生意参谋装修诊断导出插件-v2.6.12.zip`. Verify the archive contains `manifest.json`, `content.js`, and `shared/carousel-policy.js`, and calculate SHA-256.
