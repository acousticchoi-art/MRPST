-- Keep one canonical academic-year vocabulary across courses, students and timetables.
update public.academic_courses
set level=case lower(trim(level))
  when '1st' then 'First Year' when 'first' then 'First Year' when 'year 1' then 'First Year'
  when '2nd' then 'Second Year' when 'second' then 'Second Year' when 'year 2' then 'Second Year'
  when '3rd' then 'Third Year' when 'third' then 'Third Year' when 'year 3' then 'Third Year'
  when '4th' then 'Fourth Year' when 'fourth' then 'Fourth Year' when 'year 4' then 'Fourth Year'
  else level end
where lower(trim(level)) in ('1st','first','year 1','2nd','second','year 2','3rd','third','year 3','4th','fourth','year 4');

update public.students
set cohort=case lower(trim(cohort))
  when '1st' then 'First Year' when 'first' then 'First Year' when 'year 1' then 'First Year'
  when '2nd' then 'Second Year' when 'second' then 'Second Year' when 'year 2' then 'Second Year'
  when '3rd' then 'Third Year' when 'third' then 'Third Year' when 'year 3' then 'Third Year'
  when '4th' then 'Fourth Year' when 'fourth' then 'Fourth Year' when 'year 4' then 'Fourth Year'
  else cohort end
where lower(trim(cohort)) in ('1st','first','year 1','2nd','second','year 2','3rd','third','year 3','4th','fourth','year 4');

update public.academic_timetable_entries e
set class_group=c.level
from public.academic_courses c
where e.course_id=c.id
  and (e.class_group is null or trim(e.class_group)='' or lower(trim(e.class_group))='default')
  and c.level is not null;
