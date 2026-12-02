-- DISPOSABLE LOCAL SCHEMA FIXTURE ONLY. Partial baseline, not a complete production clone.
-- Generated from read-only live metadata; no production rows, credentials or photos.
-- Requires fresh Supabase CLI local Auth/Storage schemas and postgres role.
begin;
do $$begin
 if current_setting('mrpst.fixture_only',true) is distinct from 'yes' or current_database()<>'postgres' or exists(select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relname in ('departments','user_profiles','user_roles','user_module_permissions','students','library_members','admin_audit_log','mrpst_auth_user_creation_tokens')) then raise exception 'Fresh disposable local fixture required'; end if;
end$$;
create schema mrpst_private;
create type public.mrpst_role as enum ('super_admin','administrator','finance_officer','academic_officer','student_officer','librarian','facility_manager','faculty','staff','student');
create type public.mrpst_student_status as enum ('active','leave','graduated','withdrawn');
create table public.departments (
 "id" uuid default gen_random_uuid() not null,
 "code" text not null,
 "name_en" text not null,
 "name_my" text,
 "name_ko" text,
 "is_active" bool default true not null,
 "created_at" timestamptz default now() not null
);
create table public.user_profiles (
 "user_id" uuid not null,
 "full_name" text default ''::text not null,
 "preferred_locale" text default 'en'::text not null,
 "is_active" bool default true not null,
 "created_at" timestamptz default now() not null,
 "updated_at" timestamptz default now() not null,
 "email" text
);
create table public.user_roles (
 "id" uuid default gen_random_uuid() not null,
 "user_id" uuid not null,
 "role" public."mrpst_role" not null,
 "department_id" uuid,
 "assigned_by" uuid,
 "created_at" timestamptz default now() not null
);
create table public.user_module_permissions (
 "id" uuid default gen_random_uuid() not null,
 "user_id" uuid not null,
 "module_key" text not null,
 "can_view" bool default true not null,
 "can_manage" bool default false not null,
 "assigned_by" uuid,
 "created_at" timestamptz default now() not null,
 "updated_at" timestamptz default now() not null
);
create table public.students (
 "id" uuid default gen_random_uuid() not null,
 "student_number" text not null,
 "full_name" text not null,
 "full_name_my" text,
 "full_name_en" text,
 "gender" text,
 "date_of_birth" date,
 "admission_year" int4,
 "program" text,
 "cohort" text,
 "student_status" public."mrpst_student_status" default 'active'::mrpst_student_status not null,
 "phone" text,
 "email" text,
 "guardian_name" text,
 "guardian_phone" text,
 "notes" text,
 "created_by" uuid not null,
 "created_at" timestamptz default now() not null,
 "updated_at" timestamptz default now() not null,
 "program_code" text,
 "current_semester" int2,
 "admission_term" text,
 "graduation_year" int4,
 "graduation_term" int2,
 "graduation_date" date,
 "graduation_number" text,
 "auth_user_id" uuid,
 "admission_date" date,
 "national_registration_id" text,
 "home_city" text,
 "ethnicity" text,
 "source_enrollment_code" int4,
 "source_enrollment_label" text
);
create table public.library_members (
 "id" uuid default gen_random_uuid() not null,
 "member_number" text not null,
 "full_name" text not null,
 "member_type" text not null,
 "phone" text,
 "email" text,
 "department" text,
 "student_id" uuid,
 "is_active" bool default true not null,
 "created_by" uuid default auth.uid() not null,
 "created_at" timestamptz default now() not null,
 "updated_at" timestamptz default now() not null
);
create table public.admin_audit_log (
 "id" uuid default gen_random_uuid() not null,
 "actor_id" uuid,
 "entity_type" text not null,
 "entity_id" text not null,
 "action" text not null,
 "details" jsonb default '{}'::jsonb not null,
 "created_at" timestamptz default now() not null
);
create table public.mrpst_auth_user_creation_tokens (
 "token" uuid not null,
 "email" text not null,
 "expires_at" timestamptz default (now() + '00:05:00'::interval) not null
);
alter table public.admin_audit_log add constraint "admin_audit_log_action_check" CHECK ((action = ANY (ARRAY['insert'::text, 'update'::text, 'delete'::text])));
alter table public.admin_audit_log add constraint "admin_audit_log_actor_id_fkey" FOREIGN KEY (actor_id) REFERENCES auth.users(id) ON DELETE SET NULL;
alter table public.admin_audit_log add constraint "admin_audit_log_entity_type_check" CHECK ((entity_type = ANY (ARRAY['user_profile'::text, 'user_role'::text, 'department'::text])));
alter table public.admin_audit_log add constraint "admin_audit_log_pkey" PRIMARY KEY (id);
alter table public.departments add constraint "departments_code_key" UNIQUE (code);
alter table public.departments add constraint "departments_pkey" PRIMARY KEY (id);
alter table public.library_members add constraint "library_members_created_by_fkey" FOREIGN KEY (created_by) REFERENCES auth.users(id);
alter table public.library_members add constraint "library_members_full_name_check" CHECK ((length(TRIM(BOTH FROM full_name)) > 0));
alter table public.library_members add constraint "library_members_member_number_key" UNIQUE (member_number);
alter table public.library_members add constraint "library_members_member_type_check" CHECK ((member_type = ANY (ARRAY['student'::text, 'faculty'::text, 'staff'::text, 'external'::text])));
alter table public.library_members add constraint "library_members_pkey" PRIMARY KEY (id);
alter table public.library_members add constraint "library_members_student_id_fkey" FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE SET NULL;
alter table public.mrpst_auth_user_creation_tokens add constraint "mrpst_auth_user_creation_tokens_pkey" PRIMARY KEY (token);
alter table public.students add constraint "students_admission_year_check" CHECK (((admission_year >= 1950) AND (admission_year <= 2200)));
alter table public.students add constraint "students_auth_user_id_fkey" FOREIGN KEY (auth_user_id) REFERENCES auth.users(id) ON DELETE SET NULL;
alter table public.students add constraint "students_auth_user_id_key" UNIQUE (auth_user_id);
alter table public.students add constraint "students_created_by_fkey" FOREIGN KEY (created_by) REFERENCES auth.users(id);
alter table public.students add constraint "students_current_semester_check" CHECK (((current_semester IS NULL) OR ((program_code = 'theology'::text) AND ((current_semester >= 1) AND (current_semester <= 8))) OR ((program_code = 'ece'::text) AND ((current_semester >= 1) AND (current_semester <= 4))) OR ((program_code = 'mdiv'::text) AND ((current_semester >= 1) AND (current_semester <= 6)))));
alter table public.students add constraint "students_gender_check" CHECK ((gender = ANY (ARRAY['female'::text, 'male'::text, 'unspecified'::text])));
alter table public.students add constraint "students_graduation_term_check" CHECK (((graduation_term IS NULL) OR (graduation_term = ANY (ARRAY[1, 2]))));
alter table public.students add constraint "students_pkey" PRIMARY KEY (id);
alter table public.students add constraint "students_program_code_check" CHECK (((program_code IS NULL) OR (program_code = ANY (ARRAY['theology'::text, 'ece'::text, 'mdiv'::text]))));
alter table public.students add constraint "students_source_enrollment_code_check" CHECK (((source_enrollment_code IS NULL) OR (source_enrollment_code = ANY (ARRAY[1, 2, 3, 4]))));
alter table public.students add constraint "students_student_number_key" UNIQUE (student_number);
alter table public.user_module_permissions add constraint "user_module_permissions_assigned_by_fkey" FOREIGN KEY (assigned_by) REFERENCES auth.users(id) ON DELETE SET NULL;
alter table public.user_module_permissions add constraint "user_module_permissions_module_key_check" CHECK ((module_key = ANY (ARRAY['finance'::text, 'students'::text, 'academics'::text, 'facilities'::text, 'library'::text, 'meetings'::text, 'administration'::text, 'website'::text, 'calendar'::text])));
alter table public.user_module_permissions add constraint "user_module_permissions_pkey" PRIMARY KEY (id);
alter table public.user_module_permissions add constraint "user_module_permissions_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public.user_module_permissions add constraint "user_module_permissions_user_id_module_key_key" UNIQUE (user_id, module_key);
alter table public.user_profiles add constraint "user_profiles_pkey" PRIMARY KEY (user_id);
alter table public.user_profiles add constraint "user_profiles_preferred_locale_check" CHECK ((preferred_locale = ANY (ARRAY['en'::text, 'my'::text, 'ko'::text])));
alter table public.user_profiles add constraint "user_profiles_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public.user_roles add constraint "user_roles_assigned_by_fkey" FOREIGN KEY (assigned_by) REFERENCES auth.users(id) ON DELETE SET NULL;
alter table public.user_roles add constraint "user_roles_department_id_fkey" FOREIGN KEY (department_id) REFERENCES departments(id) ON DELETE SET NULL;
alter table public.user_roles add constraint "user_roles_pkey" PRIMARY KEY (id);
alter table public.user_roles add constraint "user_roles_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public.user_roles add constraint "user_roles_user_id_role_department_id_key" UNIQUE (user_id, role, department_id);
CREATE OR REPLACE FUNCTION public.mrpst_has_role(target_user uuid, target_role mrpst_role)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select exists (
    select 1 from public.user_roles
    where user_id = target_user and role = target_role
  );
