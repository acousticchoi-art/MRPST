-- REVIEW ONLY. Never execute in production before isolated tests and approval.
-- Private photo metadata and card issuance history; no storage bucket created here.
-- Storage objects are uploaded by a separately authorized server via Storage API.
begin;
set local lock_timeout='4s';
set local statement_timeout='30s';

create table mrpst_private.student_card_photos (
 id uuid primary key,
 student_id uuid not null references public.students(id) on delete restrict,
 object_key text not null unique,
 byte_size integer not null check(byte_size between 1 and 153600),
 sha256 text not null check(sha256 ~ '^[0-9a-f]{64}$'),
 registered_by uuid not null,
 registered_at timestamptz not null default now(),
 unique(student_id,id),
 check(object_key=student_id::text||'/'||id::text||'.jpg')
);
create sequence mrpst_private.student_id_card_serial_seq;
create table mrpst_private.student_id_cards (
 id uuid primary key default gen_random_uuid(),
 student_id uuid not null references public.students(id) on delete restrict,
 operation_id uuid not null unique,
 card_number text not null unique,
 photo_id uuid not null,
 student_number text not null,
 full_name text not null,
 program text not null,
 admission_year integer not null,
 issued_on date not null,
 issued_at timestamptz not null default now(),
 issued_by uuid not null,
 replaces_id uuid unique references mrpst_private.student_id_cards(id) on delete restrict,
 reason text not null check(reason in ('initial','lost','damaged','verified_correction')),
 revoked_at timestamptz,
 revoked_by uuid,
 revocation_reason text,
 foreign key(student_id,photo_id) references mrpst_private.student_card_photos(student_id,id) on delete restrict,
 check((reason='initial')=(replaces_id is null)),
 check((revoked_at is null and revoked_by is null and revocation_reason is null)
    or (revoked_at is not null and revoked_by is not null and revocation_reason is not null))
);
create unique index student_id_cards_one_unrevoked on mrpst_private.student_id_cards(student_id) where revoked_at is null;
alter table mrpst_private.student_card_photos enable row level security;
alter table mrpst_private.student_id_cards enable row level security;
revoke all on mrpst_private.student_card_photos,mrpst_private.student_id_cards from public,anon,authenticated,service_role;
revoke all on sequence mrpst_private.student_id_card_serial_seq from public,anon,authenticated,service_role;

-- Server must decode/re-encode actual image bytes, strip metadata, calculate hash,
-- upload with upsert=false, then call this RPC. SQL only verifies object metadata.
-- Never expose service-role credentials or allow browser to choose arbitrary object path.
create or replace function public.mrpst_register_student_card_photo_review(
 p_actor uuid,p_student uuid,p_photo uuid,p_size integer,p_sha256 text
) returns jsonb language plpgsql security definer set search_path='' as $fn$
declare
 v_key text;
 v_old mrpst_private.student_card_photos%rowtype;
begin
 if auth.role() is distinct from 'service_role' or p_actor is null
    or public.mrpst_can_manage_module(p_actor,'students') is distinct from true
    or exists(select 1 from public.user_roles where user_id=p_actor and role='student')
 then raise exception 'Student manager required' using errcode='42501'; end if;
 if p_student is null or p_photo is null or p_size is null or p_size not between 1 and 153600
    or p_sha256 is null or p_sha256 !~ '^[0-9a-f]{64}$' then raise exception 'Invalid photo metadata'; end if;
 perform 1 from public.students where id=p_student and student_status='active' for update;
 if not found then raise exception 'Active student required'; end if;
 v_key:=p_student::text||'/'||p_photo::text||'.jpg';
 if not exists(select 1 from storage.buckets b join storage.objects o on o.bucket_id=b.id
   where b.id='student-card-photos' and b.public is false and o.name=v_key
     and o.metadata->>'size'=p_size::text and o.metadata->>'mimetype'='image/jpeg')
 then raise exception 'Private uploaded photo not verified'; end if;
 select * into v_old from mrpst_private.student_card_photos where id=p_photo;
 if found then
   if v_old.student_id=p_student and v_old.byte_size=p_size and v_old.sha256=p_sha256
      and v_old.registered_by=p_actor then return jsonb_build_object('status','already_registered','photo_id',p_photo); end if;
   raise exception 'Photo identity conflict';
 end if;
 insert into mrpst_private.student_card_photos(id,student_id,object_key,byte_size,sha256,registered_by)
 values(p_photo,p_student,v_key,p_size,p_sha256,p_actor);
 insert into public.admin_audit_log(actor_id,entity_type,entity_id,action,details)
 values(p_actor,'student_card_photo',p_photo::text,'insert',jsonb_build_object('student_id',p_student,'event','photo_registered'));
 return jsonb_build_object('status','registered','photo_id',p_photo);
end;$fn$;
revoke all on function public.mrpst_register_student_card_photo_review(uuid,uuid,uuid,integer,text) from public,anon,authenticated;
grant execute on function public.mrpst_register_student_card_photo_review(uuid,uuid,uuid,integer,text) to service_role;

