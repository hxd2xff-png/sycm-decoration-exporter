# Page-Driven Modules, Column M, and VPN Compatibility Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the page preview the structural source of truth, add module-level guided payment amount in column L with UV moved to M, and prevent duplicate/heavy extension work during VPN network changes.

**Architecture:** A new pure page-structure reconciler produces logical module/content nodes from the live page and joins API positions without allowing missing metrics to delete page rows. The existing data model and XLSX exporter expand from A～L to A～M. The content-script lifecycle becomes idempotent and the MAIN-world network hook captures only the diagnostic endpoint with bounded payloads.

**Tech Stack:** Chrome Extension Manifest V3, browser JavaScript, DOM APIs, JSZip, OOXML, Node `vm`/`assert` test runner.

## Global Constraints

- The page preview window is the only structural source of truth.
- Excel module count, per-module row count, logical row IDs, order, and metrics must match the page preview.
- No fixed shop name, module number, module name, or module quantity.
- Missing API metrics preserve the page row and add a warning; they never delete the row.
- API-only positions are audited and do not silently create page rows.
- Column L is whole-module `lePayAmt`; UV moves to M.
- M2 contains current UV; M3 through the final row use `=$M$2`.
- A and H～L merge by stable module group.
- Preserve template text mapping, carousel policy, download authorization, and Excel validity.
- Do not push to GitHub without explicit user instruction.

---

### Task 1: Expand the data contract from A～L to A～M

**Files:**
- Modify: `shared/data-model.js`
- Modify: `content.js`
- Modify: `shared/preview-state.js`
- Test: `tests/run-tests.cjs`

**Interfaces:**
- Produces row field `moduleGuidePayAmount: number | null`.
- Maps `blockData.lePayAmt` to `moduleGuidePayAmount`.
- Produces `SycmDataModel.HEADERS.length === 13` and `KEYS.length === 13`.

- [ ] **Step 1: Add failing data-model tests**

Add expectations for headers ending with:

```js
["模块点击率", "模块转化率", "引导支付金额", "UV"]
```

Normalize a row containing `lePayAmt: 1234.56` and assert:

```js
assert.equal(row.moduleGuidePayAmount, 1234.56);
```

- [ ] **Step 2: Run tests and verify failure**

Run: `node tests/run-tests.cjs`

Expected: header length/field assertions fail.

- [ ] **Step 3: Implement the data contract**

Insert `"引导支付金额"` before `"UV"`, add `moduleGuidePayAmount` before `uv`, and add aliases:

```js
moduleGuidePayAmount: [
  "moduleGuidePayAmount", "moduleLePayAmt", "blockLePayAmt", "lePayAmt", "引导支付金额"
]
```

Treat it as a non-negative numeric amount, not an integer count or percentage. In `diagnosticRows`, pass:

```js
moduleGuidePayAmount: metricValue(block, "lePayAmt"),
uv
```

Include the field in legacy module grouping fallback.

- [ ] **Step 4: Run tests and verify pass**

Run: `node tests/run-tests.cjs`

- [ ] **Step 5: Commit**

```bash
git add shared/data-model.js shared/preview-state.js content.js tests/run-tests.cjs
git commit -m "feat: add module guided payment amount column"
```

---

### Task 2: Upgrade Excel preview, template, and OOXML to A～M

**Files:**
- Modify: `preview.js`
- Modify: `xlsx-export.js`
- Modify: `README.md`
- Modify: `使用说明.md`
- Test: `tests/run-tests.cjs`

**Interfaces:**
- Consumes 13-element fixed rows.
- M2 is a value and M3+ are formula objects `{ formula: "=$M$2" }` in templates.
- `buildSheet()` merges A and H～L for each stable group.

- [ ] **Step 1: Add failing A～M OOXML tests**

Assert:

```js
assert.equal(fixed[0].length, 13);
assert.equal(fixed[0][11], rows[0].moduleGuidePayAmount);
assert.equal(fixed[0][12], rows[0].uv);
assert.match(sheetXml, /<mergeCell ref="L2:L3"\/>/);
assert.match(sheetXml, /<c r="M2" s="6"><v>40508<\/v><\/c>/);
assert.match(templateSheet, /<c r="M3" s="6"><f>\$M\$2<\/f>/);
```

- [ ] **Step 2: Run tests and verify failure**

Run: `node tests/run-tests.cjs`

- [ ] **Step 3: Update preview invariants and template formulas**

Change the fixed header invariant to A～M, require 13 values, and generate template UV as:

```js
values[12] = index === 0 ? (row.uv ?? null) : { formula: "=$M$2" };
```

Treat `moduleGuidePayAmount` as a merged module metric in the HTML preview.

- [ ] **Step 4: Update OOXML dimensions, widths, styles, filters, and merges**

Generate `A1:M...`, add a width for M, keep amount cells numeric, and merge:

```js
for (const col of ["A", "H", "I", "J", "K", "L"]) { /* merge group */ }
```

- [ ] **Step 5: Update documentation**

Document L as whole-module guided payment amount and M as UV with `=$M$2` propagation.

