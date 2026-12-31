-- 推播通知第一階段：有人記了和你有關的帳、有人加入旅程。可以重複執行
-- 發送由雲端小程式 supabase/functions/notify 負責；換 Supabase 專案時要改下面 private.wake_notify 的網址
create extension if not exists pg_net with schema extensions;

begin;

-- 每台裝置的通知地址。不開放直接讀寫，只能透過下面的函式
create table if not exists private.push_devices (
    -- 只收各家瀏覽器官方的推播伺服器，小程式才不會被拿去連別的網址
    endpoint    text primary key check (char_length(endpoint) <= 1000 and endpoint ~
        '^https://(fcm\.googleapis\.com|jmt17\.google\.com|[a-z0-9.-]+\.push\.apple\.com|[a-z0-9.-]+\.push\.services\.mozilla\.com|[a-z0-9.-]+\.notify\.windows\.com)/'),
    user_id     uuid not null references auth.users (id) on delete cascade,
    p256dh      text not null check (p256dh ~ '^[A-Za-z0-9_-]{87}$'),
    auth        text not null check (auth ~ '^[A-Za-z0-9_-]{22}$'),
    saved_at    timestamptz not null default now()
);
create index if not exists push_devices_user_idx on private.push_devices (user_id);

-- 通知用的金鑰，小程式第一次執行時自己產生
create table if not exists private.push_keys (
    id      boolean primary key default true check (id),
    keys    jsonb not null
);

-- 等著發送的事件
create table if not exists private.push_jobs (
    id          bigint generated always as identity primary key,
    trip_id     uuid not null references public.trips (id) on delete cascade,
    expense_id  uuid references public.expenses (id) on delete cascade, -- 空的代表有人加入旅程
    actor       uuid not null,
    created_at  timestamptz not null default now()
);
create index if not exists push_jobs_trip_idx on private.push_jobs (trip_id);
create index if not exists push_jobs_expense_idx on private.push_jobs (expense_id);

alter table private.push_devices enable row level security;
alter table private.push_keys enable row level security;
alter table private.push_jobs enable row level security;
revoke all on private.push_devices, private.push_keys, private.push_jobs from public, anon, authenticated;

-- ---------- 給 App 用 ----------
-- 同一台裝置換人登入時，改算新的人的
create or replace function public.save_push(p_endpoint text, p_p256dh text, p_auth text) returns void
language plpgsql security definer set search_path = ''
as $$
begin
    if (select auth.uid()) is null then
        raise exception 'not allowed' using errcode = '42501';
    end if;
    insert into private.push_devices (endpoint, user_id, p256dh, auth)
    values (p_endpoint, (select auth.uid()), p_p256dh, p_auth)
    on conflict (endpoint) do update
        set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth, saved_at = now();
    -- 每個人最多留 10 台最近用的
    delete from private.push_devices where endpoint in (
        select endpoint from private.push_devices where user_id = (select auth.uid()) order by saved_at desc offset 10
    );
end $$;

create or replace function public.remove_push(p_endpoint text) returns void
language sql security definer set search_path = ''
as $$
    delete from private.push_devices where endpoint = p_endpoint and user_id = (select auth.uid())
$$;

revoke execute on function public.save_push(text, text, text), public.remove_push(text) from public, anon;
grant execute on function public.save_push(text, text, text), public.remove_push(text) to authenticated;

-- ---------- 給小程式用（只有 service_role 能呼叫） ----------
create or replace function public.push_keys(p_new jsonb) returns jsonb
language plpgsql security definer set search_path = ''
as $$
begin
    if p_new is not null then
        insert into private.push_keys (keys) values (p_new) on conflict do nothing;
    end if;
    return (select keys from private.push_keys);
end $$;

-- 取出所有等著發送的事件並清掉；同時被叫很多次也不會重複發
create or replace function public.take_push_jobs() returns jsonb
language sql security definer set search_path = ''
as $$
    -- Supabase 會擋掉沒有 where 的 delete，所以寫一個一定成立的條件
    with taken as (delete from private.push_jobs where id > 0 returning *)
    select coalesce(jsonb_agg(jsonb_build_object(
        'trip', jsonb_build_object('id', t.id, 'title', t.title, 'holder', t.fund ->> 'holder'),
        'actor', j.actor,
        'names', (select jsonb_object_agg(m.user_id, m.name) from public.trip_members m where m.trip_id = t.id),
        'expense', case when e.id is not null then jsonb_build_object(
            'title', e.title, 'category', e.category, 'amount', e.amount, 'currency', e.currency,
            'payer', coalesce(e.payer, t.owner_id), 'split', e.split, 'shares', e.shares) end,
        'devices', d.devices
    ) order by j.id), '[]'::jsonb)
    from taken j
    join public.trips t on t.id = j.trip_id
    left join public.expenses e on e.id = j.expense_id
    cross join lateral (
        select jsonb_agg(jsonb_build_object('user', p.user_id, 'endpoint', p.endpoint, 'p256dh', p.p256dh, 'auth', p.auth)) as devices
        from public.trip_members m join private.push_devices p on p.user_id = m.user_id
        where m.trip_id = t.id and m.user_id <> j.actor
            and (e.id is null or m.user_id = coalesce(e.payer, t.owner_id) or m.user_id = any (e.split))
    ) d
    -- 放太久的就不發了，例如小程式壞掉一陣子才修好
    where d.devices is not null and j.created_at > now() - interval '1 hour'
$$;

create or replace function public.drop_push(p_endpoints text[]) returns void
language sql security definer set search_path = ''
as $$
    delete from private.push_devices where endpoint = any (p_endpoints)
$$;

revoke execute on function public.push_keys(jsonb), public.take_push_jobs(), public.drop_push(text[]) from public, anon, authenticated;
grant execute on function public.push_keys(jsonb), public.take_push_jobs(), public.drop_push(text[]) to service_role;

-- ---------- 事件 ----------
-- 通知出錯時絕對不能影響記帳，所以錯誤都吞掉
create or replace function private.queue_push() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare who uuid := auth.uid();
begin
    -- 自己一個人的旅程不用通知
    if who is not null and exists (select 1 from public.trip_members where trip_id = new.trip_id and user_id <> who) then
        insert into private.push_jobs (trip_id, expense_id, actor)
        values (new.trip_id, case when tg_table_name = 'expenses' then (to_jsonb(new) ->> 'id')::uuid end, who);
    end if;
    return null;
exception when others then
    return null;
end $$;

-- 叫小程式來發送。只是敲門，不帶任何資料；交易完成後才會真的送出
create or replace function private.wake_notify() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
    if exists (select 1 from private.push_jobs) then
        perform net.http_post(url := 'https://swtdkgpjqwfsqvtsxlcl.supabase.co/functions/v1/notify', timeout_milliseconds := 10000);
    end if;
    return null;
exception when others then
    return null;
end $$;
revoke execute on function private.queue_push(), private.wake_notify() from public;

drop trigger if exists push_queue on public.expenses;
create trigger push_queue after insert on public.expenses for each row execute function private.queue_push();
drop trigger if exists push_wake on public.expenses;
create trigger push_wake after insert on public.expenses for each statement execute function private.wake_notify();
drop trigger if exists push_queue on public.trip_members;
create trigger push_queue after insert on public.trip_members for each row execute function private.queue_push();
drop trigger if exists push_wake on public.trip_members;
create trigger push_wake after insert on public.trip_members for each statement execute function private.wake_notify();

commit;
