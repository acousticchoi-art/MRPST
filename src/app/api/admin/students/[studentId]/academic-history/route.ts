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
    return {id:enrollment.id,student_id:enrollment.student_id,course_id:enrollment.course_id,term_id:enrollment.term_id,enrollment_status:enrollment.enrollment_status,academic_year:term?.academic_year??null,term:term?.name??term?.term_code??"학기 정보 없음",course_code:course?.course_code??null,course_name:course?.title??"과목 정보 없음",credits:course?.credits??null,score:grade?.score??null,grade:grade?.grade??null,remarks:grade?.remarks??null,grade_updated_at:grade?.updated_at??null};
  });
  return NextResponse.json({data:history,error:null},{headers:{"Cache-Control":"no-store, max-age=0"}});
}
