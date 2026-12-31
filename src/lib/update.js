/* global __BUILD__ */
// PWA 更新：新版先在背景下載好，再挑不打擾人的時機換上
import { useSyncExternalStore } from "react";
import { registerSW } from "virtual:pwa-register";
import { showToast } from "./toast.js";
import { canApplyNow } from "./updatePolicy.js";

const TRIED = "travel_time_update_tried";
const FROM = "travel_time_update_from"; // 更新前的版本，換成功才告訴使用者
const CHECK_EVERY = 3600000;
const CHECK_GAP = 60000; // 頻繁切換 App 時不用每次都檢查

export const build = __BUILD__;

const listeners = new Set();
const openedAt = Date.now();
let state = { ready: false, applying: false };
let registration = null;
let touched = false;
let lastCheck = Date.now();

function set(patch) {
    state = { ...state, ...patch };
    listeners.forEach((fn) => fn());
}
function subscribe(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
}
export const useUpdate = () => useSyncExternalStore(subscribe, () => state);

const isBusy = () => Boolean(document.querySelector(".sheet") || document.activeElement?.matches("input, textarea, select"));

function maybeApply(moment) {
    if (!state.ready || state.applying) return;
    const ok = canApplyNow({
        moment, touched, busy: isBusy(), sinceOpen: Date.now() - openedAt,
        sinceLastTry: Date.now() - Number(sessionStorage.getItem(TRIED) ?? 0),
    });
    if (ok) applyUpdate();
}

const activate = registerSW({
    immediate: true,
    onNeedRefresh() {
        set({ ready: true });
        maybeApply("found");
    },
    onRegisteredSW(url, reg) {
        registration = reg ?? null;
        setInterval(check, CHECK_EVERY);
    },
    onRegisterError: (err) => console.error("無法啟用離線功能", err),
});

/** 換上新版並重新載入；資料都在本機，不會遺失 */
export function applyUpdate() {
    set({ applying: true });
    sessionStorage.setItem(TRIED, String(Date.now()));
    sessionStorage.setItem(FROM, build.at);
    activate(true);
    // 正常會自動重新載入；萬一沒有，自己來
    setTimeout(() => window.location.reload(), 4000);
}

async function check() {
    lastCheck = Date.now();
    await registration?.update().catch(() => {}); // 沒網路時下次再查
}

/** 使用者按「檢查更新」。回傳 found | latest | failed */
export async function checkForUpdate() {
    if (state.ready) return "found";
    if (!registration) return "failed";
    try {
        await registration.update();
        return registration.installing || registration.waiting ? "found" : "latest";
    } catch {
        return "failed";
    }
}

for (const event of ["pointerdown", "keydown"]) {
    window.addEventListener(event, () => { touched = true; }, { once: true, capture: true });
}
document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") maybeApply("hidden");
    else if (Date.now() - lastCheck > CHECK_GAP) check();
});

const from = sessionStorage.getItem(FROM);
sessionStorage.removeItem(FROM);
if (from && from !== build.at) setTimeout(() => showToast("已更新到最新版"), 600);
