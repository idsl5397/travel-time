-- 推播通知第二階段：出發前一晚提醒沒收的行李、旅行中每天早上告訴你第一站。可以重複執行
-- 每 15 分鐘叫一次 notify，由它判斷每個人當地幾點、該不該發；換 Supabase 專案時要改下面 private.wake_reminders 的網址
create extension if not exists pg_cron;

begin;

-- 裝置的時區，例如 Asia/Taipei；每次打開 App 都會更新
alter table private.push_devices
    add column if not exists zone text check (zone is null or zone ~ '^[A-Za-z0-9_+/-]{1,64}$');

-- 發過的提醒，避免重複
create table if not exists private.push_sent (
    endpoint    text not null references private.push_devices (endpoint) on delete cascade,
    trip_id     uuid not null references public.trips (id) on delete cascade,
    kind        text not null check (kind in ('pack', 'first')),
    date        date not null,
    primary key (endpoint, trip_id, kind, date)
);
create index if not exists push_sent_trip_idx on private.push_sent (trip_id);
alter table private.push_sent enable row level security;
revoke all on private.push_sent from public, anon, authenticated;

-- ---------- 給 App 用 ----------
-- 多了時區。舊版 App 不會給，所以有預設值；要先刪掉舊的，不然會有兩個同名函式分不清楚
drop function if exists public.save_push(text, text, text);
create or replace function public.save_push(p_endpoint text, p_p256dh text, p_auth text, p_zone text default null) returns void
language plpgsql security definer set search_path = ''
as $$
begin
    if (select auth.uid()) is null then
        raise exception 'not allowed' using errcode = '42501';
    end if;
    insert into private.push_devices (endpoint, user_id, p256dh, auth, zone)
    values (p_endpoint, (select auth.uid()), p_p256dh, p_auth, p_zone)
    on conflict (endpoint) do update
        set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth, zone = excluded.zone, saved_at = now();
    -- 每個人最多留 10 台最近用的
    delete from private.push_devices where endpoint in (
        select endpoint from private.push_devices where user_id = (select auth.uid()) order by saved_at desc offset 10
    );
end $$;
revoke execute on function public.save_push(text, text, text, text) from public, anon;
grant execute on function public.save_push(text, text, text, text) to authenticated;

-- ---------- 給小程式用（只有 service_role 能呼叫） ----------
-- 快出發和旅行中的旅程，每台裝置一筆。各地日期不同，所以前後多抓一天，由小程式判斷
create or replace function public.push_reminders() returns jsonb
language sql stable security definer set search_path = ''
as $$
    select coalesce(jsonb_agg(jsonb_build_object(
        'trip', jsonb_build_object('id', t.id, 'title', t.title, 'start', t.start_date, 'lat', t.dest_lat, 'lng', t.dest_lng),
        'device', jsonb_build_object('user', p.user_id, 'endpoint', p.endpoint, 'p256dh', p.p256dh, 'auth', p.auth, 'zone', p.zone),
        'mine', (select count(*) from public.items i where i.trip_id = t.id and not i.checked and i.user_id = m.user_id),
        'shared', (select count(*) from public.items i where i.trip_id = t.id and not i.checked and i.user_id is null),
        'stops', s.stops
    )), '[]'::jsonb)
    from public.trips t
    join public.trip_members m on m.trip_id = t.id
    join private.push_devices p on p.user_id = m.user_id
    cross join lateral (
        select coalesce(jsonb_agg(jsonb_build_object(
            'date', f.date, 'title', f.title, 'time', f.start_time, 'lat', f.lat, 'lng', f.lng)), '[]'::jsonb) as stops
        from (
            select distinct on (x.date) x.* from public.stops x
            where x.trip_id = t.id and x.date between t.start_date and t.end_date
                and x.date between current_date - 1 and current_date + 1
            order by x.date, x.sort, x.id
        ) f
    ) s
    where t.start_date <= current_date + 2 and t.end_date >= current_date - 1
$$;

-- 登記要發的提醒，只回傳還沒發過的
create or replace function public.claim_reminders(p_rows jsonb) returns jsonb
language sql security definer set search_path = ''
as $$
    with old as (
        delete from private.push_sent where date < current_date - 7
    ), added as (
        insert into private.push_sent (endpoint, trip_id, kind, date)
        select r.endpoint, r.trip, r.kind, r.date
        from jsonb_to_recordset(p_rows) as r(endpoint text, trip uuid, kind text, date date)
        -- 剛好被刪掉的旅程或裝置就跳過
        join private.push_devices p on p.endpoint = r.endpoint
        join public.trips t on t.id = r.trip
        on conflict do nothing
        returning endpoint, trip_id, kind, date
    )
    select coalesce(jsonb_agg(jsonb_build_object('endpoint', endpoint, 'trip', trip_id, 'kind', kind, 'date', date)), '[]'::jsonb) from added
$$;

revoke execute on function public.push_reminders(), public.claim_reminders(jsonb) from public, anon, authenticated;
grant execute on function public.push_reminders(), public.claim_reminders(jsonb) to service_role;

-- ---------- 排程 ----------
-- 沒有快出發或旅行中的旅程時就不叫小程式
create or replace function private.wake_reminders() returns void
language plpgsql security definer set search_path = ''
as $$
begin
    if exists (
        select 1 from public.trips t
        join public.trip_members m on m.trip_id = t.id
        join private.push_devices p on p.user_id = m.user_id
        where t.start_date <= current_date + 2 and t.end_date >= current_date - 1
    ) then
        perform net.http_post(url := 'https://swtdkgpjqwfsqvtsxlcl.supabase.co/functions/v1/notify', timeout_milliseconds := 10000);
    end if;
end $$;
revoke execute on function private.wake_reminders() from public;

-- 同名的排程會直接更新，不會多一個
select cron.schedule('push-reminders', '*/15 * * * *', 'select private.wake_reminders()');

commit;
