# 旅遊小工具

以「旅程」為單位管理每日行程、地圖和行李的 PWA。

## 開發

```sh
yarn install
cp .env.example .env.local   # 填入 Google Maps 和 Supabase 設定；沒填的功能會自動停用
yarn dev
```

`yarn test` 跑資料邏輯測試，`yarn lint` 檢查程式碼，`yarn build` 建置。

## 結構

- `src/lib/model.js`：資料規則（排序、舊資料匯入），不依賴 React 或儲存方式
- `src/lib/store.js`：本機儲存、登入和同步時機
- `src/lib/sync.js`、`remote.js`：同步規則、Supabase 讀寫
- `supabase/migrations`：資料表與權限，在 Supabase 的 SQL Editor 執行
- `supabase/functions/notify`：發送推播通知的 Edge Function（要關閉 JWT 驗證）
- `src/pages`、`src/components`：畫面

第一次開啟時會把舊版的行程、行李、筆記匯入成一趟旅程；舊資料不會刪除。
