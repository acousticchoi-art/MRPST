import {notFound,redirect} from "next/navigation";
import {getServerModuleAccess} from "@/lib/auth/server-access";
import {studentCardReviewEnabled} from "@/lib/auth/student-card-review";
import {studentNumberLoginReviewEnabled} from "@/lib/auth/student-number-login-review";
import StudentServicesReview from "./StudentServicesReview";
export const dynamic="force-dynamic";
export const revalidate=0;
export default async function Page({params}:{params:Promise<{locale:string;studentId:string}>}){
 if(!studentCardReviewEnabled())notFound();
 const {locale,studentId}=await params;
 if(!/^[0-9a-f-]{36}$/i.test(studentId))notFound();
 const access=await getServerModuleAccess("students");
 if(!access.ok){if(access.status===401)redirect(`/${locale}/login`);notFound();}
 if(!access.canManage||access.roles.includes("student"))notFound();
 const {data,error}=await access.supabase.from("students").select("id,student_number,full_name,student_status,auth_user_id").eq("id",studentId).maybeSingle();
 if(error||!data||data.student_status!=="active")notFound();
 return <StudentServicesReview locale={locale} student={{id:data.id,number:data.student_number,name:data.full_name,linked:Boolean(data.auth_user_id)}} actor={access.user.id} accountReview={studentNumberLoginReviewEnabled()}/>;
}
