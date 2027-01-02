# Annex

Single-user self-hosted Zettelkasten web app — a clone of The Archive (zettelkasten.de). Full spec is in SPEC.md — read it before starting any work.

## Stack
- Backend: Node.js 24 + Fastify + TypeScript (run with `tsx`)
- Frontend: React 19 + Vite + CodeMirror 6 + Tailwind CSS + Zustand
- Notes: plain `.md` files on the filesystem — no database
- Auth: bcrypt password + HTTP-only session cookie
- Sync: Syncthing (VPS ↔ Mac) — not needed for local dev
- Production: DigitalOcean VPS, Caddy (HTTPS), PM2 (process manager)

## Local Dev

Terminal 1 — backend (auto-restarts on change):
```
NOTES_DIR=~/Documents/TestNotes SESSION_SECRET=devsecretdevsecretdevsecretdevsecret PORT=3001 npm run dev:server
```

Terminal 2 — frontend (HMR):
```
npm run dev
```

Open: http://localhost:5173
Vite proxies `/api/*` to `http://localhost:3001`

First-time setup (sets password):
```
npm run setup
```

## Key Rules
- `NOTES_DIR` is the canonical data store — never write note data anywhere else
- All file paths must be validated to stay within `NOTES_DIR` (path traversal prevention)
- `_annex.json` and `_trash/` are excluded from the note index
- Syncthing temp files (`*.syncthing`) must be excluded from chokidar and the index
- Session cookie must be `HttpOnly + Secure + SameSite=Strict`
- Never re-fetch the full note list on SSE events — update individual entries only

## Current Tasks
Work through these in order. Do not move to the next task until the current one is verified working. Test each change before marking complete.

- [x] Bug fix - When editing a document, if you go to preview, the text that shows up is the original text, before editing. When you go back to edit view, that "original" text shows up in the editor. If you edit that text, and trigger an auto-save, you can lose previous edits. Create tests, fix. Consider other possible cases and create tests, verify proper behavior, and fix any bugs.
- [x] Bug fix - Link drop down uses first H1 in document as title, not actual document filename. It should use the filename.
- [x] Keyboard shortcuts for text formatting in editor (Cmd+B bold, Cmd+I italic, Cmd+U underline, Cmd+K link)
- [x] Improve new note creation: show a title prompt dialog, name the file from the title, pre-populate template and header, add backlink placeholder at bottom
- [x] Right-click context menu on note list items: Rename, Delete
- [x] Remove the delete button from the toolbar / editor header — deletion is via right-click menu only
- [x] On edit, move the edited note to the top of the note list (sort by last modified, update in real time)
- [x] URL scheme for notes: update the browser URL as the user navigates (e.g. `/note/202401151432`), support browser back/forward button and iPhone swipe gestures for navigation history
- [x] Fix preview — ordered and unordered lists missing numbers and bullets (check CSS, ensure list styles are not reset)
- [x] Fix preview — show a formatted title derived from filename: strip the timestamp ID, convert to sentence case
- [x] Fix preview — standard header material (h1, h2, h3) should render with correct hierarchy and spacing
- [x] Feature - File list does not update if content updated in background and synced. File updates should trigger refresh of file list with latest files and sorting.
- [x] Bugfix - Searching for "a man needs to be needed" does not find a note with "A man needs to be needed" in the plaintext "title" metadata in a document.
- [x] Add an option to increase the line spacing in edit view.
- [x] When using a keyboard shortcut for text formatting, and you are inside a formatted region, it should toggle the formatting.
- [x] Need to fix the file creation - ask me when you get to it.
- [x] When renaming a file, it disapears from the file list.
- [x] Bugfix: URL scheme does not work for notes with a filename that does not have an id in front of it
- [x] Make block quotes plain text, not italic.
- [x] Update insert hyperlinks to give title as well, for example, if we are linking to the file 202501010101 Test note.md" it should create the link text Test note 202501010101.
- [x] control-n should not create a new file - I want to use keyboard navigation instead
- [x] File list should not scroll left and right on iphone
- [x] iphone editing: does not include autoxorrect, etc and should
- [x] Persist session through service restart


