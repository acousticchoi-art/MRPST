-- REVIEW ONLY: not a migration, do not apply to production.
-- Derived from the phase6 draft. One durable reservation per student.
-- Fail closed: a reservation is never automatically released or reused to create Auth.
-- Requires isolated Postgres/Auth/Edge testing, approved login identity policy,
-- service-role compatibility and a separate manual reconciliation procedure.
begin;
set local lock_timeout='4s';
set local statement_timeout='30s';

create table mrpst_private.student_account_issuance_review (
  student_id uuid primary key references public.students(id) on delete restrict,
  operation_id uuid not null unique,
  actor_id uuid not null,
  login_email text not null,
  created_at timestamptz not null default now(),
  committed_at timestamptz,
  auth_user_id uuid unique,
  check ((committed_at is null) = (auth_user_id is null)),
  check (login_email=lower(btrim(login_email)) and length(login_email)>0)
);
alter table mrpst_private.student_account_issuance_review enable row level security;
revoke all on table mrpst_private.student_account_issuance_review from public,anon,authenticated,service_role;

create or replace function public.mrpst_reserve_student_account(
  p_actor uuid,p_student uuid,p_operation uuid,p_email text
) returns jsonb
language plpgsql security definer set search_path=''
as $fn$
declare
  v_student public.students%rowtype;
  v_existing mrpst_private.student_account_issuance_review%rowtype;
  v_email text := lower(btrim(p_email));
begin
  if auth.role() is distinct from 'service_role' or p_actor is null
    or p_student is null or p_operation is null
    or public.mrpst_can_manage_module(p_actor,'students') is distinct from true then
    raise exception 'Service authorization required' using errcode='42501';
  end if;
  if v_email is null or length(v_email)=0 or length(v_email)>254 then
    raise exception 'Invalid login identity';
  end if;
  select * into v_student from public.students where id=p_student for update;
  if not found then raise exception 'Student not found'; end if;
  select * into v_existing from mrpst_private.student_account_issuance_review
    where student_id=p_student for update;
  if found then
    if v_existing.operation_id is distinct from p_operation
      or v_existing.actor_id is distinct from p_actor
      or v_existing.login_email is distinct from v_email then
      return jsonb_build_object('status','conflict');
    end if;
    -- Exact replay never receives another create authorization.
    return jsonb_build_object('status','check_operation');
  end if;
  if v_student.student_status is distinct from 'active' or v_student.auth_user_id is not null then
    raise exception 'Active unlinked student required';
  end if;
  insert into mrpst_private.student_account_issuance_review(student_id,operation_id,actor_id,login_email)
    values(p_student,p_operation,p_actor,v_email);
  return jsonb_build_object('status','create_authorized');
