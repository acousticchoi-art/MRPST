-- REVIEW ONLY. Do not execute on production before isolated regression
-- testing and release authorization. No data writes. Existing role defaults
-- and administrator semantics of mrpst_can_manage_module are preserved.
-- Grade write access requires active academic management AND a grade role.
-- Existing student history API additionally requires student management.
-- Grade SELECT policy stays unchanged.
begin;
set local lock_timeout = '4s';
set local statement_timeout = '30s';

alter policy "Grade administrators insert grades" on public.academic_grades
with check ((
  (select public.mrpst_can_manage_academics())
  and (
    (select public.mrpst_has_role(auth.uid(),'super_admin'::public.mrpst_role))
    or (select public.mrpst_has_role(auth.uid(),'administrator'::public.mrpst_role))
    or (select public.mrpst_has_role(auth.uid(),'academic_officer'::public.mrpst_role))
  )
) and entered_by = (select auth.uid()));

alter policy "Grade administrators update grades" on public.academic_grades
using ((
  (select public.mrpst_can_manage_academics())
  and (
    (select public.mrpst_has_role(auth.uid(),'super_admin'::public.mrpst_role))
    or (select public.mrpst_has_role(auth.uid(),'administrator'::public.mrpst_role))
    or (select public.mrpst_has_role(auth.uid(),'academic_officer'::public.mrpst_role))
  )
))
with check ((
  (select public.mrpst_can_manage_academics())
  and (
    (select public.mrpst_has_role(auth.uid(),'super_admin'::public.mrpst_role))
    or (select public.mrpst_has_role(auth.uid(),'administrator'::public.mrpst_role))
    or (select public.mrpst_has_role(auth.uid(),'academic_officer'::public.mrpst_role))
  )
));

alter policy "Grade administrators delete grades" on public.academic_grades
using ((
  (select public.mrpst_can_manage_academics())
  and (
    (select public.mrpst_has_role(auth.uid(),'super_admin'::public.mrpst_role))
    or (select public.mrpst_has_role(auth.uid(),'administrator'::public.mrpst_role))
    or (select public.mrpst_has_role(auth.uid(),'academic_officer'::public.mrpst_role))
  )
));

-- Companion application changes to test before release:
-- Return a separate canManageGrades boolean from GET /api/admin/data/academics:
-- access.canManage && access.roles.some(r => gradeRoles.includes(r)).
-- AcademicsModule passes canManageGrades, not general canManage, to
-- GradeManagementModule, and gates any other grade mutation handlers.
-- Existing student history PATCH already checks student and academic management
-- and grade role. Keep these additional constraints.
-- Direct invoker grade RPCs still rely on RLS; verify they reject
-- delegated non-grade roles and restricted academic_officer accounts.
-- Verify no changes to academic enrolments, read access or other modules.
-- Existing administrator with can_view=true/can_manage=false retains manage
-- under current administrator semantics; do NOT silently change this here.
-- Explicit academic_officer can_manage=false or can_view=false denies grade writes.
commit;
