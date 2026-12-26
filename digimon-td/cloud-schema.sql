-- Only apply to a dedicated DigiTD database. No other project data is touched.
create table if not exists public.digitd_save (
  user_id uuid primary key references auth.users(id) on delete cascade,
  revision bigint not null check (revision > 0),
  payload jsonb not null check (jsonb_typeof(payload) = 'object'),
  updated_at timestamptz not null default now()
);
alter table public.digitd_save enable row level security;
revoke all on public.digitd_save from public, anon;
revoke all on public.digitd_save from authenticated;
grant select, insert, update on public.digitd_save to authenticated;
create policy digitd_save_select on public.digitd_save for select to authenticated using ((select auth.uid())=user_id);
create policy digitd_save_insert on public.digitd_save for insert to authenticated with check ((select auth.uid())=user_id and revision=1);
create policy digitd_save_update on public.digitd_save for update to authenticated using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);
-- Prevent revision regressions and nonincremental writes, even for an authenticated owner.
create function public.digitd_guard_revision() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if new.user_id is distinct from old.user_id or new.revision <> old.revision + 1 then
  raise exception 'Stale revision';
 end if;
 new.updated_at=now();
 return new;
end;
$$;
create trigger digitd_revision before update on public.digitd_save for each row execute function public.digitd_guard_revision();
revoke execute on function public.digitd_guard_revision() from public, anon, authenticated;
