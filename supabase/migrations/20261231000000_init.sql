-- 旅遊小工具：資料表與權限
-- 原則：只有旅程成員能讀寫該旅程的資料；未登入的人什麼都看不到
begin;

create table public.trips (
    id          uuid primary key default gen_random_uuid(),
    owner_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
    title       text not null,
    start_date  date not null,
    end_date    date not null,
    cover       smallint not null default 0,
    created_at  timestamptz not null default now(),
    check (end_date >= start_date)
);
create index on public.trips (owner_id);

create table public.trip_members (
    trip_id     uuid not null references public.trips (id) on delete cascade,
    user_id     uuid not null references auth.users (id) on delete cascade,
    role        text not null default 'editor' check (role in ('owner', 'editor')),
    created_at  timestamptz not null default now(),
    primary key (trip_id, user_id)
);
create index on public.trip_members (user_id);

create table public.stops (
    id          uuid primary key default gen_random_uuid(),
    trip_id     uuid not null references public.trips (id) on delete cascade,
    date        date not null,
    title       text not null,
    location    text not null default '',
    lat         double precision,
    lng         double precision,
    start_time  text not null default '',
    end_time    text not null default '',
    note        text not null default '',
    sort        integer not null default 0
);
create index on public.stops (trip_id);

create table public.items (
    id          uuid primary key default gen_random_uuid(),
    trip_id     uuid not null references public.trips (id) on delete cascade,
    text        text not null,
    category    text not null default '其他',
    checked     boolean not null default false
);
create index on public.items (trip_id);

-- 每趟旅程每天一篇
create table public.journals (
    trip_id     uuid not null references public.trips (id) on delete cascade,
    date        date not null,
    text        text not null default '',
    primary key (trip_id, date)
);

-- 輔助函式放在 private，不會被 Data API 公開
create schema if not exists private;
grant usage on schema private to authenticated;

create function private.my_trips() returns setof uuid
language sql stable security definer set search_path = ''
as $$ select trip_id from public.trip_members where user_id = (select auth.uid()) $$;
revoke execute on function private.my_trips() from public;
grant execute on function private.my_trips() to authenticated;

-- 建立旅程的人自動成為成員
create function private.add_owner() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
    insert into public.trip_members (trip_id, user_id, role) values (new.id, new.owner_id, 'owner');
    return new;
end $$;
revoke execute on function private.add_owner() from public;
create trigger trips_add_owner after insert on public.trips
    for each row execute function private.add_owner();

-- 權限：anon（未登入）完全不開放
revoke all on public.trips, public.trip_members, public.stops, public.items, public.journals from anon, authenticated;
grant select, delete on public.trips to authenticated;
grant insert (id, title, start_date, end_date, cover) on public.trips to authenticated;
grant update (title, start_date, end_date, cover) on public.trips to authenticated;
grant select on public.trip_members to authenticated;
grant select, insert, update, delete on public.stops, public.items, public.journals to authenticated;

alter table public.trips enable row level security;
alter table public.trip_members enable row level security;
alter table public.stops enable row level security;
alter table public.items enable row level security;
alter table public.journals enable row level security;

create policy "成員可讀" on public.trips for select to authenticated
    using (id in (select private.my_trips()));
create policy "登入者可建立自己的旅程" on public.trips for insert to authenticated
    with check (owner_id = (select auth.uid()));
create policy "成員可改" on public.trips for update to authenticated
    using (id in (select private.my_trips())) with check (id in (select private.my_trips()));
create policy "只有擁有者可刪" on public.trips for delete to authenticated
    using (owner_id = (select auth.uid()));

create policy "成員可看成員名單" on public.trip_members for select to authenticated
    using (trip_id in (select private.my_trips()));

create policy "成員可讀寫" on public.stops for all to authenticated
    using (trip_id in (select private.my_trips())) with check (trip_id in (select private.my_trips()));
create policy "成員可讀寫" on public.items for all to authenticated
    using (trip_id in (select private.my_trips())) with check (trip_id in (select private.my_trips()));
create policy "成員可讀寫" on public.journals for all to authenticated
    using (trip_id in (select private.my_trips())) with check (trip_id in (select private.my_trips()));

commit;
