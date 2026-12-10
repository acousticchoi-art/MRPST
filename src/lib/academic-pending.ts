type Enrollment = {student_id: string; course_id: string; enrollment_status: string};
type Grade = {student_id: string; course_id: string; score: number | null};

export function missingScoreEnrollments<T extends Enrollment>(enrollments: T[], grades: Grade[]) {
  const entered = new Set(grades.filter(grade => grade.score != null)
    .map(grade => `${grade.student_id}|${grade.course_id}`));
  return enrollments.filter(enrollment =>
    ["enrolled", "completed"].includes(enrollment.enrollment_status) &&
    !entered.has(`${enrollment.student_id}|${enrollment.course_id}`));
}

type ScheduledStudent = {
  scheduled?: string[];
  expected: string[];
  enrollments: {course_id: string}[];
};

export function missingScheduledCourses(student: ScheduledStudent) {
  return (student.scheduled ?? student.expected)
    .filter(course => !student.enrollments.some(enrollment => enrollment.course_id === course));
}
