// Google 地圖的每日額度（在 Google Cloud 設的上限）用完時，要讓使用者知道不是 App 壞掉
import { zonedTime } from "./date.js";

const PACIFIC = "America/Los_Angeles"; // Google 在太平洋時間午夜重新計算
const PAUSE = 600000; // 額度用完後先停一陣子，不要一直重複查

/** 是不是「當天」額度用完；每分鐘查太快的限制等一下就好，不算 */
export function isDailyQuota(err) {
    const text = `${err?.code ?? ""} ${err?.message ?? err ?? ""}`;
    return /RESOURCE_EXHAUSTED|OVER_QUERY_LIMIT|OverQuotaMapError|quota exceeded/i.test(text) && !/per.?minute|per.?second/i.test(text);
}

/** 下一次重新計算的時刻 */
export function quotaReset(now = Date.now()) {
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: PACIFIC, dateStyle: "short" }).format(now);
    const next = new Date(Date.parse(`${today}T00:00:00Z`) + 86400000).toISOString().slice(0, 10);
    return new Date(zonedTime(next, "00:00", PACIFIC));
}

/** 用使用者手機的時區寫，例如「今天 16:00」 */
export function resetLabel(now = Date.now()) {
    const at = quotaReset(now);
    const day = at.toDateString() === new Date(now).toDateString() ? "今天" : "明天";
    return `${day} ${String(at.getHours()).padStart(2, "0")}:${String(at.getMinutes()).padStart(2, "0")}`;
}

export const quotaText = (what) => `今天的 Google ${what}額度用完了，預計${resetLabel()} 恢復。不是你的手機或網路有問題。`;

/** 每種服務各自的額度：記住剛剛用完了，暫停一陣子再試 */
export function createGate() {
    let until = 0;
    return {
        closed: (now = Date.now()) => now < until,
        close: (now = Date.now()) => { until = now + PAUSE; },
    };
}
