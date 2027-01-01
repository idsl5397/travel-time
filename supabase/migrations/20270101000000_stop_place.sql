-- 行程記住 Google 的地點 ID，導航時才會顯示店名而不是「已放置圖釘」。可以重複執行
begin;

alter table public.stops add column if not exists place_id text;

-- 還沒更新的 App 換地點時只會改座標，這時舊的地點 ID 要清掉，否則會導航到原本的地方
create or replace function private.clear_old_place() returns trigger
language plpgsql set search_path = '' as $$
begin
    if new.place_id is not distinct from old.place_id
        and (new.lat is distinct from old.lat or new.lng is distinct from old.lng) then
        new.place_id := null;
    end if;
    return new;
end $$;

drop trigger if exists clear_old_place on public.stops;
create trigger clear_old_place before update on public.stops
    for each row execute function private.clear_old_place();

commit;
