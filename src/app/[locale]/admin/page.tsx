import {englishDisplay} from "@/lib/english-display";
import LanguageSwitcher from "../LanguageSwitcher";
import Link from "next/link";
import {Suspense,type ReactNode} from "react";
import dynamic from "next/dynamic";
import {redirect} from "next/navigation";
import {createSupabaseServerClient} from "@/lib/supabase/server";
import {isSupabaseConfigured} from "@/lib/supabase/config";
import {MODULES,canAccessModule,type MrpstRole} from "@/lib/auth/permissions";
import AdminActions from "./AdminActions";
import AdminMenuDetails from "./AdminMenuDetails";
import InlineAdminEditor from "./InlineAdminEditor";
import PendingWork, {DashboardRequestDetails} from "./PendingWork";
const AdminMyanmarTranslator=dynamic(()=>import("./AdminMyanmarTranslator"));

const copy = {
  en: {
    admin:"MRPST ADMINISTRATION", dashboard:"Dashboard", view:"View Website ↗",
    eyebrow:"INTEGRATED SCHOOL MANAGEMENT", title:"Administration Dashboard",
    subtitle:"Academic and school operations at a glance.",
    graduateTotal:"Total Graduates", currentStudents:"Current Students", schedule:"Schedule Management",
    modules:"Management", open:"Open →", groups:{academic:"Academic & Students",finance:"Finance",operations:"School Operations",system:"System & Website"},
    finance:["Financial Management","General finance, special funds, scholarship fund, budgets and approvals."],
    students:["Student Management","Student profiles, academic records and student scholarships."],
    academics:["Academic Management","Departments, courses, semesters, class schedules and academic results."],
    facilities:["School Facilities","Buildings, equipment inventory, vehicles, maintenance and repairs."],
    library:["Library Management","Book catalogue, circulation, loans, returns and library members."],
    meetings:["Meeting Materials","Academic committee, faculty and staff meeting records and documents."],
    administration:["Account & Permission Management","Create accounts, change passwords, assign roles and departments, and review changes."],
    website:["Website Management","Public website content, institutional history, announcements and contact details."],
    denied:"Access not assigned", deniedText:"Your account does not have an active MRPST profile and role. Ask the Super Administrator to grant access.",
    back:"Return to website", preview:"Preview mode: configure Supabase and assign staff roles to activate secure, role-specific access. Dashboard figures are placeholders."
  },
  ko: {
    admin:"MRPST 관리자", dashboard:"대시보드", view:"홈페이지 보기 ↗",
    eyebrow:"통합 학교 관리 시스템", title:"행정 대시보드",
    subtitle:"학사 및 학교 운영 현황을 한눈에 확인합니다.",
    graduateTotal:"총 졸업생", currentStudents:"재학생", schedule:"일정 관리",
    modules:"관리 메뉴", open:"열기 →", groups:{academic:"학사·학생",finance:"재정",operations:"학교 운영",system:"시스템·홈페이지"},
    finance:["재정 관리","일반 회계, 특별 기금, 장학 기금, 예산 및 지출 승인을 관리합니다."],
    students:["학생 관리","학생 인적 사항, 학적 기록 및 장학 내역을 관리합니다."],
    academics:["학사 관리","학과, 과목, 학기, 수업 시간표 및 학업 성적을 관리합니다."],
    facilities:["시설 관리","건물, 비품, 차량, 시설 유지 보수 및 수리를 관리합니다."],
    library:["도서관 관리","도서 목록, 대출·반납 및 도서관 이용자를 관리합니다."],
    meetings:["회의 자료","학사위원회와 교수·직원 회의 기록 및 문서를 관리합니다."],
    administration:["계정·권한 관리","회원 계정 생성, 비밀번호 변경, 역할·부서 지정 및 변경 이력을 관리합니다."],
    website:["홈페이지 관리","학교 소개, 연혁, 공지사항 및 연락처 등 홈페이지 콘텐츠를 관리합니다."],
    denied:"접근 권한이 없습니다", deniedText:"현재 계정에 활성화된 MRPST 프로필 또는 역할이 없습니다. 최고 관리자에게 권한을 요청하세요.",
    back:"홈페이지로 돌아가기", preview:"미리보기 모드: Supabase를 연결하고 직원 역할을 지정하면 권한별 관리 기능이 활성화됩니다. 통계는 데이터 연동 후 표시됩니다."
  },
  my: {
    admin:"MRPST အုပ်ချုပ်ရေး", dashboard:"ဒက်ရှ်ဘုတ်", view:"ဝဘ်ဆိုက်ကြည့်ရန် ↗",
    eyebrow:"ပေါင်းစည်းထားသော ကျောင်းစီမံခန့်ခွဲမှု", title:"အုပ်ချုပ်ရေး ဒက်ရှ်ဘုတ်",
    subtitle:"ပညာရေးနှင့် ကျောင်းလုပ်ငန်းဆောင်ရွက်မှု အခြေအနေများ။",
    graduateTotal:"ဘွဲ့ရကျောင်းသား စုစုပေါင်း", currentStudents:"လက်ရှိကျောင်းသား", schedule:"အချိန်ဇယား စီမံခန့်ခွဲမှု",
    modules:"စီမံခန့်ခွဲမှု", open:"ဖွင့်ရန် →", groups:{academic:"ပညာရေးနှင့် ကျောင်းသား",finance:"ဘဏ္ဍာရေး",operations:"ကျောင်းလုပ်ငန်း",system:"စနစ်နှင့် ဝဘ်ဆိုက်"},
    finance:["ဘဏ္ဍာရေးစီမံခန့်ခွဲမှု","အထွေထွေဘဏ္ဍာရေး၊ အထူးရန်ပုံငွေ၊ ပညာသင်ဆုရန်ပုံငွေ၊ ဘတ်ဂျက်နှင့် အတည်ပြုချက်များ။"],
    students:["ကျောင်းသားစီမံခန့်ခွဲမှု","ကျောင်းသားကိုယ်ရေးအချက်အလက်၊ ပညာရေးမှတ်တမ်းနှင့် ပညာသင်ဆုများ။"],
    academics:["ပညာရေးစီမံခန့်ခွဲမှု","ဌာန၊ သင်ခန်းစာ၊ စာသင်နှစ်၊ အချိန်ဇယားနှင့် ရလဒ်များ။"],
    facilities:["ကျောင်းအဆောက်အအုံနှင့် ပစ္စည်းများ","အဆောက်အအုံ၊ ပစ္စည်းစာရင်း၊ ယာဉ်၊ ပြုပြင်ထိန်းသိမ်းမှုများ။"],
    library:["စာကြည့်တိုက်စီမံခန့်ခွဲမှု","စာအုပ်စာရင်း၊ ငှားရမ်းခြင်း၊ ပြန်အပ်ခြင်းနှင့် အသင်းဝင်များ။"],
    meetings:["အစည်းအဝေးမှတ်တမ်းများ","ပညာရေးကော်မတီ၊ ဆရာ၊ ဆရာမနှင့် ဝန်ထမ်းအစည်းအဝေးမှတ်တမ်းများ။"],
    administration:["အကောင့်နှင့် ခွင့်ပြုချက်စီမံခန့်ခွဲမှု","အကောင့်ဖန်တီးခြင်း၊ စကားဝှက်ပြောင်းခြင်း၊ ရာထူးနှင့် ဌာနသတ်မှတ်ခြင်း။"],
    website:["ဝဘ်ဆိုက်စီမံခန့်ခွဲမှု","ကျောင်းအကြောင်းအရာ၊ သမိုင်းကြောင်း၊ ကြေညာချက်နှင့် ဆက်သွယ်ရန်အချက်အလက်။"],
    denied:"ဝင်ရောက်ခွင့် မရှိပါ", deniedText:"သင့်အကောင့်တွင် အသုံးပြုနိုင်သော MRPST အခန်းကဏ္ဍ မရှိပါ။ အုပ်ချုပ်ရေးမှူးထံ ဆက်သွယ်ပါ။",
    back:"ဝဘ်ဆိုက်သို့ ပြန်သွားရန်", preview:"အစမ်းကြည့်ရှုမှု: Supabase ချိတ်ဆက်ပြီး ဝန်ထမ်းရာထူးများ သတ်မှတ်ပါက စီမံခန့်ခွဲမှုကို အသုံးပြုနိုင်ပါမည်။"
  }
} as const;


