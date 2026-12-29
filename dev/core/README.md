# CORE development environment

Only synthetic accounts and test records are used here. The development bundle points to offline.invalid and cannot be merged as a live build. Do not replace the project URL or embed production keys. No database, role definition or live account is modified by these tests.

## Build and verification

Run these commands from the repository root with Python 3, Node 22 and JSZip 3.

    python3 dev/core/build.py --check
    node dev/core/check.cjs
    python3 dev/core/training.py preview.html

The training build uses a local response fixture and disallows network connections. Choose Admin, Supervisor, User or Viewer. Sign out or reload to return to the selector. Remote changes, external libraries, and account updates are unavailable. Never enter real credentials. For separate automated browser checks, install Playwright for Python with Chrome or Chromium and run python3 dev/core/browser_test.py.

Each JavaScript module is inlined into its marked block by build.py. Keep the CR splice outside these blocks. Reconcile upstream changes in the corresponding source before rebuilding. Run build.py and commit wwmc.html with its sources.

## Identity boundary

The development client uses password and refresh-token calls and expects a unique active server profile tied to the returned Auth ID. Access tokens stay in memory. No old local profile can restore a session. This development profile uses synthetic email aliases. It does not provision, migrate or reset employee credentials.

review-login.sql is a rollback-only profile and sample-read test for an empty Supabase sandbox. It refuses a populated CORE schema. It is not a migration for business tables. Real identity enrollment, storage and application policy verification, account administration and an independently tested rollback are separate release requirements. Preserve the employee permissions matrix. Never connect this fixture to live systems.

## Recovery

Run python3 dev/core/restore_check.py EXPORT.zip privately. It restores visible rows and referenced files to memory and checks integrity, counts, and references. Partial exports, corrupt bytes and missing files fail. It does not recreate server jobs, storage buckets, authentication or database policies. Browser exports exclude account passwords. Never commit exported records.
