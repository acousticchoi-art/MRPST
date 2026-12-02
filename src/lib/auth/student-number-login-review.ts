// REVIEW ONLY: local disposable Supabase stack, never enable against production.
import {supabaseUrl} from "@/lib/supabase/config";

export function studentNumberLoginReviewEnabled(){
  if(process.env.MRPST_STUDENT_NUMBER_LOGIN_REVIEW_ENABLED!=="true")return false;
  try{
    const u=new URL(supabaseUrl);
    return u.protocol==="http:"&&["127.0.0.1","localhost","[::1]"].includes(u.hostname)&&u.port==="54321"&&!u.username&&!u.password;
  }catch{return false;}
}
export function normalizeStudentNumber(input:unknown):string|null{
  if(typeof input!=="string")return null;
  const number=input.trim();
  return /^[0-9]{4,5}$/.test(number)?number:null;
}
