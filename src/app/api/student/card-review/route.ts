// Local-only review. No student id or photo path supplied by client.
import {NextRequest,NextResponse} from "next/server";
import {createHash} from "node:crypto";
import {createClient} from "@supabase/supabase-js";
import {createSupabaseServerClient} from "@/lib/supabase/server";
import {supabaseUrl} from "@/lib/supabase/config";
import {studentCardReviewEnabled} from "@/lib/auth/student-card-review";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export const revalidate=0;
const reply=(status:number,body:unknown)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store, max-age=0","X-Content-Type-Options":"nosniff"}});
export async function GET(req:NextRequest){
 if(!studentCardReviewEnabled()||!["localhost","127.0.0.1","[::1]"].includes(req.nextUrl.hostname))return reply(503,{status:"unavailable"});
 if(req.nextUrl.search||req.headers.get("sec-fetch-site")==="cross-site")return reply(400,{status:"unavailable"});
 const key=process.env.SUPABASE_SERVICE_ROLE_KEY;if(!key)return reply(503,{status:"unavailable"});
 try{
  const session=await createSupabaseServerClient();
  if(!session)return reply(503,{status:"unavailable"});
  const {data:{user},error:authError}=await session.auth.getUser();
  if(authError||!user)return reply(401,{status:"unavailable"});
  const admin=createClient(supabaseUrl,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
  const lookup=()=>admin.rpc("mrpst_my_student_id_card_review",{p_actor:user.id});
  const {data,error}=await lookup();
  if(error)return reply(503,{status:"unavailable"});
  if(data?.status==="not_issued"||data?.status==="requires_review")return reply(200,{status:data.status});
  if(data?.status!=="available")return reply(403,{status:"unavailable"});
  if(!/^[0-9a-f-]{36}\/[0-9a-f-]{36}\.jpg$/.test(data.object_key??"")||
   !/^[0-9a-f]{64}$/.test(data.sha256??"")||!Number.isInteger(data.byte_size)||data.byte_size<1||data.byte_size>153600)return reply(409,{status:"requires_review"});
  const photo=await admin.storage.from("student-card-photos").download(data.object_key);
  if(photo.error||!photo.data||photo.data.size!==data.byte_size||photo.data.type!=="image/jpeg")return reply(409,{status:"requires_review"});
  const bytes=Buffer.from(await photo.data.arrayBuffer());
  if(bytes.length!==data.byte_size||createHash("sha256").update(bytes).digest("hex")!==data.sha256||
     bytes[0]!==255||bytes[1]!==216||bytes[bytes.length-2]!==255||bytes[bytes.length-1]!==217)
     return reply(409,{status:"requires_review"});
  // Recheck eligibility and card version after fetching the object.
  const latest=await lookup();
  if(latest.error||latest.data?.status!=="available"||latest.data.card_id!==data.card_id||
    latest.data.sha256!==data.sha256||latest.data.object_key!==data.object_key)return reply(409,{status:"requires_review"});
  const fields=["card_number","student_number","full_name","program","issued_on"] as const;
  if(fields.some(f=>typeof latest.data[f]!=="string"||!latest.data[f])||!Number.isInteger(latest.data.admission_year))return reply(409,{status:"requires_review"});
  return reply(200,{status:"available",card:{
   card_number:latest.data.card_number,student_number:latest.data.student_number,
   full_name:latest.data.full_name,program:latest.data.program,admission_year:latest.data.admission_year,
   issued_on:latest.data.issued_on,portrait:"data:image/jpeg;base64,"+bytes.toString("base64")
  }});
 }catch{return reply(503,{status:"unavailable"});}
}
