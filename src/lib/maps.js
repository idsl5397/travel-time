// 只在真的需要地圖或地點搜尋時才載入 Google Maps
import { isDailyQuota } from "./quota.js";
import { useEffect, useSyncExternalStore } from "react";

const KEY = import.meta.env.VITE_GOOGLE_MAPS_API_KEY;
const listeners = new Set();
let status = KEY ? "idle" : "nokey"; // idle | loading | ready | error | quota（今天額度用完） | nokey

function set(next) {
    status = next;
    listeners.forEach((fn) => fn());
}

/** 額度用完時 Google 只寫在 console，之後才呼叫 gm_authFailure，所以從這裡分辨原因 */
function watchQuota() {
    const original = console.error;
    console.error = (...args) => {
        original(...args);
        if (args.some((a) => typeof a === "string" && a.includes("OverQuotaMapError") && isDailyQuota(a))) set("quota");
    };
}

function load() {
    if (status !== "idle" && status !== "error") return;
    if (!window.gm_authFailure) watchQuota();
    set("loading");
    window.__onMapsReady = () => { if (status !== "quota") set("ready"); };
    window.gm_authFailure = () => { if (status !== "quota") set("error"); }; // 金鑰無效或網域未授權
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

/** wanted 為 false 時先不載入 */
export function useMaps(wanted = true) {
    useEffect(() => {
        if (wanted && status === "idle") load();
    }, [wanted]);
    return useSyncExternalStore(subscribe, () => status);
}

/** 依地區大小決定縮放。比「整區剛好放得下」近兩級，因為行政區常含離島和山區，例如東京都 */
export function zoomForSpan(degrees) {
    return Math.min(13, Math.max(3, Math.floor(Math.log2(548 / degrees)) + 2));
}

const CITY_ZOOM = 9;
/** 地點搜尋優先找目的地附近；目的地是整個國家時範圍太大，不設限 */
export function searchBias(trip) {
    if (trip.destLat == null || trip.destZoom < CITY_ZOOM) return undefined;
    return { center: { lat: trip.destLat, lng: trip.destLng }, radius: 50000 };
}

/** 開啟 Google 地圖導航；沒有座標就用地點名稱 */
export function directionsUrl(stop) {
    const dest = stop.lat != null ? `${stop.lat},${stop.lng}` : stop.location;
    if (!dest) return null;
    return `https://www.google.com/maps/dir/?${new URLSearchParams({ api: "1", destination: dest })}`;
}