### Production Hardening
- [x] Rate limiting on login and password change endpoints (@fastify/rate-limit)
- [x] Account lockout after N failed login attempts (e.g., 5 failures = 15 min cooldown)
- [x] Graceful shutdown (SIGTERM/SIGINT handler to flush writes, close Fastify cleanly)
- [x] Automated backups (cron snapshot of NOTES_DIR — Syncthing is not a backup)
- [x] Atomic file writes (write to temp file then rename, prevent corruption on crash)
- [x] CSRF protection (token-based, defense in depth beyond SameSite cookie)
- [x] npm audit in CI or pre-deploy check
- [x] Structured log rotation (logrotate config via Ansible for PM2 logs, daily/14-day retention)
- [ ] External uptime monitor (UptimeRobot/Healthchecks.io hitting /api/v1/health) — manual setup required: sign up and monitor https://your-domain/api/v1/health
- [x] Disk space monitoring and alerting (health endpoint reports disk stats; hourly server-side warn log when free < LOW_DISK_WARN_PCT)
- [x] Response compression (@fastify/compress, gzip/brotli)
- [x] Static asset cache headers (long Cache-Control for hashed Vite assets)
- [x] PM2 config hardening (max_restarts, restart_delay, max_memory_restart, kill_timeout)
- [x] Post-deploy smoke test (Ansible asserts health response ok + public URL check when domain set)
- [x] Implement Snyk — using GitHub integration (snyk.io → connect repo); monitors dependencies, opens auto-fix PRs on new CVEs


## Current Status

- [x] Added external Markdown line links (`/note/<id>#L42`) with sign-in, browser navigation and same-note jumps that preserve unsaved edits (sys-ej8). Verified 39 focused Playwright checks, lint and build locally under Node 24. Deployed `cfd8e14` before Annex MCP `c8fd8c9`. Verified public assets against the clean build, six production-build browser checks with synthetic notes, and live match and range citations.

- [x] Added Go to Line on Cmd/Ctrl+G when Find in Note is closed (sys-it2). Verified Edit, Preview and Split with 42 focused Playwright checks, lint and build under Node 24. Deployed `eb7363d` and verified HTTPS health, anonymous API rejection and byte-for-byte matches for the public entry page, scripts and stylesheet against a clean build.

- [x] Escape clears search highlights in Edit, Preview and Split while keeping the note and results open. The next Escape deselects the note. Deployed `4635030` (sys-o0a). Verified lint, 39 focused Node 24 browser checks on rerun, HTTPS health, anonymous API rejection and byte-for-byte matches for the public entry page and its scripts and stylesheet against a clean build.

- [x] Upgraded the Annex VPS to 2 GiB RAM on January 1–2, 2027, preserving its one vCPU, original 10 GiB disk and public IP. Verified application health and Syncthing convergence, aligned Terraform with `resize_disk = false`, and confirmed the targeted plan required no further resize or disk change.

- [x] Enabled the separate, private [ChatGPT research companion](docs/chatgpt-annex-integration-plan.md) on the upgraded VPS. Verified 51 synthetic tests and 368 successful Annex health checks during the target-host rehearsal. The live MCP service reads the saved Markdown through a read-only mount with service-scoped group access. Verified all 650 eligible notes are readable and the existing excluded paths are inaccessible. Authenticated connector search, reading and bounded offline Python succeeded against the live corpus. Annex application code and its public endpoint were unaffected.

- [x] Standardized VPS note permissions for the optional Annex research companion on January 1, 2027. The 650 Markdown notes use mode `0640`, the note directory uses mode `2750` and a default ACL, and the dedicated `annex-mcp-read` group was created without members. Syncthing keeps permission bits local to the VPS for the notes folder. Verified group read and denied writes, repeated deployed Annex saves, and Syncthing creation, replacement and deletion in both directions using synthetic files. Both peers converged and Annex remained healthy. Updated Ansible provisioning, verified its syntax and ran the tagged permission tasks in check mode with zero pending changes.

