-- local Postgres only (stubs Supabase auth). NEVER run this on Supabase.
create schema auth; create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql as $$ select nullif(current_setting('app.uid', true),'')::uuid $$;
create role authenticated; grant usage on schema auth, public to authenticated;
create publication supabase_realtime;
\i supabase.sql
\i supabase.sql
insert into auth.users values ('00000000-0000-0000-0000-000000000001'), ('00000000-0000-0000-0000-000000000002');
insert into habits(user_id,id,name) values ('00000000-0000-0000-0000-000000000001','1','Read');
insert into months values ('00000000-0000-0000-0000-000000000001','2026-2','{"1":[1,28,30,"x"],"gone":[2]}');
\i migration-v2.sql
\i migration-v2.sql
grant select,insert,update,delete on all tables in schema public to authenticated;
select 'migrated (expect 2)', count(*) from completions;
update completions set done=false, base_rev=1 where day='2026-02-01';
update completions set done=true, base_rev=1 where day='2026-02-01';
select 'stale ignored (expect f, rev 2)', done, rev from completions where day='2026-02-01';
insert into completions(user_id,habit_id,day,done,base_rev) values ('00000000-0000-0000-0000-000000000001','1','2026-02-01',true,2)
  on conflict (user_id,habit_id,day) do update set done=excluded.done, base_rev=excluded.base_rev returning 'upsert accepted', rev;
set role authenticated; set app.uid='00000000-0000-0000-0000-000000000002';
select 'other user sees (expect 0 0 0)', (select count(*) from completions), (select count(*) from habits), (select count(*) from months);
insert into completions(user_id,habit_id,day) values ('00000000-0000-0000-0000-000000000001','1','2026-03-01');
