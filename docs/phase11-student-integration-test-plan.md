# Phase 11-8 — integration test gates (not executed)

## Verified environment
- Production project ACTIVE_HEALTHY in ap-southeast-2; branch list only default main, marked MIGRATIONS_FAILED. This is branch metadata, not a diagnosis of production outage. Investigate migration history separately, do not reset/rebase/merge production to clear it.
- Existing admin-manage-user Edge function ACTIVE, version 13, verify_jwt true.
- Production 47 active students, zero linked students, one student-role account. Three proposed issuance RPCs absent; private reservation table absent.
- Review branch StudentLoginForm still signs in using email/password. Existing Next server proxy forwards authenticated requests to live Edge function; neither proxy nor reviewed Edge code calls reserve/finalize. A Vercel Preview alone is NOT an isolated Auth/database environment.
- Previous 11 synthetic model tests and successful Next build are not integration tests.

## Prerequisites
1. Establish a disposable local Supabase stack using synthetic records, or separately approved nonproduction project with verified costs. Never point test preview at production Supabase. Verify URL/project refs and Auth issuer before any write; no production student data or credentials in fixtures.
2. Choose and validate school-controlled authentication identifier scheme; use stable student UUID mapping, not mutable student number. Student number must be resolved privately with non-enumerating responses and rate limits; retain existing staff flow and actual contact email. Test Auth identifier acceptance, no email delivery to unverified aliases, safe reset and unique passwords.
3. Implement server-only issuance operation reservation, token gate, trusted app metadata, atomic finalization, status check and manual reconciliation. Existing draft requires work; no automatic release/deletion of ambiguous reservations. Replace old create_student path before testing. No service-role key in frontend, logs, or browser.
4. Review student privacy and academic-status policies; confirm timetable cross-group assignments and active-term dates with school. Keep data changes separate.
5. Build synthetic tests and run actual SQL, Edge and browser end-to-end tests before approving production.

## Required isolated test matrix (all NOT RUN)
| ID | Scenario | Pass condition |
|---|---|---|
| T01 | Issue for active unlinked fixture student | exactly one Auth user, student role, profile, linked student, matching library member and audit event |
| T02 | Student number login, then sign out/relogin | own portal only; session clears; staff login unaffected |
| T03 | Invalid number/password, unknown number | generic error; no identity leakage; rate limit |
| T04 | Two simultaneous issue requests and replay | one Auth identity, no duplicate or orphan; replay returns existing status |
| T05 | Lost reserve/create/finalize response | reconcile exact operation; no automatic duplicate create or deletion |
| T06 | Inject failure at each database write | no partial business rows; Auth-only state denied access; recovery documented |
| T07 | Existing library number collision | no overwrite or unrelated member transfer |
| T08 | Student status changes during issuance | reject nonactive finalize, preserve existing records |
| T09 | Two linked student fixtures plus anonymous/unlinked/inactive roles | only own permitted data; no other rows or sensitive contact fields |
| T10 | Attempt grade/role/profile-active mutations | denied at server and database; staff regression checked |
| T11 | Known timetable/grade fixtures and missing dates | correct own cohort with confirmed exceptions, blank grades not zero, historical and loan data preserved |
| T12 | Wrong actor/metadata/operation/identity | reject all; service-only RPC grants verified |
| T13 | Password reset and account reissue | verified identity; no real email sent to aliases; recovery no duplicate accounts |
| T14 | Mobile slow/unstable network and language switch | usable responsive screens; clear error/retry; no duplicate issue |
| T15 | Backup and before/after verification | preserve student, enrollment, grade, financial data; review rollback procedure |

## Release gate
Do not merge/deploy or issue real accounts until implementation and all applicable integration tests are complete and school approval recorded. First pilot with one consented/verified student after approved production release, then staged rollout. Test environment setup is blocked by no existing separate project and no approved additional paid resources. Local isolated stack is a possible no-additional-cloud-cost route, not configured or tested here.
