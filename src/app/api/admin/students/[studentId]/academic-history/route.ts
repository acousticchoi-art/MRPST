import {NextResponse} from "next/server";
import {getServerModuleAccess} from "@/lib/auth/server-access";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET(_request:Request,{params}:{params:Promise<{studentId:string}>}) {
  const access=await getServerModuleAccess("students");
  if(!access.ok)return NextResponse.json({error:access.error},{status:access.status});
  const {studentId}=await params;
  if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(studentId)){
    return NextResponse.json({error:"invalid_student_id"},{status:400});
  }
  const {supabase}=access;
  const [enrollments,grades]=await Promise.all([
    supabase.from("academic_enrollments")
      .select("id,student_id,course_id,term_id,enrollment_status,academic_courses(course_code,title,credits),academic_terms(academic_year,name,term_code)")
      .eq("student_id",studentId)
      .order("created_at",{ascending:false}),
    supabase.from("academic_grades")
      .select("id,student_id,course_id,term_id,score,grade,remarks,updated_at")
      .eq("student_id",studentId)
      .order("updated_at",{ascending:false})
  ]);
  if(enrollments.error||grades.error){
    return NextResponse.json({error:enrollments.error?.message??grades.error?.message??"academic_history_error"},{status:500});
  }
  const gradeByEnrollment=new Map<string,any>();
  for(const grade of grades.data??[])gradeByEnrollment.set(`${grade.course_id}|${grade.term_id}`,grade);
  const history=(enrollments.data??[]).map((enrollment:any)=>{
    const grade=gradeByEnrollment.get(`${enrollment.course_id}|${enrollment.term_id}`);
    const course=Array.isArray(enrollment.academic_courses)?enrollment.academic_courses[0]:enrollment.academic_courses;
    const term=Array.isArray(enrollment.academic_terms)?enrollment.academic_terms[0]:enrollment.academic_terms;
    return {id:enrollment.id,grade_id:grade?.id??null,student_id:enrollment.student_id,course_id:enrollment.course_id,term_id:enrollment.term_id,enrollment_status:enrollment.enrollment_status,academic_year:term?.academic_year??null,term:term?.name??term?.term_code??"학기 정보 없음",course_code:course?.course_code??null,course_name:course?.title??"과목 정보 없음",credits:course?.credits??null,score:grade?.score??null,grade:grade?.grade??null,remarks:grade?.remarks??null,grade_updated_at:grade?.updated_at??null};
  });
  return NextResponse.json({data:history,error:null},{headers:{"Cache-Control":"no-store, max-age=0"}});
}

export async function PATCH(request:Request,{params}:{params:Promise<{studentId:string}>}) {
  const access=await getServerModuleAccess("students");
  if(!access.ok)return NextResponse.json({error:access.error},{status:access.status});
  if(!access.canManage)return NextResponse.json({error:"수강·성적 수정 권한이 없습니다."},{status:403});
  const {studentId}=await params;
  if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(studentId)){
    return NextResponse.json({error:"invalid_student_id"},{status:400});
  }
  const body=await request.json().catch(()=>null) as {gradeId?:unknown;gradeEnrollmentId?:unknown;enrollmentId?:unknown;enrollmentStatus?:unknown;score?:unknown;grade?:unknown;remarks?:unknown}|null;
  const academicAccess=await access.supabase.rpc("mrpst_can_manage_academics");
  if(academicAccess.error||academicAccess.data!==true)return NextResponse.json({error:"학사 변경 권한이 없습니다."},{status:403});
  const enrollmentId=typeof body?.enrollmentId==="string"?body.enrollmentId:"";
  if(enrollmentId){
    if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(enrollmentId)){
      return NextResponse.json({error:"수정할 수강 기록을 찾을 수 없습니다."},{status:400});
    }
    const enrollmentStatus=typeof body?.enrollmentStatus==="string"?body.enrollmentStatus:"";
    if(!["enrolled","completed","withdrawn"].includes(enrollmentStatus)){
      return NextResponse.json({error:"올바른 수강 상태를 선택해 주세요."},{status:400});
    }
    const {data,error}=await access.supabase.from("academic_enrollments")
      .update({enrollment_status:enrollmentStatus})
      .eq("id",enrollmentId).eq("student_id",studentId)
      .select("id,student_id,enrollment_status,updated_at").maybeSingle();
    if(error)return NextResponse.json({error:error.message},{status:500});
    if(!data)return NextResponse.json({error:"학생의 수강 기록을 찾을 수 없습니다."},{status:404});
    return NextResponse.json({data,error:null},{headers:{"Cache-Control":"no-store, max-age=0"}});
  }
  if(!access.roles.some(role=>["super_admin","administrator","academic_officer"].includes(role)))return NextResponse.json({error:"성적 변경 권한이 없습니다."},{status:403});
  const gradeId=typeof body?.gradeId==="string"?body.gradeId:"";
  if(gradeId&&!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(gradeId)){
    return NextResponse.json({error:"수정할 성적 기록을 찾을 수 없습니다."},{status:400});
  }
  const score=body?.score===""||body?.score==null?null:Number(body.score);
  if(score!==null&&(!Number.isFinite(score)||score<0||score>100)){
    return NextResponse.json({error:"점수는 0부터 100 사이로 입력해 주세요."},{status:400});
  }
  const grade=typeof body?.grade==="string"?body.grade.trim().slice(0,20):"";
  const remarks=typeof body?.remarks==="string"?body.remarks.trim().slice(0,500):"";
  if(!gradeId){
    const enrollmentKey=typeof body?.gradeEnrollmentId==="string"?body.gradeEnrollmentId:"";
    if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(enrollmentKey)|| (score===null&&!grade))return NextResponse.json({error:"수강 기록과 점수 또는 성적을 입력해 주세요."},{status:400});
    const {data,error}=await access.supabase.rpc("mrpst_create_student_grade",{p_enrollment:enrollmentKey,p_student:studentId,p_score:score,p_grade:grade||null,p_remarks:remarks||null});
    if(error)return NextResponse.json({error:error.message},{status:error.code==="42501"?403:409});
    if(!data)return NextResponse.json({error:"성적 저장 결과를 확인할 수 없습니다."},{status:409});
    return NextResponse.json({data,error:null},{headers:{"Cache-Control":"no-store, max-age=0"}});
  }
  const {data,error}=await access.supabase.from("academic_grades")
    .update({score,grade:grade||null,remarks:remarks||null,entered_by:access.user.id,updated_at:new Date().toISOString()})
    .eq("id",gradeId).eq("student_id",studentId)
    .select("id,student_id,score,grade,remarks,updated_at").maybeSingle();
  if(error)return NextResponse.json({error:error.message},{status:500});
  if(!data)return NextResponse.json({error:"학생의 성적 기록을 찾을 수 없습니다."},{status:404});
  return NextResponse.json({data,error:null},{headers:{"Cache-Control":"no-store, max-age=0"}});
}