- [x] Implemented and deployed Find in Note as `e5bb86c` on December 28, 2026. The hidden-by-default find bar supports incremental literal matching, match counts, wrapping keyboard navigation, unsaved edits, Edit/Preview/Split modes, and a mobile find button. Verified 297 API and unit tests and lint under Node 24, the clean production build and audit, and 271 of 272 browser checks on the full release run. The remaining multiline-image save test passed on two Node 24 retries alongside all five find tests (21 focused checks including setup). Verified all 144 deployed file hashes, the public entry page and bundles, HTTPS health, and anonymous API rejection.

- [x] Converted a user note from Org formatting to Markdown on December 28, 2026. Verified all five headings and eight emphasis spans. No application changes.

- [x] Updated the [ChatGPT integration overview](docs/chatgpt-annex-integration-plan.md) on December 27, 2026. Optional research tools are maintained separately from Annex. No application or deployment changes.

- [x] Fixed and deployed Quick Open on December 26, 2026. It searches filenames, Title metadata, headings, and IDs. Results prefer the metadata title and show the filename when it differs. Verified with 11 focused Playwright checks, 297 API tests, lint, and build. Confirmed the live search code, HTTPS health, and anonymous access rejection.

- [x] Implemented and deployed [automatic Git note history](docs/git-history-mvp-plan.md) on December 24, 2026. Verified a private baseline, idle and changed snapshots, SSH cloning, and Magit access. Tested interrupted staging, deletion, and recovery with disposable data on macOS and Debian. The history job runs independently of the application.

- [x] Updated automatic tab titles to prefer nonempty `Title:` metadata, followed by the first H1 and the filename. Deployed `2bd4c93` on December 23, 2026. Verified title changes from editor saves and background updates, 297 API and unit tests, ten relevant browser tests, lint, and build. Live health and anonymous access checks passed, and the deployed parser and public assets matched a clean Node 24 build. The deployment audit reported one low-severity minimatch advisory.

- [x] Fixed backlink labels to use the note filename, formatted the same way as the preview title. Deployed `8a076df` on December 1, 2026 after updating the locked development dependency `cross-spawn` to 7.1.2. Verified zero npm audit findings, 294 API tests, seven backlinks and preview browser tests, lint, and build. Public health, anonymous access controls, and the served entry page and assets passed verification.

- [x] Upgraded the VPS deployment CLI to npm 11.21.3 on November 26, 2026. Pinned the verified archive in Ansible and tested a clean production dependency install with the deployed lockfile, including native bcrypt. The npm CLI audit fell from 19 advisory matches to two moderate matches. Public health stayed green during the change.

- [x] Removed `SECURITY_AUDIT.md` from Git tracking and added it to `.gitignore`. The full report is available in the local checkout. GitHub `main` has the removal commit.

- [x] Upgraded the live PM2 daemon from 6.0.14 to 7.1.2 on November 26, 2026. Verified systemd restored Annex release `87e58c8`, the 45 installed Linux packages match the audited lockfile, and public HTTPS health and auth checks pass. Restricted PM2 home and saved process-list permissions and carried the directory protection into Ansible. The old package and process list are retained in root-only rollback storage.

- [x] Completed the VPS security follow-up on November 26, 2026. Reviewed retained exposure logs and deployed `87e58c8` through the artifact-only playbook. Moved the credential to mode `0600` private storage, rotated the session secret, introduced host-only production cookies, hardened session revocation and file boundaries, and moved new backups outside the Syncthing tree. Excluded legacy backup archives and disabled automatic folder acceptance on the VPS. Verified 294 API tests, 264 browser checks, local HTTPS, Linux fixture I/O, live service health, and Syncthing convergence. Recorded the global npm findings and separate Syncthing v2 and Debian 13 migration plans in `SECURITY_AUDIT.md`.

- [x] Hardened the live VPS and provisioning on November 26, 2026. Deployed matched-route authorization and disabled anonymous session persistence in `ba06586`. Patched Node and Caddy, rebooted to the updated Debian 12 kernel, verified separate admin access before revoking app sudo, restricted Caddy administration, and enabled rotation and daily update reporting. Aligned Terraform and UFW without a cloud change. Verified 271 API tests, 264 browser checks, HTTPS with synthetic notes through Caddy, post-reboot health and Syncthing, Ansible syntax, and a no-change Terraform plan. Debian 13 and the existing Syncthing v1 migration remain separate.

