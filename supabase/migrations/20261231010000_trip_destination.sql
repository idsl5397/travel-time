-- 旅程目的地：地圖起始位置與地點搜尋的優先範圍
begin;

alter table public.trips
    add column if not exists destination text not null default '',
    add column if not exists dest_lat double precision,
    add column if not exists dest_lng double precision,
    add column if not exists dest_zoom smallint;

grant insert (destination, dest_lat, dest_lng, dest_zoom) on public.trips to authenticated;
grant update (destination, dest_lat, dest_lng, dest_zoom) on public.trips to authenticated;

commit;
