// LOCAL REVIEW ONLY. No cloud write path; authorized manager required.
import {NextRequest,NextResponse} from "next/server";
import {createHash} from "node:crypto";
import {createClient} from "@supabase/supabase-js";
import {getServerModuleAccess} from "@/lib/auth/server-access";
import {studentCardReviewEnabled} from "@/lib/auth/student-card-review";
import {supabaseUrl} from "@/lib/supabase/config";
import {normalizePortrait,readBoundedBody} from "@/lib/student-card/photo-review";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export const revalidate=0;
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const reply=(status:number,body:unknown)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"}});
const digest=(bytes:Buffer)=>createHash("sha256").update(bytes).digest("hex");
const pending=()=>reply(409,{status:"needs_review"});
export async function POST(req:NextRequest){
 if(!studentCardReviewEnabled()||!["localhost","127.0.0.1","[::1]"].includes(req.nextUrl.hostname))return reply(503,{status:"disabled"});
 if(req.headers.get("origin")!==req.nextUrl.origin||req.headers.get("sec-fetch-site")==="cross-site")return reply(403,{status:"denied"});
 const access=await getServerModuleAccess("students");
 if(!access.ok)return reply(access.status,{status:"denied"});
 if(!access.canManage||access.roles.includes("student"))return reply(403,{status:"denied"});
 const key=process.env.SUPABASE_SERVICE_ROLE_KEY;
 if(!key)return reply(503,{status:"unavailable"});
 const student=req.headers.get("x-mrpst-student-id")??"";
 if(!uuid.test(student))return reply(400,{status:"invalid_request"});
 const {data:record,error:studentError}=await access.supabase.from("students").select("id,student_status").eq("id",student).maybeSingle();
 if(studentError||record?.student_status!=="active")return reply(409,{status:"unavailable"});
 const admin=createClient(supabaseUrl,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
 const actor=access.user.id;
 try{
  if(req.headers.get("x-mrpst-action")==="status"){
   const result=await admin.rpc("mrpst_student_card_admin_status_review",{p_actor:actor,p_student:student});
   if(result.error||!["issued","not_issued","needs_review","unavailable"].includes(result.data?.status))return pending();
   return reply(200,result.data);
  }
  if(req.headers.get("x-mrpst-action")==="photo"){
   const photo=req.headers.get("x-mrpst-photo-id")??"";
   if(!uuid.test(photo)||!["image/jpeg","image/png","image/webp"].includes(req.headers.get("content-type")??""))return reply(400,{status:"invalid_request"});
   let normalized:Buffer;
   try{normalized=await normalizePortrait(await readBoundedBody(req));}catch{return reply(400,{status:"invalid_photo"});}
   const sha=digest(normalized),objectKey=student+"/"+photo+".jpg";
   const bucket=await admin.storage.getBucket("student-card-photos");
   if(bucket.error||bucket.data?.public!==false)return reply(503,{status:"storage_unavailable"});
   const upload=await admin.storage.from("student-card-photos").upload(objectKey,normalized,{contentType:"image/jpeg",upsert:false});
   // On error, verify the exact existing object. Never overwrite or delete it.
   if(upload.error){
    const prior=await admin.storage.from("student-card-photos").download(objectKey);
    if(prior.error||!prior.data||prior.data.size!==normalized.length||
      digest(Buffer.from(await prior.data.arrayBuffer()))!==sha)return pending();
   }
   const reg=await admin.rpc("mrpst_register_student_card_photo_review",{p_actor:actor,p_student:student,p_photo:photo,p_size:normalized.length,p_sha256:sha});
   if(reg.error||!["registered","already_registered"].includes(reg.data?.status)||reg.data.photo_id!==photo)return pending();
   return reply(200,{status:"registered",photo_id:photo,byte_size:normalized.length});
  }
  if(req.headers.get("x-mrpst-action")==="issue"){
   if(!req.headers.get("content-type")?.startsWith("application/json"))return reply(400,{status:"invalid_request"});
   let body:any;try{body=JSON.parse((await readBoundedBody(req,4096)).toString("utf8"));}catch{return reply(400,{status:"invalid_request"});}
   if(!body||!uuid.test(body.photo_id??"")||!uuid.test(body.operation_id??"")||
    !["initial","lost","damaged","verified_correction"].includes(body.reason)||
    (body.reason==="initial"?body.previous_id!=null:!uuid.test(body.previous_id??"")))return reply(400,{status:"invalid_request"});
   const result=await admin.rpc("mrpst_issue_student_id_card_review",{p_actor:actor,p_student:student,p_photo:body.photo_id,p_operation:body.operation_id,p_previous:body.previous_id??null,p_reason:body.reason});
   if(result.error||!["recorded","already_recorded"].includes(result.data?.status)||!uuid.test(result.data.card_id??""))return pending();
   return reply(200,{status:result.data.status,card_id:result.data.card_id});
  }
  return reply(400,{status:"invalid_request"});
 }catch{return pending();}
}