- [x] Consolidated production work and documentation on `main` (November 26, 2026): deployed dependency/session-store and editor fixes were already on main. Added the security audit history and integration/deployment plans while preserving production release notes. Unfinished Book Capture remains on `feature/book-capture`; this workspace now uses main.

- [x] Audited live VPS security against Terraform and Ansible (November 25, 2026): confirmed public encoded-path authentication bypass using a missing note ID, unrestricted app-user sudo, stale runtime/running kernel, anonymous session growth, missing log rotation, same-disk backups, local Caddy-admin access, and cloud/IaC sync-port drift. Documented evidence, working controls, limitations, and ordered remediation in `SECURITY_AUDIT.md`. No notes, packages, firewall rules, or service configurations changed; remediation remains pending.

- [x] Verified replacement DigitalOcean credential and completed read-only Terraform plan (November 25, 2026): SSH-key read succeeded with HTTP 200. Live plan reports 0 additions, 1 in-place firewall change, and 0 destroys; proposed changes add inbound TCP 22000 and UDP 21027 for Syncthing, retaining ICMP. Droplet has no proposed changes. Nothing applied.

- [x] Diagnosed DigitalOcean credential failure (November 25, 2026): no environment or auto-loaded Terraform variable overrides were present. The literal token in ignored `deploy.sh` was rejected directly with HTTP 401 by account, SSH-key, droplet, and firewall read endpoints. Credential values were withheld; replacement is required before cloud drift verification.

- [x] Reviewed Terraform currency (November 25, 2026): formatting and validation pass; scripts still match the saved Debian 12/512 MiB droplet shape, but saved firewall state lacks the declared Syncthing inbound rules. Live drift plan failed with DigitalOcean HTTP 401, so actual cloud drift is unverified. Local Terraform is 1.5.7/provider 2.79.0; provider lockfile is ignored. No infrastructure changes applied.

- [x] Remediated dependency advisories (November 25, 2026): updated compatible dependency resolutions and patched minimums; full and production-only npm audits both report zero vulnerabilities after clean installation. Adapted the file session store to @fastify/session's conditional-save contract with stale/revoked-session regression coverage. Verified 300 API tests, all 277 Playwright checks, lint, and production build on Node 24.22.3. No VPS deployment performed. See `SECURITY_AUDIT.md` for details.

- [x] Audited checkout dependencies (November 25, 2026): fresh npm scans found 23 affected entries overall (2 critical, 5 high) and 9 production entries (0 critical, 2 high). Documented package paths, exposure conditions, update targets, extraneous installed packages, and the local Node version mismatch in `SECURITY_AUDIT.md`. Dependency upgrades and VPS rescanning were not performed.

- [x] Completed live VPS version and update audit (November 7, 2026). Recorded the deployed dependency and global tool advisory scans, Debian LTS and kernel reboot status, third-party update gaps, and effective SSH, firewall, and sudo settings in `SECURITY_AUDIT.md`. The comparison initially exhausted VPS memory and triggered an automatic Annex restart, after which health was verified and analysis moved locally.

- [x] Released the focused multiline Markdown editor crash fix from `main` as `ada7b5d` (November 7, 2026). Verified 13 production-branch browser checks, lint, build, deployed public asset hashes, and the affected note loading in Safari with an empty JavaScript console.

- [x] Audited the application and deployment configuration (November 2026). Reproduced unauthenticated note reads and writes through local HTTPS Caddy, confirmed deployment would copy the private wrapper, and identified a legacy sudo grant that can persist on upgraded hosts. Recorded findings, checks, and remediation in `SECURITY_AUDIT.md`. Live VPS follow-up is recorded in the November 7 section of `SECURITY_AUDIT.md`. Security remediation remains pending.

