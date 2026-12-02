// REVIEW ONLY: no production deployment. Caller must authenticate and authorize actor.
// Only one reservation result can authorize Auth creation; uncertain outcomes never delete or recreate users.
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const result=(status,code,extra={})=>({status,body:{status:code,...extra}});
export async function issueStudentAccountReview(admin,actor,body){
 const student=String(body.student_id??""),operation=String(body.operation_id??"");
 const email=String(body.email??"").trim().toLowerCase(),password=String(body.password??"");
 if(!uuid.test(actor)||!uuid.test(student)||!uuid.test(operation)||email.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||password.length<12)
  return result(400,"invalid_input",{error:"Invalid issuance request; a unique password of at least 12 characters is required."});
 const keys={p_actor:actor,p_student:student,p_operation:operation};
 const pending=()=>result(409,"needs_reconciliation",{error:"Issuance outcome requires verification. Do not create another account.",operation_id:operation});
 const success=()=>result(200,"committed",{operation_id:operation});
 const finalize=async user=>{
  if(!uuid.test(user??""))return pending();
  const lookup=await admin.auth.admin.getUserById(user);
  const u=lookup.data?.user,m=u?.app_metadata?.mrpst_student_provisioning;
  if(lookup.error||!u||m?.actor_id!==actor||m?.student_id!==student||m?.operation_id!==operation||u.email?.toLowerCase()!==email)return pending();
  if(u.user_metadata?.mrpst_admin_provisioning_token!=null){
   const clear=await admin.auth.admin.updateUserById(user,{user_metadata:{mrpst_admin_provisioning_token:null}});
   if(clear.error||!clear.data?.user||clear.data.user.user_metadata?.mrpst_admin_provisioning_token!=null)return pending();
  }
  const done=await admin.rpc("mrpst_finalize_student_account",{...keys,p_user:user});
  return !done.error&&["committed","already_committed"].includes(done.data?.status)&&done.data?.user_id===user?success():pending();
 };
 try{
  const reserve=await admin.rpc("mrpst_reserve_student_account",{...keys,p_email:email});
  if(reserve.error)return pending();
  if(reserve.data?.status==="check_operation"){
   const check=await admin.rpc("mrpst_student_account_operation_status",keys);
   if(check.error)return pending();
   if(check.data?.status==="committed")return success();
   if(check.data?.status==="auth_only")return await finalize(check.data.user_id);
   return pending();
  }
  if(reserve.data?.status!=="create_authorized")return pending();
  const token=crypto.randomUUID();
  const createdToken=await admin.from("mrpst_auth_user_creation_tokens").insert({token,email});
  if(createdToken.error)return pending();
  const created=await admin.auth.admin.createUser({
   email,password,email_confirm:true,
   app_metadata:{mrpst_student_provisioning:{actor_id:actor,student_id:student,operation_id:operation}},
   user_metadata:{preferred_locale:"my",mrpst_admin_provisioning_token:token}
  });
  // Existing BEFORE INSERT trigger consumes the token. If outcome is uncertain,
  // let unused tokens expire; do not delete or attempt another Auth creation.
  if(created.error||!created.data?.user?.id)return pending();
  return await finalize(created.data.user.id);
 }catch{return pending();}
}
