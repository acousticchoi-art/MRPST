// Disposable local test stack only; separate feature gate from login.
import {supabaseUrl} from "@/lib/supabase/config";
export function studentCardReviewEnabled(){
 return process.env.MRPST_STUDENT_CARD_REVIEW_ENABLED==="true" &&
 /^http:\/\/(?:127\.0\.0\.1|localhost|\[::1\]):54321\/?$/.test(supabaseUrl);
}
