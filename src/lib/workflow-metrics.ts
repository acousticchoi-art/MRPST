import type {createSupabaseBrowserClient} from "@/lib/supabase/client";

type Client = ReturnType<typeof createSupabaseBrowserClient>;
type Action = "admin_login" | "student_login" | "student_search" | "enrollment_apply" | "grade_save";
type Reason = "network" | "permission" | "conflict" | "other";
type Result = {outcome:"success"|"empty"} | {outcome:"failed";reason:Reason};

export function workflowFailure(error:unknown):Result {
  const details = error as {code?:unknown;status?:unknown;name?:unknown}|null|undefined;
  const status = details?.status;
  const code = details?.code;
  if(status===401 || status===403 || code==="42501") return {outcome:"failed",reason:"permission"};
  if(status===409 || code==="23505" || code==="40001") return {outcome:"failed",reason:"conflict"};
  if(details?.name==="TypeError" || status===408 || status===502 || status===503 || status===504) return {outcome:"failed",reason:"network"};
  return {outcome:"failed",reason:"other"};
}

export function recordWorkflow(db:Client, action:Action, locale:string, result:Result, startedAt?:number) {
  if(!db || typeof window==="undefined" || process.env.NODE_ENV!=="production") return;
  if(window.location.hostname!=="mrpst-school.vercel.app") return;
  const elapsed = startedAt===undefined ? null : Math.max(0,Math.min(120000,Math.round(performance.now()-startedAt)));
  // A monitoring failure must never change the result of a user action.
  void Promise.resolve().then(()=>db.rpc("mrpst_record_workflow",{
    p_action:action,
    p_outcome:result.outcome,
    p_locale:locale==="ko"||locale==="en"?locale:"my",
    p_layout:window.matchMedia("(max-width: 760px)").matches?"narrow":"wide",
    p_reason:result.outcome==="failed"?result.reason:"none",
    p_elapsed_ms:elapsed,
  })).catch(()=>{});
}
