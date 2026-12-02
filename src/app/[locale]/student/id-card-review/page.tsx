import {notFound,redirect} from "next/navigation";
import {createSupabaseServerClient} from "@/lib/supabase/server";
import {studentCardReviewEnabled} from "@/lib/auth/student-card-review";
import StudentOwnCardReview from "./StudentOwnCardReview";
export const dynamic="force-dynamic";
export const revalidate=0;
export default async function StudentOwnCardReviewPage({params}:{params:Promise<{locale:string}>}){
 if(!studentCardReviewEnabled())notFound();
 const {locale}=await params;
 const session=await createSupabaseServerClient();
 if(!session)redirect(`/${locale}/student-login`);
 const {data:{user},error}=await session.auth.getUser();
 if(error||!user)redirect(`/${locale}/student-login`);
 return <StudentOwnCardReview locale={locale}/>;
}
