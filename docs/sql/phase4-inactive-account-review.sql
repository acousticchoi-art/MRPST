-- REVIEW ONLY: isolated regression testing and release authorization required.
-- No account status, role assignment or business record changes.
-- Keep own profile SELECT accessible so the application can read is_active
-- and display an inactive-account message. Restrict cross-profile reads,
-- profile edits, role reads, permission reads and internal departments.
begin;
set local lock_timeout = '4s';
set local statement_timeout = '30s';

alter policy "Users can view own profile" on public.user_profiles
using (user_id = (select auth.uid()) or
  ((select public.mrpst_is_active_user(auth.uid())) and
   (select public.mrpst_has_role(auth.uid(),'super_admin'::public.mrpst_role))));

alter policy "Users can update own profile" on public.user_profiles
using (user_id = (select auth.uid()) and (select public.mrpst_is_active_user(auth.uid())))
with check (user_id = (select auth.uid()) and (select public.mrpst_is_active_user(auth.uid())));

alter policy "Users can view own roles" on public.user_roles
using ((select public.mrpst_is_active_user(auth.uid())) and
  (user_id = (select auth.uid()) or (select public.mrpst_has_role(auth.uid(),'super_admin'::public.mrpst_role))));

alter policy "Users view own module permissions" on public.user_module_permissions
using ((select public.mrpst_is_active_user(auth.uid())) and user_id = (select auth.uid()));

alter policy "Authenticated users can view active departments" on public.departments
using ((select public.mrpst_is_active_user(auth.uid())) and
  (is_active or (select public.mrpst_has_role(auth.uid(),'super_admin'::public.mrpst_role))));

-- Application follow-up: review the generic Supabase REST/function proxy.
-- Its initial guard checks a valid Auth session, not the active profile.
-- Do not add a blanket profile requirement to Auth endpoints, sign-out,
-- onboarding, or published content access. Test these routes separately.
-- The database must enforce restrictions even when callers bypass the proxy.
-- Account deactivation is not equivalent to JWT revocation; public website
-- and published calendar remain accessible as public information.
-- Test inactive former super-admin with a still-valid session, normal active
-- administrators/staff/student, own status read, no-profile sessions,
-- published content, profile column grants, and reactivation in isolation.
commit;
