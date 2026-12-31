-- 個人檔案：自訂名字和頭像，預設用 Google 的
begin;

-- 只能透過 save_profile 寫入。avatar：空白＝Google 頭像、cat:名稱＝內建貓咪、data:＝自己上傳的小圖
create table if not exists public.profiles (
    user_id     uuid primary key references auth.users (id) on delete cascade,
    name        text not null default '' check (char_length(name) <= 30),
    avatar      text not null default '' check (
        avatar = '' or avatar ~ '^cat:[a-z]+$'
        or (char_length(avatar) <= 60000 and avatar ~ '^data:image/(jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$')
    ),
    picture     text not null default ''
);
alter table public.profiles enable row level security;
revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
drop policy if exists "自己和同行旅伴可看" on public.profiles;
create policy "自己和同行旅伴可看" on public.profiles for select to authenticated
    using (user_id = (select auth.uid()) or user_id in (
        select m.user_id from public.trip_members m where m.trip_id in (select private.my_trips())
    ));

-- 使用者能改自己的 Google 資料欄位，所以只接受真正的 Google 頭像網址
create or replace function private.google_picture(uid uuid) returns text
language sql stable security definer set search_path = ''
as $$
    select coalesce((
        select url from auth.users u,
            lateral (select coalesce(u.raw_user_meta_data ->> 'avatar_url', u.raw_user_meta_data ->> 'picture') as url) g
        where u.id = uid and char_length(url) <= 500 and url ~ '^https://lh[0-9]+\.googleusercontent\.com/'
    ), '')
$$;
revoke execute on function private.google_picture(uuid) from public;

-- 有自訂名字就優先用，新旅程、加入旅程和邀請頁都會跟著用
create or replace function private.user_name(uid uuid) returns text
language sql stable security definer set search_path = ''
as $$
    select coalesce(
        (select nullif(p.name, '') from public.profiles p where p.user_id = uid),
        nullif(u.raw_user_meta_data ->> 'full_name', ''), split_part(u.email, '@', 1), '')
    from auth.users u where u.id = uid
$$;
revoke execute on function private.user_name(uuid) from public;

-- 沒給的欄位維持不變；登入時不帶參數呼叫，用來更新 Google 頭像
create or replace function public.save_profile(p_name text default null, p_avatar text default null)
returns public.profiles
language plpgsql security definer set search_path = ''
as $$
declare
    uid uuid := (select auth.uid());
    result public.profiles;
begin
    if uid is null then
        raise exception 'not allowed' using errcode = '42501';
    end if;
    insert into public.profiles as p (user_id, name, avatar, picture)
    values (uid, coalesce(btrim(p_name), ''), coalesce(p_avatar, ''), private.google_picture(uid))
    on conflict (user_id) do update set
        name = coalesce(btrim(p_name), p.name),
        avatar = coalesce(p_avatar, p.avatar),
        picture = excluded.picture
    -- 沒有變就不寫，避免一直通知旅伴更新
    where (p.name, p.avatar, p.picture)
        is distinct from (coalesce(btrim(p_name), p.name), coalesce(p_avatar, p.avatar), excluded.picture);
    update public.trip_members set name = private.user_name(uid)
        where user_id = uid and name is distinct from private.user_name(uid);
    select * into result from public.profiles where user_id = uid;
    return result;
end $$;
revoke execute on function public.save_profile(text, text) from public, anon;
grant execute on function public.save_profile(text, text) to authenticated;

-- 現有使用者先帶入 Google 頭像
insert into public.profiles (user_id, picture)
    select id, private.google_picture(id) from auth.users
    on conflict do nothing;

do $$
begin
    if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
        and not exists (select 1 from pg_publication_tables
                        where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'profiles') then
        alter publication supabase_realtime add table public.profiles;
    end if;
end $$;

commit;
