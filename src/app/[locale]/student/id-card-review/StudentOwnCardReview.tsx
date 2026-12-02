"use client";
import {useEffect,useRef,useState} from "react";
import Link from "next/link";
type Card={card_number:string;student_number:string;full_name:string;program:string;admission_year:number;issued_on:string;portrait:string};
export default function StudentOwnCardReview({locale}:{locale:string}){
 const [card,setCard]=useState<Card|null>(null);
 const [status,setStatus]=useState("idle");
 const controller=useRef<AbortController|null>(null);
 const requestId=useRef(0);
 const t=locale==="ko"?{title:"내 학생증 검토",back:"학생 포털로 돌아가기",load:"학생증 불러오기",busy:"불러오는 중…",missing:"발급된 학생증이 없습니다.",review:"학생증 정보를 학교 관리자에게 확인해 주세요.",error:"학생증을 불러올 수 없습니다. 다시 시도해 주세요.",note:"시험용 화면 — 공식 학생증이 아닙니다."}:locale==="my"?{title:"ကျွန်ုပ်၏ ကျောင်းသားကတ် နမူနာ",back:"ကျောင်းသားစာမျက်နှာသို့",load:"ကျောင်းသားကတ် ကြည့်ရန်",busy:"ရယူနေသည်…",missing:"ကျောင်းသားကတ် မထုတ်ရသေးပါ။",review:"ကျောင်းတာဝန်ရှိသူထံ ဆက်သွယ်ပါ။",error:"ကတ်ကို ရယူ၍ မရပါ။ ထပ်ကြိုးစားပါ။",note:"စမ်းသပ်နမူနာသာ ဖြစ်သည်။"}:{title:"My student ID — review",back:"Back to student portal",load:"Load student ID",busy:"Loading…",missing:"No student ID has been issued.",review:"Please ask the school administrator to review your card.",error:"Unable to load student ID. Please try again.",note:"Test view only — not an official student ID."};
 useEffect(()=>{
  // Clear personal data when returning from browser history or leaving this page.
  const clear=()=>{requestId.current++;controller.current?.abort();controller.current=null;setCard(null);setStatus("idle");};
  const onHide=()=>clear();
  const onShow=(e:PageTransitionEvent)=>{if(e.persisted)clear();};
  window.addEventListener("pagehide",onHide);window.addEventListener("pageshow",onShow);
  return()=>{requestId.current++;controller.current?.abort();window.removeEventListener("pagehide",onHide);window.removeEventListener("pageshow",onShow);};
 },[]);
 async function load(){
  if(controller.current)return;
  const c=new AbortController();controller.current=c;const id=++requestId.current;
  const timeout=window.setTimeout(()=>c.abort(),20000);
  setCard(null);setStatus("loading");
  try{
   const res=await fetch("/api/student/card-review",{cache:"no-store",credentials:"same-origin",signal:c.signal});
   const data=await res.json();
   if(id!==requestId.current)return;
   if(res.ok&&data.status==="available"&&data.card&&typeof data.card.portrait==="string"&&data.card.portrait.startsWith("data:image/jpeg;base64,")){
    setCard(data.card);setStatus("available");
   }else setStatus(data.status==="not_issued"?"not_issued":data.status==="requires_review"?"requires_review":"unavailable");
  }catch{if(id===requestId.current)setStatus("unavailable");}
  finally{window.clearTimeout(timeout);if(controller.current===c)controller.current=null;}
 }
 return <main className="module-page student-portal"><section className="module-page-content">
  <Link href={`/${locale}/student`}>{t.back}</Link>
  <h1>{t.title}</h1><p>{t.note}</p>
  <button className="btn primary" type="button" onClick={load} disabled={status==="loading"}>{status==="loading"?t.busy:t.load}</button>
  {status==="not_issued"||status==="requires_review"||status==="unavailable"?<p role="status">{status==="not_issued"?t.missing:status==="requires_review"?t.review:t.error}</p>:null}
  {card&&<article style={{maxWidth:520,marginTop:20,border:"1px solid #ccd5df",borderRadius:12,overflow:"hidden",background:"#f7f9fc",color:"#173b60"}}>
   <header style={{background:"#173b60",color:"white",padding:12,display:"flex",alignItems:"center",gap:10}}>
    <img src="/mrpst-logo.png" alt="MRPST" width={52} height={52} style={{objectFit:"contain",background:"white",borderRadius:"50%"}}/>
    <div><strong>Myanmar Reformed Presbyterian School of Theology</strong><div>STUDENT ID CARD</div></div>
   </header>
   <div style={{display:"grid",gridTemplateColumns:"minmax(80px,30%) minmax(0,1fr)",gap:12,padding:12}}>
    <img src={card.portrait} alt="Student portrait" onError={()=>{setCard(null);setStatus("requires_review");}} style={{width:"100%",aspectRatio:"4 / 5",objectFit:"cover"}}/>
    <div style={{overflowWrap:"anywhere"}}><strong>{card.full_name}</strong><dl style={{fontSize:13,margin:"8px 0"}}>
     {([["STUDENT NO.",card.student_number],["PROGRAM",card.program],["ADMISSION YEAR",card.admission_year],["ISSUED ON",card.issued_on],["CARD NO.",card.card_number]] as const).map(([label,value])=><div key={label} style={{marginBottom:6}}><dt style={{fontSize:10,color:"#526779"}}>{label}</dt><dd style={{margin:0,fontWeight:600}}>{value}</dd></div>)}
    </dl></div>
   </div>
   <footer style={{background:"#173b60",color:"white",padding:12}}><strong>Valid until graduation</strong><div style={{color:"#f3dca7",fontWeight:700}}>REVIEW ONLY — NOT VALID</div></footer>
  </article>}
 </section></main>;
}
