-- Draft: apply and verify in a separate development database before production.
-- No existing academic record is changed by this DDL.
begin;
create schema if not exists mrpst_enrollment_private;
revoke all on schema mrpst_enrollment_private from public, anon, authenticated;
grant usage on schema mrpst_enrollment_private to authenticated;
create table mrpst_enrollment_private.operations (
 id uuid primary key default gen_random_uuid(),
 term_id uuid not null references public.academic_terms(id) on delete restrict,
 mode text not null check (mode in ('bulk','student','add','withdraw','reactivate')),
 state text not null default 'applied' check (state in ('applied','undone')),
 actor_id uuid not null,
 created_at timestamptz not null default now(),
 items jsonb not null,
 events jsonb not null default '[]'::jsonb
);
alter table mrpst_enrollment_private.operations enable row level security;
revoke all on mrpst_enrollment_private.operations from public, anon, authenticated;
create index operations_term_date_idx on mrpst_enrollment_private.operations(term_id,created_at desc);

-- Exact timetable class-group matching: unknown classes are not auto-assigned.
create function mrpst_enrollment_private.expected_courses(p_term uuid)
returns table(student_id uuid, course_id uuid)
language sql stable security invoker set search_path = ''
as $$
 select distinct s.id,t.course_id
 from public.students s
 join public.departments d on lower(d.code)=lower(s.program_code) and d.is_active
 join public.academic_timetable_entries t on t.department_id=d.id and t.term_id=p_term and t.is_active
 join public.academic_courses c on c.id=t.course_id and c.is_active
 where s.student_status='active'
 and (lower(trim(t.class_group))=lower(trim(s.cohort))
   or lower(trim(t.class_group)) in ('all students','all levels'))
$$;
revoke all on function mrpst_enrollment_private.expected_courses(uuid) from public, anon, authenticated;

create function mrpst_enrollment_private.plan(p_term uuid,p_mode text,p_department uuid,p_year text,p_student uuid,p_course uuid)
returns jsonb language plpgsql stable security invoker set search_path = ''
as $$
declare v_plan jsonb;
begin
 if not exists(select 1 from public.academic_terms where id=p_term and status in ('active','planned')) then
  raise exception 'Select a planned or active semester.';
 end if;
 if p_mode not in ('bulk','student','add','withdraw','reactivate') or p_mode is null then raise exception 'Invalid enrollment operation.'; end if;
 if p_mode in ('student','add','withdraw','reactivate') and p_student is null then raise exception 'Select a student.'; end if;
 if p_mode in ('add','withdraw','reactivate') and p_course is null then raise exception 'Select a course.'; end if;
 if p_mode='bulk' and p_student is not null then raise exception 'Invalid bulk scope.'; end if;
 if p_mode='bulk' and p_course is not null then raise exception 'Invalid bulk course scope.'; end if;
 if p_mode='student' and p_course is not null then raise exception 'Invalid student course scope.'; end if;
 with targets as (
 select e.student_id,e.course_id from mrpst_enrollment_private.expected_courses(p_term) e
 where p_mode in ('bulk','student')
 union
 select p_student,p_course where p_mode in ('add','withdraw','reactivate')
 ), candidates as (
 select t.student_id,t.course_id,
 case when e.id is null then null else to_jsonb(e) end as before,
 case when p_mode='withdraw' then 'withdrawn' else 'enrolled' end as next_status
 from targets t
 join public.students s on s.id=t.student_id and s.student_status='active'
 join public.academic_courses c on c.id=t.course_id
 left join public.departments d on lower(d.code)=lower(s.program_code) and d.is_active
 left join public.academic_enrollments e on e.student_id=t.student_id and e.course_id=t.course_id and e.term_id=p_term
 where (p_student is null or s.id=p_student)
 and (p_department is null or d.id=p_department)
 and (p_year is null or lower(trim(s.cohort))=lower(trim(p_year)))
 and ((p_mode in ('bulk','student','add') and c.is_active and e.id is null)
   or (p_mode='withdraw' and e.enrollment_status='enrolled')
   or (p_mode='reactivate' and c.is_active and e.enrollment_status='withdrawn'))
 and not exists(select 1 from public.academic_grades g where g.student_id=t.student_id and g.course_id=t.course_id and g.term_id=p_term)
 )
 select coalesce(jsonb_agg(to_jsonb(candidates) order by student_id,course_id),'[]'::jsonb) into v_plan from candidates;
 return v_plan;
end $$;
revoke all on function mrpst_enrollment_private.plan(uuid,text,uuid,text,uuid,uuid) from public, anon, authenticated;

