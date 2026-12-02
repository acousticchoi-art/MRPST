import LanguageSwitcher from "../LanguageSwitcher";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import StudentSignOut from "./StudentSignOut";
import {studentCardReviewEnabled} from "@/lib/auth/student-card-review";
import StudentRecords, {type Grade,type Timetable,type Loan} from "./StudentRecords";

type PortalData = { student: { student_number: string; full_name: string; program: string | null; current_semester: number | null; admission_year: number | null; student_status: string }; grades: Grade[]; timetable: Timetable[]; loans?: Loan[]; library_linked?: boolean };

export default async function StudentPortal({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const my = locale === "my";
  const t = locale==="en"?{"title":"Student Portal","profile":"Student information","schedule":"Class timetable","grades":"Grades by semester","noSchedule":"No timetable is available for your enrolled courses.","noGrades":"No grades recorded.","number":"Student number","program":"Program","semester":"Current semester","admission":"Admission year","year":"Academic year","term":"Semester","course":"Course","credit":"Credits","score":"Score","grade":"Grade","room":"Room","status":"Student status","unspecified":"Not specified"}:my ? {
    title: "ကျောင်းသား စာမျက်နှာ", profile: "ကျောင်းသားအချက်အလက်", schedule: "အတန်းချိန်ဇယား", grades: "စာသင်နှစ်ဝက်အလိုက် အမှတ်များ", noSchedule: "မှတ်ပုံတင်ထားသော ဘာသာရပ်အတွက် အတန်းချိန်ဇယား မရှိသေးပါ။", noGrades: "မှတ်တမ်းတင်ထားသော အမှတ် မရှိသေးပါ။", number: "ကျောင်းသားနံပါတ်", program: "သင်တန်း", semester: "လက်ရှိ စာသင်နှစ်ဝက်", admission: "ဝင်ခွင့်နှစ်", year: "စာသင်နှစ်", term: "စာသင်နှစ်ဝက်", course: "ဘာသာရပ်", credit: "ယူနစ်", score: "အမှတ်", grade: "အဆင့်", room: "အခန်း", status: "အခြေအနေ", unspecified: "မသတ်မှတ်ရသေးပါ"
  } : {
    title: "학생 포털", profile: "학생 정보", schedule: "수강 시간표", grades: "학기별 성적", noSchedule: "수강 신청한 과목의 시간표가 아직 없습니다.", noGrades: "등록된 성적이 없습니다.", number: "학번", program: "과정", semester: "현재 학기", admission: "입학 연도", year: "학년도", term: "학기", course: "과목", credit: "학점", score: "점수", grade: "성적", room: "강의실", status: "학적 상태", unspecified: "미지정"
  };
  const statusLabels:Record<string,string> = locale==="en"?{active:"Enrolled",leave:"On leave",graduated:"Graduated",withdrawn:"Withdrawn"}:my?{active:"တက်ရောက်ဆဲ",leave:"ခွင့်ယူထား",graduated:"ဘွဲ့ရ",withdrawn:"ကျောင်းထွက်"}:{active:"재학",leave:"휴학",graduated:"졸업",withdrawn:"자퇴"};
  const days = locale==="en"?["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"]:my ? ["တနင်္လာ", "အင်္ဂါ", "ဗုဒ္ဓဟူး", "ကြာသပတေး", "သောကြာ", "စနေ", "တနင်္ဂနွေ"] : ["월", "화", "수", "목", "금", "토", "일"];
  const supabase = await createSupabaseServerClient();
  if (!supabase) redirect(`/${locale}/student-login`);
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect(`/${locale}/student-login`);
  const { data, error } = await supabase.rpc("mrpst_student_portal_data");
  if (error || !data?.student) {
    const kind=error?.message==="Student portal account required"?"unlinked":error?.message==="Active student account required"?"inactive":"unavailable";
    const messages=locale==="en"?{unlinked:"Your login is not linked to a student record. Please ask the school administrator to check your account.",inactive:"Your account is inactive. Please contact the school administrator.",unavailable:"Student information could not be loaded. Please check your connection and try again.",retry:"Try again"}:my?{unlinked:"သင့်အကောင့်ကို ကျောင်းသားမှတ်တမ်းနှင့် မချိတ်ဆက်ရသေးပါ။ ကျောင်းတာဝန်ရှိသူထံ ဆက်သွယ်ပါ။",inactive:"သင့်အကောင့်ကို အသုံးပြု၍ မရပါ။ ကျောင်းတာဝန်ရှိသူထံ ဆက်သွယ်ပါ။",unavailable:"ကျောင်းသားအချက်အလက်ကို ရယူ၍ မရပါ။ အင်တာနက်ချိတ်ဆက်မှုကို စစ်ဆေးပြီး ထပ်မံကြိုးစားပါ။",retry:"ထပ်မံကြိုးစားပါ"}:{unlinked:"학생 계정과 학적 정보가 연결되지 않았습니다. 학교 관리자에게 확인해 주세요.",inactive:"비활성화된 계정입니다. 학교 관리자에게 문의해 주세요.",unavailable:"학생 정보를 불러오지 못했습니다. 인터넷 연결을 확인하고 다시 시도해 주세요.",retry:"다시 시도"};
    return <main className="module-page student-portal">
      <header className="module-page-top"><Link href={`/${locale}`}>MRPST</Link><div className="module-page-tools"><LanguageSwitcher locale={locale==="en"?"en":my?"my":"ko"}/><StudentSignOut locale={locale}/></div></header>
      <section className="module-page-content"><h1>{t.title}</h1><p role="alert">{messages[kind]}</p>{kind==="unavailable"&&<a href={`/${locale}/student`}>{messages.retry}</a>}</section>
    </main>;
  }
  const portal = data as PortalData;
  const parts=new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Yangon",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date());
  const datePart=(type:string)=>parts.find(part=>part.type===type)?.value??"";
  const today=datePart("year")+"-"+datePart("month")+"-"+datePart("day");
  const weekday=new Date(today+"T00:00:00Z").getUTCDay()||7;

  return <main className="module-page student-portal">
    <header className="module-page-top"><Link href={`/${locale}`}>MRPST</Link><div className="module-page-tools"><span>{portal.student.full_name} · {t.title}</span><LanguageSwitcher locale={locale==="en"?"en":my?"my":"ko"}/><StudentSignOut locale={locale} /></div></header>
    <section className="module-page-content">
      <span className="eyebrow">{t.title}</span><h1>{portal.student.full_name}</h1><p>{t.number} {portal.student.student_number} · {portal.student.program || t.unspecified}</p>
      <div className="student-summary">
        <div><span>{t.program}</span><strong>{portal.student.program || t.unspecified}</strong></div>
        <div><span>{t.semester}</span><strong>{portal.student.current_semester ?? "—"}</strong></div>
        <div><span>{t.admission}</span><strong>{portal.student.admission_year ?? "—"}</strong></div>
        <div><span>{t.status}</span><strong>{statusLabels[portal.student.student_status]??portal.student.student_status}</strong></div>
      </div>
      {studentCardReviewEnabled()&&portal.student.student_status==="active"&&<Link className="btn secondary" prefetch={false} href={`/${locale}/student/id-card-review`}>{locale==="en"?"My student ID (review)":my?"ကျောင်းသားကတ် နမူနာ":"내 학생증 (검토)"}</Link>}
      <StudentRecords locale={locale} labels={t} days={days} grades={portal.grades} timetable={portal.timetable} loans={portal.loans} libraryLinked={portal.library_linked} today={today} weekday={weekday}/>
    </section>
  </main>;
}
