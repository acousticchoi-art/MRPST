"use client";
import {useEffect,useMemo,useState} from "react";
import {createSupabaseBrowserClient} from "@/lib/supabase/client";
import {ACADEMIC_YEARS,academicYearLabel,normalizeAcademicYear} from "@/lib/academic-year";
type Row={id:string;[key:string]:any};
type Locale="ko"|"en"|"my";
type Item={row:Row;kind:"course"|"event"};
type Loaded={scope:string;items:Item[];courses:Map<string,Row>;instructors:Map<string,Row>};
const clock=(v:unknown)=>String(v??"").slice(0,5);
const yearClass=(group:string)=>{const index=ACADEMIC_YEARS.findIndex(year=>year===normalizeAcademicYear(group));return index<0?"year-common":"year-"+(index+1);};
export default function TimetableComparison({locale,terms,departments,initialTerm,onEdit}:{locale:Locale;terms:Row[];departments:Row[];initialTerm:string;onEdit?:(termId:string)=>void}){
 const local=(ko:string,en:string,my:string)=>locale==="my"?my:locale==="en"?en:ko;
 const db=useMemo(()=>createSupabaseBrowserClient(),[]);
 const [chosenTerm,setChosenTerm]=useState(initialTerm),[view,setView]=useState<"week"|"day">("week"),[day,setDay]=useState(1),[loaded,setLoaded]=useState<Loaded|null>(null),[failure,setFailure]=useState<{scope:string;message:string}|null>(null),[retry,setRetry]=useState(0);
 const termId=terms.some(t=>t.id===chosenTerm)?chosenTerm:terms.find(t=>t.status==="active")?.id||terms[0]?.id||"";
 const ece=departments.find(d=>d.code==="ECE"),theology=departments.find(d=>d.code==="THEOLOGY");
 const leftId=ece?.id||"",rightId=theology?.id||"";
 const scope=[termId,leftId,rightId,retry].join("|");
 useEffect(()=>{
  if(!db||!termId||!leftId||!rightId)return;
  let current=true;
  async function load(){
   try{
    const [a,b]=await Promise.all([
     db!.from("academic_timetable_entries").select("id,department_id,day_of_week,start_time,end_time,course_id,instructor_id,class_group,room,notes").eq("term_id",termId).in("department_id",[leftId,rightId]).eq("is_active",true).order("day_of_week").order("start_time").order("id"),
     db!.from("academic_timetable_events").select("id,department_id,day_of_week,start_time,end_time,title,notes").eq("term_id",termId).in("department_id",[leftId,rightId]).order("day_of_week").order("start_time").order("id")
    ]);
    if(a.error||b.error)throw new Error(a.error?.message||b.error?.message);
    const entries=(a.data||[]) as Row[],events=(b.data||[]) as Row[];
    const courseIds=[...new Set(entries.map(r=>r.course_id).filter(Boolean))],instructorIds=[...new Set(entries.map(r=>r.instructor_id).filter(Boolean))];
    const [c,i]=await Promise.all([
     courseIds.length?db!.from("academic_courses").select("id,title,title_my").in("id",courseIds):Promise.resolve({data:[],error:null}),
     instructorIds.length?db!.from("academic_instructors").select("id,full_name").in("id",instructorIds):Promise.resolve({data:[],error:null})
    ]);
    if(c.error||i.error)throw new Error(c.error?.message||i.error?.message);
    if(current)setLoaded({scope,items:[...entries.map(row=>({row,kind:"course" as const})),...events.map(row=>({row,kind:"event" as const}))],courses:new Map((c.data||[]).map(row=>[row.id,row as Row])),instructors:new Map((i.data||[]).map(row=>[row.id,row as Row]))});
   }catch(e){if(current)setFailure({scope,message:e instanceof Error?e.message:String(e)});}
  }
  void load();
  return()=>{current=false;};
 },[db,termId,leftId,rightId,scope]);
 const data=loaded?.scope===scope?loaded:null;
 const error=failure?.scope===scope?failure.message:"";
 const days=local("월요일,화요일,수요일,목요일,금요일,토요일","Monday,Tuesday,Wednesday,Thursday,Friday,Saturday","တနင်္လာ,အင်္ဂါ,ဗုဒ္ဓဟူး,ကြာသပတေး,သောကြာ,စနေ").split(",");
 const names=[local("유아교육과 (ECE)","Early Childhood Education (ECE)","ကလေးသူငယ်ပညာရေး (ECE)"),local("신학과","Theology","ဓမ္မပညာ")];
 const visibleDays=view==="week"?days.map((name,index)=>({name,day:index+1})):[{name:days[day-1],day}];
 const visibleItems=(data?.items||[]).filter(x=>visibleDays.some(d=>d.day===Number(x.row.day_of_week)));
 const starts=[...new Set(visibleItems.map(x=>clock(x.row.start_time)).filter(Boolean))].sort();
 const itemsByCell=new Map<string,Item[]>();
 for(const item of visibleItems){const key=[item.row.day_of_week,clock(item.row.start_time),item.row.department_id].join("|");const group=itemsByCell.get(key)||[];group.push(item);itemsByCell.set(key,group);}
 const shortNames=[local("유아교육과","ECE","ECE"),local("신학과","Theology","ဓမ္မပညာ")];
 const renderItem=({row,kind}:Item)=>{
  const course=data?.courses.get(row.course_id);
  const title=kind==="event"?row.title:(locale==="my"?(course?.title_my||course?.title):course?.title)||local("과목 정보 없음","Course information unavailable","ဘာသာရပ် အချက်အလက် မရှိပါ");
  const teacher=data?.instructors.get(row.instructor_id)?.full_name;
  return <article key={kind+"|"+row.id} className={kind==="event"?"timetable-event":"timetable-course "+yearClass(row.class_group)} >
   <strong style={{fontSize:12}}>{title}</strong><span>{clock(row.start_time)}–{clock(row.end_time)}</span>
   {kind==="course"&&<><span>{teacher||(row.instructor_id?local("교수 정보 없음","Instructor unavailable","ဆရာ အချက်အလက် မရှိပါ"):local("자율학습","Self study","ကိုယ်တိုင် လေ့လာချိန်"))}</span><small>{[academicYearLabel(row.class_group,locale),row.room].filter(Boolean).join(" · ")}</small></>}
   {row.notes&&<small>{row.notes}</small>}
  </article>;
 };
 return <section className="academics-panel timetable-viewer" data-no-translate>
  <div className="timetable-viewer-head"><div><h3>{local("수업 시간표","Class timetable","သင်ကြားရေး အချိန်ဇယား")}</h3><p>{local("같은 학기의 두 학과 수업을 시간순으로 비교합니다. 조회 전용입니다.","Compare both departments in the same semester. Read-only.","စာသင်ကာလတူ ဌာနနှစ်ခု၏ အတန်းများကို အချိန်အလိုက် နှိုင်းယှဉ်ပါ။ ကြည့်ရှုရန်သာ။")}</p></div>{onEdit&&<button type="button" className="academics-primary timetable-viewer-action" disabled={!termId} onClick={()=>onEdit(termId)}>{local("수정","Edit","ပြင်ဆင်ရန်")}</button>}</div>
  <div className="timetable-viewer-controls">
   <label className="timetable-viewer-field">{local("학기","Semester","စာသင်ကာလ")}<select value={termId} onChange={e=>setChosenTerm(e.target.value)}>{terms.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</select></label>
   <div className="timetable-viewer-switch" role="group" aria-label={local("보기 방식","View mode","ကြည့်ရှုမှုပုံစံ")}>
    <button type="button" aria-pressed={view==="week"} className={view==="week"?"active":""} onClick={()=>setView("week")}>{local("주간","Weekly","အပတ်စဉ်")}</button>
    <button type="button" aria-pressed={view==="day"} className={view==="day"?"active":""} onClick={()=>setView("day")}>{local("일간","Daily","နေ့စဉ်")}</button>
   </div>
   {view==="day"&&<label className="timetable-viewer-field">{local("요일","Day","နေ့")}<select value={day} onChange={e=>setDay(Number(e.target.value))}>{days.map((name,i)=><option key={i} value={i+1}>{name}</option>)}</select></label>}
  </div>
   {!termId||!leftId||!rightId?<p role="status">{local("학기 또는 학과 정보가 없습니다.","Semester or department information is unavailable.","စာသင်ကာလ သို့မဟုတ် ဌာန အချက်အလက် မရှိပါ။")}</p>:error?<div className="academics-alert error" role="alert">{local("시간표를 불러오지 못했습니다.","Unable to load timetable.","အချိန်ဇယားကို ဖတ်၍မရပါ။")} <button className="timetable-secondary timetable-viewer-action" onClick={()=>setRetry(x=>x+1)}>{local("다시 시도","Retry","ထပ်မံကြိုးစားရန်")}</button></div>:!data?<p role="status">{local("불러오는 중…","Loading…","ဖွင့်နေပါသည်…")}</p>:
  <div className="timetable-viewer-table-wrap" tabIndex={0} role="region" aria-label={local("시간표 비교","Timetable comparison","အချိန်ဇယား နှိုင်းယှဉ်ခြင်း")}>
   <table className={"timetable-viewer-grid "+(view==="week"?"weekly":"daily")}>
    <colgroup><col className="timetable-viewer-time-col"/>{visibleDays.map(d=><col key={d.day}/>)}</colgroup>
    <thead><tr><th scope="col">{local("시작","Start","စချိန်")}</th>{visibleDays.map(d=><th scope="col" key={d.day}>{d.name}</th>)}</tr></thead>
    <tbody>{starts.length?starts.map(start=><tr key={start}>
     <th scope="row">{start}</th>
     {visibleDays.map(d=><td key={d.day}><div className="timetable-viewer-pair">
      {[leftId,rightId].map((id,index)=>{const cell=itemsByCell.get([d.day,start,id].join("|"))||[];return <div className="timetable-viewer-dept" key={id}><div className="timetable-viewer-dept-name" title={names[index]}>{view==="week"?shortNames[index]:names[index]}</div>{cell.length?cell.map(renderItem):<span className="timetable-viewer-empty">—</span>}</div>;})}
     </div></td>)}
    </tr>):<tr><td colSpan={visibleDays.length+1}>{local("등록된 일정 없음","No scheduled items","အစီအစဉ် မရှိပါ။")}</td></tr>}</tbody>
   </table>
  </div>}
 </section>;
}
