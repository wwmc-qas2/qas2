# CORE review build

Work on the feature branch. Run python dev/core/build.py after editing overview.css, overview.js or storage.js and after the CR splice. Commit the sources and wwmc.html together. The inline build keeps single-file operation. Changes elsewhere in the page are retained.

- Run python dev/core/build.py --check and node dev/core/check.cjs with Node 22+ and JSZip 3.
- Run python dev/core/preview.py preview.html for a standalone simulation. Only synthetic data is used. The preview has no live integration.
- Legacy ST document labels remain searchable. Confirm equipment identity before any migration.
- Before release, compare main with the starting revision. Test the complete UI in an isolated project, verify database and object access, and rehearse restoration in a separate database. Check each manifest and reconcile record counts against the source. Do not commit exports or private data.
- A branch alone does not isolate Supabase. Never use the full application against production for test writes.

## Release gate

This branch uses core_verify_v1 via POST. It deliberately has no fallback to credentials in URL filters. Do not release it against an unprepared database. review-login.sql is for an isolated test database. An invoker function is a transport change only. Server-issued identity, full database and file policy enforcement, rate limiting and a tested account transition must be verified before production. Preserve the existing employee role matrix.

Each JavaScript source in this folder has one matching marker pair in wwmc.html. Keep the existing CR splice outside these blocks. Use build.py --check before and after bringing in changes from another checkout. Reconcile inline edits into the corresponding sources before building.

Use python dev/core/restore_check.py EXPORT.zip on a private machine to restore a checked archive in memory. The rehearsal validates row counts, attachment references, sizes and checksums. Partial archives fail the check. It does not recreate PostgreSQL policies, server jobs, authentication or storage buckets. Passwords are omitted from browser exports.

For browser tests install Playwright for Python with Chromium or use Google Chrome. Run python dev/core/browser_test.py. External traffic is intercepted. The generated preview and tests must never use production credentials.
