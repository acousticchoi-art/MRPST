# Phase 11-17-3 — student services release order (review only)

2026-12-02 read-only production preflight confirmed public.students, public.library_members, mrpst_private, mrpst_can_manage_module(uuid,text), mrpst_is_active_user(uuid). No student-card-photos bucket, private student_id_cards or student_account_issuance_review table found. Audit compatibility draft a3f85c6 exists. User elected to skip independent test database setup; this does not constitute a successful integration test or permission to release.

Dependency order (not an execution authorization):
1. docs/sql/phase11-student-audit-compatibility-review.sql.
2. docs/sql/phase11-student-account-reservation-review.sql (requires approved login identity policy, Auth/Edge reconciliation and verified service-role permissions; may be released independently only after its own gates).
3. Provision student-card-photos through Storage API as private, JPEG only, max 153600 bytes; no broad client read/write policies; verify service access and anonymous/authenticated denial. Establish photo retention and restore plan.
4. docs/sql/phase11-student-id-card-storage-review.sql.
5. docs/sql/phase11-student-card-admin-status-review.sql.
6. docs/sql/phase11-student-own-card-review.sql.

Keep phase11-student-timetable-review.sql separate: it replaces the existing portal RPC and has school policy dependencies. Compare against current portal definition before any change. Do not run review drafts blindly or concatenate their transactions. Convert to reviewed migrations, verify schema/function signatures and grants, capture backups and rollback plan before production approval. No destructive rollback or audit deletion.

Keep local-only gates unchanged until verified Auth/Storage/RPC integration, security review, recovery of lost responses, approved account identity/reset policy, official card export, and mobile usability are addressed. Existing notes in phase11-student-services-integration-review.md remain applicable. No production writes or deployment performed in this step. Independent test DB skipped; runtime integration remains unverified.