$function$;
CREATE OR REPLACE FUNCTION public.mrpst_is_active_user(target_user uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select exists (
    select 1 from public.user_profiles
    where user_id = target_user and is_active = true
  );
$function$;
CREATE OR REPLACE FUNCTION public.mrpst_can_access_module(target_user uuid, target_module text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select case
    when not public.mrpst_is_active_user(target_user) then false
    when public.mrpst_has_role(target_user,'super_admin'::public.mrpst_role) then true
    when public.mrpst_has_role(target_user,'administrator'::public.mrpst_role) then coalesce((select p.can_view from public.user_module_permissions p where p.user_id=target_user and p.module_key=target_module),true)
    when target_module='administration' then false
    when exists(
      select 1 from public.user_module_permissions p
      where p.user_id=target_user and p.module_key=target_module
    ) then exists(
      select 1 from public.user_module_permissions p
      where p.user_id=target_user and p.module_key=target_module and p.can_view
    )
    else exists(
      select 1 from public.user_roles r
      where r.user_id=target_user and (
        (target_module='finance' and r.role='finance_officer') or
        (target_module='students' and r.role in ('student_officer','academic_officer')) or
        (target_module='academics' and r.role in ('academic_officer','faculty')) or
        (target_module='facilities' and r.role='facility_manager') or
        (target_module='library' and r.role='librarian') or
        (target_module='meetings' and r.role in ('academic_officer','faculty','staff')) or
        (target_module='calendar' and r.role in ('academic_officer','faculty','student_officer','student'))
      )
    )
  end;
$function$;
CREATE OR REPLACE FUNCTION public.mrpst_can_manage_module(target_user uuid, target_module text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select case
    when not public.mrpst_is_active_user(target_user) then false
    when public.mrpst_has_role(target_user,'super_admin'::public.mrpst_role) then true
    when target_module='administration' then false
    when exists(select 1 from public.user_roles r where r.user_id=target_user and r.role='student')
      and not exists(select 1 from public.user_roles r where r.user_id=target_user and r.role<>'student') then false
    when not public.mrpst_can_access_module(target_user,target_module) then false
    when public.mrpst_has_role(target_user,'administrator'::public.mrpst_role) then true
    when exists(
      select 1 from public.user_module_permissions p
      where p.user_id=target_user and p.module_key=target_module
    ) then exists(
      select 1 from public.user_module_permissions p
      where p.user_id=target_user and p.module_key=target_module and p.can_manage
    )
    else exists(
      select 1 from public.user_roles r
      where r.user_id=target_user and (
        (target_module='finance' and r.role='finance_officer') or
        (target_module='students' and r.role in ('student_officer','academic_officer')) or
        (target_module='academics' and r.role='academic_officer') or
        (target_module='facilities' and r.role='facility_manager') or
        (target_module='library' and r.role='librarian') or
        (target_module='meetings' and r.role in ('academic_officer','faculty','staff')) or
        (target_module='website' and r.role='administrator')
      )
    )
  end;
$function$;
CREATE OR REPLACE FUNCTION public.mrpst_can_manage_students()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
 select public.mrpst_can_manage_module(auth.uid(),'students');
$function$;
CREATE OR REPLACE FUNCTION public.mrpst_can_view_student_records()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
 select public.mrpst_can_access_module(auth.uid(),'students');
$function$;
CREATE OR REPLACE FUNCTION public.mrpst_can_manage_library()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
 select public.mrpst_can_manage_module(auth.uid(),'library');
$function$;
CREATE OR REPLACE FUNCTION public.mrpst_can_view_library()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$ select public.mrpst_can_access_module(auth.uid(),'library'); $function$;
CREATE OR REPLACE FUNCTION mrpst_private.can_edit_ordinary_account(target_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select target_id <> auth.uid()
    and public.mrpst_is_active_user(auth.uid())
    and public.mrpst_has_role(auth.uid(), 'administrator')
    and public.mrpst_can_access_module(auth.uid(), 'administration')
    and not exists (
      select 1 from public.user_roles
      where user_id = target_id and role in ('super_admin', 'administrator')
    );
$function$;
CREATE OR REPLACE FUNCTION mrpst_private.can_delegate_staff_page(target_id uuid, target_module text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select coalesce(mrpst_private.can_edit_ordinary_account(target_id)
   and exists(select 1 from public.user_profiles p where p.user_id=target_id)
   and target_module in ('finance','students','academics','facilities','library','meetings','website')
   and public.mrpst_can_manage_module(auth.uid(),target_module),false)
$function$;
CREATE OR REPLACE FUNCTION public.mrpst_require_admin_provisioned_auth_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
declare
 provisioning_token text;
begin
 provisioning_token := new.raw_user_meta_data->>'mrpst_admin_provisioning_token';
 if provisioning_token is null then
  raise exception 'MRPST accounts must be created by an administrator';
 end if;
 delete from public.mrpst_auth_user_creation_tokens t
  where t.token::text = provisioning_token
    and t.email = lower(new.email)
    and t.expires_at > now();
 if not found then
  raise exception 'MRPST account provisioning token is invalid or expired';
 end if;
 return new;
end;
$function$;
create trigger mrpst_require_admin_provisioned_auth_user before insert on auth.users for each row execute function public.mrpst_require_admin_provisioned_auth_user();
alter table public.departments enable row level security;
revoke all on public.departments from public,anon,authenticated,service_role;
alter table public.user_profiles enable row level security;
revoke all on public.user_profiles from public,anon,authenticated,service_role;
alter table public.user_roles enable row level security;
revoke all on public.user_roles from public,anon,authenticated,service_role;
alter table public.user_module_permissions enable row level security;
revoke all on public.user_module_permissions from public,anon,authenticated,service_role;
alter table public.students enable row level security;
revoke all on public.students from public,anon,authenticated,service_role;
alter table public.library_members enable row level security;
revoke all on public.library_members from public,anon,authenticated,service_role;
alter table public.admin_audit_log enable row level security;
revoke all on public.admin_audit_log from public,anon,authenticated,service_role;
alter table public.mrpst_auth_user_creation_tokens enable row level security;
revoke all on public.mrpst_auth_user_creation_tokens from public,anon,authenticated,service_role;
create policy "Super admins read admin audit log" on public.admin_audit_log for SELECT to "authenticated" using ((mrpst_has_role(( SELECT auth.uid() AS uid), 'super_admin'::mrpst_role) AND mrpst_is_active_user(( SELECT auth.uid() AS uid))));
create policy "Authenticated users can view active departments" on public.departments for SELECT to "authenticated" using (((is_active = true) OR mrpst_has_role(( SELECT auth.uid() AS uid), 'super_admin'::mrpst_role)));
create policy "Super admins manage departments" on public.departments for ALL to "authenticated" using ((mrpst_is_active_user(( SELECT auth.uid() AS uid)) AND mrpst_has_role(( SELECT auth.uid() AS uid), 'super_admin'::mrpst_role))) with check ((mrpst_is_active_user(( SELECT auth.uid() AS uid)) AND mrpst_has_role(( SELECT auth.uid() AS uid), 'super_admin'::mrpst_role)));
create policy "Library staff manage members" on public.library_members for ALL to "authenticated" using (mrpst_can_manage_library()) with check ((mrpst_can_manage_library() AND (created_by = ( SELECT auth.uid() AS uid))));
create policy "Library staff read members" on public.library_members for SELECT to "authenticated" using (mrpst_can_view_library());
create policy "Student managers delete students" on public.students for DELETE to "authenticated" using (mrpst_can_manage_students());
create policy "Student managers insert students" on public.students for INSERT to "authenticated" with check ((mrpst_can_manage_students() AND (created_by = ( SELECT auth.uid() AS uid))));
create policy "Student managers read students" on public.students for SELECT to "authenticated" using ((mrpst_can_view_student_records() OR ((auth_user_id = ( SELECT auth.uid() AS uid)) AND mrpst_is_active_user(( SELECT auth.uid() AS uid)))));
create policy "Student managers update students" on public.students for UPDATE to "authenticated" using (mrpst_can_manage_students()) with check (mrpst_can_manage_students());
create policy "Administrators assign allowed staff page permissions" on public.user_module_permissions for INSERT to "authenticated" with check ((mrpst_private.can_delegate_staff_page(user_id, module_key) AND (assigned_by = ( SELECT auth.uid() AS uid)) AND (can_view OR (NOT can_manage)) AND ((NOT can_manage) OR (EXISTS ( SELECT 1
   FROM user_roles r
  WHERE ((r.user_id = user_module_permissions.user_id) AND (r.role <> 'student'::mrpst_role)))))));
create policy "Administrators edit allowed staff page permissions" on public.user_module_permissions for UPDATE to "authenticated" using (mrpst_private.can_delegate_staff_page(user_id, module_key)) with check ((mrpst_private.can_delegate_staff_page(user_id, module_key) AND (assigned_by = ( SELECT auth.uid() AS uid)) AND (can_view OR (NOT can_manage)) AND ((NOT can_manage) OR (EXISTS ( SELECT 1
   FROM user_roles r
  WHERE ((r.user_id = user_module_permissions.user_id) AND (r.role <> 'student'::mrpst_role)))))));
create policy "Administrators read ordinary staff page permissions" on public.user_module_permissions for SELECT to "authenticated" using (mrpst_private.can_edit_ordinary_account(user_id));
create policy "Super admins manage module permissions" on public.user_module_permissions for ALL to "authenticated" using ((mrpst_is_active_user(( SELECT auth.uid() AS uid)) AND mrpst_has_role(( SELECT auth.uid() AS uid), 'super_admin'::mrpst_role))) with check ((mrpst_is_active_user(( SELECT auth.uid() AS uid)) AND mrpst_has_role(( SELECT auth.uid() AS uid), 'super_admin'::mrpst_role)));
create policy "Users view own module permissions" on public.user_module_permissions for SELECT to "authenticated" using ((user_id = ( SELECT auth.uid() AS uid)));
create policy "Administrators edit ordinary account profiles" on public.user_profiles for UPDATE to "authenticated" using (mrpst_private.can_edit_ordinary_account(user_id)) with check (mrpst_private.can_edit_ordinary_account(user_id));
create policy "Administrators read ordinary account profiles" on public.user_profiles for SELECT to "authenticated" using (mrpst_private.can_edit_ordinary_account(user_id));
create policy "Super admins manage profiles" on public.user_profiles for ALL to "authenticated" using ((mrpst_is_active_user(( SELECT auth.uid() AS uid)) AND mrpst_has_role(( SELECT auth.uid() AS uid), 'super_admin'::mrpst_role))) with check ((mrpst_is_active_user(( SELECT auth.uid() AS uid)) AND mrpst_has_role(( SELECT auth.uid() AS uid), 'super_admin'::mrpst_role)));
create policy "Users can update own profile" on public.user_profiles for UPDATE to "authenticated" using ((user_id = ( SELECT auth.uid() AS uid))) with check ((user_id = ( SELECT auth.uid() AS uid)));
create policy "Users can view own profile" on public.user_profiles for SELECT to "authenticated" using (((user_id = ( SELECT auth.uid() AS uid)) OR mrpst_has_role(( SELECT auth.uid() AS uid), 'super_admin'::mrpst_role)));
create policy "Administrators assign ordinary staff roles" on public.user_roles for INSERT to "authenticated" with check ((mrpst_private.can_edit_ordinary_account(user_id) AND (role = ANY (ARRAY['finance_officer'::mrpst_role, 'academic_officer'::mrpst_role, 'student_officer'::mrpst_role, 'librarian'::mrpst_role, 'facility_manager'::mrpst_role, 'faculty'::mrpst_role, 'staff'::mrpst_role])) AND (assigned_by = auth.uid())));
create policy "Administrators read ordinary account roles" on public.user_roles for SELECT to "authenticated" using (mrpst_private.can_edit_ordinary_account(user_id));
create policy "Administrators remove ordinary staff roles" on public.user_roles for DELETE to "authenticated" using ((mrpst_private.can_edit_ordinary_account(user_id) AND (role = ANY (ARRAY['finance_officer'::mrpst_role, 'academic_officer'::mrpst_role, 'student_officer'::mrpst_role, 'librarian'::mrpst_role, 'facility_manager'::mrpst_role, 'faculty'::mrpst_role, 'staff'::mrpst_role]))));
create policy "Super admins assign roles" on public.user_roles for ALL to "authenticated" using ((mrpst_is_active_user(( SELECT auth.uid() AS uid)) AND mrpst_has_role(( SELECT auth.uid() AS uid), 'super_admin'::mrpst_role))) with check ((mrpst_is_active_user(( SELECT auth.uid() AS uid)) AND mrpst_has_role(( SELECT auth.uid() AS uid), 'super_admin'::mrpst_role)));
create policy "Users can view own roles" on public.user_roles for SELECT to "authenticated" using (((user_id = ( SELECT auth.uid() AS uid)) OR mrpst_has_role(( SELECT auth.uid() AS uid), 'super_admin'::mrpst_role)));
grant DELETE on public.admin_audit_log to "anon";
grant INSERT on public.admin_audit_log to "anon";
grant REFERENCES on public.admin_audit_log to "anon";
grant SELECT on public.admin_audit_log to "anon";
grant TRIGGER on public.admin_audit_log to "anon";
grant TRUNCATE on public.admin_audit_log to "anon";
grant UPDATE on public.admin_audit_log to "anon";
grant DELETE on public.admin_audit_log to "authenticated";
grant INSERT on public.admin_audit_log to "authenticated";
grant REFERENCES on public.admin_audit_log to "authenticated";
grant SELECT on public.admin_audit_log to "authenticated";
grant TRIGGER on public.admin_audit_log to "authenticated";
grant TRUNCATE on public.admin_audit_log to "authenticated";
grant UPDATE on public.admin_audit_log to "authenticated";
grant DELETE on public.admin_audit_log to "service_role";
grant INSERT on public.admin_audit_log to "service_role";
grant REFERENCES on public.admin_audit_log to "service_role";
grant SELECT on public.admin_audit_log to "service_role";
grant TRIGGER on public.admin_audit_log to "service_role";
grant TRUNCATE on public.admin_audit_log to "service_role";
grant UPDATE on public.admin_audit_log to "service_role";
grant DELETE on public.departments to "anon";
grant INSERT on public.departments to "anon";
grant REFERENCES on public.departments to "anon";
grant SELECT on public.departments to "anon";
grant TRIGGER on public.departments to "anon";
grant TRUNCATE on public.departments to "anon";
grant UPDATE on public.departments to "anon";
grant DELETE on public.departments to "authenticated";
grant INSERT on public.departments to "authenticated";
grant REFERENCES on public.departments to "authenticated";
grant SELECT on public.departments to "authenticated";
grant TRIGGER on public.departments to "authenticated";
grant TRUNCATE on public.departments to "authenticated";
grant UPDATE on public.departments to "authenticated";
grant DELETE on public.departments to "service_role";
grant INSERT on public.departments to "service_role";
grant REFERENCES on public.departments to "service_role";
grant SELECT on public.departments to "service_role";
grant TRIGGER on public.departments to "service_role";
grant TRUNCATE on public.departments to "service_role";
grant UPDATE on public.departments to "service_role";
grant DELETE on public.library_members to "anon";
grant INSERT on public.library_members to "anon";
grant REFERENCES on public.library_members to "anon";
grant SELECT on public.library_members to "anon";
grant TRIGGER on public.library_members to "anon";
grant TRUNCATE on public.library_members to "anon";
grant UPDATE on public.library_members to "anon";
grant DELETE on public.library_members to "authenticated";
grant INSERT on public.library_members to "authenticated";
grant REFERENCES on public.library_members to "authenticated";
grant SELECT on public.library_members to "authenticated";
grant TRIGGER on public.library_members to "authenticated";
grant TRUNCATE on public.library_members to "authenticated";
grant UPDATE on public.library_members to "authenticated";
grant DELETE on public.library_members to "service_role";
grant INSERT on public.library_members to "service_role";
grant REFERENCES on public.library_members to "service_role";
grant SELECT on public.library_members to "service_role";
grant TRIGGER on public.library_members to "service_role";
grant TRUNCATE on public.library_members to "service_role";
grant UPDATE on public.library_members to "service_role";
grant DELETE on public.mrpst_auth_user_creation_tokens to "service_role";
grant INSERT on public.mrpst_auth_user_creation_tokens to "service_role";
grant REFERENCES on public.mrpst_auth_user_creation_tokens to "service_role";
grant SELECT on public.mrpst_auth_user_creation_tokens to "service_role";
grant TRIGGER on public.mrpst_auth_user_creation_tokens to "service_role";
grant TRUNCATE on public.mrpst_auth_user_creation_tokens to "service_role";
grant UPDATE on public.mrpst_auth_user_creation_tokens to "service_role";
grant DELETE on public.students to "anon";
grant INSERT on public.students to "anon";
grant REFERENCES on public.students to "anon";
grant SELECT on public.students to "anon";
grant TRIGGER on public.students to "anon";
grant TRUNCATE on public.students to "anon";
grant UPDATE on public.students to "anon";
grant DELETE on public.students to "authenticated";
grant INSERT on public.students to "authenticated";
grant REFERENCES on public.students to "authenticated";
grant SELECT on public.students to "authenticated";
grant TRIGGER on public.students to "authenticated";
grant TRUNCATE on public.students to "authenticated";
grant UPDATE on public.students to "authenticated";
grant DELETE on public.students to "service_role";
grant INSERT on public.students to "service_role";
grant REFERENCES on public.students to "service_role";
grant SELECT on public.students to "service_role";
grant TRIGGER on public.students to "service_role";
grant TRUNCATE on public.students to "service_role";
grant UPDATE on public.students to "service_role";
grant DELETE on public.user_module_permissions to "anon";
grant INSERT on public.user_module_permissions to "anon";
grant REFERENCES on public.user_module_permissions to "anon";
grant SELECT on public.user_module_permissions to "anon";
grant TRIGGER on public.user_module_permissions to "anon";
grant TRUNCATE on public.user_module_permissions to "anon";
grant UPDATE on public.user_module_permissions to "anon";
grant DELETE on public.user_module_permissions to "authenticated";
grant INSERT on public.user_module_permissions to "authenticated";
grant REFERENCES on public.user_module_permissions to "authenticated";
grant SELECT on public.user_module_permissions to "authenticated";
grant TRIGGER on public.user_module_permissions to "authenticated";
grant TRUNCATE on public.user_module_permissions to "authenticated";
grant UPDATE on public.user_module_permissions to "authenticated";
grant DELETE on public.user_module_permissions to "service_role";
grant INSERT on public.user_module_permissions to "service_role";
grant REFERENCES on public.user_module_permissions to "service_role";
grant SELECT on public.user_module_permissions to "service_role";
grant TRIGGER on public.user_module_permissions to "service_role";
grant TRUNCATE on public.user_module_permissions to "service_role";
grant UPDATE on public.user_module_permissions to "service_role";
grant DELETE on public.user_profiles to "anon";
grant INSERT on public.user_profiles to "anon";
grant REFERENCES on public.user_profiles to "anon";
grant SELECT on public.user_profiles to "anon";
grant TRIGGER on public.user_profiles to "anon";
grant TRUNCATE on public.user_profiles to "anon";
grant UPDATE on public.user_profiles to "anon";
grant DELETE on public.user_profiles to "authenticated";
grant INSERT on public.user_profiles to "authenticated";
grant REFERENCES on public.user_profiles to "authenticated";
grant SELECT on public.user_profiles to "authenticated";
grant TRIGGER on public.user_profiles to "authenticated";
grant TRUNCATE on public.user_profiles to "authenticated";
grant DELETE on public.user_profiles to "service_role";
grant INSERT on public.user_profiles to "service_role";
grant REFERENCES on public.user_profiles to "service_role";
grant SELECT on public.user_profiles to "service_role";
grant TRIGGER on public.user_profiles to "service_role";
grant TRUNCATE on public.user_profiles to "service_role";
grant UPDATE on public.user_profiles to "service_role";
grant DELETE on public.user_roles to "anon";
grant INSERT on public.user_roles to "anon";
grant REFERENCES on public.user_roles to "anon";
grant SELECT on public.user_roles to "anon";
grant TRIGGER on public.user_roles to "anon";
grant TRUNCATE on public.user_roles to "anon";
grant UPDATE on public.user_roles to "anon";
grant DELETE on public.user_roles to "authenticated";
grant INSERT on public.user_roles to "authenticated";
grant REFERENCES on public.user_roles to "authenticated";
grant SELECT on public.user_roles to "authenticated";
grant TRIGGER on public.user_roles to "authenticated";
grant TRUNCATE on public.user_roles to "authenticated";
grant UPDATE on public.user_roles to "authenticated";
grant DELETE on public.user_roles to "service_role";
grant INSERT on public.user_roles to "service_role";
grant REFERENCES on public.user_roles to "service_role";
grant SELECT on public.user_roles to "service_role";
grant TRIGGER on public.user_roles to "service_role";
grant TRUNCATE on public.user_roles to "service_role";
grant UPDATE on public.user_roles to "service_role";
grant update ("full_name") on public.user_profiles to "authenticated";
grant update ("preferred_locale") on public.user_profiles to "authenticated";
-- Fixture-only function grants: narrow explicit access; production grants not cloned.
grant usage on schema mrpst_private to authenticated,service_role;
revoke all on function public.mrpst_has_role(target_user uuid, target_role mrpst_role) from public,anon,authenticated,service_role;
grant execute on function public.mrpst_has_role(target_user uuid, target_role mrpst_role) to authenticated,service_role;
revoke all on function public.mrpst_is_active_user(target_user uuid) from public,anon,authenticated,service_role;
grant execute on function public.mrpst_is_active_user(target_user uuid) to authenticated,service_role;
revoke all on function public.mrpst_can_access_module(target_user uuid, target_module text) from public,anon,authenticated,service_role;
grant execute on function public.mrpst_can_access_module(target_user uuid, target_module text) to authenticated,service_role;
revoke all on function public.mrpst_can_manage_module(target_user uuid, target_module text) from public,anon,authenticated,service_role;
grant execute on function public.mrpst_can_manage_module(target_user uuid, target_module text) to authenticated,service_role;
revoke all on function public.mrpst_can_manage_students() from public,anon,authenticated,service_role;
grant execute on function public.mrpst_can_manage_students() to authenticated,service_role;
revoke all on function public.mrpst_can_view_student_records() from public,anon,authenticated,service_role;
grant execute on function public.mrpst_can_view_student_records() to authenticated,service_role;
revoke all on function public.mrpst_can_manage_library() from public,anon,authenticated,service_role;
grant execute on function public.mrpst_can_manage_library() to authenticated,service_role;
revoke all on function public.mrpst_can_view_library() from public,anon,authenticated,service_role;
grant execute on function public.mrpst_can_view_library() to authenticated,service_role;
revoke all on function mrpst_private.can_edit_ordinary_account(target_id uuid) from public,anon,authenticated,service_role;
grant execute on function mrpst_private.can_edit_ordinary_account(target_id uuid) to authenticated,service_role;
revoke all on function mrpst_private.can_delegate_staff_page(target_id uuid, target_module text) from public,anon,authenticated,service_role;
grant execute on function mrpst_private.can_delegate_staff_page(target_id uuid, target_module text) to authenticated,service_role;
revoke all on function public.mrpst_require_admin_provisioned_auth_user() from public,anon,authenticated,service_role;
commit;
-- Not included: full academics, library loans, other modules, all triggers/indexes/ACLs, complete Storage policies and migration history. Validate before using.
