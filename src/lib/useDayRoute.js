import { useSyncExternalStore } from "react";
import { MODES, legsOf, suggestMode } from "./legs.js";
import { useMaps } from "./maps.js";
import { useLegs } from "./useLegs.js";

const MODE_KEY = "travel_time_mode";
const listeners = new Set();
let picked = localStorage.getItem(MODE_KEY);

// 行程頁和地圖共用同一個交通方式，寬螢幕兩邊同時顯示時才會一致
function pickMode(next) {
    picked = next;
    try { localStorage.setItem(MODE_KEY, next); } catch { /* 記不住也不影響使用 */ }
    listeners.forEach((fn) => fn());
}
function subscribe(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
}

/** 一天的路線：依序連接有位置的行程。沒有路段時不載入 Google 地圖，除非 always */
export function useDayRoute(stops, date, always = false) {
    const located = stops.filter((s) => s.lat != null);
    const maps = useMaps(always || located.length > 1);
    // 選過的交通方式會記住；沒選過就依距離建議
    const saved = useSyncExternalStore(subscribe, () => picked);
    const mode = saved in MODES ? saved : suggestMode(legsOf(located));
    const { legs, retry } = useLegs(located, mode, date, maps === "ready");
    return { maps, located, mode, pickMode, legs, retry };
}
