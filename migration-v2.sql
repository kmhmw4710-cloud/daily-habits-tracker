-- v2: run after supabase.sql. Safe to run more than once. Nothing is dropped.
begin;
alter table public.habits
  add column if not exists description text not null default '',
  add column if not exists category text not null default '',
  add column if not exists color text not null default '#10b981',
  add column if not exists icon text not null default 'check',
  add column if not exists days smallint[] not null default '{0,1,2,3,4,5,6}',
  add column if not exists created_at timestamptz not null default now(),
  add column if not exists updated_at timestamptz not null default 'epoch',
  add column if not exists deleted_at timestamptz;

create table if not exists public.completions (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  habit_id text not null,
  day date not null,
  done boolean not null default true,
  updated_at timestamptz not null default now(),
  primary key (user_id, habit_id, day),
  foreign key (user_id, habit_id) references public.habits(user_id, id) on delete cascade
);

-- copy old monthly JSON into one row per day (invalid values are skipped)
insert into public.completions (user_id, habit_id, day, updated_at)
select m.user_id, e.key, s.first + (x.d - 1), 'epoch'
from public.months m
cross join lateral (select case when m.mk ~ '^\d{4}-([1-9]|1[0-2])$'
  then to_date(m.mk || '-1', 'YYYY-MM-DD') end as first) s
cross join lateral jsonb_each(m.checks) e
cross join lateral jsonb_array_elements_text(
  case when jsonb_typeof(e.value) = 'array' then e.value else '[]'::jsonb end) a(v)
cross join lateral (select case when a.v ~ '^\d{1,2}$' then a.v::int end as d) x
join public.habits h on h.user_id = m.user_id and h.id = e.key
where x.d >= 1 and date_trunc('month', s.first + (x.d - 1)) = s.first
on conflict do nothing;

-- conflict rule: server revisions, no device clocks.
-- A client sends base_rev (the revision it edited); a stale write is skipped.
alter table public.habits add column if not exists rev bigint not null default 1,
  add column if not exists base_rev bigint not null default 0;
alter table public.completions add column if not exists rev bigint not null default 1,
  add column if not exists base_rev bigint not null default 0;
create or replace function public.bump_rev() returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then new.rev := 1;
  elsif new.base_rev is distinct from old.rev then return null;
  else new.rev := old.rev + 1;
  end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists habits_newest on public.habits;
drop trigger if exists completions_newest on public.completions;
drop function if exists public.keep_newest();
drop trigger if exists habits_rev on public.habits;
create trigger habits_rev before insert or update on public.habits
  for each row execute function public.bump_rev();
drop trigger if exists completions_rev on public.completions;
create trigger completions_rev before insert or update on public.completions
  for each row execute function public.bump_rev();

alter table public.completions enable row level security;
drop policy if exists "own completions" on public.completions;
create policy "own completions" on public.completions for all to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

do $$ begin
  if not exists (select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'completions')
  then alter publication supabase_realtime add table public.completions; end if;
end $$;
commit;
