import Link from "next/link";
import { missingScheduledCourses, missingScoreEnrollments } from "@/lib/academic-pending";
import { allRows } from "@/lib/complete-rows";
import type { createSupabaseServerClient } from "@/lib/supabase/server";

type Locale = "my" | "ko" | "en";
type Client = NonNullable<Awaited<ReturnType<typeof createSupabaseServerClient>>>;
type Failure = {stage: string; code?: string};

const labels = {
  ko: {title:"오늘 처리할 일", grades:"성적 미입력 건", enrollments:"수강 미배정·누락 학생", term:"진행 중인 학기 없음", unavailable:"조회 실패", details:"조회 오류 상세", retry:"새로고침 후 다시 확인", checked:"확인 시각", stages:["진행 학기 조회", "수강 기록 조회", "성적 기록 조회", "시간표 기준 배정 현황 조회"]},
  en: {title:"Work to review", grades:"Missing scores", enrollments:"Students with missing enrollments", term:"No active semester", unavailable:"Unable to load", details:"Data request details", retry:"Refresh to try again", checked:"Checked at", stages:["Active semester lookup", "Enrollment records", "Grade records", "Timetable enrollment overview"]},
  my: {title:"စစ်ဆေးရန် လုပ်ငန်းများ", grades:"မဖြည့်ရသေးသော ရမှတ်များ", enrollments:"ဘာသာရပ် စာရင်းမပြည့်စုံသော ကျောင်းသားများ", term:"လက်ရှိ စာသင်ကာလ မရှိပါ", unavailable:"ရယူ၍ မရပါ", details:"အချက်အလက် ရယူမှု အမှားအသေးစိတ်", retry:"စာမျက်နှာကို ပြန်ဖွင့်၍ ထပ်မံစစ်ဆေးပါ", checked:"စစ်ဆေးချိန်", stages:["လက်ရှိ စာသင်ကာလ ရယူခြင်း", "ဘာသာရပ် စာရင်းများ ရယူခြင်း", "ရမှတ်မှတ်တမ်းများ ရယူခြင်း", "အချိန်ဇယားအရ ဘာသာရပ် စာရင်းအခြေအနေ ရယူခြင်း"]},
};

export function DashboardRequestDetails({lang, failures}: {lang: Locale; failures: Failure[]}) {
  if (!failures.length) return null;
  const t = labels[lang];
  const checked = new Date();
  return <details className="dashboard-empty" data-no-translate data-no-inline-edit>
    <summary>{t.details} ({failures.length})</summary>
    <ul>{failures.map(({stage, code}) => <li key={stage}>
      {stage}{code && /^[A-Z0-9]{3,12}$/.test(code) ? <> · <code>{code}</code></> : null}
    </li>)}</ul>
    <p>{t.checked} <time dateTime={checked.toISOString()}>{new Intl.DateTimeFormat(lang === "my" ? "my-MM" : lang, {
      dateStyle:"short", timeStyle:"short", timeZone:"Asia/Yangon",
    }).format(checked)}</time></p>
    <p>{t.retry}</p>
  </details>;
}

export default async function PendingWork({supabase, lang, locale}: {supabase: Client; lang: Locale; locale: string}) {
  const t = labels[lang];
  const {data: term, error: termError} = await supabase.from("academic_terms").select("id,name")
    .eq("status", "active").order("start_date", {ascending:false}).order("id").limit(1).maybeSingle();
  const failures: Failure[] = [];
  if (termError) failures.push({stage:t.stages[0], code:termError.code});
  let missingGrades: number | null = null;
  let studentsMissingEnrollments: number | null = null;
  if (term) {
    const [enrollments, grades, overview] = await Promise.all([
      allRows((start,end) => supabase.from("academic_enrollments").select("id,student_id,course_id,enrollment_status", {count:"exact"})
        .eq("term_id", term.id).in("enrollment_status", ["enrolled", "completed"]).order("id").range(start,end), 1000),
      allRows((start,end) => supabase.from("academic_grades").select("id,student_id,course_id,score", {count:"exact"})
        .eq("term_id", term.id).not("score", "is", null).order("id").range(start,end), 1000),
      supabase.rpc("mrpst_enrollment_operation", {p_action:"overview", p_term:term.id}),
    ]);
    if (enrollments.error) failures.push({stage:t.stages[1]});
    if (grades.error) failures.push({stage:t.stages[2]});
    if (!enrollments.error && !grades.error) {
      missingGrades = missingScoreEnrollments(enrollments.data, grades.data).length;
    }
    if (overview.error || !Array.isArray(overview.data?.students)) {
      failures.push({stage:t.stages[3], code:overview.error?.code});
    } else {
      studentsMissingEnrollments = overview.data.students.filter((student: Parameters<typeof missingScheduledCourses>[0]) =>
        missingScheduledCourses(student).length > 0).length;
    }
  }
  const tasks = [
    {tab:"grades", title:t.grades, count:missingGrades},
    {tab:"enrollment", title:t.enrollments, count:studentsMissingEnrollments},
  ];
  return <section className="dashboard-panel" data-no-translate data-no-inline-edit>
    <div className="dashboard-panel-head"><h2>{t.title}</h2>{term && <span>{term.name}</span>}</div>
    {term && <div className="dashboard-event-list">{tasks.map(task => <article key={task.tab}>
      <Link prefetch={false} href={`/${locale}/admin/academics?${new URLSearchParams({tab:task.tab, term:term.id, filter:"pending"})}`}>{task.title}</Link>
      <strong>{task.count ?? t.unavailable}</strong>
    </article>)}</div>}
    {!term && !termError && <p className="dashboard-empty">{t.term}</p>}
    <DashboardRequestDetails lang={lang} failures={failures}/>
  </section>;
}
