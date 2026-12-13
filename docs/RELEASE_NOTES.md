# v0.4.0-beta.6

Adds `custom:tabbed-card-grid` in the existing resource, with container-width
responsive columns, full-row children and visual-editor controls. Resizing
preserves child instances and source order. Existing Tabbed Card YAML remains
compatible; adopting the grid is optional. This release includes the grid and
lifecycle changes from the unpublished beta.5 candidate.

Adds `options.lazyLoad: true` and a visual-editor checkbox. The default stays
eager. Lazy tabs create once on first visit, share pending async work, reuse
cached instances and retain state propagation to every created tab. Preview
selection can load an unvisited target. Hidden cards are not destroyed.
Keep lazy loading off for popup/deep-link cards that must initialize before
their tab is first visited.

Child lifecycle fixes avoid forwarding undefined `hass`, discard obsolete async
results, isolate failed children, and retain state and listeners after rebuilds.

## Installation

In HACS, enable beta versions and select `v0.4.0-beta.6`, then hard-refresh each
browser. The resource remains `tabbed-card.js`; both card types are in that file.
Do not load the upstream bundle or a separate editor bridge alongside this fork.

Manual packages include a matching optional `tabbed-card.js.gz` and SHA256 files
for both assets. When replacing an existing installation, replace both files
with the matching pair, or rename the old gzip to a recoverable backup before
replacing only the JavaScript. A stale sibling gzip can otherwise serve the old
bundle even after a hard refresh. Do not register the gzip as another resource.
See the attached INSTALL.md for installation and rollback.

## Validation and remaining acceptance

40 automated tests, TypeScript/build, local HACS packaging and privacy checks
passed. Isolated real Chromium checks cover eager and lazy modes at nine
container widths each, mobile geometry, tab switching and stable child instances.
Basic chart visibility with lazy loading is user-confirmed in Home Assistant.

Full live sidebar/mobile, brush/sync, all-tab, navigation, Sections and extended
lifecycle acceptance remains pending. The three-way cold/warm HA performance
comparison has not been measured; no performance percentage is claimed.
Publication does not update an existing Home Assistant deployment. Earlier
releases remain available for rollback. See the [grid validation](NATIVE_GRID_VALIDATION.md)
and [lazy-loading validation](LAZY_LOADING_VALIDATION.md).

# v0.4.0-beta.4

Fixes tab icons sitting lower than their titles on both desktop and mobile.
The slotted HA icon now uses a centered 24px flex box inside MWC's 24px icon
slot, removing the inline SVG baseline offset. The style is scoped to tab
header icons; icons inside child cards are unaffected.

Original, equal and dynamic tab widths, stacked icons, active colors and
indicators retain their existing behavior. No dashboard YAML changes are needed.
The beta.3 interactive preview and Bubble nested-editor safeguards remain intact.

## Validation and manual acceptance

The fix passed 20 automated regression tests, TypeScript/build checks and local
package validation. A real headless Chromium geometry check covers 18 combinations
of 360px/430px/1280px widths, original/equal/dynamic widths and horizontal/stacked
headers. It uses the compiled card, actual MWC components and a synthetic HA
icon matching HA's inline SVG host layout. The previous bundle reproduces an
approximately 2.5px offset; the corrected bundle has zero vertical center offset
in horizontal headers. Live HA/theme acceptance remains pending; publishing does
not update any HA deployment.

In HACS, enable beta versions, select `v0.4.0-beta.4`, then hard-refresh the browser
or clear its Home Assistant frontend cache. Back up the dashboard before testing.
Check icon/title alignment on both desktop and phone, including selected and
unselected tabs, then verify tab switching and the existing editor preview.

The card type and resource filename remain `custom:tabbed-card` and
`tabbed-card.js`. Existing fork installations need only update the bundle. Keep
the original plugin resource and independent editor bridge disabled. Earlier releases remain
available for rollback; restore a dashboard backup separately if configuration
was changed. See the attached INSTALL.md for installation and rollback details.
