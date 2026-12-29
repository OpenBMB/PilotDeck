# Production OBS release synchronization

Only main can use the obs-release Environment. Daily Release invokes this reusable
workflow immediately after GitHub publication and passes its exact release tag.
This does not depend on a `release.published` event from `GITHUB_TOKEN`.
Manual dispatch publishes the
latest formal release resolved at run start. Daily 03:30 Beijing scheduling
requires repository variable OBS_SYNC_ENABLED=true, initially false. Keep
OBS_RETENTION_ENABLED and OBS_DELETE_CHECK_ENABLED false; deletion permission
is not required to upload assets or overwrite the latest pointer.

All assets are locally verified before broker credentials are requested. The
gate requires five payloads, two blockmaps and four compatibility YML files
derived from `release.json`. OBS repair also accepts a complete historical set
of ten payloads and eight feeds with any required blockmaps (`--allow-legacy`).
Every asset, including ZIP, YML, JSON and checksums, is mirrored.
Missing YML aborts before credentials or upload; it is never silently omitted.
The production entry reuses the tested AWS runner, virtual-host settings and seekable
temporary-file readback. Up to two assets are read back in parallel. Uploads and
latest-pointer operations stay serial. All operations share the shorter of
50 minutes and the remaining credential lifetime minus two minutes.
Listing, backup and readback can run up to three CLI attempts on timeout or
client/network failure. Each attempt has at most five minutes. The entire read
operation, including five- and ten-second backoffs, has at most fifteen minutes.
The runner never automatically repeats production writes. Each upload attempt
has at most five minutes.
Uploads copy missing assets individually and skip byte-verified objects regardless
of local timestamps. After a timeout or transient upload failure, the job lists
the version directory again and verifies newly visible objects before retrying
the missing asset once. A retry shares the original job and credential deadline.
All object names, sizes and full content must pass before latest publication.
No delete operations are used. Branch push/PR CI only runs credential-free tests;
it cannot enter the production job or publish a pointer.
PR tests run only for OBS Python or OBS workflow changes. Generic release and
installer changes use their own verifier tests; production synchronization still
verifies the pinned release assets before requesting credentials.

Runs serialize with repair jobs. A delayed older tag cannot replace a newer
pointer. Existing version objects must already match the pinned release bytes;
identical partial uploads can resume, but conflicting content requires a new
release revision. GitHub is visible while OBS synchronizes. Desktop download
readiness checks and same-version fallback handle that interval.

PilotDeck/latest.json keeps the website contract: tag, published_at and assets
with name, size and public OBS url. It lists DMG, EXE and DEB installers.
Historical versions can also include RPMs. ZIPs remain in the version directory
and full `release.json` for updates.
The prior pointer is backed up before writes;
the new JSON is written with application/json and no-store then read back.
resolved-release.json, previous-latest.json, published-latest.json and logs are
retained in the obs-production-sync artifact for 30 days. Logs never include
credentials or raw AWS service errors.

## Activation acceptance

After normal PR review and merge, dispatch release-to-obs.yml on main twice.
Record the pinned tag in each run; if a new formal release appears between runs,
repeat until two successful runs cover the same tag. Confirm exact release names,
sizes and content, then confirm the public website version and all installer
URLs with read-only requests (do not emit download telemetry). Only after this
acceptance set OBS_SYNC_ENABLED=true. Record both run links and elapsed times.

If publication or website acceptance fails, keep scheduling disabled. Inspect the
current pointer and obtain fresh broker credentials, then restore the first run's
previous-latest.json to PilotDeck/latest.json using the same S3 virtual-host
settings, JSON content type and no-store policy. Read back and compare the saved
JSON, and confirm the website returns the old tag. Do not delete version assets.
Do not report production acceptance complete before these live checks pass.
