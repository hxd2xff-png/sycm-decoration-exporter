# Carousel Touchpoint Policy Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a confirmed, preview-wide policy controlling whether ordinary and second-level carousel touchpoints merge into content rows, become standalone rows, or are omitted.

**Architecture:** Introduce a pure shared policy module used by both the preview UI and the page parser. Pass draft/confirmed policy through the existing refresh-message chain so each snapshot records the exact policy used to build its rows.

**Tech Stack:** Chrome MV3, vanilla JavaScript, CSS, Node.js assertion tests, JSZip/XLSX exporter.

## Global Constraints

- Default behavior must remain identical to V2.6.10.
- Ordinary touchpoints use `popN`; ordinary contents use `lhzlbN`.
- Nested second-level touchpoints use `twopopXpopY`; nested contents use `lbtwoXlbY...`.
- Nested first-level touchpoints remain independent rows in every policy.
- Do not key behavior to module number, name, row count, or fixed widget ID.
- Excel preview, downloaded template, uploaded-template matching, final refresh and final Excel must use the same confirmed policy.
- Default policy is implicitly confirmed and unrestricted.
- Do not push GitHub without explicit user confirmation.

---

### Task 1: Shared policy model

**Files:**
- Create: `shared/carousel-policy.js`
- Modify: `manifest.json`
- Modify: `popup.js`
- Modify: `preview.html`
- Modify: `tests/run-tests.cjs`

**Interfaces:**
- Produces: `SycmCarouselPolicy.DEFAULT`
- Produces: `SycmCarouselPolicy.normalize(value)`
- Produces: `SycmCarouselPolicy.equals(left, right)`
- Produces: `SycmCarouselPolicy.isDefault(value)`

- [ ] **Step 1: Write failing policy tests**

Add assertions for:

```js
normalize({}) // => { mergeTouchpoints: true, standaloneTouchpoints: true }
normalize({ mergeTouchpoints: false, standaloneTouchpoints: false })
isDefault({ mergeTouchpoints: true, standaloneTouchpoints: false }) // true because second flag is inactive
equals(
  { mergeTouchpoints: true, standaloneTouchpoints: true },
  { mergeTouchpoints: true, standaloneTouchpoints: false }
) // true
```

- [ ] **Step 2: Run `node tests/run-tests.cjs`**

Expected: FAIL because `SycmCarouselPolicy` does not exist.

- [ ] **Step 3: Implement the pure policy module**

Normalize both flags to booleans, treat `standaloneTouchpoints` as semantically inactive while merge is enabled, and freeze the default value.

- [ ] **Step 4: Load the module before `content.js` and `preview.js`**

Add `shared/carousel-policy.js` to the manifest content-script list, popup reinjection file list and preview script list.

- [ ] **Step 5: Run tests**

Expected: all existing and new policy tests PASS.

### Task 2: Parser policy behavior

**Files:**
- Modify: `content.js`
- Modify: `tests/run-tests.cjs`

**Interfaces:**
- Consumes: `SycmCarouselPolicy.normalize(policy)`
- Produces: `combineCarouselPositions(entries, policy)`
- Produces: `exportableCarouselPositions(entries, policy)`
- Produces standalone item names `普通轮播触点-N` and `二级轮播触点-X.Y`

- [ ] **Step 1: Add failing ordinary-carousel tests**

For `pop0 + lhzlb0` assert:

```js
merge=true  => one content row with summed metrics
merge=false, standalone=true => one touchpoint row plus one content row
merge=false, standalone=false => one content row with content-only metrics
```

- [ ] **Step 2: Add failing nested-carousel tests**

For `pop0 + lbtwo0lb0 + twopop0pop0` assert:

```js
merge=true => level-one touchpoint row + merged level-two content row
merge=false, standalone=true =>
  level-one touchpoint row + level-two touchpoint row + content-only level-two row
merge=false, standalone=false =>
  level-one touchpoint row + content-only level-two row
```

- [ ] **Step 3: Run tests**

Expected: FAIL because parser functions ignore policy.

- [ ] **Step 4: Implement minimal branching inside each existing carousel group**

Keep hierarchy sorting stable. When merging is disabled, never pass touchpoints into `mergeEntries` for content metrics. When standalone rows are enabled, create touchpoint-only logical entries with their original metrics and stable hierarchy IDs.

- [ ] **Step 5: Propagate policy through rows and audit**

Update:

```js
diagnosticRows(response, registry, policy)
saveDiagnosticSnapshot(response, registry, policy)
audit.carouselPolicy
audit.logicalCarouselRowsByBlock
```

- [ ] **Step 6: Run all tests**

Expected: all parser, A–L and XLSX tests PASS.

### Task 3: Refresh-message policy propagation

**Files:**
- Modify: `background.js`
- Modify: `content.js`
- Modify: `preview.js`
- Modify: `tests/run-tests.cjs`

**Interfaces:**
- Preview sends: `{ type: "REFRESH_CURRENT_DIAGNOSTIC", carouselPolicy }`
- Background forwards: `{ type: "REFRESH_DIAGNOSTIC_SNAPSHOT", carouselPolicy }`
- Content responds: `{ ok, rowCount, carouselPolicy }`

