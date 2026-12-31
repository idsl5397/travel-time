import { useSyncExternalStore } from "react";

const query = window.matchMedia("(min-width: 1000px)");

function subscribe(fn) {
    query.addEventListener("change", fn);
    return () => query.removeEventListener("change", fn);
}

/** 螢幕夠寬時，行程和地圖並排 */
export const useWide = () => useSyncExternalStore(subscribe, () => query.matches);