create function mrpst_enrollment_private.operation(
 p_action text,p_term uuid,p_mode text,p_department uuid,p_year text,p_student uuid,p_course uuid,p_operation uuid,p_expected jsonb
) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
 v_user uuid:=auth.uid(); v_plan jsonb; v_item jsonb; v_items jsonb:='[]'::jsonb;
 v_before jsonb; v_after jsonb; v_target jsonb; v_current jsonb; v_expected jsonb;
 v_row public.academic_enrollments%rowtype; v_op mrpst_enrollment_private.operations%rowtype;
 v_id uuid; v_student uuid; v_course uuid; v_direction text; v_event jsonb;
begin
 if v_user is null or not coalesce(public.mrpst_can_manage_academics(),false) then
  raise exception 'Academic management permission required.' using errcode='42501';
 end if;
 if p_action='overview' then
  return jsonb_build_object('students',coalesce((
   select jsonb_agg(jsonb_build_object(
    'id',s.id,'student_number',s.student_number,'name',s.full_name,'program_code',s.program_code,'cohort',s.cohort,
    'expected',coalesce((select jsonb_agg(x.course_id order by x.course_id) from mrpst_enrollment_private.expected_courses(p_term) x where x.student_id=s.id),'[]'::jsonb),
    'enrollments',coalesce((select jsonb_agg(jsonb_build_object('id',e.id,'course_id',e.course_id,'status',e.enrollment_status,'has_grade',exists(select 1 from public.academic_grades g where g.student_id=e.student_id and g.course_id=e.course_id and g.term_id=e.term_id)) order by e.course_id) from public.academic_enrollments e where e.student_id=s.id and e.term_id=p_term),'[]'::jsonb)
   ) order by s.student_number,s.id) from public.students s where s.student_status='active'
  ),'[]'::jsonb),'history',coalesce((
   select jsonb_agg(to_jsonb(h) order by h.created_at desc) from (
    select o.id,o.mode,o.state,o.actor_id,o.created_at,jsonb_array_length(o.items) as count,
    (select count(distinct x->>'student_id') from jsonb_array_elements(o.items) x) as student_count,o.events
    from mrpst_enrollment_private.operations o where o.term_id=p_term order by o.created_at desc limit 100
   ) h
  ),'[]'::jsonb));
 elsif p_action='preview' then
  return mrpst_enrollment_private.plan(p_term,p_mode,p_department,p_year,p_student,p_course);
 elsif p_action='history_detail' then
  select * into v_op from mrpst_enrollment_private.operations where id=p_operation and term_id=p_term;
  if not found then raise exception 'Operation not found.'; end if;
  return jsonb_build_object('id',v_op.id,'mode',v_op.mode,'state',v_op.state,'items',v_op.items,'events',v_op.events);
 elsif p_action not in ('apply','undo','redo') or p_action is null then
  raise exception 'Invalid action.';
 end if;
 -- Prevent races with other enrollment/grade writers during the short transaction.
 lock table public.academic_enrollments,public.academic_grades in share row exclusive mode;
 lock table public.academic_terms,public.students,public.academic_courses,public.academic_timetable_entries,public.departments in share mode;
 if not exists(select 1 from public.academic_terms where id=p_term and status in ('active','planned')) then raise exception 'Completed or missing semester cannot be changed.'; end if;
 if p_action='apply' then
  v_plan:=mrpst_enrollment_private.plan(p_term,p_mode,p_department,p_year,p_student,p_course);
  if p_expected is null or v_plan<>p_expected then raise exception 'The enrollment preview changed. Preview again.'; end if;
  if jsonb_array_length(v_plan)=0 then raise exception 'No new or eligible enrollment records.'; end if;
  for v_item in select value from jsonb_array_elements(v_plan) loop
   v_student:=(v_item->>'student_id')::uuid;v_course:=(v_item->>'course_id')::uuid;
   v_before:=nullif(v_item->'before','null'::jsonb);
   if v_before is null then
    insert into public.academic_enrollments(student_id,course_id,term_id,enrollment_status,created_by)
    values(v_student,v_course,p_term,'enrolled',v_user) returning * into v_row;
   else
    update public.academic_enrollments set enrollment_status=v_item->>'next_status'
    where id=(v_before->>'id')::uuid returning * into v_row;
   end if;
   if not found then raise exception 'Enrollment write failed.'; end if;
   v_after:=to_jsonb(v_row);
   v_items:=v_items||jsonb_build_array(jsonb_build_object('student_id',v_student,'course_id',v_course,'before',v_before,'after',v_after,'current',v_after));
  end loop;
  insert into mrpst_enrollment_private.operations(term_id,mode,actor_id,items,events)
  values(p_term,p_mode,v_user,v_items,jsonb_build_array(jsonb_build_object('action','apply','actor_id',v_user,'at',clock_timestamp())))
  returning id into v_id;
  return jsonb_build_object('id',v_id,'count',jsonb_array_length(v_items));
 end if;
 select * into v_op from mrpst_enrollment_private.operations where id=p_operation and term_id=p_term for update;
 if not found then raise exception 'Operation not found.'; end if;
 if (p_action='undo' and v_op.state<>'applied') or (p_action='redo' and v_op.state<>'undone') then raise exception 'Operation state changed. Refresh and try again.'; end if;
 -- Validate every record before changing any; an exception rolls back the entire batch.
 for v_item in select value from jsonb_array_elements(v_op.items) loop
  v_student:=(v_item->>'student_id')::uuid;v_course:=(v_item->>'course_id')::uuid;
  v_expected:=nullif(v_item->'current','null'::jsonb);
  select to_jsonb(e) into v_current from public.academic_enrollments e where e.student_id=v_student and e.course_id=v_course and e.term_id=p_term;
  if v_current is distinct from v_expected then raise exception 'A subsequent enrollment change prevents safe recovery.'; end if;
  if exists(select 1 from public.academic_grades g where g.student_id=v_student and g.course_id=v_course and g.term_id=p_term) then raise exception 'Grade records exist. No enrollment was changed.'; end if;
  v_target:=nullif(case when p_action='undo' then v_item->'before' else v_item->'after' end,'null'::jsonb);
  if v_target is not null and v_target->>'enrollment_status'='enrolled' and not exists(select 1 from public.students where id=v_student and student_status='active') then raise exception 'Student is no longer active. No enrollment was changed.'; end if;
 end loop;
 for v_item in select value from jsonb_array_elements(v_op.items) loop
  v_student:=(v_item->>'student_id')::uuid;v_course:=(v_item->>'course_id')::uuid;
  v_expected:=nullif(v_item->'current','null'::jsonb);
  v_target:=nullif(case when p_action='undo' then v_item->'before' else v_item->'after' end,'null'::jsonb);
  if v_target is null then
   delete from public.academic_enrollments where id=(v_expected->>'id')::uuid returning * into v_row;
   if not found then raise exception 'Enrollment recovery failed.'; end if;
   v_current:=null;
  elsif v_expected is null then
   insert into public.academic_enrollments(id,student_id,course_id,term_id,enrollment_status,created_by,created_at)
   values((v_target->>'id')::uuid,v_student,v_course,p_term,v_target->>'enrollment_status',(v_target->>'created_by')::uuid,(v_target->>'created_at')::timestamptz) returning * into v_row;
   v_current:=to_jsonb(v_row);
  else
   update public.academic_enrollments set enrollment_status=v_target->>'enrollment_status'
   where id=(v_expected->>'id')::uuid returning * into v_row;
   if not found then raise exception 'Enrollment recovery failed.'; end if;
   v_current:=to_jsonb(v_row);
  end if;
  v_items:=v_items||jsonb_build_array(jsonb_set(v_item,'{current}',coalesce(v_current,'null'::jsonb)));
 end loop;
 update mrpst_enrollment_private.operations set state=case when p_action='undo' then 'undone' else 'applied' end,items=v_items,
 events=events||jsonb_build_array(jsonb_build_object('action',p_action,'actor_id',v_user,'at',clock_timestamp())) where id=v_op.id;
 return jsonb_build_object('id',v_op.id,'count',jsonb_array_length(v_items));
end $$;
revoke all on function mrpst_enrollment_private.operation(text,uuid,text,uuid,text,uuid,uuid,uuid,jsonb) from public, anon, authenticated;
grant execute on function mrpst_enrollment_private.operation(text,uuid,text,uuid,text,uuid,uuid,uuid,jsonb) to authenticated;

create function public.mrpst_enrollment_operation(
 p_action text,p_term uuid,p_mode text default null,p_department uuid default null,p_year text default null,p_student uuid default null,p_course uuid default null,p_operation uuid default null,p_expected jsonb default null
) returns jsonb language sql security invoker set search_path = ''
as $$ select mrpst_enrollment_private.operation(p_action,p_term,p_mode,p_department,p_year,p_student,p_course,p_operation,p_expected) $$;
revoke all on function public.mrpst_enrollment_operation(text,uuid,text,uuid,text,uuid,uuid,uuid,jsonb) from public, anon, authenticated;
grant execute on function public.mrpst_enrollment_operation(text,uuid,text,uuid,text,uuid,uuid,uuid,jsonb) to authenticated;
commit;
