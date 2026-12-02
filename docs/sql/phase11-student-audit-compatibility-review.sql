-- REVIEW ONLY. Do not execute against production until release approval.
-- Verified production constraint on 2026-12-02: department, user_profile, user_role.
-- Existing 33 audit rows use only those types. Preserve every row and the action constraint.
-- This extends the allowed entity types for the three existing student service RPCs.
-- It does not grant access, create students, change RLS, or enable production routes.
BEGIN;
SET LOCAL lock_timeout = '3s';
ALTER TABLE public.admin_audit_log
  DROP CONSTRAINT admin_audit_log_entity_type_check,
  ADD CONSTRAINT admin_audit_log_entity_type_check
    CHECK (entity_type IN ('user_profile', 'user_role', 'department',
                           'student_account', 'student_card_photo', 'student_id_card'));
COMMIT;

-- Read-only post-application verification (run separately after approval):
-- SELECT conname, pg_get_constraintdef(oid) FROM pg_constraint
-- WHERE conrelid = 'public.admin_audit_log'::regclass AND contype = 'c';
-- SELECT entity_type, count(*) FROM public.admin_audit_log GROUP BY entity_type;
-- Rollback must preserve audit evidence: do not restore the old constraint if any
-- new entity types have been recorded. Never delete audit records to force rollback.