type DashboardLang="en"|"ko"|"my";
type GraduateBreakdownRow={ethnicity:string|null;program_code:string|null};

const ethnicityCopy={
  en:{title:"Graduates by ethnicity and department",theology:"Theology",ece:"Early Childhood Education",ethnicity:"Ethnicity",other:"Other / Unassigned",total:"Total",missing:"Not recorded",loading:"Loading graduate statistics…",error:"Graduate breakdown could not be loaded.",empty:"No graduated students.",note:"Based on graduated students visible to your account."},
  ko:{title:"학과별·종족별 졸업생 현황",theology:"신학과",ece:"유아교육과",ethnicity:"종족",other:"기타 / 미지정",total:"합계",missing:"미입력",loading:"졸업생 통계를 불러오는 중…",error:"종족별 졸업생 통계를 불러오지 못했습니다.",empty:"졸업생이 없습니다.",note:"현재 계정에서 조회할 수 있는 졸업 처리 학생 기준입니다."},
  my:{title:"ဌာနနှင့် လူမျိုးအလိုက် ဘွဲ့ရကျောင်းသားစာရင်း",theology:"ဓမ္မပညာဌာန",ece:"ကလေးသူငယ်ပညာရေးဌာန",ethnicity:"လူမျိုး",other:"အခြား / မသတ်မှတ်ရသေး",total:"စုစုပေါင်း",missing:"မဖြည့်ရသေး",loading:"ဘွဲ့ရကျောင်းသားစာရင်းကို ရယူနေပါသည်…",error:"ဘွဲ့ရကျောင်းသားစာရင်းကို မရယူနိုင်ပါ။",empty:"ဘွဲ့ရကျောင်းသား မရှိသေးပါ။",note:"သင့်အကောင့်မှ ကြည့်ရှုနိုင်သော ဘွဲ့ရကျောင်းသားများကို အခြေခံထားပါသည်။"}
} as const;

