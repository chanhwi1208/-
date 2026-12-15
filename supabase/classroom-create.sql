-- Add after class-board.sql. Anyone can create a separate class in the beta.
-- The newly generated invite code is returned only to the creator.
create or replace function public.classflow_create_classroom(class_name text)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  code text := pg_catalog.replace(pg_catalog.gen_random_uuid()::text, '-', '');
  display_name text := pg_catalog.btrim(class_name);
begin
  if display_name is null or length(display_name) not between 1 and 60 then
    raise exception 'Invalid class name';
  end if;
  insert into classflow_private.classrooms (name, code_hash)
  values (display_name, pg_catalog.sha256(pg_catalog.convert_to(code, 'UTF8')));
  return pg_catalog.jsonb_build_object('name', display_name, 'code', code, 'notices', '[]'::jsonb);
end;
$$;

revoke all on function public.classflow_create_classroom(text) from public, authenticated;
grant execute on function public.classflow_create_classroom(text) to anon;