- [x] Planned browser access to Codex on the Annex VPS (October 2026): `docs/workbench-deployment-plan.md` uses the existing Terraform, Ansible provisioning, Makefile, and `deploy.sh` methodology for the workbench/auth subdomains, Caddy and Authelia MFA, ttyd and tmux persistence, shared note permissions, resource checks, acceptance gates, and rollback. Live VPS inspection, implementation, and deployment remain pending.

- [x] Moved the standalone PDF library documentation to `~/src/pdf-library/` (September 2026), with updated document links. The directory contains `SPEC.md`, `IMPLEMENTATION_PLAN.md`, and `EVALUATION.md`; Git repository initialization, implementation, and deployment have not started.

- [x] Specified the standalone PDF library (September 2026): `../pdf-library/SPEC.md` defines requirements, portable identity/metadata, revision-consistent viewing, annotation saves, Syncthing conflicts, APIs, operations, and acceptance criteria. `../pdf-library/IMPLEMENTATION_PLAN.md` sequences feasibility gates through a real-library pilot for a separate repository. Implementation and deployment have not started.

- [x] Evaluated standalone PDF library options (September 2026): documented PdfDing versus a custom PDF.js application in `../pdf-library/EVALUATION.md`. Verified source-level metadata/page-link support, consumption-folder limitations, and a client save-failure indication issue. Recommended a standalone application for an Annex-style Syncthing folder workflow; no PDF library implementation or deployment yet.

- [x] Deployed dependency security release `91619c6` (November 25, 2026) from the production branch, excluding unfinished Book Capture. Verified 270 API tests, 264 browser checks, lint, build, deployed manifest/HTML/asset hashes, internal and public HTTPS health, normal unauthenticated API rejection, and zero production npm advisories. Previous app and dependencies retained at `/home/annex/.annex-deploy/rollback-91619c6`. Node remains 24.20.0; infrastructure hardening was outside this release.

- [x] Prepared focused dependency security release (November 25, 2026): ported dependency updates and session-store conditional-save support from `420e2aa`, excluding unfinished Book Capture code and its sharp dependency. Clean install and npm audit report zero vulnerabilities; 270 API tests, lint, and production build pass on Node 24.22.3. Deployment verification will be recorded after release.

- [x] Fixed editor crashes when notes contain multiline link destinations, titles, or image Markdown (November 2026). Multiline constructs retain editable source text, and five browser regressions verify opening, editing, and saving without JavaScript errors. Verified 13 production-branch browser checks, lint, and production build. Released as `ada7b5d` on `main` and deployed to https://annex.boxkitemachine.net. Verified hashes for 123 uploaded public assets, the public entry page and fixed bundle, healthy service after restart, and the affected note loading in Safari with an empty JavaScript console. Previous entry page and assets retained for rollback.

- [x] Fixed editor cursor jumps during background sync: incremental same-note updates preserve selection and undo history; refresh responses recheck current edits and ignore stale results. Conflicts cancel queued saves, and edits made during a save remain pending. Includes 12 browser regressions. Verified 51 production-branch Playwright checks, lint, production build, and npm audit (zero vulnerabilities). Released as `d6ed21f` on `main` and deployed to https://annex.boxkitemachine.net independently of the unreleased Book Capture branch. Verified all 116 uploaded files, public page/bundle hashes, healthy service after restart, and browser login rendering without JavaScript errors; previous entry page and assets retained for rollback.

[ Update this section as features are completed ]

- [x] Updated dependencies and transitive security fixes (September 2026), aligned development/provisioning with Node.js 24 LTS, migrated Fastify static headers and Vite types. TypeScript held at 6.0 for typescript-eslint compatibility. Verified build, lint, 269 API tests, production static-serving smoke, and browser suite (246/247 initially; dialog focus timing corrected and all 6 dialog/setup tests passed on rerun); npm audit reports zero vulnerabilities.

