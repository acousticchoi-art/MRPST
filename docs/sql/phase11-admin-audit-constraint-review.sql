-- REVIEW ONLY, not a production migration.
-- Live read-only inspection confirmed this validated constraint allows only
-- user_profile, user_role, department. New atomic RPCs require three more types.
-- Verify existing audit types and permission policies again before any approved release.
begin;
set local lock_timeout='4s';
set local statement_timeout='30s';
alter table public.admin_audit_log drop constraint admin_audit_log_entity_type_check;
alter table public.admin_audit_log add constraint admin_audit_log_entity_type_check
 check (entity_type in ('user_profile','user_role','department','student_account','student_card_photo','student_id_card'));
commit;
-- Run on isolated synthetic schema only for now. No change to audit RLS, action check,
-- existing rows or grant. Rollback to original constraint would reject new audit rows:
-- do not delete them to roll back; prepare a compatible rollback plan.
