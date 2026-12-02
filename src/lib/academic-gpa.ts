const gradeScale = [
  {minimum:97, letter:"A+", points:4.3},
  {minimum:94, letter:"A0", points:4.0},
  {minimum:90, letter:"A-", points:3.7},
  {minimum:87, letter:"B+", points:3.3},
  {minimum:84, letter:"B0", points:3.0},
  {minimum:80, letter:"B-", points:2.7},
  {minimum:77, letter:"C+", points:2.3},
  {minimum:74, letter:"C0", points:2.0},
  {minimum:70, letter:"C-", points:1.7},
  {minimum:67, letter:"D+", points:1.3},
  {minimum:64, letter:"D0", points:1.0},
  {minimum:60, letter:"D-", points:0.7},
  {minimum:0, letter:"F", points:0.0},
] as const;

export function gradeForScore(score: number | string | null | undefined) {
  if (score == null || (typeof score === "string" && !score.trim())) return undefined;
  const value = Number(score);
  if (!Number.isFinite(value) || value < 0 || value > 100) return undefined;
  return gradeScale.find(({minimum}) => value >= minimum);
}

export function formatGpa(courses: ReadonlyArray<{
  score: number | string | null | undefined;
  credits: number | string | null | undefined;
}>) {
  let totalCredits = 0;
  let weightedPoints = 0;
  for (const course of courses) {
    const grade = gradeForScore(course.score);
    const credits = Number(course.credits);
    if (!grade || !Number.isFinite(credits) || credits <= 0) continue;
    const creditHundredths = Math.round(credits * 100);
    totalCredits += creditHundredths;
    weightedPoints += Math.round(grade.points * 10) * creditHundredths;
  }
  const roundedGpa = Math.round(weightedPoints * 10 / totalCredits) / 100;
  return totalCredits ? `${roundedGpa.toFixed(2)} / 4.3` : "—";
}

export const gpaText = {
  ko: {course:"평점", semester:"학기 평점", cumulative:"누적 평점"},
  en: {course:"Grade points", semester:"Semester GPA", cumulative:"Cumulative GPA"},
  my: {course:"ပျမ်းမျှအမှတ်", semester:"စာသင်ကာလ GPA", cumulative:"စုစုပေါင်း GPA"},
};
