alter table public.students
  add column if not exists admission_date date,
  add column if not exists national_registration_id text,
  add column if not exists home_city text,
  add column if not exists ethnicity text;

comment on column public.students.admission_date is
  'Exact admission date imported from the legacy ACCDE student system';
comment on column public.students.national_registration_id is
  'Myanmar NRC or equivalent national registration identifier; staff-only via students RLS';
comment on column public.students.home_city is
  'Legacy student city value imported from ACCDE';
comment on column public.students.ethnicity is
  'Legacy Tribe classification imported from ACCDE';

create schema if not exists private;
revoke all on schema private from public;
revoke all on schema private from anon;
revoke all on schema private from authenticated;

create table if not exists private.accde_import_map (
  source_object text not null,
  source_id text not null,
  target_table text not null,
  target_id uuid not null,
  imported_at timestamptz not null default now(),
  primary key (source_object, source_id),
  unique (target_table, target_id, source_object)
);

revoke all on private.accde_import_map from public;
revoke all on private.accde_import_map from anon;
revoke all on private.accde_import_map from authenticated;
