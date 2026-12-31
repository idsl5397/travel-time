-- 記帳分帳：花費紀錄、匯率、離開的旅伴名字
begin;

-- rates：1 單位外幣等於多少台幣，例如 {"JPY": 0.21}
-- former：離開的旅伴名字 {"使用者 id": "名字"}，帳目才看得出是誰；只由下面的觸發器寫入
alter table public.trips
    add column if not exists rates jsonb not null default '{}' check (jsonb_typeof(rates) = 'object'),
    add column if not exists former jsonb not null default '{}';
grant insert (rates), update (rates) on public.trips to authenticated;

create table if not exists public.expenses (
    id          uuid primary key default gen_random_uuid(),
    trip_id     uuid not null references public.trips (id) on delete cascade,
    title       text not null,
    category    text not null default '其他',
    amount      numeric(14, 2) not null check (amount > 0),
    currency    text not null default 'TWD' check (currency ~ '^[A-Z]{3}$'),
    -- 不連到使用者表：旅伴離開後帳目仍要保留。payer 為空代表旅程建立者自己
    payer       uuid,
    split       uuid[] not null default '{}',
    date        date not null,
    created_at  timestamptz not null default now()
);
create index if not exists expenses_trip_id_idx on public.expenses (trip_id);

alter table public.expenses enable row level security;
revoke all on public.expenses from anon, authenticated;
grant select, insert, update, delete on public.expenses to authenticated;
drop policy if exists "成員可讀寫" on public.expenses;
create policy "成員可讀寫" on public.expenses for all to authenticated
    using (trip_id in (select private.my_trips())) with check (trip_id in (select private.my_trips()));

-- 離開旅程時：清掉個人行李，記下名字
create or replace function private.clean_member() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
    delete from public.items where trip_id = old.trip_id and user_id = old.user_id;
    update public.trips set former = former || jsonb_build_object(old.user_id::text, old.name)
        where id = old.trip_id;
    return old;
end $$;

do $$
begin
    if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
        and not exists (select 1 from pg_publication_tables
                        where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'expenses') then
        alter publication supabase_realtime add table public.expenses;
    end if;
end $$;

commit;
