import {NextResponse} from "next/server";
import {getServerModuleAccess} from "@/lib/auth/server-access";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET() {
  const access = await getServerModuleAccess("students");
  if (!access.ok) {
    return NextResponse.json({error:access.error},{status:access.status});
  }
  const {supabase} = access;

  const [students,scholarships,graduations,statusHistory,academicAccess] = await Promise.all([
    supabase.from("students")
      .select("id,auth_user_id,program_code,current_semester,student_number,full_name,full_name_my,full_name_en,gender,date_of_birth,admission_date,admission_year,admission_term,program,cohort,student_status,source_enrollment_code,source_enrollment_label,phone,email,guardian_name,guardian_phone,national_registration_id,home_city,ethnicity,notes,graduation_year,graduation_term,graduation_date,graduation_number")
      .order("student_number"),
    supabase.rpc("mrpst_student_scholarship_history"),
    supabase.from("student_graduations").select("id,student_id,program_code,graduation_year,graduation_term,graduation_date,degree_name,graduation_number,honors,notes,approved_at").order("graduation_year",{ascending:false}),
    supabase.from("student_status_history").select("id,student_id,previous_status,new_status,effective_date,reason,created_at").order("effective_date",{ascending:false}),
    supabase.rpc("mrpst_can_manage_academics")
  ]);

  return NextResponse.json({
    students:{data:students.data ?? [],error:students.error?.message ?? null},
    scholarships:{data:scholarships.data ?? [],error:scholarships.error?.message ?? null},
    graduations:{data:graduations.data ?? [],error:graduations.error?.message ?? null},
    statusHistory:{data:statusHistory.data ?? [],error:statusHistory.error?.message ?? null},
    canManage:access.canManage,
    canManageEnrollment:access.canManage&&!academicAccess.error&&academicAccess.data===true,
    canManageGrades:access.canManage&&!academicAccess.error&&academicAccess.data===true&&access.roles.some(role=>["super_admin","administrator","academic_officer"].includes(role))
  },{headers:{"Cache-Control":"no-store, max-age=0"}});
}
