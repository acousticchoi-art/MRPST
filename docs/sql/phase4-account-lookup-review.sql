-- REVIEW ONLY. Do not run against production before isolated PostgreSQL
-- regression tests and release authorization. No data migration.
-- Existing public function signatures and grants are retained.
begin;
set local lock_timeout = '4s';
set local statement_timeout = '30s';

-- Privileged internal helper, not a public RPC. Fast path preserves own
-- role lookups used by RLS. Cross-account checks follow existing ordinary
-- administrator delegation boundaries. No new client privileges.
create or replace function mrpst_private.can_lookup_account_security(target_id uuid)
returns boolean language sql stable security invoker set search_path = ''
as $$
  select case
    when auth.uid() is null or target_id is null then false
    when target_id = auth.uid() then true
    else exists (
      select 1 from public.user_profiles p
      where p.user_id = auth.uid() and p.is_active
      and (
        exists(select 1 from public.user_roles r where r.user_id=p.user_id and r.role='super_admin')
        or (
          exists(select 1 from public.user_roles r where r.user_id=p.user_id and r.role='administrator')
          and coalesce((select m.can_view from public.user_module_permissions m where m.user_id=p.user_id and m.module_key='administration'),true)
          and not exists(select 1 from public.user_roles r where r.user_id=target_id and r.role in ('super_admin','administrator'))
        )
      )
    )
  end;
$$;
revoke all on function mrpst_private.can_lookup_account_security(uuid) from public, anon, authenticated, service_role;

create or replace function public.mrpst_has_role(target_user uuid,target_role public.mrpst_role)
returns boolean language sql stable security definer set search_path = ''
as $$
  select case when mrpst_private.can_lookup_account_security(target_user) then
    exists(select 1 from public.user_roles r where r.user_id=target_user and r.role=target_role)
    else false end;
$$;

create or replace function public.mrpst_is_active_user(target_user uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select case when mrpst_private.can_lookup_account_security(target_user) then
    exists(select 1 from public.user_profiles p where p.user_id=target_user and p.is_active)
    else false end;
$$;

-- This trigger has an internal cross-user dependency. Do not rely on the
-- caller-facing lookup guard for a database invariant, including maintenance
-- sessions with no JWT. Preserve the existing trigger semantics.
create or replace function public.mrpst_guard_last_super_admin()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare remaining integer;
begin
 if old.role='super_admin'
    and exists(select 1 from public.user_profiles p where p.user_id=old.user_id and p.is_active)
    and (tg_op='DELETE' or new.role<>'super_admin' or new.user_id<>old.user_id) then
   select count(*) into remaining
   from public.user_roles r
   join public.user_profiles p on p.user_id=r.user_id
   where r.role='super_admin' and p.is_active and r.user_id<>old.user_id;
   if remaining=0 then raise exception 'At least one active super administrator must remain'; end if;
 end if;
 if tg_op='DELETE' then return old; else return new; end if;
end;
$$;

-- Verify owner of the new helper matches the owner of public wrappers before
-- release; test existing grants, admin delegation, direct SQL maintenance,
-- last-super-admin invariant, and read-only RLS behavior in isolation.
commit;
