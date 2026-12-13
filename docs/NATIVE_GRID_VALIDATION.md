# Native responsive grid candidate

Local validation on 2026-12-13, candidate `0.4.0-beta.5`.

## Scope

P0 adds `custom:tabbed-card-grid` in the existing bundle, with container-based
columns (1–4 maximum), a positive minimum column width, gap, and `1 | full`
child spans. Metadata is stripped before runtime/native child editor creation
and retained in saved config. Existing cards and tab-width modes remain supported.
P1 separately adopts the shared child lifecycle manager for Tabbed Card.
Eager direct-tab creation and state propagation to cached children remain the
default. Only the selected tab mounts. P2 lazy loading is deferred until the
user accepts P0, as required by the approved plan.

## Automated evidence

- Baseline: 20 tests passed on clean `main` at `2f28172` (`0.4.0-beta.4`).
- P0: 27 tests passed; independent implementation commit `5bd51fb`.
- P0 + P1: 32 tests passed, including existing Bubble popup and preview guards,
  initial-connection rebuilds and failed card-size estimates.
- `pnpm typecheck`, `pnpm build`, `pnpm check:hacs` and `git diff --check` passed.
  `check:hacs` checks local packaging and private-data patterns; it is not the
  official remote HACS validator. No remote workflow was triggered.
- Real headless Chromium used the built bundle and synthetic card helpers at
  nine container widths: 0, 320, 360, 727, 728, 900, 1200, 320 and 900px.
  The default two-column threshold is exactly 728px. Full-row spans, source
  order, 390px mobile viewport, desktop geometry, no visible-width overflow,
  stable business-card references and repeated tab switching passed.
- The browser test waits for actual ResizeObserver/Lit completion; an earlier
  fixed delay could inspect the prior layout. Its mobile fixture includes the
  viewport meta tag. No runtime workaround was needed for those fixture issues.
- The synthetic browser fixture creates six business cards once. Container
  resizing and three tab-switch round trips leave that count at six. Browser
  exceptions were empty. This is instance-stability evidence, not a benchmark
  of ApexCharts or HA history performance.
- The supplied dashboard was migrated to ignored local `artifacts/dashboard/`.
  Structural comparison permits only the three power-view grid replacements,
  removal of their layout metadata and the shared selector's full-row span.
  Chart counts remain 28 overall and 12 in the power view; the sync group has
  three members and exactly two `follow: true`. Other views are byte-identical.
  The original source file was read without modification.

Generated browser screenshots/results and dashboard verification hashes are
local ignored artifacts. The synthetic examples and reusable verification
scripts are tracked. Task-created Chromium profiles are moved recoverably to
`.recycle-bin/browser-checks/`; no permanent file deletion is performed.

## Reproduce

Use the Node/pnpm versions in the maintenance guide. Dependencies were already
installed; no lockfile or dependency change was needed.
After changing only the candidate version, pnpm's automatic pre-run dependency
check attempted to reinstall modules and stopped without a TTY. Validation used
`pnpm --config.verify-deps-before-run=false <script>` with the existing verified
dependencies to avoid purging them. No dependency cleanup or reinstall occurred.

```text
pnpm typecheck
pnpm build
pnpm test
pnpm check:hacs
```

For real browser geometry, set `TABBED_CHROMIUM_BINARY` to an installed Chromium
executable and run `node scripts/check-grid-browser.mjs`. The script starts an
ephemeral loopback server exposing only the synthetic fixture and bundle,
closes Chromium/server, and recycles the exact temporary profile.

After the candidate sources and bundle are committed, `pnpm package` creates
the versioned JavaScript, SHA256 and provenance manifest. It does not publish,
tag, push, or deploy anything.

## Acceptance still required

Live HA frontend/version and Sections behavior were not checked. The grid exposes
`getCardSize()` and `getGridOptions()` with auto rows, but the installed HA
frontend remains the final compatibility check. There was no test/production
HA resource change and no device service was called.

Use a separate dashboard with the installed ApexCharts dev.16 (or record the
actual updated version), keep lazy loading disabled, and test desktop sidebar
changes, portrait/landscape, all three power tabs, shared Range Bar, chart sync,
brush, expander and Mushroom interactions, navigation return and hard refresh.
Observe console errors and listener/observer growth in that runtime.

The requested cold/warm HA performance comparison (double config, layout-card,
native grid; first visible chart, WS requests and heap) has not been measured.
No performance percentage or live HA acceptance is claimed.

## 2026-12-14 follow-up

The user installed beta.5 and confirmed basic chart visibility after a stale
sibling gzip was renamed recoverably. They authorized continuing P2; see
[the beta.6 lazy-loading record](LAZY_LOADING_VALIDATION.md) for the incident,
the new local checks and the remaining live acceptance/performance work. The
statements above describe the original beta.5 validation, not full live acceptance.
