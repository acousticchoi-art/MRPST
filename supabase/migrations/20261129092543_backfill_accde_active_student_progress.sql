-- Derive the current year and semester only for active ACCDE-imported students.
-- The source database does not store a direct current-semester value, so use
-- the dominant course level in the current imported term. Tied/ambiguous rows
-- are intentionally left unchanged for manual review.
with level_counts as (
  select
    s.id as student_id,
    c.level,
    count(*) as course_count
  from public.students s
  join public.academic_enrollments e on e.student_id = s.id
  join public.academic_terms t on t.id = e.term_id
  join public.academic_courses c on c.id = e.course_id
  where s.student_status = 'active'
    and t.term_code = '2026-2027-1'
    and c.level in ('1st', '2nd', '3rd', '4th')
  group by s.id, c.level
), ranked_levels as (
  select
    student_id,
    level,
    dense_rank() over (
      partition by student_id
      order by course_count desc
    ) as level_rank
  from level_counts
), unambiguous_levels as (
  select student_id, min(level) as level
  from ranked_levels
  where level_rank = 1
  group by student_id
  having count(*) = 1
)
update public.students s
set
  cohort = case u.level
    when '1st' then 'First Year'
    when '2nd' then 'Second Year'
    when '3rd' then 'Third Year'
    when '4th' then 'Fourth Year'
  end,
  current_semester = case u.level
    when '1st' then 1
    when '2nd' then 3
    when '3rd' then 5
    when '4th' then 7
  end,
  updated_at = now()
from unambiguous_levels u
where s.id = u.student_id
  and s.student_status = 'active'
  and (s.cohort is null or s.current_semester is null);
