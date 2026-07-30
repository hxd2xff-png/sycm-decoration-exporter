# Nested Carousel Missing Row Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** Ensure every visible nested-carousel slot produces exactly one Excel row, including slots whose API payload contains only the matching secondary touchpoint.

**Architecture:** Keep the existing generic carousel parser and extend its nested-group branch with the same synthesis rule already used for top-level touchpoint-only groups. Extract the carousel combiner into a testable shared module only if needed; otherwise expose the existing pure functions through the test VM so fixture tests execute the real parser. Add audit fields that reveal synthesized nested rows and module-level logical versus exported counts.

**Tech Stack:** Chrome Extension Manifest V3, browser JavaScript, Node.js assertions, existing JSZip-based Excel tests.

## Global Constraints

- The seventh item in module 10 must be generated dynamically, not hard-coded by module number or widget ID.
- A `twopopXpopY` touchpoint must merge into the matching secondary content row and must never become an extra standalone row.
- A secondary touchpoint without `lbtwoXlbY` content must synthesize one secondary-content row using the touchpoint metrics.
- Multiple content parts for one secondary slot must still produce one row.
- `pop`, `twopop`, and `close` controls must not create extra Excel rows.
- Existing A-L column mapping, template reuse, merged cells, and L-column formulas must remain unchanged.
- Build version is `2.6.5`.
- Do not push GitHub until the user confirms.

---

### Task 1: Nested Carousel Regression Fixtures

**Files:**
- Modify: `content.js`
- Modify: `tests/run-tests.cjs`

**Interfaces:**
- Consumes: `combineCarouselPositions(entries)` and `exportableCarouselPositions(entries)`.
- Produces: test-visible pure helpers that accept registry position entries and return combined export rows.

- [x] **Step 1: Add the failing touchpoint-only fixture**

Create registry entries for six `lbtwo0lbY` content/touchpoint pairs plus one `twopop0pop6` touchpoint without a content node. Assert:

```js
assert.equal(exported.length, 7);
assert.equal(exported[6].itemName, "二级轮播内容-1.7");
assert.deepEqual(exported[6].combinedPositionIds, ["block_twopop0pop6"]);
```

- [x] **Step 2: Add full carousel invariant fixtures**

Add executable assertions for:

```text
content + touchpoint => one row with summed metrics
multiple content parts + touchpoint => one row
touchpoint-only secondary slot => one synthesized row
top-level pop-only slot => one synthesized row
close control => zero rows
raw twopop control => never a standalone row
multiple level-one and level-two indexes => stable numeric ordering
```

- [x] **Step 3: Run tests and confirm the root-cause failure**

Run: `node tests\run-tests.cjs`

Expected: FAIL because the seventh touchpoint-only secondary group is skipped by `if (!inner.contents.length) return`.

- [x] **Step 4: Commit the failing regression tests**

```powershell
git add tests/run-tests.cjs content.js
git commit -m "Test nested carousel touchpoint-only slots"
```

### Task 2: Generic Secondary Slot Synthesis

**Files:**
- Modify: `content.js`
- Modify: `README.md`
- Modify: `使用说明.md`
- Modify: `manifest.json`
- Test: `tests/run-tests.cjs`

**Interfaces:**
- Consumes: nested group `{ contents: Entry[], touchpoints: Entry[] }`.
- Produces: one combined entry per logical secondary slot with `hierarchy.synthesizedFromTouchpoint` indicating a missing content node.

- [x] **Step 1: Implement the minimal synthesis rule**

Replace the nested-group early return with:

```js
const baseEntry = inner.contents[0] || inner.touchpoints[0];
if (!baseEntry) return;
const sourceEntries = [...inner.contents, ...inner.touchpoints];
combined.push(mergeEntries(
  sourceEntries,
  baseEntry,
  `二级轮播内容-${index + 1}.${innerIndex + 1}`,
  {
    level1Group: index,
    level2Group: innerIndex,
    contentParts: inner.contents.length,
    level2Touchpoints: inner.touchpoints.length,
    synthesizedFromTouchpoint: inner.contents.length === 0
  }
));
```

- [x] **Step 2: Add audit counters**

Extend the snapshot audit with:

```js
synthesizedNestedCarouselRows
logicalCarouselRowsByBlock
```

Count entries whose hierarchy has `synthesizedFromTouchpoint`, and record each visible block's final exportable carousel row count.

- [x] **Step 3: Run carousel and complete regression tests**

Run:

```powershell
node --check content.js
node --check preview.js
node --check xlsx-export.js
node --check shared\template-matcher.js
node tests\run-tests.cjs
```

Expected: PASS, including seven rows for the reproduced module-10 pattern.

- [x] **Step 4: Update version and documentation**

Set `manifest.json` and the content-script reinjection guard to `2.6.5`. Document generic nested touchpoint-only synthesis and the new audit counters.

- [x] **Step 5: Build and verify the local package**

Create `outputs\生意参谋装修诊断导出插件-v2.6.5.zip` from the committed source. Verify it contains `manifest.json`, `content.js`, `shared/template-matcher.js`, `preview.js`, and `xlsx-export.js`, and excludes `docs` and `tests`.

- [x] **Step 6: Commit and stop before push**

```powershell
git add content.js manifest.json README.md 使用说明.md tests/run-tests.cjs docs/superpowers/plans/2026-07-30-nested-carousel-missing-row.md
git commit -m "Release v2.6.5 nested carousel row fix"
```

Report the ZIP and local commit. Do not push or tag until the user confirms.

