import {NextResponse} from "next/server";
import {getServerModuleAccess} from "@/lib/auth/server-access";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET(_request:Request,{params}:{params:Promise<{studentId:string}>}) {
  const access=await getServerModuleAccess("students");
  if(!access.ok)return NextResponse.json({error:access.error},{status:access.status});
  if(!access.canManage)return NextResponse.json({error:"학생 수정 이력을 조회할 권한이 없습니다."},{status:403});

  const {studentId}=await params;
  const studentCheck=await access.supabase.from("students").select("id").eq("id",studentId).maybeSingle();
  if(studentCheck.error)return NextResponse.json({error:studentCheck.error.message},{status:500});
  if(!studentCheck.data)return NextResponse.json({error:"학생 정보를 찾을 수 없습니다."},{status:404});

  const history=await access.supabase.from("student_change_history")
    .select("id,student_id,entity_type,entity_id,action,record_label,changes,actor_id,created_at")
    .eq("student_id",studentId)
    .order("created_at",{ascending:false})
    .limit(1000);
  if(history.error)return NextResponse.json({error:history.error.message},{status:500});

  const actorIds=Array.from(new Set((history.data??[]).map(row=>row.actor_id).filter((id):id is string=>Boolean(id))));
  const profiles=actorIds.length
    ? await access.supabase.from("user_profiles").select("user_id,full_name,email").in("user_id",actorIds)
    : {data:[],error:null};
  if(profiles.error)return NextResponse.json({error:profiles.error.message},{status:500});
  const actorNames=new Map((profiles.data??[]).map(profile=>[profile.user_id,profile.full_name||profile.email||"관리자"]));

  return NextResponse.json({
    data:(history.data??[]).map(row=>({...row,actor_name:row.actor_id?actorNames.get(row.actor_id)||"관리자":"시스템"}))
  },{headers:{"Cache-Control":"no-store, max-age=0"}});
}
