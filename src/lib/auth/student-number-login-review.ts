// REVIEW ONLY: local disposable Supabase stack, never enable against production.
import {supabaseUrl} from "@/lib/supabase/config";

export function studentNumberLoginReviewEnabled(){
  if(process.env.MRPST_STUDENT_NUMBER_LOGIN_REVIEW_ENABLED!=="true")return false;
  return /^http:\/\/(?:127\.0\.0\.1|localhost|\[::1\]):54321\/?$/.test(supabaseUrl);
}
export function normalizeStudentNumber(input:unknown):string|null{
  if(typeof input!=="string")return null;
  const number=input.trim();
  return /^[0-9]{4,5}$/.test(number)?number:null;
}
