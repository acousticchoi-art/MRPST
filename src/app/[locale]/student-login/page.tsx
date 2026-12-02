import StudentLoginForm from "./StudentLoginForm";
import {studentNumberLoginReviewEnabled} from "@/lib/auth/student-number-login-review";
export default async function StudentLoginPage({params}:{params:Promise<{locale:string}>}){const {locale}=await params;return <StudentLoginForm locale={locale} studentNumberReview={studentNumberLoginReviewEnabled()}/>;}