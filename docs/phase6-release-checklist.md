# Phase 6 release gate — 2026-12-01

Review commit 6fac500aca1534f37997a24405c3112d74ea2cf2 Preview READY. Production remains 7a5b71c046cce6e80c0de7d764a8cc309ec71c16. Read-only database check: 47 active students, none have a nonblank contact email, none linked to Auth; one active student-role account, zero matching student emails, zero linked library members. Neither proposed atomic RPC is installed.

Do not mark student portal operational or create/link real accounts yet.

- [ ] Complete durable operation reservation and Edge Function integration; verify ambiguity recovery without duplicate Auth creation or unsafe deletion.
- [ ] Reconcile Phase 4 authorization changes with service-role module checks and student privacy rules.
- [ ] Test SQL and Auth flow in an isolated disposable environment; exercise concurrent requests, timeouts after commits, audit errors, inactive callers, incorrect ownership, and direct API permissions. Existing mock test and Preview build do not establish this.
- [ ] Verify actual current-term class assignments, exception enrollments, and school-approved semester dates; preserve historical timetable.
- [ ] Obtain verified login email and student identity for one consenting test student; contact email need not equal login email. Do not infer ownership of the existing unlinked account.
- [ ] After release approval and backup, issue one account; verify correct student profile, only own grades and loans, correct timetable, sign-out, password change, and unauthorized cross-account reads.
- [ ] Test using Myanmar mobile data on actual devices, including slow connection and interrupted requests.
- [ ] Expand to remaining verified students only after pilot passes.

No production data, SQL, Auth accounts or Edge Function deployment changed in phase 6. Review branch code and SQL drafts remain unmerged. Actual student linkage and full integration verification are blocked, not complete.
