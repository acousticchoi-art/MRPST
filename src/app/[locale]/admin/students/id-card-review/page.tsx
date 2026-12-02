import {redirect} from "next/navigation";
import {getServerModuleAccess} from "@/lib/auth/server-access";
import StudentCardReview from "./StudentCardReview";
import "./student-card-review.css";
export const dynamic="force-dynamic";
export const revalidate=0;
export default async function StudentCardReviewPage({params}:{params:Promise<{locale:string}>}){
 const {locale}=await params;
 const access=await getServerModuleAccess("students");
 if(!access.ok){if(access.status===401)redirect(`/${locale}/login`);return <main>Access denied.</main>;}
 if(!access.canManage||access.roles.includes("student"))return <main>Access denied.</main>;
 // Review only: no student record lookup, issuance, photo upload or data writes.
 return <StudentCardReview locale={locale}/>;
}