end;
$fn$;
revoke all on function public.mrpst_reserve_student_account(uuid,uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.mrpst_reserve_student_account(uuid,uuid,uuid,text) to service_role;

create or replace function public.mrpst_finalize_student_account(
  p_actor uuid, p_student uuid, p_user uuid, p_operation uuid
) returns jsonb
language plpgsql security definer set search_path=''
as $fn$
declare
  v_student public.students%rowtype;
  v_member public.library_members%rowtype;
  v_email text;
  v_marker jsonb;
  v_reserved_email text;
begin
  if auth.role() is distinct from 'service_role' or p_actor is null
     or p_student is null or p_user is null or p_operation is null then
    raise exception 'Service authorization required' using errcode='42501';
  end if;
  -- Requires service-role compatibility of the Phase 4 lookup helpers.
  if public.mrpst_can_manage_module(p_actor,'students') is distinct from true then
    raise exception 'Student management permission required' using errcode='42501';
  end if;
  select * into v_student from public.students where id=p_student for update;
  if not found then raise exception 'Student not found'; end if;
  select o.login_email into v_reserved_email from mrpst_private.student_account_issuance_review o
    where o.student_id=p_student and o.operation_id=p_operation and o.actor_id=p_actor
    for update;
  if not found then raise exception 'Matching reservation required'; end if;
  select lower(u.email),u.raw_app_meta_data->'mrpst_student_provisioning'
    into v_email,v_marker from auth.users u where u.id=p_user for key share;
  if not found or v_email is null or v_email is distinct from v_reserved_email
     or v_marker->>'operation_id' is distinct from p_operation::text
     or v_marker->>'student_id' is distinct from p_student::text
     or v_marker->>'actor_id' is distinct from p_actor::text then
    raise exception 'Provisioned account identity mismatch';
  end if;
  -- Retry after a lost response: return success only for this exact committed
  -- operation, and do not undo/rewrite later administrator edits.
  if v_student.auth_user_id is not null then
    if v_student.auth_user_id=p_user and exists (
      select 1 from public.admin_audit_log a
      where a.entity_type='student_account' and a.entity_id=p_student::text
        and a.details->>'event'='student_account_created'
        and a.details->>'operation_id'=p_operation::text
        and a.details->>'user_id'=p_user::text
    ) then
      return jsonb_build_object('status','already_committed','user_id',p_user);
    end if;
    raise exception 'Student already linked' using errcode='23505';
  end if;
  if v_student.student_status is distinct from 'active' then
    raise exception 'Active enrollment required';
  end if;
  -- Do not repurpose an existing account or overwrite an existing profile.
  if exists(select 1 from public.students s where s.auth_user_id=p_user)
     or exists(select 1 from public.user_profiles p where p.user_id=p_user)
     or exists(select 1 from public.user_roles r where r.user_id=p_user)
     or exists(select 1 from public.user_module_permissions m where m.user_id=p_user) then
    raise exception 'Account is not an unused provisioned account';
  end if;
  select * into v_member from public.library_members
    where student_id=p_student for update;
  if found then
    if v_member.member_type<>'student' or not v_member.is_active
       or v_member.member_number is distinct from v_student.student_number then
      raise exception 'Existing membership requires review';
    end if;
  else
    if exists(select 1 from public.library_members m where m.member_number=v_student.student_number) then
      raise exception 'Unverified library member number collision';
    end if;
    insert into public.library_members
      (member_number,full_name,member_type,email,student_id,is_active,created_by)
    values(v_student.student_number,v_student.full_name,'student',v_student.email,p_student,true,p_actor)
    returning * into v_member;
  end if;
  insert into public.user_profiles(user_id,full_name,email,preferred_locale,is_active)
    values(p_user,v_student.full_name,v_email,'my',true);
  insert into public.user_roles(user_id,role,assigned_by)
    values(p_user,'student',p_actor);
  update public.students set auth_user_id=p_user where id=p_student and student_status='active' and auth_user_id is null;
  if not found then raise exception 'Student linkage conflict'; end if;
  -- Do not touch students.email or existing library-member details.
  -- Audit failure also rolls back the entire database unit of work.
  insert into public.admin_audit_log(actor_id,entity_type,entity_id,action,details)
  values(p_actor,'student_account',p_student::text,'insert',
    jsonb_build_object('event','student_account_created','operation_id',p_operation,
    'user_id',p_user,'student_number',v_student.student_number,
    'library_member_number',v_member.member_number));
  update mrpst_private.student_account_issuance_review set committed_at=now(),auth_user_id=p_user where student_id=p_student and operation_id=p_operation;
  if not found then raise exception 'Reservation update failed'; end if;
  return jsonb_build_object('status','committed','user_id',p_user,
    'student_number',v_student.student_number,'library_member_number',v_member.member_number);
end;
$fn$;
revoke all on function public.mrpst_finalize_student_account(uuid,uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.mrpst_finalize_student_account(uuid,uuid,uuid,uuid) to service_role;

-- Read-only recovery: find the exact marked Auth identity, never by email alone.
-- Multiple matches are a conflict. Absence is NOT proof that an in-flight
-- Auth request has failed. Do not automatically delete an account on timeout.
create or replace function public.mrpst_student_account_operation_status(
  p_actor uuid,p_student uuid,p_operation uuid
) returns jsonb
language plpgsql stable security definer set search_path=''
as $fn$
declare
  v_users uuid[];
  v_link uuid;
begin
  if auth.role() is distinct from 'service_role' or p_actor is null
     or p_student is null or p_operation is null
     or public.mrpst_can_manage_module(p_actor,'students') is distinct from true then
    raise exception 'Service authorization required' using errcode='42501';
  end if;
  if not exists(select 1 from mrpst_private.student_account_issuance_review o
      where o.student_id=p_student and o.operation_id=p_operation and o.actor_id=p_actor) then
    return jsonb_build_object('status','reservation_missing');
  end if;
  select array_agg(u.id) into v_users from auth.users u
  where u.raw_app_meta_data->'mrpst_student_provisioning'->>'operation_id'=p_operation::text
    and u.raw_app_meta_data->'mrpst_student_provisioning'->>'student_id'=p_student::text
    and u.raw_app_meta_data->'mrpst_student_provisioning'->>'actor_id'=p_actor::text;
  select s.auth_user_id into v_link from public.students s where s.id=p_student;
  if not found then return jsonb_build_object('status','student_missing'); end if;
  if coalesce(cardinality(v_users),0)=0 then
    return jsonb_build_object('status',case when v_link is null then 'not_observed' else 'conflict' end);
  elsif cardinality(v_users)<>1 then return jsonb_build_object('status','conflict'); end if;
  if v_link=v_users[1] and exists(
    select 1 from public.admin_audit_log a
    where a.entity_type='student_account' and a.entity_id=p_student::text
      and a.details->>'event'='student_account_created'
      and a.details->>'operation_id'=p_operation::text
      and a.details->>'user_id'=v_users[1]::text
  ) then return jsonb_build_object('status','committed','user_id',v_users[1]); end if;
  if v_link is not null or exists(select 1 from public.students where auth_user_id=v_users[1])
     or exists(select 1 from public.user_profiles where user_id=v_users[1])
     or exists(select 1 from public.user_roles where user_id=v_users[1])
     or exists(select 1 from public.user_module_permissions where user_id=v_users[1])
    then return jsonb_build_object('status','conflict'); end if;
  return jsonb_build_object('status','auth_only','user_id',v_users[1]);
end;
$fn$;
revoke all on function public.mrpst_student_account_operation_status(uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.mrpst_student_account_operation_status(uuid,uuid,uuid) to service_role;
commit;

-- INTEGRATION CONTRACT: Edge authenticates actual actor, persists operation UUID, calls reserve once,
-- creates Auth only on create_authorized, uses existing one-use token and server-controlled app_metadata,
-- then finalizes. Never auto-retry createUser after timeout. Exact replay checks operation status.
-- A lost reserve reply can leave a reservation with no Auth account; do not automatically release it.
-- No automatic cleanup, manual reset, actor transfer, account reissue, or real-email/alias implementation.
-- Status may report conflict after independent edits; no automatic destructive repair.
-- Do not use this alongside old create_student route without replacing its workflow and testing.
