-- Phase 1: additive changes. Do not run on production until rollback tests and preview pass.
begin;
set local lock_timeout='4s';
set local statement_timeout='60s';
create function mrpst_enrollment_private.scheduled_courses(p_term uuid)
returns table(student_id uuid,course_id uuid)
language sql stable security invoker set search_path=''
as $$
 select distinct s.id,t.course_id
 from public.students s
 join public.departments d on lower(d.code)=lower(s.program_code) and d.is_active
 join public.academic_timetable_entries t on t.department_id=d.id and t.term_id=p_term and t.is_active
 join public.academic_courses c on c.id=t.course_id
 where s.student_status='active' and (lower(trim(t.class_group))=lower(trim(s.cohort)) or lower(trim(t.class_group)) in ('all students','all levels'))
$$;
revoke all on function mrpst_enrollment_private.scheduled_courses(uuid) from public,anon,authenticated;
CREATE OR REPLACE FUNCTION mrpst_enrollment_private.operation(p_action text, p_term uuid, p_mode text, p_department uuid, p_year text, p_student uuid, p_course uuid, p_operation uuid, p_expected jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
    'scheduled',coalesce((select jsonb_agg(x.course_id order by x.course_id) from mrpst_enrollment_private.scheduled_courses(p_term) x where x.student_id=s.id),'[]'::jsonb),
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
end $function$;
create function public.mrpst_create_student_grade(p_enrollment uuid,p_student uuid,p_score numeric,p_grade text,p_remarks text)
returns jsonb language plpgsql security invoker set search_path=''
as $$
declare e public.academic_enrollments%rowtype; g public.academic_grades%rowtype; u uuid:=auth.uid();
begin
 if u is null or not coalesce(public.mrpst_can_manage_students(),false) or not coalesce(public.mrpst_can_manage_academics(),false) then raise exception 'Grade management permission required.' using errcode='42501'; end if;
 if (p_score is not null and (p_score<0 or p_score>100 or p_score::text in ('NaN','Infinity','-Infinity'))) or (p_score is null and nullif(trim(p_grade),'') is null) or length(coalesce(p_grade,''))>20 or length(coalesce(p_remarks,''))>500 then raise exception 'Invalid grade.'; end if;
 select * into e from public.academic_enrollments where id=p_enrollment and student_id=p_student for update;
 if not found or e.enrollment_status not in ('enrolled','completed') then raise exception 'Eligible enrollment not found.'; end if;
 insert into public.academic_grades(student_id,course_id,term_id,score,grade,remarks,entered_by)
 values(e.student_id,e.course_id,e.term_id,p_score,nullif(trim(p_grade),''),nullif(trim(p_remarks),''),u)
 returning * into g;
 return jsonb_build_object('id',g.id,'student_id',g.student_id,'score',g.score,'grade',g.grade,'remarks',g.remarks,'updated_at',g.updated_at);
end $$;
revoke all on function public.mrpst_create_student_grade(uuid,uuid,numeric,text,text) from public,anon;
grant execute on function public.mrpst_create_student_grade(uuid,uuid,numeric,text,text) to authenticated;
create function public.mrpst_save_course_scores(p_term uuid,p_course uuid,p_scores jsonb)
returns jsonb language plpgsql security invoker set search_path=''
as $$
declare u uuid:=auth.uid(); item record; e public.academic_enrollments%rowtype; g public.academic_grades%rowtype; out_rows jsonb:='[]'::jsonb; term_status text; course_active boolean;
begin
 if u is null or not coalesce(public.mrpst_can_manage_academics(),false) then raise exception 'Grade management permission required.' using errcode='42501'; end if;
 if jsonb_typeof(p_scores) is distinct from 'array' then raise exception 'Invalid scores.'; end if;
 if jsonb_array_length(p_scores) not between 1 and 1000 then raise exception 'Invalid score count.'; end if;
 if exists(select 1 from jsonb_to_recordset(p_scores) as x(student_id uuid,score numeric) where student_id is null or score is null or score<0 or score>100 or score::text in ('NaN','Infinity','-Infinity')) or (select count(distinct student_id) from jsonb_to_recordset(p_scores) as x(student_id uuid,score numeric))<>jsonb_array_length(p_scores) then raise exception 'Invalid or duplicate score.'; end if;
 select status into term_status from public.academic_terms where id=p_term for share;
 if not found then raise exception 'Semester not found.'; end if;
 select is_active into course_active from public.academic_courses where id=p_course for share;
 if not found then raise exception 'Course not found.'; end if;
 for item in select * from jsonb_to_recordset(p_scores) as x(student_id uuid,score numeric) order by student_id loop
  select * into e from public.academic_enrollments where student_id=item.student_id and course_id=p_course and term_id=p_term for update;
  if not found then
   if term_status not in ('active','planned') or not course_active then raise exception 'Existing enrollment required for completed semester or inactive course.'; end if;
   if not exists(select 1 from public.students s join public.academic_courses c on c.id=p_course join public.departments d on d.id=c.department_id where s.id=item.student_id and s.student_status='active' and lower(s.program_code)=lower(d.code) and (c.level is null or lower(trim(c.level))=lower(trim(s.cohort)) or lower(trim(c.level))='all levels')) then raise exception 'Student is not eligible for this course.'; end if;
   insert into public.academic_enrollments(student_id,course_id,term_id,enrollment_status,created_by) values(item.student_id,p_course,p_term,'enrolled',u) returning * into e;
  end if;
  if e.enrollment_status not in ('enrolled','completed') then raise exception 'Withdrawn enrollment cannot receive scores.'; end if;
  insert into public.academic_grades(student_id,course_id,term_id,score,entered_by) values(item.student_id,p_course,p_term,item.score,u)
  on conflict(student_id,course_id,term_id) do update set score=excluded.score,entered_by=u
  returning * into g;
  out_rows:=out_rows||jsonb_build_array(jsonb_build_object('student_id',g.student_id,'course_id',g.course_id,'term_id',g.term_id,'score',g.score));
 end loop;
 return out_rows;
end $$;
revoke all on function public.mrpst_save_course_scores(uuid,uuid,jsonb) from public,anon;
grant execute on function public.mrpst_save_course_scores(uuid,uuid,jsonb) to authenticated;
commit;
