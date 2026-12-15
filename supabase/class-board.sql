-- Run in the project's SQL Editor as the project owner.
create schema if not exists classflow_private;

create table if not exists classflow_private.classrooms (
  id bigint generated always as identity primary key,
  name text not null,
  code_hash bytea not null unique
);

create table if not exists classflow_private.notices (
  id bigint generated always as identity primary key,
  classroom_id bigint not null references classflow_private.classrooms(id) on delete cascade,
  title text not null check (length(title) between 1 and 140),
  type text not null check (type in ('수행평가','보고서','시험','시간표변경','일반')),
  subject text not null default '' check (length(subject) <= 40),
  body text not null check (length(body) between 1 and 5000),
  date date,
  posted date not null default (now() at time zone 'Asia/Seoul')::date
);

revoke all on schema classflow_private from public, anon, authenticated;
alter table classflow_private.classrooms enable row level security;
alter table classflow_private.notices enable row level security;

create or replace function public.classflow_read_board(invite_code text)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  classroom classflow_private.classrooms%rowtype;
begin
  if invite_code is null or length(invite_code) not between 24 and 128 then
    raise exception 'Invalid invite code';
  end if;
  select * into classroom from classflow_private.classrooms
    where code_hash = pg_catalog.sha256(pg_catalog.convert_to(invite_code, 'UTF8'));
  if not found then raise exception 'Invalid invite code'; end if;
  return pg_catalog.jsonb_build_object('name', classroom.name, 'notices', coalesce((
    select pg_catalog.jsonb_agg(pg_catalog.to_jsonb(n) - 'classroom_id' order by n.id desc)
    from (
      select * from classflow_private.notices
      where classroom_id = classroom.id order by id desc limit 200
    ) n
  ), '[]'::jsonb));
end;
$$;

create or replace function public.classflow_post_notice(invite_code text, notice jsonb)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  class_id bigint;
begin
  if invite_code is null or length(invite_code) not between 24 and 128 then
    raise exception 'Invalid invite code';
  end if;
  select id into class_id from classflow_private.classrooms
    where code_hash = pg_catalog.sha256(pg_catalog.convert_to(invite_code, 'UTF8'));
  if not found then raise exception 'Invalid invite code'; end if;
  insert into classflow_private.notices (classroom_id,title,type,subject,body,date)
  values (class_id, btrim(notice->>'title'), notice->>'type',
          coalesce(notice->>'subject',''), btrim(notice->>'body'), nullif(notice->>'date','')::date);
  return public.classflow_read_board(invite_code);
end;
$$;

revoke all on function public.classflow_read_board(text) from public, authenticated;
revoke all on function public.classflow_post_notice(text,jsonb) from public, authenticated;
grant execute on function public.classflow_read_board(text) to anon;
grant execute on function public.classflow_post_notice(text,jsonb) to anon;

-- To create a class, run this statement separately and share the returned code privately:
-- with invite as materialized (select replace(gen_random_uuid()::text,'-','') as code),
-- created as (
--   insert into classflow_private.classrooms (name,code_hash)
--   select '2학년 3반', sha256(convert_to(code,'UTF8')) from invite returning id
-- )
-- select created.id, invite.code from created cross join invite;
