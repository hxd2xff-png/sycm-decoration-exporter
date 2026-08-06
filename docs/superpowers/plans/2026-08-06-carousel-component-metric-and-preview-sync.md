# Carousel Component Metric and Preview Sync Implementation Plan

1. Update carousel alignment tests so content rows retain page component metrics before adding official aggregate and optional touchpoint metrics.
2. Add a regression assertion that policy-driven refresh redraws the active diagnostic metric.
3. Run the tests and confirm the new expectations fail against the current implementation.
4. Change `alignOfficialCarouselMetrics` to combine page content, official aggregate, and policy-eligible touchpoint positions.
5. Redraw the active diagnostic metric after `refreshFromCurrentPage` refreshes its snapshot.
6. Run the full automated test suite, syntax checks, and `git diff --check`.
