-- REVIEW ONLY. Depends on phase11-student-id-card-storage-review.sql.
-- Do not apply to production. The trusted server derives p_actor from getUser(),
-- never from request parameters. No student/card ID is accepted from the client.
begin;
set local lock_timeout='4s';
set local statement_timeout='30s';
create or replace function public.mrpst_my_student_id_card_review(p_actor uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $fn$
declare
 v_student public.students%rowtype;
 v_card mrpst_private.student_id_cards%rowtype;
 v_photo mrpst_private.student_card_photos%rowtype;
begin
 if auth.role() is distinct from 'service_role' or p_actor is null then
   raise exception 'Service authorization required' using errcode='42501';
 end if;
 if public.mrpst_is_active_user(p_actor) is distinct from true
   or (select count(*) from public.user_roles where user_id=p_actor)<>1
   or not exists(select 1 from public.user_roles where user_id=p_actor and role='student')
 then return jsonb_build_object('status','unavailable'); end if;
 select * into v_student from public.students
 where auth_user_id=p_actor and student_status='active';
 if not found then return jsonb_build_object('status','unavailable'); end if;
 select * into v_card from mrpst_private.student_id_cards
 where student_id=v_student.id and revoked_at is null;
 if not found then return jsonb_build_object('status','not_issued'); end if;
 -- Changes to card-bearing fields require approved reissue; never render stale identity.
 if v_card.student_number is distinct from v_student.student_number
   or v_card.full_name is distinct from v_student.full_name
   or v_card.program is distinct from v_student.program
   or v_card.admission_year is distinct from v_student.admission_year
 then return jsonb_build_object('status','requires_review'); end if;
 select * into v_photo from mrpst_private.student_card_photos
 where student_id=v_student.id and id=v_card.photo_id;
 if not found then return jsonb_build_object('status','requires_review'); end if;
 if not exists(select 1 from storage.buckets b join storage.objects o on o.bucket_id=b.id
 where b.id='student-card-photos' and b.public is false and o.name=v_photo.object_key
 and o.metadata->>'size'=v_photo.byte_size::text and o.metadata->>'mimetype'='image/jpeg')
 then return jsonb_build_object('status','requires_review'); end if;
 return jsonb_build_object('status','available','card_id',v_card.id,
   'card_number',v_card.card_number,'student_number',v_card.student_number,
   'full_name',v_card.full_name,'program',v_card.program,'admission_year',v_card.admission_year,
   'issued_on',v_card.issued_on,'object_key',v_photo.object_key,'byte_size',v_photo.byte_size,'sha256',v_photo.sha256);
end;$fn$;
revoke all on function public.mrpst_my_student_id_card_review(uuid) from public,anon,authenticated;
grant execute on function public.mrpst_my_student_id_card_review(uuid) to service_role;
commit;
-- Current active-only policy is conservative; leave treatment still pending.
-- Permanent graduation/withdrawal revocation remains a separate transition gate.
-- No production execution or PostgreSQL integration test performed.
