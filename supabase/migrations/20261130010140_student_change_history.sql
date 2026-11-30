create table if not exists public.student_change_history (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  entity_type text not null check (entity_type in ('student','enrollment','grade','graduation')),
  entity_id uuid not null,
  action text not null check (action in ('created','updated','deleted')),
  record_label text,
  changes jsonb not null default '[]'::jsonb check (jsonb_typeof(changes) = 'array'),
  actor_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists student_change_history_student_created_idx
  on public.student_change_history(student_id, created_at desc);

alter table public.student_change_history enable row level security;

drop policy if exists "Student managers read change history" on public.student_change_history;
create policy "Student managers read change history"
  on public.student_change_history
  for select
  to authenticated
  using (public.mrpst_can_manage_students());

revoke all on public.student_change_history from anon;
revoke insert, update, delete on public.student_change_history from authenticated;
grant select on public.student_change_history to authenticated;

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create or replace function private.mrpst_capture_student_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row jsonb;
  v_old jsonb := '{}'::jsonb;
  v_new jsonb := '{}'::jsonb;
  v_changes jsonb := '[]'::jsonb;
  v_student_id uuid;
  v_entity_id uuid;
  v_entity_type text;
  v_action text;
  v_record_label text;
begin
  v_row := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
  v_entity_id := (v_row->>'id')::uuid;
  v_student_id := case when tg_table_name = 'students'
    then v_entity_id
    else (v_row->>'student_id')::uuid
  end;
  v_entity_type := case tg_table_name
    when 'students' then 'student'
    when 'academic_enrollments' then 'enrollment'
    when 'academic_grades' then 'grade'
    when 'student_graduations' then 'graduation'
  end;
  v_action := case tg_op when 'INSERT' then 'created' when 'UPDATE' then 'updated' else 'deleted' end;

  if tg_op <> 'INSERT' then
    v_old := case tg_table_name
      when 'students' then jsonb_strip_nulls(to_jsonb(old) - array['id','auth_user_id','created_by','created_at','updated_at','source_enrollment_code','source_enrollment_label'])
      when 'academic_enrollments' then jsonb_strip_nulls(to_jsonb(old) - array['id','student_id','created_by','created_at','updated_at'])
      when 'academic_grades' then jsonb_strip_nulls(to_jsonb(old) - array['id','student_id','entered_by','created_at','updated_at'])
      when 'student_graduations' then jsonb_strip_nulls(to_jsonb(old) - array['id','student_id','approved_by','approved_at','created_at'])
      else '{}'::jsonb
    end;
  end if;

  if tg_op <> 'DELETE' then
    v_new := case tg_table_name
      when 'students' then jsonb_strip_nulls(to_jsonb(new) - array['id','auth_user_id','created_by','created_at','updated_at','source_enrollment_code','source_enrollment_label'])
      when 'academic_enrollments' then jsonb_strip_nulls(to_jsonb(new) - array['id','student_id','created_by','created_at','updated_at'])
      when 'academic_grades' then jsonb_strip_nulls(to_jsonb(new) - array['id','student_id','entered_by','created_at','updated_at'])
      when 'student_graduations' then jsonb_strip_nulls(to_jsonb(new) - array['id','student_id','approved_by','approved_at','created_at'])
      else '{}'::jsonb
    end;
  end if;

  select coalesce(
    jsonb_agg(
      jsonb_build_object('field', fields.field_name, 'before', v_old->fields.field_name, 'after', v_new->fields.field_name)
      order by fields.field_name
    ),
    '[]'::jsonb
  )
  into v_changes
  from (
    select distinct key as field_name
    from jsonb_object_keys(v_old || v_new) as keys(key)
  ) fields
  where v_old->fields.field_name is distinct from v_new->fields.field_name;

  if jsonb_array_length(v_changes) = 0 then
    if tg_op = 'DELETE' then return old; else return new; end if;
  end if;

  if tg_table_name in ('academic_enrollments','academic_grades') then
    select concat_ws(' · ', c.course_code, c.title, t.name)
      into v_record_label
    from public.academic_courses c
    left join public.academic_terms t on t.id = (v_row->>'term_id')::uuid
    where c.id = (v_row->>'course_id')::uuid;
  elsif tg_table_name = 'student_graduations' then
    v_record_label := concat(v_row->>'graduation_year', ' / ', v_row->>'degree_name');
  end if;

  insert into public.student_change_history(
    student_id, entity_type, entity_id, action, record_label, changes, actor_id
  ) values (
    v_student_id, v_entity_type, v_entity_id, v_action, nullif(v_record_label,''), v_changes, auth.uid()
  );

  if tg_op = 'DELETE' then return old; else return new; end if;
end;
$$;

revoke all on function private.mrpst_capture_student_change() from public, anon, authenticated;

drop trigger if exists students_capture_change on public.students;
create trigger students_capture_change
  after update on public.students
  for each row execute function private.mrpst_capture_student_change();

drop trigger if exists academic_enrollments_capture_change on public.academic_enrollments;
create trigger academic_enrollments_capture_change
  after insert or update or delete on public.academic_enrollments
  for each row execute function private.mrpst_capture_student_change();

drop trigger if exists academic_grades_capture_change on public.academic_grades;
create trigger academic_grades_capture_change
  after insert or update or delete on public.academic_grades
  for each row execute function private.mrpst_capture_student_change();

drop trigger if exists student_graduations_capture_change on public.student_graduations;
create trigger student_graduations_capture_change
  after insert or update or delete on public.student_graduations
  for each row execute function private.mrpst_capture_student_change();
