-- شغّل الملف ده كله في Supabase > SQL Editor > Run
create table if not exists public.habits (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  id text not null,
  name text not null,
  ord int not null default 0,
  primary key (user_id, id)
);
create table if not exists public.months (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  mk text not null,
  checks jsonb not null default '{}'::jsonb,
  primary key (user_id, mk)
);
alter table public.habits enable row level security;
alter table public.months enable row level security;
drop policy if exists "own habits" on public.habits;
create policy "own habits" on public.habits for all to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "own months" on public.months;
create policy "own months" on public.months for all to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
do $$ declare t text; begin
  foreach t in array array['habits','months'] loop
    if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename=t)
    then execute format('alter publication supabase_realtime add table public.%I', t); end if;
  end loop;
end $$;
