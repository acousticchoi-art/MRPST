create schema ops_metrics;
revoke all on schema ops_metrics from public, anon, authenticated;
grant usage on schema ops_metrics to authenticated;

create table ops_metrics.daily_workflows (
  day date not null,
  action text not null check (action in ('admin_login','student_login','student_search','enrollment_apply','grade_save')),
  outcome text not null check (outcome in ('success','empty','failed')),
  locale text not null check (locale in ('ko','en','my')),
  layout text not null check (layout in ('narrow','wide')),
  reason text not null check (reason in ('none','network','permission','conflict','other')),
  attempts bigint not null default 0,
  measured bigint not null default 0,
  total_ms bigint not null default 0,
  primary key (day,action,outcome,locale,layout,reason)
);
alter table ops_metrics.daily_workflows enable row level security;
revoke all on ops_metrics.daily_workflows from public, anon, authenticated;

create function ops_metrics.record_workflow(p_action text,p_outcome text,p_locale text,p_layout text,p_reason text,p_elapsed_ms integer)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v_day date := (current_timestamp at time zone 'Asia/Yangon')::date;
begin
  if v_user is null or not coalesce(public.mrpst_is_active_user(v_user),false) then
    raise insufficient_privilege;
  end if;
  if p_action is null or p_outcome is null or p_locale is null or p_layout is null or p_reason is null
     or p_action not in ('admin_login','student_login','student_search','enrollment_apply','grade_save')
     or p_outcome not in ('success','empty','failed')
     or p_locale not in ('ko','en','my') or p_layout not in ('narrow','wide')
     or p_reason not in ('none','network','permission','conflict','other')
     or (p_outcome='failed') <> (p_reason<>'none')
     or (p_outcome='empty' and p_action<>'student_search')
     or (p_action in ('admin_login','student_login') and p_outcome<>'success')
     or p_elapsed_ms < 0 or p_elapsed_ms > 120000 then
    raise invalid_parameter_value;
  end if;
  if p_action in ('enrollment_apply','grade_save') and not coalesce(public.mrpst_can_view_academics(),false) then
    raise insufficient_privilege;
  end if;
  if p_action in ('student_search','admin_login') and not exists (
    select 1 from public.user_roles where user_id=v_user and role<>'student'
  ) then
    raise insufficient_privilege;
  end if;
  insert into ops_metrics.daily_workflows as metrics (day,action,outcome,locale,layout,reason,attempts,measured,total_ms)
  values (v_day,p_action,p_outcome,p_locale,p_layout,p_reason,1,case when p_elapsed_ms is null then 0 else 1 end,coalesce(p_elapsed_ms,0))
  on conflict (day,action,outcome,locale,layout,reason) do update
    set attempts=metrics.attempts+1, measured=metrics.measured+excluded.measured, total_ms=metrics.total_ms+excluded.total_ms;
end;
$$;
revoke all on function ops_metrics.record_workflow(text,text,text,text,text,integer) from public, anon, authenticated;
grant execute on function ops_metrics.record_workflow(text,text,text,text,text,integer) to authenticated;

create function public.mrpst_record_workflow(p_action text,p_outcome text,p_locale text,p_layout text,p_reason text,p_elapsed_ms integer)
returns void language sql security invoker set search_path = '' as $$
  select ops_metrics.record_workflow(p_action,p_outcome,p_locale,p_layout,p_reason,p_elapsed_ms);
$$;
revoke all on function public.mrpst_record_workflow(text,text,text,text,text,integer) from public, anon, authenticated;
grant execute on function public.mrpst_record_workflow(text,text,text,text,text,integer) to authenticated;
