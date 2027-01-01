# 目前進度

最後更新：2027-01-01。合併到 `master` 後會自動部署到正式網站 https://travel.piau.uk。

## 最近完成

- 首頁長按旅程可以刪除，要先勾選確認；不是建立者只會看到說明
- 視窗點外面或往下滑就收起，兩種都有滑下去的動畫
- 表單填到一半收起會自動留草稿，下次打開接著填，新增或儲存後才清空。iPhone 已測過，正常
- 從搜尋建議選的地點會記住 Google 的地點 ID，導航和路線連結會顯示店名，不再是「已放置圖釘」。以前加的行程要重新選一次地點才有

## 接下來

1. **確認推播在真的手機上收得到**（還沒測）：甲開通知並關掉 App，乙在共同旅程記一筆、分攤的人包含甲。iPhone 要 16.4 以上，並從主畫面打開。沒收到就看 Supabase → Edge Functions → notify → Logs
2. **確認推播第二階段的提醒**（SQL 和 `notify` 已上線，還沒在真的手機上測）：前一晚提醒沒收的行李、早上告訴你第一站
3. 還沒決定要不要做：旅程照片（要 Supabase Storage）、深色的 iPhone 開場圖

## 還沒在真的手機上確認

- 滑動分頁列、切換列和深色模式的手感
- 公費：開公費、從公費付款、結算，兩支手機數字一致
- 新選的地點按導航，手機的 Google 地圖 App 會顯示店名（電腦版已確認）
- LINE 貼網址的預覽圖
- 上傳自己的頭像後，旅伴看得到

## 做決定時的原因

- 金額一律換成整數台幣再分攤，除不盡的零頭由墊款人吸收
- 公費結算依「出了多少減掉用掉多少」退回，不是平均退；不夠時算保管人先墊
- 旅伴用舊版 App 時，看不懂退款、公費和各自金額，數字會不同，要請大家更新
- 同步時沿用本機的清單順序，打勾才不會跳動
- 推播：資料庫把事件排進 `private.push_jobs`，再敲 `notify` 小程式來取。金鑰由小程式自己產生，存在 `private.push_keys`
- 提醒：`pg_cron` 每 15 分鐘敲一次 `notify`。前一晚（20:00 起）看手機時區；早上（08:00 起，第一站較早就提前一小時）看第一站當地的時區，因為飛到國外還沒打開 App 時，手機回報的還是舊時區。發過的記在 `private.push_sent`
- 草稿只存在這支手機的 `travel_time_drafts`，不會同步，最多 20 份，登出時清掉。編輯既有資料時，如果旅伴已經改過同一筆，就不用舊草稿，免得蓋掉別人的修改
- 地點 ID（`stops.place_id`）：舊版 App 換地點時只會改座標，所以資料庫看到座標變了、ID 沒變，就會清掉 ID，免得導航到原本的地方
- 視窗收起的手感（要滑多遠、多快）在 `src/lib/swipeDown.js` 最上面的幾個數字調
- 新的插圖用 codex-imagegen 畫，配合現有貓咪畫風，不用程式畫

## 上線流程

1. 開分支修改，跑 `yarn lint`、`yarn test`、`yarn build`
2. 有新的 `supabase/migrations` 時，**先跑 SQL 再合併**，順序反過來大家會無法同步
3. 改了 `supabase/functions/notify/index.ts` 要到 Supabase 後台重新貼上部署，推 GitHub 不會更新它
4. 合併到 `master` 後 Vercel 自動部署，設定頁最下面的版本會變成新的 commit

目前 9 份 SQL 都跑過了。Supabase 會擋掉沒有 `where` 的 `delete`，寫函式時要注意。

## 換電腦

```sh
git clone https://github.com/idsl5397/travel-time.git
cd travel-time
yarn install
cp .env.example .env.local
yarn dev
```

`.env.local` 不在 GitHub 上，三個值要自己填：Vercel 專案的 Environment Variables 裡有同樣的設定。Google Maps 金鑰只允許 `http://localhost:5173`，所以要用這個網址開。
