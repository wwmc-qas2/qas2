# CORE development environment

Only synthetic accounts and test records are used here. The development bundle points to offline.invalid and cannot be merged as a live build. Do not replace the project URL or embed production keys. No database, role definition or live account is modified by these tests.

## Build and verification

Run these commands from the repository root with Python 3, Node 24 and JSZip 3 on NODE_PATH.

    python3 dev/core/build.py --check
    node dev/core/check.cjs
    python3 dev/core/training.py preview.html

The training build uses a local response fixture and disallows network connections. Sign in with demo01, demo02, demo03 or demo04 and the shared training password demo-only. These local identities map to Admin, Supervisor, User and Viewer respectively. Never use work credentials. Sign out or reload to clear the training session. Remote changes, external libraries, and account updates are unavailable. Never enter real credentials. For separate automated browser checks, install Playwright for Python with Chrome or Chromium and run python3 dev/core/browser_test.py.

Each JavaScript module is inlined into its marked block by build.py. Keep the CR splice outside these blocks. Reconcile upstream changes in the corresponding source before rebuilding. Run build.py and commit wwmc.html with its sources.

## Identity boundary

The development client uses password and refresh-token calls and expects a unique active server profile tied to the returned Auth ID. Access tokens stay in memory. No old local profile can restore a session. This development profile uses synthetic email aliases. It does not provision, migrate or reset employee credentials.

review-login.sql is a rollback-only profile and sample-read test for an empty Supabase sandbox. It refuses a populated CORE schema. It is not a migration for business tables. Real identity enrollment, storage and application policy verification, account administration and an independently tested rollback are separate release requirements. Preserve the employee permissions matrix. Never connect this fixture to live systems.

## Recovery

Run python3 dev/core/restore_check.py EXPORT.zip privately. It restores visible rows and referenced files to memory and checks integrity, counts, and references. Partial exports, corrupt bytes and missing files fail. It does not recreate server jobs, storage buckets, authentication or database policies. Browser exports exclude account passwords. Never commit exported records.

## Development checks

Use Node 24, Python 3 and a temporary dependency directory.

```sh
deps=$(mktemp -d)
npm install --prefix "$deps" --ignore-scripts --no-audit --no-fund jszip@3.10.1 @electric-sql/pglite@0.6.4 fake-indexeddb@6.2.4
export NODE_PATH="$deps/node_modules"
python3 dev/core/build.py --check
node dev/core/check.cjs
node dev/core/tests/database.cjs
node dev/core/tests/edge.cjs
node dev/core/tests/worker.cjs
node dev/core/tests/basic.cjs
node dev/core/tests/center.cjs
python3 dev/core/browser_test.py
```

The recovery test uses 399 distinct generated payloads. The session and 50,000-ticket checks measure client code with simulated responses. The database test runs the rollback script in memory using PGlite and a local identity adapter. It does not contact Supabase Auth. Browser automation checks top-level views and Operations at five widths with generated data. It needs Playwright and Chrome.

The Edge tests replace all fetch calls and create ephemeral test keys. The functions require the shared profile helper, a working identity RPC and explicit test origins. AI requires a configured provider key and model. Push requires a matching test subscription and test VAPID keys. No external delivery, provider billing or device compatibility is verified here. Keep real credentials and station records out of these checks.


## Base development build

Use the dependency setup above before running python3 dev/core/training.py CORE_Basic_Dev.html. This packages JSZip with its own license notice and embeds the additions under dev/core/basic. The optional center source stays parked outside this build. The deployment HTML, authorization helpers, database and staff accounts remain untouched.

The local adapter uses a separate sample store for each demo account. Supported training writes are browser-local. Retain the file and browser profile. Clearing browser storage deletes local changes. There is no upstream sync. A daily snapshot is taken on first access while the app is running. Backup exports the current snapshot and Test restore validates the last snapshot in memory. Embedded base64 attachments are checked. These snapshots contain only supported sample tables and never provision users. Do not enter live data.

