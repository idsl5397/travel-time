// 只在真的需要地圖或地點搜尋時才載入 Google Maps
import { useEffect, useSyncExternalStore } from "react";

const KEY = import.meta.env.VITE_GOOGLE_MAPS_API_KEY;
const listeners = new Set();
let status = KEY ? "idle" : "nokey"; // idle | loading | ready | error | nokey

function set(next) {
    status = next;
    listeners.forEach((fn) => fn());
}

function load() {
    if (status !== "idle" && status !== "error") return;
    set("loading");
    window.__onMapsReady = () => set("ready");
    window.gm_authFailure = () => set("error"); // 金鑰無效或網域未授權
    const s = document.createElement("script");
    const q = new URLSearchParams({
        key: KEY, libraries: "places", language: "zh-TW", loading: "async", callback: "__onMapsReady",
    });
    s.src = `https://maps.googleapis.com/maps/api/js?${q}`;
    s.async = true;
    s.onerror = () => {
        s.remove();
        set("error");
        window.addEventListener("online", load, { once: true });
    };
    document.head.append(s);
}

function subscribe(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
}

export function useMaps() {
    useEffect(() => {
        if (status === "idle") load();
    }, []);
    return useSyncExternalStore(subscribe, () => status);
}

/** 開啟 Google 地圖導航；沒有座標就用地點名稱 */
export function directionsUrl(stop) {
    const dest = stop.lat != null ? `${stop.lat},${stop.lng}` : stop.location;
    if (!dest) return null;
    return `https://www.google.com/maps/dir/?${new URLSearchParams({ api: "1", destination: dest })}`;
}
