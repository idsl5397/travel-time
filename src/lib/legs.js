// 行程之間的實際路線。結果只留在記憶體，不存進本機或雲端（Google 不允許長期保存）
import { zonedTime } from "./date.js";
import { createGate, isDailyQuota } from "./quota.js";

export const MODES = {
    walk: { label: "步行", google: "WALKING", url: "walking" },
    drive: { label: "開車", google: "DRIVING", url: "driving" },
    transit: { label: "大眾運輸", google: "TRANSIT", url: "transit" },
};
const gate = createGate();
const FIELDS = ["path", "distanceMeters", "durationMillis"];
const NEARBY = 30; // 公尺；比這更近就當作同一個地方
const WALKABLE = 1500;
const DAY = 86400000;
const TIMEOUT = 12000;

/** 兩點直線距離（公尺） */
export function distance(a, b) {
    const rad = Math.PI / 180;
    const h = Math.sin(((b.lat - a.lat) * rad) / 2) ** 2
        + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lng - a.lng) * rad) / 2) ** 2;
    return 12742000 * Math.asin(Math.sqrt(h));
}

export const legsOf = (stops) => stops.slice(1).map((to, i) => ({ from: stops[i], to }));

/** 沒選過方式時：每一段都走得到就用步行，否則開車 */
export const suggestMode = (legs) => (legs.every(({ from, to }) => distance(from, to) <= WALKABLE) ? "walk" : "drive");

export function formatDistance(meters) {
    if (meters < 995) return `${Math.max(10, Math.round(meters / 10) * 10)} 公尺`;
    return `${meters < 10000 ? (meters / 1000).toFixed(1) : Math.round(meters / 1000)} 公里`;
}

export function formatDuration(ms) {
    const minutes = Math.max(1, Math.round(ms / 60000));
    if (minutes < 60) return `${minutes} 分`;
    return `${Math.floor(minutes / 60)} 小時${minutes % 60 ? ` ${minutes % 60} 分` : ""}`;
}

const minutesOf = (time) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));

/** 兩站之間的時間排不排得下。travel 是移動時間（毫秒），還不知道就不給；沒問題或無法判斷時回傳 null */
export function timeProblem(from, to, travel = 0) {
    const leave = from.endTime || from.startTime;
    if (!leave || !to.startTime) return null;
    if (from.startTime && from.endTime && from.endTime < from.startTime) return null; // 玩到半夜，跨日了
    const gap = minutesOf(to.startTime) - minutesOf(leave);
    if (gap < 0) return "和上一站的時間衝突";
    if (Math.round(travel / 60000) <= gap) return null;
    return gap ? `中間只有 ${formatDuration(gap * 60000)}，可能來不及` : "中間沒有留移動時間";
}

/** 連結裡的起點或終點。有地點 ID 才會顯示店名，只給座標會變成「已放置圖釘」；都沒有就用名稱 */
function endpoint(key, { lat, lng, placeId, location }) {
    if (placeId && location) return { [key]: location, [`${key}_place_id`]: placeId };
    return { [key]: lat != null ? `${lat},${lng}` : location };
}

const mapsUrl = (params) => `https://www.google.com/maps/dir/?${new URLSearchParams({ api: "1", ...params })}`;

/** 開啟 Google 地圖導航；沒有位置也沒有名稱時回傳 null */
export function directionsUrl(stop) {
    return stop.lat != null || stop.location ? mapsUrl(endpoint("destination", stop)) : null;
}

/** 在 Google 地圖打開這一段 */
export const legUrl = ({ from, to }, mode) =>
    mapsUrl({ ...endpoint("origin", from), ...endpoint("destination", to), travelmode: MODES[mode].url });

/** 大眾運輸只能查近期班次：太遠或已過去的日期，改用最近的同一個星期幾、同一時間 */
export function departureTime(date, stop, zone, now = Date.now()) {
    const at = zonedTime(date, stop.endTime || stop.startTime || "10:00", zone);
    const week = 7 * DAY;
    if (at < now) return new Date(at + Math.ceil((now - at) / week) * week);
    if (at > now + 60 * DAY) return new Date(at - Math.ceil((at - now - 60 * DAY) / week) * week);
    return new Date(at);
}

const cache = new Map();

export const legKey = ({ from, to }, mode, date) => [
    mode, from.lat, from.lng, to.lat, to.lng, ...(mode === "transit" ? [date, from.endTime || from.startTime] : []),
].join("|");

/** 回傳 { status: ok | none | error | quota, path, meters, ms }；none 是這裡沒有這種路線，error 是連線或服務問題，quota 是今天額度用完 */
export function loadLeg(leg, mode, date) {
    if (distance(leg.from, leg.to) < NEARBY) return Promise.resolve({ status: "ok", path: [], meters: 0, ms: 0 });
    const key = legKey(leg, mode, date);
    if (!cache.has(key)) {
        if (gate.closed()) return Promise.resolve({ status: "quota" });
        cache.set(key, compute(leg, mode, date).catch((err) => {
            console.error("路線讀取失敗", err);
            cache.delete(key); // 下次可以重試
            if (isDailyQuota(err)) {
                gate.close();
                return { status: "quota" };
            }
            return { status: "error" };
        }));
    }
    return cache.get(key);
}

async function compute({ from, to }, mode, date) {
    const { Route } = await window.google.maps.importLibrary("routes");
    const point = ({ lat, lng }) => ({ lat, lng });
    const request = { origin: point(from), destination: point(to), travelMode: MODES[mode].google, fields: FIELDS };
    if (mode === "transit") {
        const { default: zoneAt } = await import("@photostructure/tz-lookup");
        request.departureTime = departureTime(date, from, zoneAt(from.lat, from.lng));
    }
    let timer;
    const timeout = new Promise((_, reject) => { timer = setTimeout(() => reject(new Error("逾時")), TIMEOUT); });
    const { routes } = await Promise.race([Route.computeRoutes(request), timeout]).finally(() => clearTimeout(timer));
    const route = routes?.[0];
    if (!route?.path?.length) return { status: "none" };
    return { status: "ok", path: route.path.map(point), meters: route.distanceMeters ?? 0, ms: route.durationMillis ?? 0 };
}
