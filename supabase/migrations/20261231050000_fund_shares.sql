-- 公費，以及每個人各自的分攤金額。可以重複執行
begin;

-- fund：公費設定 {"holder": "保管人的使用者 id", "closed": false}；空的代表沒有開公費
alter table public.trips
    add column if not exists fund jsonb check (fund is null or jsonb_typeof(fund) = 'object');
grant insert (fund), update (fund) on public.trips to authenticated;

-- shares：各自的金額 {"使用者 id": 金額}，幣別和這筆帳相同；空的代表平分
alter table public.expenses
    add column if not exists shares jsonb check (shares is null or jsonb_typeof(shares) = 'object');

commit;