async function GraduateEthnicityPanel({supabase,lang,expectedCount}:{supabase:NonNullable<Awaited<ReturnType<typeof createSupabaseServerClient>>>;lang:DashboardLang;expectedCount:number|null}) {
  const t=ethnicityCopy[lang];
  const rows:GraduateBreakdownRow[]=[];
  const pageSize=500;
  let failed=false;
  // Use the authenticated server client and existing RLS; fetch only the two aggregate dimensions.
  // Bound each request and check completeness before presenting totals.
  try {
    if(expectedCount===null||expectedCount<0) failed=true;
    else for(let offset=0;offset<expectedCount;offset+=pageSize){
      const {data,error}=await supabase.from("students").select("program_code,ethnicity").eq("student_status","graduated").order("id",{ascending:true}).range(offset,Math.min(offset+pageSize,expectedCount)-1);
      if(error||!data||data.length!==Math.min(pageSize,expectedCount-offset)){failed=true;break;}
      rows.push(...data);
    }
  }catch{failed=true;}
  const grouped=new Map<string|null,{theology:number;ece:number;other:number;total:number}>();
  const totals={theology:0,ece:0,other:0,total:0};
  for(const row of rows){
    const key=row.ethnicity?.trim()||null;
    const code=row.program_code?.trim().toLowerCase();
    const department=code==="theology"?"theology":code==="ece"?"ece":"other";
    const counts=grouped.get(key)??{theology:0,ece:0,other:0,total:0};
    counts[department]++;counts.total++;totals[department]++;totals.total++;
    grouped.set(key,counts);
  }
  const sorted=[...grouped.entries()].sort(([a,x],[b,y])=>a===null?1:b===null?-1:y.total-x.total||a.localeCompare(b,"en"));
  const showOther=totals.other>0;
  return <section className="dashboard-panel" style={{marginBottom:16,minWidth:0}} data-no-inline-edit data-no-translate>
    <style>{`
      @media (max-width: 1000px) {
        .admin .student-table.graduate-ethnicity-table {
          width: 100%; min-width: 0; table-layout: fixed; white-space: normal;
        }
        .admin .graduate-ethnicity-table .graduate-ethnicity-name { width: 34%; }
        .admin .graduate-ethnicity-table[data-has-other="true"] .graduate-ethnicity-name { width: 28%; }
        .admin .graduate-ethnicity-table :is(th,td) {
          box-sizing: border-box; padding: 10px 4px; font-size: 12px;
          line-height: 1.45; white-space: normal; overflow-wrap: anywhere;
          word-break: normal; overflow: visible; text-overflow: clip; max-width: none;
        }
        .admin .graduate-ethnicity-table th { font-size: 11px; }
        .admin .graduate-ethnicity-table .graduate-ece-full { display: none; }
        .admin .graduate-ethnicity-table .graduate-ece-short { display: inline; }
      }
      @media (min-width: 1001px) {
        .admin .graduate-ethnicity-table .graduate-ece-short { display: none; }
      }
    `}</style>
    <div className="dashboard-panel-head"><div><h2>{t.title}</h2><p className="dashboard-empty" style={{padding:0,textAlign:"left",margin:"6px 0 12px"}}>{t.note}</p></div></div>
    {failed||rows.length!==expectedCount?<p className="dashboard-empty" role="alert">{t.error}</p>:!rows.length?<p className="dashboard-empty">{t.empty}</p>:<div className="student-table-wrap">
      <table className="student-table graduate-ethnicity-table" aria-label={t.title} data-has-other={showOther?"true":"false"}>
        <colgroup><col className="graduate-ethnicity-name"/><col/><col/>{showOther&&<col/>}<col/></colgroup>
        <thead><tr><th scope="col">{t.ethnicity}</th><th scope="col" style={{textAlign:"right"}}>{t.theology}</th><th scope="col" style={{textAlign:"right"}}>{lang==="en"?<><span className="graduate-ece-full">{t.ece}</span><abbr className="graduate-ece-short" title={t.ece}>ECE</abbr></>:t.ece}</th>{showOther&&<th scope="col" style={{textAlign:"right"}}>{t.other}</th>}<th scope="col" style={{textAlign:"right"}}>{t.total}</th></tr></thead>
        <tbody>{sorted.map(([ethnicity,counts])=><tr key={ethnicity===null?"missing":"ethnicity:"+ethnicity}><td>{ethnicity??t.missing}</td><td style={{textAlign:"right"}}>{counts.theology}</td><td style={{textAlign:"right"}}>{counts.ece}</td>{showOther&&<td style={{textAlign:"right"}}>{counts.other}</td>}<td style={{textAlign:"right",fontWeight:650}}>{counts.total}</td></tr>)}</tbody>
        <tfoot><tr style={{background:"#f7f7f4",fontWeight:700}}><td>{t.total}</td><td style={{textAlign:"right"}}>{totals.theology}</td><td style={{textAlign:"right"}}>{totals.ece}</td>{showOther&&<td style={{textAlign:"right"}}>{totals.other}</td>}<td style={{textAlign:"right"}}>{totals.total}</td></tr></tfoot>
      </table>
    </div>}
  </section>;
}

