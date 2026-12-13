# Maintained fork

Upstream: https://github.com/kinghat/tabbed-card

Baseline: `41ce3d7ee4443b4d1d88d941ebd4cdc66f8375d5` (main, based on stable v0.3.3).
The upstream package.json still said 0.1.0; this fork's first candidate is
`0.4.0-beta.1`. This is a fork candidate, not an upstream release.

`origin` points to SeanChengN/tabbed-card; `upstream` points to kinghat/tabbed-card.
The `fix/native-visual-editor` branch contains the upstreamable editor change.
Fork-only layout/preview features and CI changes are separate commits on main.
To sync, fetch upstream, review its changes in a branch, run validation, then
merge deliberately. Never automatically overwrite the maintained branch.

The tab-width controls and editor selection indication take design inspiration
from Orbit Cards' Deck Card (https://github.com/Andyblac/Orbit-Cards/wiki/Deck-Card).
No Orbit source code or assets are copied. The original MIT LICENSE is retained.
Any future copied MIT code must retain its original copyright/license notices.

## Local validation

Use Node 22 or later and the packageManager version declared in package.json.
Run `pnpm install --frozen-lockfile`, `pnpm test`, `pnpm build` and
`pnpm check:hacs`. `pnpm dev` serves `/dev/` as an isolated synthetic playground;
the playground stubs HA card editors and never connects to a home or calls
device services. It is a UI smoke environment, not proof of live HA acceptance.

`pnpm package` writes the candidate JavaScript, SHA256 and provenance manifest
under artifacts/. No GitHub release, tag or HA deployment is created by it.
The manual Build candidate workflow provides the same package with a three-day
artifact retention. Validate uses pull requests/manual dispatch without nightly
or duplicate push builds.

The fork tracks the single `dist/tabbed-card.js` installable so HACS can validate
its repository structure before the first release exists. Rebuild and include
that file whenever runtime source changes. CI verifies that a fresh build
matches it. Other build output remains ignored; tracking this candidate is not
a GitHub Release or approval to switch HA resources.

After independent acceptance, manually run Prepare draft release on `main`,
enter the exact package version tag and confirm the acceptance checkbox. It
reruns tests/build/package checks and prepares a draft with bundle, SHA256,
provenance, license and install instructions. Review that draft before publishing
it in GitHub. The workflow is never triggered by a push, tag or schedule and
has not been run as part of this candidate preparation.

## Candidate installation and rollback

The local `0.4.0-beta.5` candidate adds the native responsive grid and lifecycle
fixes. It is not published in HACS. Its separate P0/P1 implementation and local
validation are described in [NATIVE_GRID_VALIDATION.md](NATIVE_GRID_VALIDATION.md).

Keep the currently accepted dashboard running while evaluating the candidate
in a separate HA test instance or isolated playground. Before any later HA
switch, back up the latest resource list and dashboard configuration. Replace
the original resource with the candidate resource, retaining a cache-busting
version query. Disable any separately installed editor bridge at the same time.
The fork and original register the same elements and must never be loaded together.

For manual installation after approval, copy the candidate bundle to
`/config/www/tabbed-card/tabbed-card.js` and register
`/local/tabbed-card/tabbed-card.js?v=0.4.0-beta.5` as a JavaScript module.
Existing `type: custom:tabbed-card` YAML is retained. Once a release is explicitly
approved and published, the fork can be added as a HACS custom dashboard repository.
No beta release is promised to be available in HACS before publication.

Published prereleases can be selected in HACS by enabling beta versions. After
updating, hard-refresh each browser or clear the Home Assistant frontend cache.
The beta.4 release is available for manual acceptance; publication does not
mean it has passed live Home Assistant testing or update an existing deployment.

Rollback restores the previous resource URLs (including the editor bridge if
previously used) and reloads the browser. Restore dashboard configuration only
if it was changed, preserving any later unrelated user edits. Move retired
local assets into a recycle directory; do not permanently delete them.

## Acceptance checklist

- Desktop and 360/430px phone layouts, dark/light themes and keyboard controls.
- Original/equal/content-fit tabs and a long tab list that must scroll.
- Navigate nested title/content cards; edit, cancel, save and reopen.
- Unknown styles and picture-element lighting masks survive form/YAML edits.
- Add/copy/remove/reorder tabs and cards; explicit default selection stays valid.
- Only editor previews follow and outline a selection. Closing the editor clears
  it. Native hui-card descendants can be outlined individually; opaque custom
  containers fall back to outlining the tab surface.
- Unsupported child cards retain HA's YAML fallback. The candidate is not
  independently accepted merely because the earlier editor bridge was accepted.
