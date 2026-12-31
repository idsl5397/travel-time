import { createClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

// 沒設定時為 null，App 仍可單機使用。
// PKCE：登入結果放在 ?code=，不會和我們用 #/ 記頁面的方式衝突
export const supabase = url && key ? createClient(url, key, { auth: { flowType: "pkce" } }) : null;
