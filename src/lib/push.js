// 推播通知：每台裝置各自開關。發送的程式在 supabase/functions/notify
import { create } from "zustand";
import { supabase } from "./supabase.js";
import { showToast } from "./toast.js";

const KEY = "travel_time_push"; // 在這台裝置開了通知的使用者 id
const iphone = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
const supported = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

/** on 是有沒有開；problem 是不能開的原因：install（iPhone 沒加到主畫面）| old（iOS 太舊）| blocked（權限被擋）| none（不支援） */
export const usePush = create(() => ({ on: false, busy: false, problem: problem() }));

function problem() {
    if (!supported) {
        if (!iphone) return "none";
        return navigator.standalone ? "old" : "install";
    }
    return Notification.permission === "denied" ? "blocked" : null;
}

const registration = () => navigator.serviceWorker.getRegistration();

async function subscribe() {
    const reg = await registration();
    if (!reg) throw new Error("service worker 還沒準備好");
    let sub = await reg.pushManager.getSubscription();
    if (!sub) {
        const res = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/notify`);
        if (!res.ok) throw new Error(`拿不到通知公鑰 ${res.status}`);
        const { key } = await res.json();
        await navigator.serviceWorker.ready;
        sub = await reg.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: Uint8Array.from(atob(key.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0)),
        });
    }
    const { endpoint, keys } = sub.toJSON();
    const { error } = await supabase.rpc("save_push", { p_endpoint: endpoint, p_p256dh: keys.p256dh, p_auth: keys.auth, p_zone: Intl.DateTimeFormat().resolvedOptions().timeZone });
    if (error) throw new Error(error.message);
}

/** 要在使用者按下去的當下呼叫，iPhone 才會跳出詢問 */
export async function enablePush(userId) {
    usePush.setState({ busy: true });
    try {
        await Notification.requestPermission();
        if (Notification.permission === "granted") {
            await subscribe();
            localStorage.setItem(KEY, userId);
            usePush.setState({ on: true });
        }
    } catch (err) {
        console.error("開啟通知失敗", err);
        showToast("開啟通知失敗，請確認網路後再試");
    }
    usePush.setState({ busy: false, problem: problem() });
}

export async function disablePush() {
    localStorage.removeItem(KEY);
    usePush.setState({ on: false });
    if (!supported) return;
    try {
        const sub = await (await registration())?.pushManager.getSubscription();
        if (!sub) return;
        // 沒網路也沒關係：取消後地址就失效，下次發送時會自動清掉
        await Promise.allSettled([supabase.rpc("remove_push", { p_endpoint: sub.endpoint }), sub.unsubscribe()]);
    } catch (err) {
        console.error("關閉通知失敗", err);
    }
}

/** 登入後呼叫。瀏覽器偶爾會換掉通知地址，所以每次打開都確認一次 */
export function resumePush(userId) {
    if (!supported || localStorage.getItem(KEY) !== userId || Notification.permission !== "granted") return;
    usePush.setState({ on: true });
    navigator.serviceWorker.ready.then(subscribe).catch((err) => console.error("更新通知地址失敗", err));
}

// App 開著時點了通知，由 service worker 告訴這裡要去哪一頁
navigator.serviceWorker?.addEventListener("message", (e) => {
    if (e.data?.type === "open") window.location.hash = e.data.url.split("#")[1] ?? "/";
});
