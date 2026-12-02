"use client";
import {useRef,useState} from "react";
import Link from "next/link";
type Student={id:string;number:string;name:string;linked:boolean};
type CardStatus={status:string;card_id?:string;card_number?:string};
export default function StudentServicesReview({locale,student,actor,accountReview}:{locale:string;student:Student;actor:string;accountReview:boolean}){
 const [status,setStatus]=useState<CardStatus|null>(null),[file,setFile]=useState<File|null>(null),[photo,setPhoto]=useState("");
 const [reason,setReason]=useState("lost"),[message,setMessage]=useState(""),[busy,setBusy]=useState(false);
 const [email,setEmail]=useState(""),[password,setPassword]=useState("");
 const running=useRef(false);
 const key=(kind:string)=>"mrpst-review:"+actor+":"+student.id+":"+kind;
 function operation(kind:string){const k=key(kind),stored=sessionStorage.getItem(k);if(stored)return stored;const id=crypto.randomUUID();sessionStorage.setItem(k,id);return id;}
 async function run(job:()=>Promise<void>){
  if(running.current)return;running.current=true;setBusy(true);setMessage("");
  try{await job();}catch{setMessage("Outcome uncertain. Retain request IDs and check status before retrying. Do not create a new request.");}
  finally{running.current=false;setBusy(false);}
 }
 async function call(action:string,body?:BodyInit,extra:Record<string,string>={}){
  const response=await fetch("/api/admin/student-card-review",{method:"POST",credentials:"same-origin",cache:"no-store",headers:{"x-mrpst-action":action,"x-mrpst-student-id":student.id,...extra},body});
  const data=await response.json();
  if(!response.ok)throw Error("Review request failed");
  return data;
 }
 async function refresh(){const result=await call("status");setStatus(result);setMessage("Card status checked.");}
 async function upload(){
  if(!file)return;
  const id=operation("photo");const result=await call("photo",file,{"x-mrpst-photo-id":id,"Content-Type":file.type});
  if(result.status!=="registered"||result.photo_id!==id)throw Error("Photo not verified");
  setPhoto(id);sessionStorage.removeItem(key("photo"));setFile(null);setMessage("Photo registered in the local test stack.");
 }
 async function issue(){
  if(!photo||!status||!["issued","not_issued"].includes(status.status))return;
  const previous=status.status==="issued"?status.card_id:null;
  if(status.status==="issued"&&!previous)return;
  if(!window.confirm("Create or replace a TEST card in the local fixture database?"))return;
  const op=operation("card");
  const result=await call("issue",JSON.stringify({photo_id:photo,operation_id:op,previous_id:previous,reason:previous?reason:"initial"}),{"Content-Type":"application/json"});
  if(!["recorded","already_recorded"].includes(result.status))throw Error("Unconfirmed result");
  sessionStorage.removeItem(key("card"));setPhoto("");await refresh();setMessage("Test issuance recorded. Not an official card.");
 }
 async function account(){
  if(!accountReview||student.linked||password.length<12||!email)return;
  if(!window.confirm("Create a test account for this synthetic student?"))return;
  const id=operation("account");
  try{
   const response=await fetch("/api/admin/manage-user",{method:"POST",credentials:"same-origin",cache:"no-store",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"create_student_review",student_id:student.id,operation_id:id,email,password})});
   const result=await response.json();
   if(!response.ok||result.status!=="committed")throw Error("Unconfirmed account");
   sessionStorage.removeItem(key("account"));setMessage("Test account recorded. Refresh student status.");
  }finally{setPassword("");}
 }
 return <main className="module-page"><section className="module-page-content" style={{maxWidth:720,margin:"auto"}}>
  <Link href={`/${locale}/admin/students`}>Back to Student Management</Link>
  <h1>Student services — LOCAL TEST ONLY</h1><p>Use synthetic student records and photos. No official card or production account.</p>
  <p><strong>{student.name}</strong> · {student.number}</p>
  <section className="student-section"><h2>Student ID card</h2>
   <button className="btn secondary" disabled={busy} onClick={()=>void run(refresh)}>Check card status</button>
   {status&&<p>{status.status}{status.card_number?" · "+status.card_number:""}</p>}
   <label>Test portrait (JPEG / PNG / WebP, max 2 MB)<input type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={e=>setFile(e.target.files?.[0]??null)}/></label>
   <button className="btn secondary" disabled={busy||!file} onClick={()=>void run(upload)}>Register photo</button>
   {photo&&<p>Photo registration confirmed.</p>}
   {status?.status==="issued"&&<label>Replacement reason<select value={reason} disabled={busy} onChange={e=>setReason(e.target.value)}><option value="lost">Lost</option><option value="damaged">Damaged</option><option value="verified_correction">Verified correction</option></select></label>}
   <button className="btn primary" disabled={busy||!photo||!status||!["issued","not_issued"].includes(status.status)} onClick={()=>void run(issue)}>{status?.status==="issued"?"Record test replacement":"Record first test card"}</button>
  </section>
  {accountReview&&!student.linked&&<section className="student-section"><h2>Test account issuance</h2>
   <p>Use a verified local fixture authentication email, not a real student address. Alias policy is not finalized.</p>
   <label>Fixture login email<input type="email" value={email} disabled={busy} onChange={e=>setEmail(e.target.value)}/></label>
   <label>Unique password (12+ characters)<input type="password" value={password} disabled={busy} autoComplete="new-password" onChange={e=>setPassword(e.target.value)}/></label>
   <button className="btn primary" disabled={busy||password.length<12||!email} onClick={()=>void run(account)}>Issue test login</button>
  </section>}
  <p role="status">{busy?"Processing…":message}</p>
 </section></main>;
}
