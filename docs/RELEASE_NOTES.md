# v0.4.0-beta.6 local candidate (unpublished)

Adds `options.lazyLoad: true` and a visual-editor checkbox. The default stays
eager. Lazy tabs create once on first visit, share pending async work, reuse
cached instances and retain state propagation to every created tab. Preview
selection can load an unvisited target. Hidden cards are not destroyed.

Candidate packages now include a matching optional `tabbed-card.js.gz`, its
SHA256 and manifest hash. Installation guidance explains why a stale sibling
gzip can serve an older version after replacing only the JavaScript.
See [P2 validation and remaining live checks](LAZY_LOADING_VALIDATION.md).

# v0.4.0-beta.5 local candidate (unpublished)

Adds `custom:tabbed-card-grid` in the same resource, with container-width
responsive columns and full-row children. The visual editor supports grid
settings and spans while preserving nested navigation, unknown fields and
Bubble popup editing protections. Layout changes reuse business-card instances.

Separately fixes child lifecycle handling: no undefined `hass`, stale async
results are discarded, failed children remain isolated, and rebuilt references
receive state and listeners. Direct tab children are still eager; lazy loading
is deferred until P0 acceptance.

32 regression tests, TypeScript/build, local HACS packaging and real Chromium
grid geometry passed. Live HA/Sections compatibility and HA chart-performance
comparisons are pending. This candidate has not been pushed, published or
deployed. See [validation and remaining acceptance](NATIVE_GRID_VALIDATION.md).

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
