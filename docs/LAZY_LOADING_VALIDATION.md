# P2 optional tab lazy loading

Local candidate `0.4.0-beta.6`, validated on 2026-12-14. The user confirmed that
the P0 grid displays charts and authorized continuing the plan. P0/P1 remain
independent earlier commits; this candidate adds P2 without enabling it by default.

## Behavior and compatibility

`options.lazyLoad` accepts a boolean and defaults to false. With true, the
default/selected tab is requested on first render. Every tab's label and styles
are available before its child resolves. Switching requests only the selected
tab, deduplicates pending creation and caches the resulting instance. Metadata
changes or revisiting a tab do not recreate unchanged children. Replaced or
removed configs and disconnected owners invalidate obsolete async results.

Only the current tab mounts. Every created tab continues to receive valid
`hass`, including cached inactive tabs. Re-showing a cached tab synchronizes the
latest state before mounting. No destroy-on-hide or inactive-state filtering
was added. An unvisited lazy tab has no popup/hash/global listeners; keep lazy
loading off where those listeners must exist before the first visit. Bubble
popup editor guards and transient preview selection retain their behavior.

The editor adds an explicit opt-in checkbox. Unknown options survive edits and
tab-width resets. Invalid non-boolean lazy values fail before altering a valid
runtime config. A standalone responsive grid remains eager for its own children.

## Validation

- 40 automated tests passed: the previous 32 plus editor lazy settings and
  seven lazy lifecycle cases. Coverage includes selected defaults, delayed
  helpers, fast pending switches, latest state on cached tabs, config replacement,
  deletion, toggling lazy mode, normal/preview isolation, failed children and
  rebuilds, and disconnect/reconnect behavior.
- TypeScript/build, local HACS/package checks and `git diff --check` passed.
- Real Chromium checked both eager and lazy configurations at nine container
  widths each, including 727/728px, desktop and 390px mobile. Both modes retain
  source order, full-row spans, no visible-width overflow and stable instances.
  The eager fixture creates six business cards initially; the lazy fixture
  creates five, then six when the second tab is first visited. Repeated switches
  and resizing leave the total at six. No browser exceptions were recorded.
- The private local lazy YAML changes only the power Tabbed Card's
  `options.lazyLoad` to true. It retains 28 total ApexCharts configs, 12 in the
  power view, and all other bytes. It was derived from the existing migration
  artifact; it is not a newly fetched live-dashboard export. Its verification
  report is beside it in ignored `artifacts/dashboard/`.
- Packaging produces a matching optional gzip copy, verifies decompression
  against the JavaScript, and records SHA256 for both files. Runtime changes
  require no dependency or lockfile update.

Run `node scripts/check-grid-browser.mjs` and the same command with `--lazy`,
with `TABBED_CHROMIUM_BINARY` set to an installed Chromium executable. Reports
are in ignored `artifacts/grid-browser/` and `artifacts/grid-browser-lazy/`.
Task-created profiles are retained recoverably in `.recycle-bin/browser-checks/`.

## Deployment incident and current acceptance

During beta.5 installation, the new JavaScript had replaced the intended file,
but HA still served a stale sibling `tabbed-card.js.gz`. A fresh query and
no-store request returned the old, decoded bundle. The gzip file decoded to
exactly the same SHA256 as that response, with no `tabbed-card-grid` registration.
After renaming the stale gzip to a recoverable backup, the served bundle matched
the beta.5 candidate SHA256 and the user confirmed that charts display normally.
This explains the missing-custom-element error; it was not evidence of invalid
grid YAML. See [installation instructions](MAINTENANCE.md#candidate-installation-and-rollback).

That confirmation establishes basic chart visibility. It does not establish the
remaining sidebar/mobile, brush/sync, all-tab, navigation and extended lifecycle
acceptance cases. On this continuation, browser selection and inventory calls
both timed out; no further live UI verification could be completed. The browser
connection blocker does not affect the local browser/test evidence above.

On 2026-12-14, the user reported replacing the resource with beta.6, refreshing,
using the lazy-enabled YAML and seeing charts display normally. This is
user-confirmed basic lazy-mode chart visibility; the deployed bundle hash and
runtime creation counts were not independently rechecked because browser
control remained unavailable. Live HA/ApexCharts versions and the sidebar/mobile,
brush/sync, all-tab, navigation and extended lifecycle matrix remain pending.
Keep lazy mode scoped to the separate power-dashboard candidate, keep the other
tab/popup containers eager, and retain beta.5 and the eager YAML for rollback.

The planned three-way cold/warm HA performance comparison is still outstanding.
Initialization counts in synthetic fixtures do not establish real history-WS
request counts, first-visible-chart time or heap improvements. Do not infer a
performance percentage from those counts. There was no push, GitHub release,
HACS publication or device service call in this continuation.

## Prerelease preparation on 2026-12-14

The beta.6 prerelease retains the acceptance limits above. A fresh release check
passed all 40 tests, TypeScript/build, local HACS packaging and bundle privacy
checks, with an unchanged runtime bundle. The remaining live HA matrix and
three-way performance comparison are still outstanding. The package manifest
continues to record independent acceptance as pending; publication is separate
from deployment and full runtime acceptance.
