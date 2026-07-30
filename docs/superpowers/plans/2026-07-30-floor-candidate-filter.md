# Floor Candidate Filter Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Prevent non-content `floorId` nodes from creating extra Excel rows while preserving every genuine page module and all existing export behavior.

**Architecture:** Add a small DOM-candidate qualification function at the registry boundary and keep downstream row construction unchanged. Expose exclusion diagnostics in the snapshot audit so future layout changes are observable.

**Tech Stack:** Chrome MV3, vanilla JavaScript, Node.js assertion tests.

## Global Constraints

- Module names, counts, and carousel layouts must remain dynamic.
- Do not key behavior to module 10 or any fixed module index.
- Preserve genuine modules that have no API metrics.
- Do not change carousel combination, template matching, A～L mapping, merged-cell rules, or export gating.
- Do not push GitHub without explicit user confirmation.

---

### Task 1: Reproduce candidate over-capture

**Files:**
- Modify: `tests/run-tests.cjs`
- Modify: `content.js`

**Interfaces:**
- Produces: `isEligibleFloorCandidate(element): boolean`
- Produces: `collectEligibleDomFloors(root): { floors: Element[], excluded: Array<{ id: string, reason: string }> }`

- [ ] **Step 1: Add a failing test fixture**

Create lightweight DOM fixtures representing visible content floors, hidden ancestors, zero-size preload nodes, disconnected nodes, and genuine API-missing floors. Assert that only genuine content floors are returned and that 27 valid plus 6 invalid candidates yield 27 modules.

- [ ] **Step 2: Run the test and verify failure**

Run: `node tests/run-tests.cjs`

Expected: FAIL because candidate qualification is not implemented.

- [ ] **Step 3: Implement the minimum candidate collector**

Implement qualification using connection state, computed ancestor visibility, non-zero layout size, DOM-order preservation, and ID de-duplication. Return exclusion reasons without changing downstream row logic.

- [ ] **Step 4: Run the test**

Run: `node tests/run-tests.cjs`

Expected: PASS for the new candidate tests.

### Task 2: Integrate diagnostics and verify row invariants

**Files:**
- Modify: `content.js`
- Modify: `tests/run-tests.cjs`

**Interfaces:**
- Consumes: `collectEligibleDomFloors(root)`
- Produces: `audit.domFloorCandidates`, `audit.excludedDomFloors`, `audit.excludedDomFloorIds`

- [ ] **Step 1: Add failing audit and row-count tests**

Assert that 67 child rows plus 10 legitimate empty modules equals 77 data rows and that six invalid candidates appear only in exclusion diagnostics.

- [ ] **Step 2: Run the test and verify failure**

Run: `node tests/run-tests.cjs`

Expected: FAIL because audit fields and filtered registry integration do not exist.

- [ ] **Step 3: Integrate the collector**

Use eligible floors as the sole input to `pageBlocks`; propagate exclusion diagnostics into the saved snapshot audit. Leave `diagnosticRows`, carousel parsing, metric mapping, and Excel generation unchanged.

- [ ] **Step 4: Run all tests**

Run: `node tests/run-tests.cjs`

Expected: all tests PASS.

### Task 3: Package and hand off

**Files:**
- Modify: `manifest.json`
- Modify: `README.md`
- Create: release ZIP under `C:\Users\huangxiangdong\Documents\Codex\2026-07-29\ni\outputs`

**Interfaces:**
- Produces: installable unpacked extension and ZIP artifact.

- [ ] **Step 1: Update patch version and release notes**

Document the candidate-filter correction and the invariant that real API-missing modules remain included.

- [ ] **Step 2: Run syntax and regression checks**

Run: `node --check content.js`

Run: `node tests/run-tests.cjs`

Expected: all checks PASS.

- [ ] **Step 3: Build the ZIP and inspect its contents**

Package the extension without `.git`, `.worktrees`, test fixtures, or previous archives. Verify `manifest.json`, scripts, popup, preview, shared files, and README are present.

- [ ] **Step 4: Commit locally**

Commit the design, plan, tests, implementation, version, and documentation. Do not push.
