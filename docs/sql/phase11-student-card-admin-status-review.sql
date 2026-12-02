-- REVIEW ONLY: requires card storage/issuance SQL draft; local tests only.
begin;
create or replace function public.mrpst_student_card_admin_status_review(p_actor uuid,p_student uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $fn$
declare v_card mrpst_private.student_id_cards%rowtype;
begin
 if auth.role() is distinct from 'service_role' or p_actor is null
  or public.mrpst_can_manage_module(p_actor,'students') is distinct from true
  or exists(select 1 from public.user_roles where user_id=p_actor and role='student')
 then raise exception 'Student manager required' using errcode='42501'; end if;
 if not exists(select 1 from public.students where id=p_student and student_status='active')
 then return jsonb_build_object('status','unavailable'); end if;
 select * into v_card from mrpst_private.student_id_cards where student_id=p_student and revoked_at is null;
 if found then return jsonb_build_object('status','issued','card_id',v_card.id,'card_number',v_card.card_number,'issued_on',v_card.issued_on); end if;
 if exists(select 1 from mrpst_private.student_id_cards where student_id=p_student)
 then return jsonb_build_object('status','needs_review'); end if;
 return jsonb_build_object('status','not_issued');
end;$fn$;
revoke all on function public.mrpst_student_card_admin_status_review(uuid,uuid) from public,anon,authenticated;
grant execute on function public.mrpst_student_card_admin_status_review(uuid,uuid) to service_role;
commit;
