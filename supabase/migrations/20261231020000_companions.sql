-- 旅伴共編：邀請連結、成員名單、個人與共用行李、即時更新
begin;

-- ---------- 成員名稱 ----------
alter table public.trip_members add column if not exists name text not null default '';

create or replace function private.user_name(uid uuid) returns text
language sql stable security definer set search_path = ''
as $$
    select coalesce(nullif(raw_user_meta_data ->> 'full_name', ''), split_part(email, '@', 1), '')
    from auth.users where id = uid
$$;
revoke execute on function private.user_name(uuid) from public;

create or replace function private.add_owner() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
    insert into public.trip_members (trip_id, user_id, role, name)
    values (new.id, new.owner_id, 'owner', coalesce(private.user_name(new.owner_id), ''));
    return new;
end $$;

update public.trip_members set name = coalesce(private.user_name(user_id), '') where name = '';

-- 旅伴可自行退出；擁有者可移除旅伴；擁有者本人不能被移除
grant delete on public.trip_members to authenticated;
drop policy if exists "可退出或移除旅伴" on public.trip_members;
create policy "可退出或移除旅伴" on public.trip_members for delete to authenticated
    using (role <> 'owner' and (
        user_id = (select auth.uid())
        or trip_id in (select id from public.trips where owner_id = (select auth.uid()))
    ));

-- ---------- 行李：user_id 為空是共用，有值是個人 ----------
do $$
begin
    if not exists (select 1 from information_schema.columns
                   where table_schema = 'public' and table_name = 'items' and column_name = 'user_id') then
        alter table public.items add column user_id uuid references auth.users (id) on delete cascade;
        -- 現有清單都是擁有者自己的
        update public.items i set user_id = t.owner_id from public.trips t where t.id = i.trip_id;
    end if;
end $$;
create index if not exists items_user_id_idx on public.items (user_id);

drop policy if exists "成員可讀寫" on public.items;
drop policy if exists "共用與自己的行李" on public.items;
create policy "共用與自己的行李" on public.items for all to authenticated
    using (trip_id in (select private.my_trips()) and (user_id is null or user_id = (select auth.uid())))
    with check (trip_id in (select private.my_trips()) and (user_id is null or user_id = (select auth.uid())));

-- 離開旅程時，個人行李一起清掉
create or replace function private.clean_member() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
    delete from public.items where trip_id = old.trip_id and user_id = old.user_id;
    return old;
end $$;
revoke execute on function private.clean_member() from public;
drop trigger if exists trip_members_clean on public.trip_members;
create trigger trip_members_clean after delete on public.trip_members
    for each row execute function private.clean_member();

-- ---------- 邀請連結 ----------
-- 這張表不開放直接讀寫，只能透過下面的函式
create table if not exists public.trip_invites (
    trip_id     uuid primary key references public.trips (id) on delete cascade,
    token       text not null unique,
    expires_at  timestamptz not null
);
alter table public.trip_invites enable row level security;
revoke all on public.trip_invites from anon, authenticated;

-- 取得邀請碼：還有效就沿用，否則產生新的（7 天有效）
create or replace function public.create_invite(p_trip uuid) returns text
language plpgsql security definer set search_path = ''
as $$
declare result text;
begin
    if not exists (select 1 from public.trips where id = p_trip and owner_id = (select auth.uid())) then
        raise exception 'not allowed' using errcode = '42501';
    end if;
    insert into public.trip_invites as i (trip_id, token, expires_at)
    values (p_trip, replace(gen_random_uuid()::text, '-', ''), now() + interval '7 days')
    on conflict (trip_id) do update set
        token = case when i.expires_at > now() then i.token else excluded.token end,
        expires_at = excluded.expires_at
    returning token into result;
    return result;
end $$;

create or replace function public.revoke_invite(p_trip uuid) returns void
language sql security definer set search_path = ''
as $$
    delete from public.trip_invites where trip_id = p_trip
        and exists (select 1 from public.trips where id = p_trip and owner_id = (select auth.uid()))
$$;

-- 加入前先看是誰邀請、哪一趟
create or replace function public.invite_info(p_token text)
returns table (trip_id uuid, title text, destination text, start_date date, end_date date, cover smallint, inviter text, joined boolean)
language sql stable security definer set search_path = ''
as $$
    select t.id, t.title, t.destination, t.start_date, t.end_date, t.cover, private.user_name(t.owner_id),
        exists (select 1 from public.trip_members m where m.trip_id = t.id and m.user_id = (select auth.uid()))
    from public.trip_invites i join public.trips t on t.id = i.trip_id
    where i.token = p_token and i.expires_at > now() and (select auth.uid()) is not null
$$;

-- 成功回傳旅程 id；連結無效或過期回傳 null
create or replace function public.join_trip(p_token text) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare target uuid;
begin
    if (select auth.uid()) is null then
        raise exception 'not allowed' using errcode = '42501';
    end if;
    select trip_id into target from public.trip_invites where token = p_token and expires_at > now();
    if target is not null then
        insert into public.trip_members (trip_id, user_id, role, name)
        values (target, (select auth.uid()), 'editor', coalesce(private.user_name((select auth.uid())), ''))
        on conflict do nothing;
    end if;
    return target;
end $$;

revoke execute on function public.create_invite(uuid), public.revoke_invite(uuid),
    public.invite_info(text), public.join_trip(text) from public, anon;
grant execute on function public.create_invite(uuid), public.revoke_invite(uuid),
    public.invite_info(text), public.join_trip(text) to authenticated;

-- ---------- 旅伴修改時即時更新 ----------
do $$
declare t text;
begin
    if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
        foreach t in array array['trips', 'trip_members', 'stops', 'items', 'journals'] loop
            if not exists (select 1 from pg_publication_tables
                           where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
                execute format('alter publication supabase_realtime add table public.%I', t);
            end if;
        end loop;
    end if;
end $$;

commit;
