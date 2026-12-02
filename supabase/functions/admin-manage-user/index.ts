import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { issueStudentAccountReview } from "./student-issuance-review.mjs";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-api-version, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Max-Age": "86400",
  "Vary": "Origin, Access-Control-Request-Headers",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

// The review action must fail closed even when called directly, bypassing Next.
// Local Supabase CLI may use its internal kong gateway. Confirm actual local URL during setup.
function studentIssuanceLocalReviewEnabled(flag: string | undefined, url: string) {
  return flag === "true" && /^http:\/\/(?:(?:127\.0\.0\.1|localhost|\[::1\]):54321|kong:8000)\/?$/.test(url);
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  const url = Deno.env.get("SUPABASE_URL")!;
  const anon = Deno.env.get("SUPABASE_ANON_KEY")!;
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const authHeader = req.headers.get("Authorization");
  if (!authHeader || !serviceKey) return json({ error: "Unauthorized" }, 401);
  const callerClient = createClient(url, anon, { global: { headers: { Authorization: authHeader } }, auth: { persistSession: false } });
  const { data: { user: caller }, error: authError } = await callerClient.auth.getUser();
  if (authError || !caller) return json({ error: "로그인이 필요합니다." }, 401);

  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const createProvisionedUser = async (attributes: {
    email: string;
    password: string;
    email_confirm: boolean;
    user_metadata: Record<string, unknown>;
  }) => {
    const token = crypto.randomUUID();
    const { error: tokenError } = await admin.from("mrpst_auth_user_creation_tokens").insert({
      token,
      email: attributes.email,
    });
    if (tokenError) return { data: { user: null }, error: tokenError };

    const result = await admin.auth.admin.createUser({
      ...attributes,
      user_metadata: { ...attributes.user_metadata, mrpst_admin_provisioning_token: token },
    });
    if (result.error || !result.data.user) {
      await admin.from("mrpst_auth_user_creation_tokens").delete().eq("token", token);
      return result;
    }
    const { mrpst_admin_provisioning_token: _consumedToken, ...cleanUserMetadata } = result.data.user.user_metadata ?? {};
    const { error: metadataCleanupError } = await admin.auth.admin.updateUserById(result.data.user.id, { user_metadata: cleanUserMetadata });
    if (metadataCleanupError) {
      // Fail closed: do not leave a provisioned user with the internal token in metadata.
      await admin.auth.admin.deleteUser(result.data.user.id);
      await admin.from("mrpst_auth_user_creation_tokens").delete().eq("token", token);
      return { data: { user: null }, error: metadataCleanupError };
    }
    return result;
  };
  const { data: profile } = await admin.from("user_profiles").select("is_active").eq("user_id", caller.id).maybeSingle();
  const { data: roles } = await admin.from("user_roles").select("role").eq("user_id", caller.id);
  const callerRoles = (roles ?? []).map((item: { role: string }) => item.role);
  const isSuperAdmin = callerRoles.includes("super_admin");
  const isAdministrator = callerRoles.includes("administrator");
  if (profile?.is_active !== true) return json({ error: "활성 계정이 필요합니다." }, 403);
  try {
    const body = await req.json();
    // Isolated review endpoint only. Never enable until SQL and Auth tests pass.
    if (body.action === "create_student_review") {
      if (!studentIssuanceLocalReviewEnabled(Deno.env.get("MRPST_STUDENT_ISSUANCE_REVIEW_ENABLED"), url)) {
        return json({ error: "Student issuance review is disabled." }, 503);
      }
      const { data, error } = await admin.rpc("mrpst_can_manage_module", { target_user: caller.id, target_module: "students" });
      if (error || data !== true) return json({ error: "학생 계정 발급 권한이 필요합니다." }, 403);
      if (callerRoles.includes("student")) return json({ error: "Student manager required." }, 403);
      const reviewed = await issueStudentAccountReview(admin, caller.id, body);
      return json(reviewed.body, reviewed.status);
    }
    if (body.action === "create_student") {
      const { data, error } = await admin.rpc("mrpst_can_manage_module", { target_user: caller.id, target_module: "students" });
      if (error || data !== true) return json({ error: "학생 계정 발급 권한이 필요합니다." }, 403);
    } else if (!isSuperAdmin && body.action === "create" && isAdministrator) {
      const { data, error } = await admin.rpc("mrpst_can_access_module", { target_user: caller.id, target_module: "administration" });
      if (error || data !== true) return json({ error: "계정 관리 권한이 필요합니다." }, 403);
    }
    if (body.action !== "create_student" && !isSuperAdmin && !(body.action === "create" && isAdministrator)) {
      return json({ error: "이 작업에는 최고 관리자 권한이 필요합니다." }, 403);
    }
    if (body.action === "create_student") {
      const studentId = String(body.student_id || "");
      const email = String(body.email || "").trim().toLowerCase();
      const password = String(body.password || "");
      if (!studentId || !email || password.length < 6) return json({ error: "학생, 이메일과 6자 이상의 초기 비밀번호가 필요합니다." }, 400);
      const { data: student, error: studentError } = await admin.from("students")
        .select("id,student_number,full_name,auth_user_id,email,student_status").eq("id", studentId).maybeSingle();
      if (studentError || !student) return json({ error: "학생 정보를 찾을 수 없습니다." }, 404);
      if (student.student_status !== "active") return json({ error: "재학생만 학생 계정을 발급할 수 있습니다." }, 409);
      if (student.auth_user_id) return json({ error: "이미 로그인 계정이 연결된 학생입니다." }, 409);
      const { data: created, error: createError } = await createProvisionedUser({
        email, password, email_confirm: true,
        user_metadata: { full_name: student.full_name, student_number: student.student_number, preferred_locale: "my" },
      });
      if (createError || !created.user) return json({ error: createError?.message || "계정을 생성하지 못했습니다." }, 400);
      const userId = created.user.id;
      const { error: profileError } = await admin.from("user_profiles").upsert({
        user_id: userId, full_name: student.full_name, email, preferred_locale: "my", is_active: true,
      });
      if (profileError) { await admin.auth.admin.deleteUser(userId); return json({ error: profileError.message }, 400); }
      const { error: roleError } = await admin.from("user_roles").insert({ user_id: userId, role: "student", assigned_by: caller.id });
      if (roleError) {
        await admin.from("user_profiles").delete().eq("user_id", userId);
        await admin.auth.admin.deleteUser(userId);
        return json({ error: roleError.message }, 400);
      }
      // Keep the existing school contact email separate from the login email.
      // Verify the conditional update actually linked exactly one student.
      const cleanupStudentAccount = async () => {
        const unlink = await admin.from("students").update({ auth_user_id: null }).eq("id", studentId).eq("auth_user_id", userId);
        const roles = await admin.from("user_roles").delete().eq("user_id", userId).eq("role", "student");
        const profile = await admin.from("user_profiles").delete().eq("user_id", userId);
        const auth = await admin.auth.admin.deleteUser(userId);
        return !unlink.error && !roles.error && !profile.error && !auth.error;
      };
      const { data: linked, error: linkError } = await admin.from("students")
        .update({ auth_user_id: userId }).eq("id", studentId).eq("student_status", "active").is("auth_user_id", null)
        .select("id,auth_user_id").maybeSingle();
      if (linkError || linked?.auth_user_id !== userId || linked?.id !== studentId) {
        const cleaned = await cleanupStudentAccount();
        return json({ error: cleaned ? (linkError ? "학적 연결을 완료하지 못했습니다." : "다른 요청에서 이미 학생 계정을 연결했습니다.") : "계정 발급을 완료하지 못했습니다. 관리자에게 계정 정리 상태를 확인해 주세요." }, cleaned ? (linkError ? 400 : 409) : 500);
      }
      // Only reuse an already verified student membership. A matching number
      // alone is insufficient to transfer another member's borrowing history.
      const { data: existingLibraryMember, error: libraryLookupError } = await admin.from("library_members")
        .select("id,student_id,member_number,member_type,is_active").eq("student_id", studentId).maybeSingle();
      let libraryError = libraryLookupError?.message ?? null;
      let libraryMemberNumber = student.student_number;
      if (!libraryError && existingLibraryMember) {
        if (existingLibraryMember.member_type !== "student" || !existingLibraryMember.is_active || existingLibraryMember.member_number !== student.student_number) {
          libraryError = "기존 학생 도서관 회원 정보를 확인해 주세요.";
        } else {
          libraryMemberNumber = existingLibraryMember.member_number;
        }
      } else if (!libraryError) {
        const { data: numberMatch, error: numberError } = await admin.from("library_members")
          .select("id").eq("member_number", student.student_number).maybeSingle();
        if (numberError) libraryError = numberError.message;
        else if (numberMatch) libraryError = "기존 도서관 회원번호가 있습니다. 회원의 본인 여부를 확인한 후 연결해 주세요.";
        else {
          const { data: member, error: insertError } = await admin.from("library_members").insert({
            member_number: student.student_number,
            full_name: student.full_name,
            member_type: "student",
            email,
            student_id: studentId,
            is_active: true,
            created_by: caller.id,
          }).select("id,student_id,member_number").single();
          if (insertError || member?.student_id !== studentId || member?.member_number !== student.student_number)
            libraryError = insertError?.message ?? "도서관 회원 생성 결과를 확인할 수 없습니다.";
        }
      }
      if (libraryError) {
        const cleaned = await cleanupStudentAccount();
        return json({ error: cleaned ? `도서관 회원 연결에 실패했습니다: ${libraryError}` : "도서관 회원 연결 및 계정 정리 상태를 관리자에게 확인해 주세요." }, cleaned ? 400 : 500);
      }
      const { error: auditError } = await admin.from("admin_audit_log").insert({
        actor_id: caller.id, entity_type: "student_account", entity_id: studentId, action: "insert",
        details: { event: "student_account_created", student_number: student.student_number, email, library_member_number: libraryMemberNumber },
      });
      return json({ user_id: userId, email, student_number: student.student_number, library_member_number: libraryMemberNumber, audit_logged: !auditError, audit_warning: auditError ? "학생·도서관 계정은 생성되었지만 변경 이력 기록에 실패했습니다." : undefined });
    }

    if (body.action === "create") {
      const email = String(body.email || "").trim().toLowerCase();
      const fullName = String(body.full_name || "").trim();
      const password = String(body.password || "");
      const preferredLocale = ["ko", "en", "my"].includes(body.preferred_locale) ? body.preferred_locale : "en";
      const requestedRole = String(body.role || "staff");
      const departmentId = body.department_id ? String(body.department_id) : null;
      const allowedRoles = ["administrator", "finance_officer", "academic_officer", "student_officer", "librarian", "facility_manager", "faculty", "staff"];
      if (!email || !fullName || password.length < 6 || !allowedRoles.includes(requestedRole)) return json({ error: "이름, 이메일, 6자 이상의 비밀번호와 유효한 역할을 입력해 주세요." }, 400);
      if (requestedRole === "administrator" && !isSuperAdmin) {
        return json({ error: "관리자 역할은 최고 관리자만 부여할 수 있습니다." }, 403);
      }
      const rolePages: Record<string,string[]> = {
        administrator:["finance","students","academics","facilities","library","meetings","website","administration"],
        finance_officer:["finance"],academic_officer:["students","academics","meetings"],student_officer:["students"],
        librarian:["library"],facility_manager:["facilities"],faculty:["academics","meetings"],staff:["meetings"]
      };
      const defaultPages = rolePages[requestedRole] || [];
      const pageOptions = rolePages.administrator.filter(key=>key!=="administration"||requestedRole==="administrator");
      const requestedPages:unknown=body.page_keys;
      if(requestedPages!==undefined&&(!Array.isArray(requestedPages)||requestedPages.some(key=>typeof key!=="string"||!pageOptions.includes(key))))return json({error:"관리 페이지 선택이 올바르지 않습니다."},400);
      const delegable = isSuperAdmin ? pageOptions : (await Promise.all(pageOptions.map(async key=>{
        const {data,error}=await admin.rpc("mrpst_can_manage_module",{target_user:caller.id,target_module:key});
        if(error)throw new Error("페이지 권한을 확인하지 못했습니다.");
        return data===true?key:null;
      }))).filter((key):key is string=>key!==null);
      const selectedPages = new Set<string>(Array.isArray(requestedPages)?requestedPages:defaultPages.filter(key=>delegable.includes(key)));
      if([...selectedPages].some(key=>!delegable.includes(key)))return json({error:"본인에게 허용되지 않은 페이지 권한은 부여할 수 없습니다."},403);
      const pageOverrides=pageOptions.filter(key=>selectedPages.has(key)!==defaultPages.includes(key));
      if (departmentId) {
        const { data: department } = await admin.from("departments").select("id").eq("id", departmentId).eq("is_active", true).maybeSingle();
        if (!department) return json({ error: "선택한 부서가 없거나 비활성 상태입니다." }, 400);
      }
      const { data: created, error: createError } = await createProvisionedUser({
        email, password, email_confirm: true,
        user_metadata: { full_name: fullName, preferred_locale: preferredLocale },
      });
      if (createError || !created.user) return json({ error: createError?.message || "계정을 생성하지 못했습니다." }, 400);
      const userId = created.user.id;
      const { error: profileError } = await admin.from("user_profiles").upsert({ user_id: userId, full_name: fullName, email, preferred_locale: preferredLocale, is_active: true });
      if (profileError) { await admin.auth.admin.deleteUser(userId); return json({ error: profileError.message }, 400); }
      const { error: roleError } = await admin.from("user_roles").insert({ user_id: userId, role: requestedRole, department_id: departmentId, assigned_by: caller.id });
      if (roleError) {
        await admin.from("user_profiles").delete().eq("user_id", userId);
        await admin.auth.admin.deleteUser(userId);
        return json({ error: roleError.message }, 400);
      }
      if(pageOverrides.length){
        const {error:permissionWriteError}=await admin.from("user_module_permissions").upsert(pageOverrides.map(module_key=>({
          user_id:userId,module_key,can_view:selectedPages.has(module_key),
          can_manage:selectedPages.has(module_key)&&requestedRole==="administrator"&&module_key!=="administration",
          assigned_by:caller.id,updated_at:new Date().toISOString()
        })),{onConflict:"user_id,module_key"});
        if(permissionWriteError){
          await admin.from("user_roles").delete().eq("user_id",userId);
          await admin.from("user_profiles").delete().eq("user_id",userId);
          const {error:cleanupError}=await admin.auth.admin.deleteUser(userId);
          return json({error:cleanupError?"페이지 권한 저장에 실패했습니다. 계정 정리 상태를 확인해 주세요.":"페이지 권한을 저장하지 못해 계정 생성을 취소했습니다."},500);
        }
      }
      const { error: auditError } = await admin.from("admin_audit_log").insert({ actor_id: caller.id, entity_type: "user_role", entity_id: userId, action: "insert", details: { event: "account_created", email, full_name: fullName, role: requestedRole, department_id: departmentId, page_keys:[...selectedPages] } });
      return json({ user_id: userId, audit_logged: !auditError, audit_warning: auditError ? "계정은 생성되었지만 변경 이력 기록에 실패했습니다." : undefined });
    }
    if (body.action === "update_password") {
      const userId = String(body.user_id || "");
      const password = String(body.password || "");
      if (!userId || password.length < 6) return json({ error: "6자 이상의 새 비밀번호를 입력해 주세요." }, 400);
      const { data: target } = await admin.from("user_profiles").select("user_id,full_name,email").eq("user_id", userId).maybeSingle();
      if (!target) return json({ error: "대상 계정을 찾을 수 없습니다." }, 404);
      const { error: updateError } = await admin.auth.admin.updateUserById(userId, { password });
      if (updateError) return json({ error: updateError.message }, 400);
      const { error: auditError } = await admin.from("admin_audit_log").insert({ actor_id: caller.id, entity_type: "user_profile", entity_id: userId, action: "update", details: { event: "password_changed", email: target.email || "", full_name: target.full_name || "" } });
      return json({ success: true, audit_logged: !auditError, audit_warning: auditError ? "비밀번호는 변경되었지만 변경 이력 기록에 실패했습니다." : undefined });
    }
    return json({ error: "지원하지 않는 작업입니다." }, 400);
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : "요청을 처리하지 못했습니다." }, 500);
  }
});