export default async function Admin({params}:{params:Promise<{locale:string}>}) {
  const {locale}=await params;
  const lang=(locale==="en"?"en":locale==="my"?"my":"ko") as "my"|"en"|"ko";
  const t=copy[lang];
  const supabase=await createSupabaseServerClient();
  if(!supabase) return <main className="login-wrap"><section className="login-card"><span className="eyebrow">MRPST</span><h1>{lang==="en"?"Could not connect to the administration service":lang==="my"?"စီမံခန့်ခွဲသူ ဝန်ဆောင်မှုသို့ ချိတ်ဆက်၍ မရပါ":"관리자 서비스에 연결할 수 없습니다"}</h1><p className="login-intro">{lang==="en"?"The authentication service is unavailable. Check the configuration and try again.":lang==="my"?"အကောင့်ဝင်ရောက်မှု ဝန်ဆောင်မှုကို မသတ်မှတ်ရသေးသောကြောင့် စီမံခန့်ခွဲသူစာမျက်နှာကို ဖွင့်၍မရပါ။ ဝန်ဆောင်မှုဆက်တင်များကို စစ်ဆေးပြီး ထပ်မံကြိုးစားပါ။":"로그인 서비스 설정이 확인되지 않아 관리자 화면을 열 수 없습니다. 서비스 설정을 확인한 뒤 다시 시도해 주세요."}</p><Link className="btn secondary" href={`/${locale}`}>{lang==="en"?"Return to website":lang==="my"?"ဝဘ်ဆိုက်သို့ ပြန်သွားရန်":"홈페이지로 돌아가기"}</Link></section></main>;
  let userEmail="";
  let roles:MrpstRole[]=[];
  let moduleOverrides:{module_key:string;can_view:boolean;can_manage:boolean}[]=[];
  let accessDenied=false;
  if(supabase){
    const {data:{user}}=await supabase.auth.getUser();
    if(!user) redirect(`/${locale}/login`);
    userEmail=user.email??"";
    const [{data:roleRows,error},{data:profile,error:profileError},{data:overrides,error:permissionsError}]=await Promise.all([
      supabase.from("user_roles").select("role, department_id").eq("user_id",user.id),
      supabase.from("user_profiles").select("is_active").eq("user_id",user.id).maybeSingle(),
      supabase.from("user_module_permissions").select("module_key,can_view,can_manage").eq("user_id",user.id)
    ]);
    accessDenied=Boolean(error||profileError||permissionsError||!roleRows?.length||profile?.is_active!==true);
    roles=(roleRows??[]).map(row=>row.role as MrpstRole);
    moduleOverrides=overrides??[];
  }
  if(accessDenied) return <main className="login-wrap"><section className="login-card"><span className="eyebrow">MRPST</span><h1>{t.denied}</h1><p className="login-intro">{t.deniedText}</p><Link className="btn secondary" href={`/${locale}`}>{t.back}</Link></section></main>;
  const visible=Object.entries(MODULES).filter(([key])=>!supabase||canAccessModule(roles,key as keyof typeof MODULES,moduleOverrides));
  if(supabase&&roles.length>0&&roles.every(role=>role==="student")&&!visible.length)redirect(`/${locale}/student`);
  const canAccessAcademics=visible.some(([key])=>key==="academics");
  const academicPermission=moduleOverrides.find(item=>item.module_key==="academics");
  const canReviewPendingWork=canAccessAcademics&&
    (roles.includes("super_admin")||roles.includes("administrator")||
      (academicPermission?.can_manage??roles.includes("academic_officer")));
  const canAccessWebsite=visible.some(([key])=>key==="website");
  const today=new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Yangon",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
  const weekStartDate=new Date(today+"T12:00:00Z");
  weekStartDate.setUTCDate(weekStartDate.getUTCDate()-weekStartDate.getUTCDay());
  const weekEndDate=new Date(weekStartDate);
  weekEndDate.setUTCDate(weekEndDate.getUTCDate()+6);
  const dateFormat=new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Yangon",year:"numeric",month:"2-digit",day:"2-digit"});
  const weekStart=dateFormat.format(weekStartDate);
  const weekEnd=dateFormat.format(weekEndDate);
  const [activeStudentCount,graduateCount,upcomingResult,upcomingCountResult,announcementResult]=await Promise.all([
    supabase?supabase.from("students").select("id",{count:"exact",head:true}).eq("student_status","active"):Promise.resolve({count:null,error:null}),
    supabase?supabase.from("students").select("id",{count:"exact",head:true}).eq("student_status","graduated"):Promise.resolve({count:null,error:null}),
    supabase?supabase.from("academic_calendar_events").select("id,title,start_date,start_time,event_type,location").gte("start_date",weekStart).lte("start_date",weekEnd).order("start_date",{ascending:true}).limit(5):Promise.resolve({data:[],error:null}),
    supabase?supabase.from("academic_calendar_events").select("id",{count:"exact",head:true}).gte("start_date",weekStart).lte("start_date",weekEnd):Promise.resolve({count:null,error:null}),
    supabase?supabase.from("website_contents").select("content_key,title,body,is_published,updated_at").eq("content_type","announcement").in("locale",["all",locale]).order("updated_at",{ascending:false}).limit(3):Promise.resolve({data:[],error:null})
  ]);
  const dashboardQueryErrors=[
    activeStudentCount.error&&(lang==="en"?"Current student statistics":lang==="my"?"လက်ရှိကျောင်းသား စာရင်းအင်း":"재학생 통계"),
    graduateCount.error&&(lang==="en"?"Graduate statistics":lang==="my"?"ဘွဲ့ရကျောင်းသား စာရင်းအင်း":"졸업생 통계"),
    upcomingResult.error&&(lang==="en"?"Academic calendar":lang==="my"?"ပညာရေးပြက္ခဒိန်":"학사 일정"),
    upcomingCountResult.error&&(lang==="en"?"Event count":lang==="my"?"အစီအစဉ် အရေအတွက်":"일정 집계"),
    announcementResult.error&&(lang==="en"?"Announcements":lang==="my"?"ကြေညာချက်များ":"공지사항")
  ].filter(Boolean);
  const hasStudentStats=activeStudentCount.count!==null&&graduateCount.count!==null;
  const upcomingEvents=upcomingResult.data??[];
  const upcomingCount=upcomingCountResult.count??upcomingEvents.length;
  const recentAnnouncements=announcementResult.data??[];
  const moduleGroups=[["academic",["students","academics"]],["finance",["finance"]],["operations",["facilities","library","meetings"]],["system",["administration","website"]]] as const;
  const visibleInGroup=(keys:readonly string[])=>visible.filter(([key])=>keys.includes(key));
  const adminShell=(content:ReactNode)=>locale==="my"?<InlineAdminEditor locale={locale}>{content}</InlineAdminEditor>:content;
  return <>{locale==="my"&&<AdminMyanmarTranslator locale={locale}/>} {adminShell(<div className="admin">
    <aside className="sidebar">
      <Link prefetch={false} href={`/${locale}/admin`} className="brand mobile-sidebar-brand"><span className="brand-logo"><img src="/mrpst-logo.png" alt="MRPST 공식 로고"/></span><span>MRPST<small>{t.admin}</small></span></Link>
      <AdminMenuDetails>
        <summary>{lang==="ko"?"관리 메뉴":lang==="my"?"စီမံခန့်ခွဲမှု မီနူး":"Menu"}</summary>
        <nav className="sidebar-nav">
          
          <div className="side-label">WORKSPACE</div>
          <Link prefetch={false} className="side-link active" href={`/${locale}/admin`}>{t.dashboard}</Link>
          {moduleGroups.map(([group,keys])=>{const items=visibleInGroup(keys);return items.length>0?<div className="sidebar-group" key={group}><div className="side-label">{t.groups[group]}</div>{items.map(([key,item])=><Link prefetch={false} className="side-link" href={`/${locale}/admin/${key}`} key={key}>{(t as any)[key]?.[0]??item.title}</Link>)}</div>:null;})}
        </nav>
      </AdminMenuDetails>
      <div className="sidebar-mobile-tools"><div data-no-inline-edit data-no-translate><LanguageSwitcher locale={lang}/></div><Link href={`/${locale}`}>{t.view}</Link>{supabase&&<AdminActions locale={locale}/>}</div>
    </aside>
    <main className="admin-main">
      <header className="topbar admin-desktop-topbar"><Link prefetch={false} href={`/${locale}/admin`} className="brand admin-topbar-brand"><span className="brand-logo"><img src="/mrpst-logo.png" alt="MRPST 공식 로고"/></span><span>MRPST<small>{t.admin}</small></span></Link><div className="admin-user">
        <div data-no-inline-edit data-no-translate><LanguageSwitcher locale={lang}/></div>
        
        <Link href={`/${locale}`}>{t.view}</Link>
        {supabase&&<AdminActions locale={locale}/>}
      </div></header>
      <div className="content">{dashboardQueryErrors.length>0&&<div className="notice" role="alert">{lang==="en"?"Some dashboard data could not be loaded: "+dashboardQueryErrors.join(", "):lang==="ko"?"일부 대시보드 데이터를 불러오지 못했습니다: "+dashboardQueryErrors.join(", "):"ဒက်ရှ်ဘုတ်ဒေတာအချို့ကို မရယူနိုင်ပါ: "+dashboardQueryErrors.join(", ")}</div>}<span className="eyebrow" data-no-inline-edit="" data-no-translate="">{t.eyebrow}</span><h1 className="admin-heading" data-no-inline-edit="" data-no-translate="">{t.title}</h1><p className="admin-subtitle" data-no-inline-edit="" data-no-translate="">{t.subtitle}</p>
        {!isSupabaseConfigured&&<div className="notice">{t.preview}</div>}
        {canReviewPendingWork&&<Suspense fallback={null}><PendingWork supabase={supabase} lang={lang} locale={locale}/></Suspense>}
        <DashboardRequestDetails lang={lang} failures={dashboardQueryErrors.map(stage=>({stage:String(stage)}))}/>
        <section className="dashboard-stats">
          <article className="dashboard-stat"><span>{t.currentStudents}</span><strong>{hasStudentStats?activeStudentCount.count?.toLocaleString("en-US"):"—"}</strong><small>{lang==="en"?"Currently enrolled":lang==="ko"?"현재 재학 상태":"လက်ရှိတက်ရောက်နေသော ကျောင်းသား"}</small></article>
          <article className="dashboard-stat"><span>{t.graduateTotal}</span><strong>{hasStudentStats?graduateCount.count?.toLocaleString("en-US"):"—"}</strong><small>{lang==="en"?"Graduated students":lang==="ko"?"졸업 처리된 학생":"ဘွဲ့ရပြီးသော ကျောင်းသားများ"}</small></article>
          <article className="dashboard-stat"><span>{lang==="en"?"This week":lang==="ko"?"이번 주 일정":"ယခုအပတ်အတွင်း"}</span><strong>{upcomingCount}</strong><small>{lang==="en"?"All events this week":lang==="ko"?"이번 주 전체 일정":"ယခုအပတ်အစီအစဉ်များ"}</small></article>
        </section>
        {supabase&&visible.some(([key])=>key==="students")&&<Suspense fallback={<section className="dashboard-panel" style={{marginBottom:16}} data-no-inline-edit data-no-translate><p className="dashboard-empty" role="status">{ethnicityCopy[lang].loading}</p></section>}><GraduateEthnicityPanel supabase={supabase} lang={lang} expectedCount={graduateCount.count}/></Suspense>}
        <div className="dashboard-columns">
          <section className="dashboard-panel dashboard-schedule">
            <div className="dashboard-panel-head"><div><span className="eyebrow">{lang==="en"?"Academic calendar":lang==="ko"?"학사 일정":"ပညာရေးပြက္ခဒိန်"}</span><h2>{lang==="en"?"Upcoming events":lang==="ko"?"다가오는 일정":"လာမည့် အစီအစဉ်များ"}</h2></div>{canAccessAcademics&&<Link prefetch={false} href={`/${locale}/admin/academics`}>{lang==="en"?"Manage calendar →":lang==="ko"?"일정 관리 →":"စီမံခန့်ခွဲရန် →"}</Link>}</div>
            {upcomingEvents.length? <div className="dashboard-event-list">{upcomingEvents.map((event:any)=><article key={event.id}><time>{event.start_date}{event.start_time?" · "+String(event.start_time).slice(0,5):""}</time><div><strong>{lang==="en"?englishDisplay(event.title):event.title}</strong>{event.location&&<small>{event.location}</small>}</div></article>)}</div>:<p className="dashboard-empty">{lang==="en"?"No upcoming events.":lang==="ko"?"예정된 일정이 없습니다.":"မှတ်ပုံတင်ထားသော အစီအစဉ် မရှိသေးပါ။"}</p>}
          </section>
          <section className="dashboard-panel dashboard-announcements">
            <div className="dashboard-panel-head"><div><span className="eyebrow">{lang==="en"?"MRPST NEWS":lang==="ko"?"MRPST NEWS":"MRPST NEWS"}</span><h2>{lang==="en"?"Recent announcements":lang==="ko"?"최근 공지사항":"နောက်ဆုံး ကြေညာချက်များ"}</h2></div>{canAccessWebsite&&<Link prefetch={false} href={`/${locale}/admin/website`}>{lang==="en"?"Manage announcements →":lang==="ko"?"공지사항 관리 →":"စီမံခန့်ခွဲရန် →"}</Link>}</div>
            {recentAnnouncements.length?<div className="dashboard-announcement-list">{recentAnnouncements.map((item:any)=><article key={item.content_key}><div><strong>{lang==="en"?englishDisplay(item.title):item.title}</strong><p>{lang==="en"?englishDisplay(item.body??""):item.body}</p></div><span className={item.is_published?"published":"draft"}>{item.is_published?(lang==="en"?"Published":lang==="ko"?"게시":"ထုတ်ပြန်ပြီး"):(lang==="en"?"Draft":lang==="ko"?"임시저장":"မူကြမ်း")}</span></article>)}</div>:<p className="dashboard-empty">{lang==="en"?"No announcements yet.":lang==="ko"?"등록된 공지사항이 없습니다.":"ကြေညာချက် မရှိသေးပါ။"}</p>}
          </section>
        </div>
      </div>
    </main>
  </div>)}</>;
}