-- Reissue must name the expected previous card and give a reason.
-- Row lock and unique index serialize requests; exact operation replay is historical
-- acknowledgment, NOT a guarantee that the card is still valid or exportable.
create or replace function public.mrpst_issue_student_id_card_review(
 p_actor uuid,p_student uuid,p_photo uuid,p_operation uuid,p_previous uuid,p_reason text
) returns jsonb language plpgsql security definer set search_path='' as $fn$
declare
 v_student public.students%rowtype;
 v_old mrpst_private.student_id_cards%rowtype;
 v_current mrpst_private.student_id_cards%rowtype;
 v_photo mrpst_private.student_card_photos%rowtype;
 v_card uuid;
 v_date date;
 v_number text;
begin
 if auth.role() is distinct from 'service_role' or p_actor is null
    or public.mrpst_can_manage_module(p_actor,'students') is distinct from true
    or exists(select 1 from public.user_roles where user_id=p_actor and role='student')
 then raise exception 'Student manager required' using errcode='42501'; end if;
 if p_student is null or p_photo is null or p_operation is null or p_reason is null
    or p_reason not in ('initial','lost','damaged','verified_correction') then raise exception 'Invalid request'; end if;
 select * into v_student from public.students where id=p_student for update;
 if not found then raise exception 'Student not found'; end if;
 select * into v_old from mrpst_private.student_id_cards where operation_id=p_operation;
 if found then
   if v_old.student_id=p_student and v_old.issued_by=p_actor and v_old.photo_id=p_photo
     and v_old.reason=p_reason and v_old.replaces_id is not distinct from p_previous then
     return jsonb_build_object('status','already_recorded','card_id',v_old.id);
   end if;
   raise exception 'Operation identity conflict';
 end if;
 if v_student.student_status is distinct from 'active' or v_student.admission_year is null
   or nullif(btrim(v_student.full_name),'') is null or nullif(btrim(v_student.student_number),'') is null
   or nullif(btrim(v_student.program),'') is null then raise exception 'Active complete student record required'; end if;
 select * into v_photo from mrpst_private.student_card_photos where id=p_photo and student_id=p_student;
 if not found then raise exception 'Verified portrait required'; end if;
 if not exists(select 1 from storage.buckets b join storage.objects o on o.bucket_id=b.id
   where b.id='student-card-photos' and b.public is false and o.name=v_photo.object_key
   and o.metadata->>'size'=v_photo.byte_size::text and o.metadata->>'mimetype'='image/jpeg')
 then raise exception 'Portrait object missing'; end if;
 select * into v_current from mrpst_private.student_id_cards where student_id=p_student and revoked_at is null for update;
 if p_reason='initial' then
   if p_previous is not null or exists(select 1 from mrpst_private.student_id_cards where student_id=p_student)
   then raise exception 'Initial card already recorded'; end if;
 else
   if v_current.id is null or p_previous is distinct from v_current.id then raise exception 'Previous card changed'; end if;
   update mrpst_private.student_id_cards set revoked_at=now(),revoked_by=p_actor,revocation_reason=p_reason
   where id=v_current.id;
 end if;
 v_date:=(now() at time zone 'Asia/Yangon')::date;
 v_number:='MRPST-ID-'||extract(year from v_date)::integer::text||'-'||nextval('mrpst_private.student_id_card_serial_seq'::regclass)::text;
 insert into mrpst_private.student_id_cards(student_id,operation_id,card_number,photo_id,student_number,full_name,program,admission_year,issued_on,issued_by,replaces_id,reason)
 values(p_student,p_operation,v_number,p_photo,v_student.student_number,v_student.full_name,v_student.program,v_student.admission_year,v_date,p_actor,p_previous,p_reason)
 returning id into v_card;
 insert into public.admin_audit_log(actor_id,entity_type,entity_id,action,details)
 values(p_actor,'student_id_card',v_card::text,'insert',jsonb_build_object('student_id',p_student,'event','card_issued','reason',p_reason,'previous_card_id',p_previous,'operation_id',p_operation));
 return jsonb_build_object('status','recorded','card_id',v_card);
end;$fn$;
revoke all on function public.mrpst_issue_student_id_card_review(uuid,uuid,uuid,uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.mrpst_issue_student_id_card_review(uuid,uuid,uuid,uuid,uuid,text) to service_role;
commit;

-- Not yet implemented: storage bucket creation and access policy, actual image decoder,
-- trusted server endpoints, standalone loss revocation/recovery, immutable object controls,
-- authorized photo reads/exports and student portal. Eligibility on each export must
-- recheck live status (active only for now) and unrevoked card. Graduation/withdrawal
-- end validity; no annual renewal; leave handling pending. Permanent terminal-status
-- revocation/audit and status-transition rules still require integration.
-- SQL sequence gaps are normal; no backdating. Reissue uses actual new issue date.
-- RESTRICT FKs affect student deletion and require school-approved retention policy.
-- Include metadata AND private photo objects in backup/recovery before release.
-- No live execution or tests performed; verify storage metadata shape, permissions,
-- transaction rollback, races, and RPC compatibility in a disposable environment.