Operations estimates require an initial state and recorded starts and returns. The estimate is for reconciliation only. Counter values stay separate. Daily brief uses logged events for the selected date. Review the imported rows before submission. Monthly totals count submitted activity items and display days covered. Changeover and issue reminders are internal. CR approval alerts and AI provider traffic are simulated or disabled. The numeric check is a review prompt, not an engineering validation. KKS results include a training diagram and an index lookup. No production drawing is bundled.

Development controls add XLSX export and print-to-PDF for selected tables. The sample application does not reproduce online-only document readers, external services or push delivery. Same-device backup timing depends on the page remaining open.

## Local development tools

Build with the training command above. Sign in with demo01 and demo-only. Search & tools is scoped to the existing demo administrator, with no edits to account policies. The local journal and replica use isolated browser storage. The report builder accepts dates, a section, search terms and columns and exports all matching rows. Search and equipment history use recorded identifiers and selected fields from supported sample tables. Opening the tools builds a cached index. Writes invalidate it. The UI pages results in groups of 25.

Use System health to pause the demo replica, change sample data and resume replication. Reconnection copies the latest local snapshot and verifies it, including after reload. This is a single-device simulation with no remote merging or external requests. The recycle bin supports single-row deletes via the local adapter, including deleted_at changes. It does not reconstruct linked files or reverse downstream actions. Reopen affected pages to refresh their caches. Audit history is local, mutable and summarizes long or structured values. The basic backup exports tables only. Demo limits apply exclusively to a synthetic DOT-1 reading and reset on reload. No plant setpoints, real-time protection, dispatch or staff access changes are included.

## Navigation build

Run the same local generator with CORE_Navigation_Dev.html as its destination. The home drawer, role-aware routes and quick actions live in navigation.js. The new register presents an additional local view above the original register, with six saved filters, optional columns, grouped evidence, priority updates and one-step undo. Its open-record shortcuts reopen details. They do not create independent edit sessions. Settings use the existing role helpers. Activity counts are based on loaded samples.

The library can preview synthetic text and local images. PDF preview uses a local blob and the built-in viewer when supported. Other file types use the existing download controls. A browser may offer file selection instead of the camera. Equipment links use recorded tags and identifiers. No station records or real drawings are included. No automated handover, Work Center integration, employee role changes, or deployment are part of this build.

## Two-phase development build

Build with python3 dev/core/training.py CORE_Phases_Dev.html after setting NODE_PATH as above. The original HTML is split into its 25 marked source blocks and reassembled in memory. The generator rejects changes to this round trip. For a disposable local editing tree, run python3 dev/core/modules.py /tmp/core-sources-new against a new directory. Do not commit generated files. Changes in that directory are separate from the project.

Use Alt K for commands, Ctrl K for search, and Filter & compare to open two independent lists. A desk edit keeps its own account-scoped local text draft. Only existing edit roles can edit supported fields on tickets, daily reports and documents. Previous values are retained for the last 120 supported edits per sample account. Version restore loads editable fields into a draft. Saving is explicit. Photos, workflow state and signatures are outside this comparison. Bulk edits are atomic in the local adapter and one immediate undo is available. Device storage is finite. Local backups of tables exclude drafts, preferences and history. No account, online sync, cloud notification or production changes.

Equipment links use identifiers contained in the records. The pump graphic is illustrative. Word previews extract text, Excel previews use saved cell values, and both have bounded size. No embedded macros, formulas or linked resources are executed. Use synthetic files only. Split view compares supported data lists, not separate copies of every original page.

For an additional local review install jsdom and fake-indexeddb in a temporary NODE_PATH and run node dev/core/tests/review.cjs CORE_Phases_Dev.html /tmp/core-controls.json. It enumerates rendered elements across screen states, including repeated and hidden controls, and checks simple handler references. It does not execute every action. Browser tests cover critical interactions with local sample data.