- [ ] **Step 1: Add source-contract tests**

Assert that preview sends `carouselPolicy`, background forwards it, content normalizes it and snapshot audit records it.

- [ ] **Step 2: Run tests**

Expected: FAIL because messages do not carry policy.

- [ ] **Step 3: Update refresh functions**

Make `refreshSnapshot(policy)` and `refreshFromCurrentPage(policy)` normalize and apply the requested policy. Preserve the latest normalized policy for stabilization refreshes so automatic refresh cannot silently revert to defaults.

- [ ] **Step 4: Update final-export refresh**

Final export must send `state.confirmedPolicy`, reload the resulting snapshot, and fail closed when `snapshot.audit.carouselPolicy` differs from the confirmed policy.

- [ ] **Step 5: Run all tests**

Expected: all message and regression tests PASS.

### Task 4: Compact policy UI and confirmation state

**Files:**
- Modify: `preview.html`
- Modify: `preview.css`
- Modify: `preview.js`
- Modify: `shared/preview-state.js`
- Modify: `tests/run-tests.cjs`

**Interfaces:**
- Adds DOM IDs: `carouselPolicy`, `mergeTouchpoints`, `standaloneTouchpoints`, `confirmCarouselPolicy`, `carouselPolicyStatus`
- State fields: `draftPolicy`, `confirmedPolicy`, `policyPending`, `policyRefreshToken`
- Produces: `SycmPreviewState.policyGate({ draftPolicy, confirmedPolicy })`

- [ ] **Step 1: Add failing state tests**

Assert:

```js
default draft => pending false
non-default draft differing from confirmed => pending true
returning draft to default => pending false and confirmed default
confirmed non-default matching draft => pending false
```

- [ ] **Step 2: Add compact markup and CSS**

Create the confirmed 70px horizontal layout under `.workflow`. Use blue default styling, orange pending styling, a compact “默认推荐” badge and “确认当前口径” button. Do not add a modal.

- [ ] **Step 3: Wire dependent controls**

When merge is on, keep standalone checked but disabled. When either input changes:

1. normalize draft policy;
2. automatically confirm if default;
3. otherwise mark pending if it differs from confirmed;
4. refresh rows with draft policy;
5. update gate state.

- [ ] **Step 4: Gate operations**

While pending, disable `downloadTemplate`, `confirmDirect` and `exportFinal`; leave `uploadTemplate` available but prevent final export. Show orange copy “设置已修改，待确认当前口径”.

- [ ] **Step 5: Confirm non-default policy**

On `confirmCarouselPolicy` click, set confirmed policy to draft, clear pending state, rematch any uploaded template against refreshed rows, and update structural differences.

- [ ] **Step 6: Protect against rapid toggles**

Use `policyRefreshToken` so only the newest asynchronous refresh may replace `state.rows`; ignore stale responses.

- [ ] **Step 7: Run all tests**

Expected: markup, state, parser and regression tests PASS.

### Task 5: Template and export consistency

**Files:**
- Modify: `preview.js`
- Modify: `xlsx-export.js`
- Modify: `tests/run-tests.cjs`

**Interfaces:**
- Template mapping metadata adds `carouselPolicy`
- Import result exposes template policy when present

- [ ] **Step 1: Add failing template round-trip tests**

Export a template under each effective policy, import it, and assert that mapping metadata preserves that policy. Assert mismatch is reported before A/B/C text is applied to a different row structure.

- [ ] **Step 2: Persist policy in workbook mapping metadata**

Add normalized `carouselPolicy` to the mapping sheet/package metadata without changing visible A～L columns.

- [ ] **Step 3: Validate uploads**

If an uploaded template contains policy metadata that differs from the current confirmed policy, show a clear mismatch message and block final export. Continue supporting legacy templates without policy metadata through existing stable-ID/ordinal matching.

- [ ] **Step 4: Validate final output**

Before `exportXlsx`, assert draft, confirmed, snapshot and template policies agree. Keep L3 onward formula `=$L$2` and all existing merge rules unchanged.

- [ ] **Step 5: Run all tests**

Expected: template reuse, policy mismatch, merged cells, formulas and A～L mapping tests PASS.

### Task 6: Release and package

**Files:**
- Modify: `manifest.json`
- Modify: `README.md`
- Modify: `使用说明.md`
- Create: release ZIP under `C:\Users\huangxiangdong\Documents\Codex\2026-07-29\ni\outputs`

**Interfaces:**
- Produces an installable patch release after V2.6.10.

- [ ] **Step 1: Update documentation**

Document all three effective policy outcomes, default implicit confirmation, orange pending state and template-policy compatibility.

- [ ] **Step 2: Update patch version consistently**

Change manifest version, content-script reinjection guard and version assertions together.

- [ ] **Step 3: Run verification**

Run:

```powershell
node --check content.js
node --check preview.js
node --check background.js
node tests/run-tests.cjs
git diff --check
```

Expected: all commands PASS.

- [ ] **Step 4: Build and inspect ZIP**

Package only runtime files, shared modules, vendor assets and user documentation. Exclude `.git`, worktrees, tests, design docs and previous archives.

- [ ] **Step 5: Commit locally**

Commit implementation and release artifacts metadata. Do not push GitHub.
