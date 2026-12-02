// REVIEW ONLY: never expose to the production Supabase project.
import {NextRequest,NextResponse} from "next/server";
import {createClient} from "@supabase/supabase-js";
import {createSupabaseServerClient} from "@/lib/supabase/server";
import {supabaseUrl,supabaseAnonKey} from "@/lib/supabase/config";
import {normalizeStudentNumber,studentNumberLoginReviewEnabled} from "@/lib/auth/student-number-login-review";
export const dynamic="force-dynamic";
export const revalidate=0;
const response=(status:number,ok=false)=>NextResponse.json({ok},{status,headers:{"Cache-Control":"no-store, max-age=0"}});
export async function POST(request:NextRequest){
  if(!studentNumberLoginReviewEnabled())return response(503);
  // Same-origin local review only. Rate limiting and uniform timing are release gates.
  if(!["localhost","127.0.0.1","[::1]"].includes(request.nextUrl.hostname)||
    request.headers.get("origin")!==request.nextUrl.origin||
    !request.headers.get("content-type")?.startsWith("application/json"))return response(403);
  const serviceKey=process.env.SUPABASE_SERVICE_ROLE_KEY;
  if(!serviceKey||!supabaseAnonKey)return response(503);
  let body:unknown;
  try{const raw=await request.text();if(raw.length>4096)return response(400);body=JSON.parse(raw);}catch{return response(400);}
  if(!body||typeof body!=="object")return response(400);
  const input=body as Record<string,unknown>;
  const number=normalizeStudentNumber(input.student_number);
  const password=typeof input.password==="string"?input.password:"";
  if(!number||!password||password.length>256)return response(401);
  const opts={auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}};
  const admin=createClient(supabaseUrl,serviceKey,opts);
  const verifier=createClient(supabaseUrl,supabaseAnonKey,opts);
  try{
    const {data:student,error:studentError}=await admin.from("students")
      .select("id,auth_user_id,student_status").eq("student_number",number).maybeSingle();
    if(studentError)return response(503);
    if(!student?.auth_user_id||student.student_status!=="active")return response(401);
    const userId=student.auth_user_id;
    const identity=await admin.auth.admin.getUserById(userId);
    if(identity.error||!identity.data.user?.email||identity.data.user.id!==userId)return response(401);
    const {data:verified,error:authError}=await verifier.auth.signInWithPassword({email:identity.data.user.email,password});
    if(authError||verified.user?.id!==userId||!verified.session)return response(401);
    // Recheck link and eligibility after password authentication; never trust user metadata.
    const [link,profile,roles]=await Promise.all([
      admin.from("students").select("id").eq("id",student.id).eq("student_number",number).eq("auth_user_id",userId).eq("student_status","active").maybeSingle(),
      admin.from("user_profiles").select("is_active").eq("user_id",userId).maybeSingle(),
      admin.from("user_roles").select("role").eq("user_id",userId)
    ]);
    if(link.error||profile.error||roles.error||!link.data||profile.data?.is_active!==true||
      roles.data?.length!==1||roles.data[0].role!=="student"){
      await verifier.auth.signOut({scope:"local"});return response(401);
    }
    // Only verified student sessions are copied into the existing SSR cookie path.
    const server=await createSupabaseServerClient();
    if(!server){await verifier.auth.signOut({scope:"local"});return response(503);}
    const {data:sessionData,error:sessionError}=await server.auth.setSession({access_token:verified.session.access_token,refresh_token:verified.session.refresh_token});
    if(sessionError||sessionData.user?.id!==userId){await server.auth.signOut({scope:"local"});return response(401);}
    return response(200,true);
  }catch{return response(503);}
}
