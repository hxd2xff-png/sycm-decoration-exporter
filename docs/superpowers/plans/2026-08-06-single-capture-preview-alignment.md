# Single-Capture Preview Alignment Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make Excel preview, page metric badges, and diagnostic report consume one registry captured per refresh.

**Architecture:** Cache the registry created by `refreshSnapshot`. Pass that exact registry into snapshot generation and all page-side render/report consumers until the next explicit refresh replaces it.

**Tech Stack:** Chrome MV3 JavaScript, Node.js assertion harness.

## Global Constraints

- Keep version `2.6.19` and A-M output unchanged.
- Preserve all carousel, popup, missing-value, and template rules.
- Do not read extension-page DOM.
- Do not package until the user confirms after implementation.

---

### Task 1: Lock single-capture contract

**Files:**
- Modify: `tests/run-tests.cjs`
- Modify: `content.js`

**Interfaces:**
- Consumes: `buildDiagnosticRegistry`, `saveDiagnosticSnapshot`, `renderActiveDiagnosticMetric`.
- Produces: cached `snapshotRegistry` shared by all consumers in one refresh cycle.

- [ ] Add source-level regression assertions requiring `refreshSnapshot` to assign `snapshotRegistry`, pass it to `saveDiagnosticSnapshot`, and pass it to page rendering.
- [ ] Add assertions that metric switching and diagnostic report reuse `snapshotRegistry`.
- [ ] Run `node tests/run-tests.cjs` and confirm failure against the current repeated-scan implementation.
- [ ] Add an optional registry parameter to page metric rendering.
- [ ] Cache the registry inside the detail-preview lifecycle and pass it to every render/report call.
- [ ] Run the full test suite and confirm success.

### Task 2: Verify synchronized outputs

**Files:**
- Verify: `content.js`
- Verify: `tests/run-tests.cjs`

**Interfaces:**
- Consumes: the completed single-capture path.
- Produces: fresh verification evidence and a commit ready for optional packaging.

- [ ] Run `node tests/run-tests.cjs`.
- [ ] Run syntax checks for `content.js`, `background.js`, and `preview.js`.
- [ ] Run `git diff --check` and inspect the final diff.
- [ ] Commit the implementation without packaging or pushing.
