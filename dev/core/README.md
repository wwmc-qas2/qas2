# CORE review build

Work on the feature branch. Run python dev/core/build.py after editing overview.css, overview.js or storage.js and after the CR splice. Commit the sources and wwmc.html together. The inline build keeps single-file operation. Changes elsewhere in the page are retained.

- Run python dev/core/build.py --check and node dev/core/check.cjs with Node 22+ and JSZip 3.
- Run python dev/core/preview.py preview.html for a standalone simulation. Only synthetic data is used. The preview has no live integration.
- Legacy ST document labels remain searchable. Confirm equipment identity before any migration.
- Before release, compare main with the starting revision. Test the complete UI in an isolated project, verify database and object access, and rehearse restoration in a separate database. Check each manifest and reconcile record counts against the source. Do not commit exports or private data.
- A branch alone does not isolate Supabase. Never use the full application against production for test writes.
