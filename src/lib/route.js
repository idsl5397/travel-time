// 用網址 hash 記住目前頁面，手機的返回鍵和重新整理才會正常
import { useSyncExternalStore } from "react";

const TABS = ["plan", "map", "pack", "money"];

function subscribe(fn) {
    window.addEventListener("hashchange", fn);
    return () => window.removeEventListener("hashchange", fn);
}

export const tripHref = (id, tab = "plan") => `#/trip/${id}/${tab}`;

export function useRoute() {
    const hash = useSyncExternalStore(subscribe, () => window.location.hash);
    const [, page, id, tab] = hash.split("/");
    if (page === "join" && id) return { tripId: null, tab: "plan", token: id };
    if (page !== "trip" || !id) return { tripId: null, tab: "plan" };
    return { tripId: id, tab: TABS.includes(tab) ? tab : "plan" };
}