- [ ] **Step 6: Run tests and verify pass**

Run: `node tests/run-tests.cjs`

- [ ] **Step 7: Commit**

```bash
git add preview.js xlsx-export.js README.md 使用说明.md tests/run-tests.cjs
git commit -m "feat: upgrade preview and exports to columns A through M"
```

---

### Task 3: Build a page-structure logical-node reconciler

**Files:**
- Create: `shared/page-structure.js`
- Modify: `manifest.json`
- Modify: `content.js`
- Test: `tests/run-tests.cjs`

**Interfaces:**
- Produces `SycmPageStructure.scan(document): PageModule[]`.
- Produces `SycmPageStructure.reconcile({ pageModules, apiBlocks, apiPositions, policy }): ReconciledModule[]`.
- A logical content node has:

```js
{
  stableBlockId, sourceBlockId, stablePositionId, sourcePositionIds,
  itemName, role, pageOrder, targets, warningCode, metrics
}
```

- [ ] **Step 1: Add failing pure reconciliation tests**

Create fixture modules where the page exposes `lhzlb0` through `lhzlb4` while API positions contain only `lhzlb0`, `lhzlb1`, and `lhzlb4`. Assert five logical rows in page order and `missing-api-data` on rows 3 and 4.

Add fixtures for:

- repeated DOM clones of the same logical `lhzlb0`;
- two distinct nodes that reuse a raw position ID;
- ordinary carousel order;
- two-level carousel order;
- API-only position audit without an extra Excel row;
- variable-length block IDs matched by longest known prefix.

- [ ] **Step 2: Run tests and verify failure**

Run: `node tests/run-tests.cjs`

Expected: `SycmPageStructure` is undefined.

- [ ] **Step 3: Implement stable block ownership**

Resolve each position by:

1. closest containing `floorId-*` DOM module;
2. exact known block ID prefix;
3. longest matching known block ID prefix;
4. widget ID fallback.

Never use `parts.slice(0, 3)` as the sole ownership rule.

- [ ] **Step 4: Implement logical-node construction**

Deduplicate carousel clones using the tuple `(stableBlockId, semanticRole, logicalIndex)` while preserving separate page nodes when their DOM ancestry or page order proves they are distinct.

Use position suffix patterns only to label roles and hierarchy. The page node remains present even when no API position matches it.

- [ ] **Step 5: Implement metric reconciliation and audit**

Join matching API positions to page nodes, attach warning codes to page-only nodes, and return unmatched API IDs separately.

- [ ] **Step 6: Load the reconciler before `content.js` and migrate registry construction**

Add `shared/page-structure.js` before `content.js` in `manifest.json`. Replace API-only child row creation with reconciled page logical nodes while preserving current carousel policy names and stable aliases.

- [ ] **Step 7: Run tests and verify pass**

Run: `node tests/run-tests.cjs`

- [ ] **Step 8: Commit**

```bash
git add shared/page-structure.js manifest.json content.js tests/run-tests.cjs
git commit -m "fix: drive module rows from live page structure"
```

---

### Task 4: Wait for every dynamic module and enforce structural completeness

**Files:**
- Modify: `shared/page-structure.js`
- Modify: `content.js`
- Modify: `preview.js`
- Test: `tests/run-tests.cjs`

**Interfaces:**
- Produces `waitForStablePage({ root, sampleMs, stableSamples, timeoutMs }): Promise<PageStabilityResult>`.
- `PageStabilityResult` contains `complete`, `modules`, `unstableModuleIds`, and `signatures`.

- [ ] **Step 1: Add failing stability tests with a fake scheduler**

Test that one module changing while total page node count stays constant does not count as stable. Test that all module signatures unchanged for the required samples does count as stable.

- [ ] **Step 2: Run tests and verify failure**

Run: `node tests/run-tests.cjs`

- [ ] **Step 3: Implement per-module signatures**

Build signatures from stable module ID plus ordered logical child identities. Do not use only the global `[data-spmd]` count.

- [ ] **Step 4: Integrate lazy-load traversal and bounded waiting**

Traverse modules in page order, bring each module into the loading range, then restore the user's previous scroll position. Do not change carousel selection. On timeout, record unstable modules and block template/final export with an actionable message.

- [ ] **Step 5: Add preview audit UI copy**

Display page module count, page logical row count, Excel row count, and any unstable module IDs. Do not report success when counts differ.

- [ ] **Step 6: Run tests and verify pass**

Run: `node tests/run-tests.cjs`

- [ ] **Step 7: Commit**

```bash
git add shared/page-structure.js content.js preview.js tests/run-tests.cjs
git commit -m "fix: wait for every dynamic module before export"
```

---

### Task 5: Make content-script lifecycle single-instance

**Files:**
- Modify: `content.js`
- Modify: `popup.js`
- Test: `tests/run-tests.cjs`

**Interfaces:**
- A content instance exposes `activate()`, `refresh()`, and `dispose()`.
- Repeated `ACTIVATE_PAGE_PREVIEW` calls reuse one in-flight or active initialization promise.