- [x] Server scaffold (Fastify, NOTES_DIR env, static serving, health check)
- [x] Auth (setup CLI, login route, bcrypt, session cookie, route protection)
- [x] File store + Notes API (CRUD + rename, path safety)
- [x] Frontend scaffold (login page, two-panel layout, theme CSS vars, Vite proxy)
- [x] Note list + editor (fetch list, CodeMirror on click)
- [x] Save (auto-save debounced + Cmd+S)
- [x] Search (Flexsearch index, /search endpoint, omnibar highlighting)
- [x] New / delete notes (ID gen, trash deletion, filename-from-first-line)
- [x] Wiki-links + tags (parser, editor autocomplete, clickable in preview, clickable tags in editor)
- [x] Preview mode (marked + DOMPurify, Edit/Preview/Split toggle)
- [x] SSE file watcher (chokidar, /events endpoint, useSSE hook)
- [x] Navigation (back/forward, Quick Open)
- [x] Conflict detection (etag, If-Match, 409 handling)
- [x] Tags modal + Backlinks panel
- [x] Settings panel (all options via PUT /config, live font size)
- [x] Org-like editor formatting setting (hide Markdown markers, heading body indent)
- [x] Delete button in editor pane + fixed deletion (apiFetch Content-Type fix)
- [x] Wiki-link autocomplete inserts note ID instead of title
- [x] Faded markdown formatting marks (##, *, _) with darker list/quote marks
- [x] Link decorations (inline links collapse with clickable text + expand icon, bare URLs clickable, hover tooltip)
- [x] Preview edit integrity (liveContent as single source of truth, ref-based sync)
- [x] Link autocomplete uses filename instead of H1 title
- [x] Text formatting shortcuts (Cmd+B/I/U/K)
- [x] New note dialog (title prompt, template with backlink placeholder)
- [x] Right-click context menu (Rename, Delete) on note list
- [x] Delete button removed from toolbar (context menu only)
- [x] Sort by last modified (edited notes move to top)
- [x] URL scheme for notes (/note/:id, browser back/forward, popstate)
- [x] Preview list styles (bullets and numbers restored)
- [x] Preview title from filename (timestamp stripped, sentence case)
- [x] Preview heading hierarchy (h1-h6 with distinct sizes and borders)
- [x] Background file sync (watcher detects external changes, SSE updates, note list refresh)
- [x] Case-insensitive search fix (Flexsearch limit increased for common-word queries)
- [x] Tag search filters by parsed note tags rather than matching untagged body text
- [x] Asset serving (GET /assets/:filename)
- [x] Reference/bibliography autocomplete (reference definitions + page citations)
- [x] Reference-key search and combined tag/reference search autocomplete
- [x] Add linting / code analysis
- [x] Lightweight service monitoring
- [x] Deploy tooling (Ansible provision + deploy playbooks, ecosystem.config.cjs, Caddyfile template)
- [x] Syncthing integration (Ansible provisioning, backend proxy API, Settings panel UI)
- [x] Polish (keyboard help overlay, error states, responsive layout)
- [x] Rate limiting on auth endpoints (login + change-password)
- [x] Graceful shutdown (SIGTERM/SIGINT → close Fastify, stop watcher)
- [x] Atomic file writes (temp file + rename)
- [x] PM2 config hardening (max_memory_restart, kill_timeout)
- [x] Response compression (gzip/brotli via @fastify/compress)
- [x] Static asset cache headers (1yr for hashed assets, no-cache for index.html)
- [x] npm audit --audit-level=high in deploy playbook (blocks deploy on high/critical)
- [x] Security audit high-severity remediation (block SVG serving/uploads, remove app-user passwordless sudo)
- [x] Security audit medium-severity remediation (restrict assets to media/, invalidate all sessions on password change)
- [x] `_annex.json` config cleanup (remove vestigial settings, prune stale keys, wire retained settings)


## Testing

Use test-driven development for any new feature or bugfix:
- **Backend**: Write vitest API tests first (`test/*.test.ts`). Run with `npm test`.
- **Frontend**: Write Playwright E2E tests (`e2e/*.spec.ts`) for UI behavior. Run with `npm run test:e2e`.
- Write the failing test, then implement the fix/feature, then verify the test passes.
- Choose the appropriate test level: vitest for API/logic, Playwright for UI interactions.
- **Always run the linter** (`npm run lint`) in addition to tests after making any change. Fix all warnings before considering a task complete.

## Standing Instructions

At the end of every session, update the Current Status checklist in this file to reflect what was completed.
