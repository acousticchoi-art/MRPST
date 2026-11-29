alter table public.students
  add column if not exists source_enrollment_code integer,
  add column if not exists source_enrollment_label text;

comment on column public.students.source_enrollment_code is
  'Original Students.EnrollID from the imported ACCDE database.';
comment on column public.students.source_enrollment_label is
  'Original Enrollments.Enrollment label from the imported ACCDE database.';

update public.students as s
set source_enrollment_code = case s.student_status
      when 'active' then 1
      when 'graduated' then 2
      when 'withdrawn' then 3
      when 'leave' then 4
    end,
    source_enrollment_label = case s.student_status
      when 'active' then 'Enroll'
      when 'graduated' then 'Gradu'
      when 'withdrawn' then 'Drop'
      when 'leave' then 'Absen'
    end
where exists (
  select 1
  from private.accde_import_map as m
  where m.source_object = 'Students'
    and m.target_table = 'students'
    and m.target_id = s.id
)
and s.source_enrollment_code is null;

alter table public.students
  drop constraint if exists students_source_enrollment_code_check;
alter table public.students
  add constraint students_source_enrollment_code_check
  check (source_enrollment_code is null or source_enrollment_code in (1,2,3,4));
