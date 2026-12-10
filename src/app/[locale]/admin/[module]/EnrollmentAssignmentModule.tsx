"use client";
import {recordWorkflow, workflowFailure} from "@/lib/workflow-metrics";
import {AdminListTable} from "./AdminUI";
import {useEffect,useMemo,useRef,useState} from "react";
import {createSupabaseBrowserClient} from "@/lib/supabase/client";
import {academicYearLabel} from "@/lib/academic-year";
import {missingScheduledCourses} from "@/lib/academic-pending";

type Row={id:string;[key:string]:any};
type Locale="ko"|"en"|"my";
type Mode="bulk"|"student"|"add"|"withdraw"|"reactivate";
type Student={id:string;student_number:string;name:string;program_code:string;cohort:string;expected:string[];scheduled?:string[];enrollments:{id:string;course_id:string;status:string;has_grade:boolean}[]};
type Change={student_id:string;course_id:string;before:Row|null;next_status:string};
type History={id:string;mode:Mode;state:"applied"|"undone";actor_id:string;created_at:string;count:number;student_count:number;events:{action:string;actor_id:string;at:string}[]};
type Scope={p_mode:Mode;p_department:string|null;p_year:string|null;p_student:string|null;p_course:string|null};
type Review={kind:"apply";scope:Scope;changes:Change[]}|{kind:"undo"|"redo";operation:History;items:{student_id:string;course_id:string;before:Row|null;after:Row|null}[]};
const labels={
 ko:{title:"수강 배정",description:"강의 시간표 기준으로 수강을 배정하고, 개별 학생의 수강 및 복구 이력을 관리합니다.",semester:"학기",department:"학과",year:"학년",all:"전체",search:"학생 이름·학번 검색",student:"학생",course:"과목",expected:"시간표 과목",assigned:"수강 과목",missing:"누락 과목",complete:"배정 완료",pending:"미배정·누락",noSchedule:"시간표 없음",excluded:"수강 철회",manage:"수강 관리",bulk:"일괄 배정 미리보기",automatic:"학년별 자동 배정",individual:"개별 과목 추가",withdraw:"수강 철회",reactivate:"수강 재등록",active:"수강 중",completed:"이수 완료",history:"작업 이력·복구",status:"수강 현황",review:"변경 내용 미리보기",confirm:"확정",cancel:"취소",close:"닫기",undo:"되돌리기",redo:"다시 실행",applied:"반영됨",undone:"복구됨",loading:"불러오는 중…",empty:"표시할 기록이 없습니다.",noChanges:"추가하거나 변경할 수강 기록이 없습니다. 기존 수강 및 성적 기록은 유지됩니다.",readonly:"학사 관리 권한 또는 수강 변경 기능이 비활성화되어 있습니다.",closed:"종료된 학기는 변경하지 않습니다.",unavailable:"수강 배정 데이터베이스 기능이 아직 준비되지 않았습니다. 기존 학사 기능은 그대로 사용할 수 있습니다.",protection:"성적이 있거나 이후 변경된 수강 기록은 복구할 수 없습니다. 하나라도 문제가 있으면 전체 작업을 중단합니다.",success:"작업을 완료했습니다.",grade:"성적 기록 보호",historyLimit:"선택 학기의 최근 100개 작업 표시",noCourse:"과목 선택",affected:"변경 건수",actor:"작업자 ID",date:"작업 시간",refresh:"새로고침",withdrawn:"철회",enrolled:"수강 중",none:"미등록",allYears:"전체 학년",allDepartments:"전체 학과",noMatch:"일치하는 학생이 없습니다.",notice:"등록된 시간표의 학과·학년 및 전체 학생 표시를 기준으로 자동 배정합니다. 수강 철회 기록은 자동으로 복원하지 않습니다.",previewError:"미리보기 이후 데이터가 변경되었습니다. 다시 확인하세요.",noTerm:"학기를 선택하세요.",details:"상세",historyChanges:"변경 이력"},
 en:{title:"Course enrollment",description:"Assign courses from the timetable and manage individual enrollments and recovery history.",semester:"Semester",department:"Department",year:"Year",all:"All",search:"Search name or student number",student:"Student",course:"Course",expected:"Scheduled courses",assigned:"Enrolled courses",missing:"Missing courses",complete:"Assigned",pending:"Unassigned / missing",noSchedule:"No timetable",excluded:"Withdrawn",manage:"Manage enrollment",bulk:"Preview bulk assignment",automatic:"Assign scheduled courses",individual:"Add individual course",withdraw:"Withdraw",reactivate:"Re-enroll",active:"Enrolled",completed:"Completed",history:"History and recovery",status:"Enrollment status",review:"Preview changes",confirm:"Confirm",cancel:"Cancel",close:"Close",undo:"Undo",redo:"Redo",applied:"Applied",undone:"Undone",loading:"Loading…",empty:"No records.",noChanges:"No eligible changes. Existing enrollments and grades are retained.",readonly:"Academic management permission or mutations are disabled.",closed:"Completed semesters cannot be modified.",unavailable:"The enrollment database feature is not ready. Existing academic functions remain available.",protection:"Records with grades or subsequent changes cannot be recovered. Any conflict blocks the entire operation.",success:"Operation completed.",grade:"Grade protected",historyLimit:"Latest 100 operations in this semester",noCourse:"Select course",affected:"Changes",actor:"Actor ID",date:"Date",refresh:"Refresh",withdrawn:"Withdrawn",enrolled:"Enrolled",none:"Not registered",allYears:"All years",allDepartments:"All departments",noMatch:"No matching students.",notice:"Automatic assignment uses the department, year and all-students group in the timetable. Withdrawn records are not automatically restored.",previewError:"The data changed after preview. Review again.",noTerm:"Select a semester.",details:"Details",historyChanges:"Change history"},
 my:{title:"ဘာသာရပ် စာရင်းသွင်းခြင်း",description:"အချိန်ဇယားအရ ဘာသာရပ်သတ်မှတ်ခြင်းနှင့် ကျောင်းသားတစ်ဦးချင်း သင်ယူမှုမှတ်တမ်းများကို စီမံပါ။",semester:"စာသင်ကာလ",department:"ဌာန",year:"အတန်းနှစ်",all:"အားလုံး",search:"ကျောင်းသားအမည် သို့မဟုတ် နံပါတ် ရှာရန်",student:"ကျောင်းသား",course:"ဘာသာရပ်",expected:"အချိန်ဇယား ဘာသာရပ်",assigned:"စာရင်းသွင်း ဘာသာရပ်",missing:"လိုအပ်နေသော ဘာသာရပ်",complete:"စာရင်းသွင်းပြီး",pending:"စာရင်းသွင်းရန် ကျန်ရှိ",noSchedule:"အချိန်ဇယား မရှိပါ",excluded:"နုတ်ထွက်",manage:"သင်ယူမှု စီမံရန်",bulk:"အစုလိုက် စာရင်းသွင်းရန် စစ်ဆေးပါ",automatic:"အချိန်ဇယားအရ စာရင်းသွင်းရန်",individual:"ဘာသာရပ် ထပ်ထည့်ရန်",withdraw:"နုတ်ထွက်ရန်",reactivate:"ပြန်လည် စာရင်းသွင်းရန်",active:"သင်ယူနေဆဲ",completed:"သင်ယူပြီးဆုံး",history:"လုပ်ဆောင်မှုမှတ်တမ်းနှင့် ပြန်လည်ရယူခြင်း",status:"သင်ယူမှုအခြေအနေ",review:"ပြောင်းလဲမှု စစ်ဆေးရန်",confirm:"အတည်ပြုရန်",cancel:"မလုပ်တော့ပါ",close:"ပိတ်ရန်",undo:"ပြန်ဖျက်ရန်",redo:"ပြန်လုပ်ရန်",applied:"လုပ်ဆောင်ပြီး",undone:"ပြန်ဖျက်ပြီး",loading:"ဖွင့်နေပါသည်…",empty:"မှတ်တမ်း မရှိပါ။",noChanges:"ပြောင်းလဲရန် သင့်လျော်သော မှတ်တမ်း မရှိပါ။",readonly:"စီမံခန့်ခွဲခွင့် မရှိပါ။",closed:"ပြီးဆုံးသော စာသင်ကာလကို ပြောင်းလဲ၍ မရပါ။",unavailable:"ဒေတာဘေ့စ် လုပ်ဆောင်ချက် မပြင်ဆင်ရသေးပါ။",protection:"ရမှတ်ရှိသော သို့မဟုတ် ပြောင်းလဲပြီးသော မှတ်တမ်းများကို ပြန်လည်ရယူ၍ မရပါ။",success:"လုပ်ဆောင်ပြီးပါပြီ။",grade:"ရမှတ်မှတ်တမ်းကို ကာကွယ်ထားသည်",historyLimit:"နောက်ဆုံး လုပ်ဆောင်မှု ၁၀၀",noCourse:"ဘာသာရပ် ရွေးပါ",affected:"ပြောင်းလဲမှု အရေအတွက်",actor:"လုပ်ဆောင်သူ ID",date:"အချိန်",refresh:"ပြန်ဖွင့်ရန်",withdrawn:"နုတ်ထွက်",enrolled:"သင်ယူနေဆဲ",none:"စာရင်းမသွင်းရသေး",allYears:"အတန်းနှစ် အားလုံး",allDepartments:"ဌာန အားလုံး",noMatch:"ကျောင်းသား မတွေ့ပါ။",notice:"အချိန်ဇယားရှိ ဌာနနှင့် အတန်းနှစ်အရ စာရင်းသွင်းပါမည်။",previewError:"ဒေတာ ပြောင်းလဲသွားပါသည်။ ထပ်စစ်ဆေးပါ။",noTerm:"စာသင်ကာလ ရွေးပါ။",details:"အသေးစိတ်",historyChanges:"ပြောင်းလဲမှုမှတ်တမ်း"}
};
export default function EnrollmentAssignmentModule({locale,terms,courses,departments,termId,onTermChange,canManage,mutationsEnabled,onChanged,pendingOnly=false}:{locale:Locale;terms:Row[];courses:Row[];departments:Row[];termId:string;onTermChange:(id:string)=>void;canManage:boolean;mutationsEnabled:boolean;onChanged:()=>void;pendingOnly?:boolean}){
 const t=labels[locale];
 const db=useMemo(()=>createSupabaseBrowserClient(),[]);
 const [students,setStudents]=useState<Student[]>([]),[history,setHistory]=useState<History[]>([]);
 const [department,setDepartment]=useState(""),[year,setYear]=useState(""),[query,setQuery]=useState(""),[filter,setFilter]=useState(pendingOnly?"pending":"all"),[view,setView]=useState<"status"|"history">("status");
 const [selected,setSelected]=useState(""),[course,setCourse]=useState(""),[review,setReview]=useState<Review|null>(null);
 const [loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[ready,setReady]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState(""),[refresh,setRefresh]=useState(0);
 const [detail,setDetail]=useState<{history:History;items:{student_id:string;course_id:string;before:Row|null;after:Row|null}[]}|null>(null);
 const lock=useRef(false),scope=useRef(termId);scope.current=termId;
 const editable=canManage&&mutationsEnabled&&ready&&terms.some(x=>x.id===termId&&["active","planned"].includes(x.status));
 const rpc=async(action:string,args:Record<string,unknown>={})=>{
  if(!db)throw new Error(t.unavailable);
  const {data,error}=await db.rpc("mrpst_enrollment_operation",{p_action:action,p_term:termId,...args});
  if(error)throw new Error(error.code==="PGRST202"||error.code==="42883"?t.unavailable:error.message);
  return data;
 };
 useEffect(()=>{
  let active=true;
  setReady(false);setStudents([]);setHistory([]);setSelected("");setReview(null);setDetail(null);setCourse("");setError("");setNotice("");setLoading(true);
  if(!db||!canManage||!termId){setLoading(false);return;}
  void (async()=>{try{const data=await rpc("overview");if(!active)return;if(!Array.isArray(data?.students)||!Array.isArray(data?.history))throw new Error(t.unavailable);setStudents(data.students);setHistory(data.history);setReady(true);}catch(e:any){if(active)setError(e.message||t.unavailable);}finally{if(active)setLoading(false);}})();
  return()=>{active=false;};
 },[db,termId,canManage,refresh,locale]);
 const deptCode=departments.find(x=>x.id===department)?.code?.toLowerCase();
 const years=Array.from(new Set(students.filter(s=>!deptCode||s.program_code?.toLowerCase()===deptCode).map(s=>s.cohort).filter(Boolean))).sort();
 const base=students.filter(s=>(!deptCode||s.program_code?.toLowerCase()===deptCode)&&(!year||s.cohort===year));
 const scheduled=(s:Student)=>s.scheduled??s.expected;
 const missing=missingScheduledCourses;
 const eligibleMissing=(s:Student)=>missing(s).filter(c=>s.expected.includes(c));
 const withdrawn=(s:Student)=>scheduled(s).filter(c=>s.enrollments.some(e=>e.course_id===c&&e.status==="withdrawn")).length;
 const blockedMissing=(s:Student)=>missing(s).length-eligibleMissing(s).length;
 const assigned=(s:Student)=>s.enrollments.filter(e=>e.status!=="withdrawn").length;
 const status=(s:Student)=>!scheduled(s).length?"noSchedule":missing(s).length?"pending":withdrawn(s)?"excluded":"complete";
 const visible=base.filter(s=>(filter==="all"||status(s)===filter)&&(!query.trim()||(s.name+" "+s.student_number).toLowerCase().includes(query.trim().toLowerCase())));
 const chosen=students.find(s=>s.id===selected);
 const name=(id:string)=>students.find(s=>s.id===id)?.name||id;
 const courseName=(id:string)=>{const c=courses.find(c=>c.id===id);return c?(c.course_code+" · "+(locale==="my"?(c.title_my||c.title):c.title)):id;};
 const deptName=(d:Row)=>locale==="my"?(d.name_my||d.name_en||d.code):locale==="ko"?(d.name_ko||d.name_en||d.code):(d.name_en||d.code);
 const modeName=(m:Mode)=>({bulk:t.bulk,student:t.automatic,add:t.individual,withdraw:t.withdraw,reactivate:t.reactivate})[m];
 const stateName=(s:string|null)=>s==="withdrawn"?t.withdrawn:s==="completed"?t.completed:s==="enrolled"?t.enrolled:t.none;
 const reset=()=>{setReview(null);setDetail(null);setSelected("");setCourse("");setError("");setNotice("");};
 const run=async(fn:()=>Promise<void>)=>{if(lock.current)return;lock.current=true;setBusy(true);setError("");try{await fn();}catch(e:any){setError(e.message||t.unavailable);}finally{lock.current=false;setBusy(false);}};
 const preview=(mode:Mode,student:string|null=null,courseId:string|null=null)=>void run(async()=>{
  if(!editable)return;const current=termId;
  const args:Scope={p_mode:mode,p_department:mode==="bulk"?(department||null):null,p_year:mode==="bulk"?(year||null):null,p_student:student,p_course:courseId};
  const changes=await rpc("preview",args);
  if(scope.current!==current)return;
  if(!Array.isArray(changes))throw new Error(t.unavailable);
  if(!changes.length){setNotice(t.noChanges);return;}
  setReview({kind:"apply",scope:args,changes});
 });
 const inspect=(h:History,recover=false)=>void run(async()=>{const data=await rpc("history_detail",{p_operation:h.id});if(!Array.isArray(data?.items)||data.state!==h.state)throw new Error(t.previewError);if(recover)setReview({kind:h.state==="applied"?"undo":"redo",operation:h,items:data.items});else setDetail({history:h,items:data.items});});
 const confirm=()=>void run(async()=>{
  if(!editable||!review)return;
  if(review.kind==="apply"){
   const startedAt=performance.now();
   try{
    await rpc("apply",{...review.scope,p_expected:review.changes});
    recordWorkflow(db,"enrollment_apply",locale,{outcome:"success"},startedAt);
   }catch(error){
    recordWorkflow(db,"enrollment_apply",locale,workflowFailure(error),startedAt);
    throw error;
   }
  }else await rpc(review.kind,{p_operation:review.operation.id});
  setReview(null);setDetail(null);setRefresh(x=>x+1);onChanged();setNotice(t.success);
 });
 const blocked=busy||loading||!!review;
 return <section className="academics-panel enrollment-assignment">
  <style jsx>{`
    .enrollment-assignment .enrollment-action,.enrollment-assignment .enrollment-primary{appearance:none;display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:40px;min-width:0;padding:9px 14px;border:1px solid #d6e0e6;border-radius:7px;background:#fff;color:var(--navy,#173c55);font-family:inherit;font-size:13px;font-weight:650;line-height:1.4;white-space:normal;text-align:center;cursor:pointer;box-sizing:border-box;transition:background-color .15s,border-color .15s}
    .enrollment-assignment .enrollment-primary{background:var(--navy,#173c55);border-color:var(--navy,#173c55);color:#fff}
    .enrollment-assignment .enrollment-action:not(:disabled):hover{background:#edf4f7;border-color:#9cb3c1}
    .enrollment-assignment .enrollment-primary:not(:disabled):hover{background:#25485d;border-color:#25485d}
    .enrollment-assignment button:focus-visible{outline:2px solid #173c55;outline-offset:3px}
    .enrollment-assignment button:disabled{cursor:not-allowed;opacity:.5}
    .enrollment-assignment .enrollment-close{flex:0 0 36px;width:36px;height:36px;min-height:36px;padding:0;font-size:22px;font-weight:500;line-height:1}
    .enrollment-assignment .academics-panel-head{gap:12px;align-items:center}
    .enrollment-assignment .academics-filter-row{gap:8px;flex-wrap:wrap;align-items:center}
    .enrollment-assignment .academics-table td:last-child{min-width:110px}
    .enrollment-assignment .academics-table .enrollment-action{margin:2px 3px 2px 0}
    @media(max-width:600px){.enrollment-assignment .enrollment-action,.enrollment-assignment .enrollment-primary{min-height:44px;padding:9px 12px;font-size:12px}.enrollment-assignment .enrollment-close{padding:0;min-height:36px}.enrollment-assignment .academics-filter-row .enrollment-action,.enrollment-assignment .academics-filter-row .enrollment-primary{flex:1 1 auto}}
    .enrollment-stat-card{appearance:none;display:flex;flex-direction:column;align-items:flex-start;justify-content:center;gap:6px;min-width:0;min-height:94px;width:100%;padding:13px 15px;border:1px solid var(--line,#dce3e9);border-radius:7px;background:#fff;color:inherit;text-align:left;font:inherit;cursor:pointer;transition:background-color .15s,border-color .15s;box-sizing:border-box}
    .enrollment-stat-card span{font-size:13px;font-weight:500;line-height:1.4;color:var(--muted,#526777);overflow-wrap:anywhere}
    .enrollment-stat-card strong{font-size:26px;font-weight:700;line-height:1.2;color:inherit}
    .enrollment-stat-card[aria-pressed="true"]{border-color:#173c55;background:#edf4f8;color:#173c55;box-shadow:inset 0 0 0 1px #173c55}
    .enrollment-stat-card:not(:disabled):hover{border-color:#173c55;background:#f3f7fa}
    .enrollment-stat-card:focus-visible{outline:2px solid #173c55;outline-offset:3px}
    .enrollment-stat-card:disabled{cursor:default;opacity:.65}
    @media(max-width:600px){.enrollment-stat-card{min-height:82px;padding:10px 12px}.enrollment-stat-card strong{font-size:22px}}
  `}</style>
  <div className="academics-panel-head"><div><h3>{t.title}</h3><p>{t.description}</p></div><button type="button" className="enrollment-action" disabled={blocked} onClick={()=>setRefresh(x=>x+1)}>{t.refresh}</button></div>
  <div className="academics-filter-row"><label>{t.semester} <select value={termId} disabled={busy||!!review} onChange={e=>{reset();onTermChange(e.target.value);}}><option value="">{t.noTerm}</option>{terms.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label></div>
  {!canManage||!mutationsEnabled?<p className="academics-alert">{t.readonly}</p>:null}
  {terms.find(x=>x.id===termId)?.status==="completed"&&<p className="academics-alert">{t.closed}</p>}
  {error&&<div className="academics-alert error" role="alert">{error}</div>}{notice&&<div className="academics-alert" role="status">{notice}</div>}
  {loading?<p className="academics-empty">{t.loading}</p>:ready&&<>
   <div className="academics-tabs academics-subtabs"><button type="button" className={view==="status"?"active":""} disabled={blocked} onClick={()=>{setView("status");setDetail(null);}}>{t.status}</button><button type="button" className={view==="history"?"active":""} disabled={blocked} onClick={()=>{setView("history");setSelected("");}}>{t.history}</button></div>
   {view==="status"?<>
    <p>{t.notice}</p>
    <div className="academics-filter-row"><select aria-label={t.department} value={department} disabled={blocked} onChange={e=>{setDepartment(e.target.value);setYear("");setSelected("");}}><option value="">{t.allDepartments}</option>{departments.map(d=><option key={d.id} value={d.id}>{deptName(d)}</option>)}</select><select aria-label={t.year} value={year} disabled={blocked} onChange={e=>{setYear(e.target.value);setSelected("");}}><option value="">{t.allYears}</option>{years.map(y=><option key={y} value={y}>{academicYearLabel(y,locale)}</option>)}</select><button type="button" className="academics-primary enrollment-primary" disabled={!editable||blocked||!base.some(s=>eligibleMissing(s).length>0)} onClick={()=>preview("bulk")}>{t.bulk}</button></div>
    <div className="academics-stats" style={{gridTemplateColumns:"repeat(auto-fit,minmax(min(100%,145px),1fr))"}}>{[["all",t.student,base.length],["complete",t.complete,base.filter(s=>status(s)==="complete").length],["pending",t.pending,base.filter(s=>status(s)==="pending").length],["noSchedule",t.noSchedule,base.filter(s=>status(s)==="noSchedule").length],["excluded",t.excluded,base.filter(s=>status(s)==="excluded").length]].map(([key,label,value])=><button key={key} type="button" className="enrollment-stat-card" aria-pressed={filter===key} disabled={blocked} onClick={()=>setFilter(String(key))}><span>{label}</span><strong>{value}</strong></button>)}</div>
    <div className="academics-filter-row"><input aria-label={t.search} placeholder={t.search} value={query} onChange={e=>setQuery(e.target.value)}/></div>
    <div className="academics-table-wrap" style={{overflowX:"auto"}}><AdminListTable className="academics-table"><thead><tr><th>{t.student}</th><th>{t.department} · {t.year}</th><th>{t.expected}</th><th>{t.assigned}</th><th>{t.missing}</th><th>{t.status}</th><th/></tr></thead><tbody>{visible.map(s=><tr key={s.id}><td>{s.student_number} · {s.name}</td><td>{s.program_code} · {academicYearLabel(s.cohort,locale)}</td><td>{scheduled(s).length}</td><td>{assigned(s)}</td><td>{missing(s).length}{blockedMissing(s)>0&&<small style={{display:"block",color:"#9a6700"}}>{locale==="ko"?"비활성 과목":locale==="my"?"ပိတ်ထားသော ဘာသာရပ်":"Inactive courses"}: {blockedMissing(s)}</small>}</td><td>{t[status(s)]}{withdrawn(s)>0&&status(s)!=="excluded"&&<small style={{display:"block"}}>{t.withdrawn}: {withdrawn(s)}</small>}</td><td><button type="button" className="enrollment-action" disabled={blocked} onClick={()=>{setSelected(s.id);setCourse("");}}>{t.manage}</button></td></tr>)}{!visible.length&&<tr><td colSpan={7}>{t.noMatch}</td></tr>}</tbody></AdminListTable></div>
    {chosen&&<section className="academics-panel"><div className="academics-panel-head"><h3>{chosen.name}</h3><button type="button" className="enrollment-action" disabled={blocked} onClick={()=>setSelected("")}>{t.close}</button></div><button type="button" className="academics-primary enrollment-primary" disabled={!editable||blocked||!eligibleMissing(chosen).length} onClick={()=>preview("student",chosen.id)}>{t.automatic}</button>{missing(chosen).length>0&&<div className="academics-alert"><strong>{t.missing} ({missing(chosen).length})</strong><ul>{missing(chosen).map(id=><li key={id}>{courseName(id)}{!chosen.expected.includes(id)&&<span> · {locale==="ko"?"비활성 과목 — 자동 배정 제외":locale==="my"?"ပိတ်ထားသော ဘာသာရပ် — အလိုအလျောက် မသတ်မှတ်ပါ":"Inactive course — excluded from auto-assignment"}</span>}</li>)}</ul></div>}<div className="academics-filter-row"><select aria-label={t.course} value={course} disabled={blocked} onChange={e=>setCourse(e.target.value)}><option value="">{t.noCourse}</option>{courses.filter(c=>c.is_active&&!chosen.enrollments.some(e=>e.course_id===c.id)).map(c=><option key={c.id} value={c.id}>{courseName(c.id)}</option>)}</select><button type="button" className="enrollment-action" disabled={!editable||blocked||!course} onClick={()=>preview("add",chosen.id,course)}>{t.individual}</button></div><div style={{overflowX:"auto"}}><AdminListTable className="academics-table"><thead><tr><th>{t.course}</th><th>{t.status}</th><th/></tr></thead><tbody>{chosen.enrollments.map(e=><tr key={e.id}><td>{courseName(e.course_id)}</td><td>{stateName(e.status)}</td><td>{e.has_grade?t.grade:e.status==="enrolled"||e.status==="withdrawn"?<button type="button" className="enrollment-action" disabled={!editable||blocked} onClick={()=>preview(e.status==="withdrawn"?"reactivate":"withdraw",chosen.id,e.course_id)}>{e.status==="withdrawn"?t.reactivate:t.withdraw}</button>:null}</td></tr>)}</tbody></AdminListTable></div></section>}
   </>:<>
    <p>{t.historyLimit} · {t.protection}</p>
    <div style={{overflowX:"auto"}}><AdminListTable className="academics-table"><thead><tr><th>{t.date}</th><th>{t.review}</th><th>{t.student}</th><th>{t.affected}</th><th>{t.status}</th><th/></tr></thead><tbody>{history.map(h=><tr key={h.id}><td>{new Date(h.created_at).toLocaleString(locale==="ko"?"ko-KR":locale==="my"?"my-MM":"en-GB")}</td><td>{modeName(h.mode)}</td><td>{h.student_count}</td><td>{h.count}</td><td>{h.state==="applied"?t.applied:t.undone}</td><td><button type="button" className="enrollment-action" disabled={blocked} onClick={()=>inspect(h)}>{t.details}</button> <button type="button" className="enrollment-action" disabled={!editable||blocked} onClick={()=>inspect(h,true)}>{h.state==="applied"?t.undo:t.redo}</button></td></tr>)}{!history.length&&<tr><td colSpan={6}>{t.empty}</td></tr>}</tbody></AdminListTable></div>
    {detail&&<section className="academics-panel"><div className="academics-panel-head"><h3>{t.historyChanges}</h3><button type="button" className="enrollment-action" onClick={()=>setDetail(null)}>{t.close}</button></div><p>{t.actor}: {detail.history.actor_id}</p>{detail.history.events.map((e,i)=><p key={i}>{new Date(e.at).toLocaleString()} · {e.action} · {t.actor}: {e.actor_id}</p>)}<div style={{maxHeight:320,overflow:"auto"}}><table className="academics-table"><tbody>{detail.items.map((e,i)=><tr key={i}><td>{name(e.student_id)}</td><td>{courseName(e.course_id)}</td><td>{stateName(e.before?.enrollment_status??null)} → {stateName(e.after?.enrollment_status??null)}</td></tr>)}</tbody></table></div></section>}
   </>}
  </>}
  {review&&<div className="academics-modal-backdrop"><section className="academics-modal" role="dialog" aria-modal="true" aria-label={t.review}><header><h3>{t.review}</h3><button type="button" className="enrollment-action enrollment-close" aria-label={t.close} disabled={busy} onClick={()=>setReview(null)}>×</button></header><p>{t.affected}: {review.kind==="apply"?review.changes.length:review.items.length}</p><p>{t.protection}</p><div style={{maxHeight:"50vh",overflow:"auto"}}><AdminListTable className="academics-table"><thead><tr><th>{t.student}</th><th>{t.course}</th><th>{t.review}</th></tr></thead><tbody>{(review.kind==="apply"?review.changes.map(e=>({student_id:e.student_id,course_id:e.course_id,from:e.before?.enrollment_status??null,to:e.next_status})):review.items.map(e=>({student_id:e.student_id,course_id:e.course_id,from:(review.kind==="undo"?e.after:e.before)?.enrollment_status??null,to:(review.kind==="undo"?e.before:e.after)?.enrollment_status??null}))).map((e,i)=><tr key={i}><td>{name(e.student_id)}</td><td>{courseName(e.course_id)}</td><td>{stateName(e.from)} → {stateName(e.to)}</td></tr>)}</tbody></AdminListTable></div>{error&&<div className="academics-alert error">{error}</div>}<div className="academics-modal-actions"><button type="button" className="enrollment-action" disabled={busy} onClick={()=>setReview(null)}>{t.cancel}</button><button type="button" className="academics-primary enrollment-primary" disabled={busy||!editable} onClick={confirm}>{busy?t.loading:t.confirm}</button></div></section></div>}
 </section>;
}
