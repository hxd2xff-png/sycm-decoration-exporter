# Content-flow Floor Filter Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Keep zero-height genuine shop modules while excluding `floorId` nodes outside the shop content flow.

**Architecture:** Replace transient visibility qualification with authoritative content-container membership. Use a conservative connected-node fallback when the known container does not exist.

**Tech Stack:** Chrome MV3, vanilla JavaScript, Node.js assertion tests.

## Global Constraints

- Keep module names, positions and counts dynamic.
- Never key behavior to module 19, module 20, module 10, or fixed IDs.
- Preserve carousel parsing, template matching, A～L mapping and Excel merge rules.
- Do not push GitHub without explicit user confirmation.

---

### Task 1: Reproduce zero-height false exclusion

**Files:**
- Modify: `tests/run-tests.cjs`

**Interfaces:**
- Consumes: `collectEligibleDomFloors(root)`

- [ ] **Step 1: Change the fixture so 27 genuine floors share a `.module-list-wrapper`, including two zero-height floors, while six candidates are outside it.**
- [ ] **Step 2: Run `node tests/run-tests.cjs` and verify the current V2.6.9 filter fails by returning 25 genuine floors.**

### Task 2: Implement content-flow qualification

**Files:**
- Modify: `content.js`
- Modify: `tests/run-tests.cjs`

**Interfaces:**
- Produces: `collectEligibleDomFloors(root): { floors, excluded }`

- [ ] **Step 1: Select `.module-list-wrapper` containers that contain at least one `floorId`.**
- [ ] **Step 2: When such containers exist, retain connected unique floors whose nearest wrapper is authoritative, regardless of size or visibility.**
- [ ] **Step 3: When no wrapper exists, retain connected unique floors conservatively.**
- [ ] **Step 4: Run `node tests/run-tests.cjs`; expect all tests to pass with 27 retained and six excluded.**

### Task 3: Release verification

**Files:**
- Modify: `manifest.json`
- Modify: `README.md`
- Create: V2.6.10 ZIP under the outputs directory.

**Interfaces:**
- Produces: installable V2.6.10 package.

- [ ] **Step 1: Update version guards and release notes to V2.6.10.**
- [ ] **Step 2: Run `node --check content.js` and `node tests/run-tests.cjs`.**
- [ ] **Step 3: Build and inspect the ZIP package.**
- [ ] **Step 4: Commit locally without pushing GitHub.**