- [ ] **Step 1: Add failing lifecycle source and behavior tests**

Assert repeated activation produces one toolbar, one spacer, one stabilization task, and one runtime listener. Assert `dispose()` removes owned timers/listeners/overlays.

- [ ] **Step 2: Run tests and verify failure**

Run: `node tests/run-tests.cjs`

- [ ] **Step 3: Implement owned resource cleanup**

Track timers and listeners in the instance. Replace global timer clearing with explicit cancellation of owned handles.

- [ ] **Step 4: Make initialization idempotent**

Before creating UI, reuse an existing toolbar and initialization promise. A service-worker port disconnect must not authorize a second live DOM instance without disposing the first.

- [ ] **Step 5: Run tests and verify pass**

Run: `node tests/run-tests.cjs`

- [ ] **Step 6: Commit**

```bash
git add content.js popup.js tests/run-tests.cjs
git commit -m "fix: enforce a single preview lifecycle per page"
```

---

### Task 6: Bound network capture for VPN compatibility

**Files:**
- Modify: `page-hook.js`
- Modify: `content.js`
- Modify: `background.js`
- Test: `tests/run-tests.cjs`

**Interfaces:**
- `page-hook.js` captures an allowlist of diagnostic endpoints only.
- Captured records are bounded by maximum response bytes, record count, total cache bytes, and request identity.

- [ ] **Step 1: Add failing network-filter tests**

Assert the diagnostic endpoint is captured and unrelated URLs containing `shop`, `page`, or `module` are rejected. Assert duplicate retry payloads do not create duplicate records.

- [ ] **Step 2: Run tests and verify failure**

Run: `node tests/run-tests.cjs`

- [ ] **Step 3: Replace the broad URL regex with an allowlist**

Capture only known decoration diagnostic requests, including `getPageDetailData.json`. Skip cloning unrelated fetch/XHR responses.

- [ ] **Step 4: Add payload and retry bounds**

Reject oversized bodies before JSON parsing where possible. Maintain bounded total bytes and deduplicate by normalized URL, page context, and a response fingerprint.

- [ ] **Step 5: Prevent concurrent refresh storms**

Coalesce refresh requests by page ID and carousel policy. Use an in-flight promise and a bounded retry policy; VPN transitions must return a recoverable error instead of creating parallel work.

- [ ] **Step 6: Avoid duplicate large storage records**

Store the canonical diagnostic response once and keep the derived snapshot free of a second `diagnosticRaw` copy unless explicitly requested for a diagnostic download.

- [ ] **Step 7: Run tests and verify pass**

Run: `node tests/run-tests.cjs`

- [ ] **Step 8: Commit**

```bash
git add page-hook.js content.js background.js tests/run-tests.cjs
git commit -m "fix: bound diagnostic capture during network changes"
```

---

### Task 7: End-to-end regression, packaging, and manual Chrome verification

**Files:**
- Modify: `manifest.json`
- Modify: `README.md`
- Modify: `使用说明.md`
- Modify: `PROJECT_CONTEXT.md`
- Create: `outputs/sycm-decoration-exporter-v2.6.17.zip`
- Test: `tests/run-tests.cjs`

**Interfaces:**
- Produces installable V2.6.17 package.

- [ ] **Step 1: Run the automated suite**

Run: `node tests/run-tests.cjs`

Expected: all data model, reconciliation, lifecycle, network, template, and OOXML tests pass.

- [ ] **Step 2: Run source and package checks**

Run:

```powershell
git diff --check
```

Verify manifest content scripts load all required shared files and the package contains no development-only files.

- [ ] **Step 3: Verify the generated workbook package**

Open the generated OOXML as ZIP and assert:

- sheet dimension is A～M;
- A and H～L merges are valid;
- M3 through final row reference `$M$2`;
- Excel does not repair `sheet1.xml`.

- [ ] **Step 4: Verify the current activity page in Chrome**

On `男性首页-622日销`, compare every page-preview logical module and row with Excel preview. Specifically verify the known carousel exposes content 1～5 as five ordered rows and that no other module has a page/Excel count mismatch.

- [ ] **Step 5: Verify dynamic portability**

Repeat on at least one different shop/page layout. Success requires no fixed-module fallback and exact page/Excel structure equality.

- [ ] **Step 6: Verify VPN transitions**

With the user controlling their VPN, test Chrome before VPN, after enabling VPN, after disabling VPN, and after one network reconnect. Success requires one toolbar, responsive scrolling, no repeated preview initialization, and a recoverable refresh error if the network is unavailable.

- [ ] **Step 7: Update version, docs, and package**

Set version 2.6.17, update the A～M documentation and known guarantees, then create `outputs/sycm-decoration-exporter-v2.6.17.zip`.

- [ ] **Step 8: Commit without pushing**

```bash
git add manifest.json README.md 使用说明.md PROJECT_CONTEXT.md outputs/sycm-decoration-exporter-v2.6.17.zip
git commit -m "chore: release page-driven exporter v2.6.17"
```

Do not push until the user explicitly says `push`.
