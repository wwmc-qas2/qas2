# CORE development environment

Only synthetic accounts and test records are used here. The development bundle points to offline.invalid and cannot be merged as a live build. Do not replace the project URL or embed production keys. No database, role definition or live account is modified by these tests.

## Build and verification

Run these commands from the repository root with Python 3, Node 22 and JSZip 3.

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
node dev/core/tests/center.cjs
python3 dev/core/browser_test.py
```

The recovery test uses 399 distinct generated payloads. The session and 50,000-ticket checks measure client code with simulated responses. The database test runs the rollback script in memory using PGlite and a local identity adapter. It does not contact Supabase Auth. Browser automation checks top-level views and Operations at five widths with generated data. It needs Playwright and Chrome.

The Edge tests replace all fetch calls and create ephemeral test keys. The functions require the shared profile helper, a working identity RPC and explicit test origins. AI requires a configured provider key and model. Push requires a matching test subscription and test VAPID keys. No external delivery, provider billing or device compatibility is verified here. Keep real credentials and station records out of these checks.

## Work Center in the development build

Run `python3 dev/core/training.py CORE_Work_Center.html` and open the file in a regular browser profile. Work Center appears next to Overview. The generator embeds the local app, style and model files. The existing release bundle, staff accounts, authorization functions and database remain unchanged.

Use sample data only. Work Center records persist in IndexedDB in this browser profile. The four training accounts share committed records. Queues and read markers are keyed by training account. This is a simulation, without device-to-device or Supabase synchronization. Use the same browser profile and file path for both sides of a handover. Pending edits never overwrite a newer record. Compare the two versions and re-enter the correct change after reviewing it. Keep a copy of pending files before discarding a queued item. Browser data removal clears this sandbox. Existing CORE forms outside Work Center still use read-only responses.

- Admin sees the executive dashboard and before/after audit entries. The existing activity log and plant overview remain accessible.
- Pause sync, create a work order, resume and verify it appears once. Start and close it. A recurring PM generates its next order from the completion date.
- Submit a shift with open work orders and sign in as the recipient to acknowledge it.
- Register a sample document, send it to review, and use the other document editor to return or approve it. Each revision retains its own attachment and feedback. File limit is 5 MiB per revision, subject to local browser quota.
- Search includes local records and training data, filenames, revision comments, and contents of text, Markdown, CSV and JSON files. PDF and image contents are not indexed.
- Reports run on entry and changes for supervisors and admins while the training page is active. Weeks start Sunday in Riyadh. Data is limited to records dated or updated within the selected period. Previous periods generated on first use are reconstructed from available records. CSV exports stay local. There is no background server job or external messaging.
