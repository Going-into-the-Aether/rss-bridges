# Changelog

## Unreleased

### 2026-12-26

- Removed repeated rules and the tool list from `AGENTS.md`.

### 2026-12-25

- Made the Tidings status list each record it cannot map in `sources.<name>.skippedRecords`, as The Christadelphian status does. Before, the record vanished and the status looked healthy. If no Tidings record is usable, the feed now returns a `502` instead of an empty feed. The Tidings importer prints the skipped records.
- Made both adapters skip a record with a missing or invalid date. Before, the item had `Invalid Date` as its `pubDate`.
- Stopped decoding titles twice, so a title that shows a literal `&lt;` keeps it.
- Kept a name suffix such as `Jr.` with its name. Before, it became a second author.
- Kept commas inside `srcset` image URLs. Before, such a URL was split in two.
- Made `npm run sync:tidings-authors` stop when a Tidings source fails, and format the file it writes.
- Made `run-with-timeout.mjs` stop its command when the runner itself gets `SIGTERM`, `SIGINT` or `SIGHUP`. Before, the command kept running with no time limit.
- Removed the snapshot publisher's "unchanged" exit, which could never run, and corrected the README: every run commits and pushes.
- Removed the `TIDINGS_PAGE_FALLBACK_LIMIT` setting and the page lookup behind it, which was always off, and the unused `build:info` script. Merged copied code in the Worker, the adapters and the tests. The feeds do not change.

### 2026-12-24

- Made The Christadelphian status report `ok: false` and `partial: true` when its snapshot is a day old or older. The feed still serves the posts. Before, a stopped snapshot publisher looked healthy.
- Added tests that each feed and status route returns an uncached `502` when every source is down.
- Added `docs/end-to-end-check.md`, the steps to run the Worker locally and check both feeds.
- Renamed `AGENT.md` to `AGENTS.md`, the name Codex and Claude Code load by themselves, and removed the rule against renaming it.

### 2026-12-23

- Made a reviewed Tidings byline carry over when Tidings moves an item from `/magazine/` to `/articles/`, so the item keeps its author.
- Added the visible bylines for 12 recent Tidings items, so they show their real authors and the Tidings status can report `ok: true` again.
- Made The Christadelphian adapter skip a post it cannot map, such as one with no usable body, instead of failing the whole feed. The status route lists each skipped post in `sources.posts.skippedRecords` with its ID, URL and reason. The feed still fails if no post is usable.
- Updated `domutils` to 4.1.2 and `@types/sanitize-html` to 2.16.2 in the lockfile, which clears six high-severity denial-of-service advisories. Only installed versions change.
- Documented how to add an adapter in the README, from checking the source to subscribing in Reader.
- Pointed `AGENT.md` at the adapters folder instead of naming one adapter.

### 2026-12-21

- Added the MIT License for the code. Publisher content in the feeds, test fixtures and `data` branch is not covered.
- Added `CODEOWNERS`.

### 2026-10-18

- Resolved visible Tidings bylines for split italic signatures and CBMA role signatures, so recent items no longer fall back to the publication author and the feed health check reports ok.
- Added verified exact-URL bylines for four items signed only with a closing italic name, and for two collective pages. A closing italic line alone is never taken as an author, because it cannot be told apart from a publication title.
- Let an empty author override mark a reviewed page with no byline as exempt from author health failures.
- Made the snapshot publisher remove its data worktree on every exit. Under errexit, zsh skips the EXIT trap when a function fails, so a rejected push had left the worktree registered and blocked later runs.
- Report cleanup failures to stderr, run cleanup on TERM, INT and HUP, and remove a stale snapshot worktree left by an earlier run before reusing the data branch.

### 2026-10-12

Relates to Going-into-the-Aether/UAH#2644.

- Added a stable CalVer milestone policy while preserving package scaffolding and separate data snapshot publications.
- Added uncached `/build-info.json` source and Cloudflare version identity without authentication, feed retrieval, or cache access.
- Generate ignored build provenance through Wrangler's custom build, report local dirty sources truthfully, and reject Git failures or dirty release preparation.
- Added provenance and endpoint tests plus release evidence, inspection, and recovery instructions.

### 2026-08-30

- Routed unattended snapshot commits through an explicit caller-supplied signing wrapper so scheduled publication does not depend on an interactive signing agent.
- Removed the deleted operator note from reachable public branch history and retired stale topic branches that retained it.
- Removed the scheduled snapshot job's credential dependency for public data-branch fetches while retaining bounded execution and supervised pushes.

### 2026-08-29

- Reconcile every accepted Reader save by exact document ID and report retained, rejected, and missing outcomes without trusting stale aggregate pagination.
- Resolve relative article-body links and image candidates against the publisher origin, preserve fragment links, and add bounded Reader save retries with canonical-URL failure reporting.
- Report unresolved Tidings author URLs and mark diagnostics partial when publication-level fallbacks exceed the configured threshold.
- Strip XML 1.0-forbidden control characters from RSS text and full-content CDATA while preserving valid Unicode.
- Detect rolling Tidings underfill after cross-source deduplication, fetch additional pages when available, and report why the configured target still cannot be reached.
- Bounded scheduled snapshot Git operations and terminate their complete process groups when secret-backed transport hangs.
- Transitioned the Tidings production feed from its completed January 2025 bootstrap to the newest 200 rolling items.
- Cached feed diagnostics under canonical status keys to prevent monitoring traffic from amplifying upstream requests.

### 2026-08-28

- Added WordPress REST endpoint failover when Cloudflare Worker egress receives an HTML interception response.
- Added an approved six-hour GitHub data-branch relay for Cloudflare environments blocked by the publisher origin.
- Moved snapshot refresh execution to a scheduled macOS host after GitHub-hosted runners also received HTTP 403 from the publisher.

### 2026-08-27

- Added a combined full-content theChristadelphian.com blog adapter with The Christadelphian/Faith Alive source categories, complete public backlog bootstrap, featured images, safe author fallback diagnostics, and a Reader Later importer.
- Deployed the Tidings adapter to `feeds.atwood.fyi` with 283 bootstrap items and zero author fallbacks.
- Added sanitized full article HTML to both RSS item `description` and `content:encoded` for Reader compatibility.
- Added a dry-run-first, URL-idempotent Readwise Reader historical importer with full metadata, rate limiting, and Later as its default destination.
- Reconciled the historical import to all 283 canonical URLs and documented Reader's stale-pagination limitation.
- Removed local agent, automation-template, and Git-hook configuration from public tracking. Retained portable formatting and repository configuration.

### 2026-08-26

- Added the reusable TypeScript Cloudflare Worker and first Tidings.org adapter.
- Added a January 1, 2025 historical bootstrap, rolling-200 mode, explicit edge caching, partial-source handling, and JSON diagnostics.
- Added Reader-facing RSS metadata including displayed single and multiple authors, excerpts, canonical links, stable GUIDs, publication dates, and images.
- Added a generated historical author index covering all 72 records whose REST content did not expose a reliable byline.
- Added automated unit and live integration coverage, Husky/lint-staged checks, and destructive-git guardrails.
