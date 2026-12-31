// 純資料邏輯：不碰 localStorage、React 和網路
import { diffDays, eachDay, toISODate } from "./date.js";

export const CATEGORIES = ["證件", "電子產品", "衣物", "盥洗用品", "藥品", "其他"];
export const TABLES = ["trips", "stops", "items", "journals", "expenses"];
const LONG_TRIP = 31;

export const emptyData = () => ({ version: 1, trips: [], stops: [], items: [], journals: [], expenses: [], members: [], profiles: [] });

export function newId() {
    // randomUUID 只在 https / localhost 有；用區網 IP 開啟時要自己產生
    if (globalThis.crypto.randomUUID) return globalThis.crypto.randomUUID();
    const b = globalThis.crypto.getRandomValues(new Uint8Array(16));
    b[6] = (b[6] & 0x0f) | 0x40;
    b[8] = (b[8] & 0x3f) | 0x80;
    const h = [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
    return [h.slice(0, 8), h.slice(8, 12), h.slice(12, 16), h.slice(16, 20), h.slice(20)].join("-");
}

/** 每趟旅程每天只有一篇日記，所以 id 直接由兩者組成 */
export const journalId = (tripId, date) => `${tripId}_${date}`;

export function stopsOfDay(stops, tripId, date) {
    return stops
        .filter((s) => s.tripId === tripId && s.date === date)
        .sort((a, b) => a.sort - b.sort);
}

/** 有時間的行程插在第一個比它晚的行程前面，沒時間的排最後 */
export function placeStop(stops, stop) {
    const rest = stops.filter((s) => s.id !== stop.id);
    const day = stopsOfDay(rest, stop.tripId, stop.date);
    const at = stop.startTime
        ? day.findIndex((s) => s.startTime && s.startTime > stop.startTime)
        : -1;
    day.splice(at === -1 ? day.length : at, 0, stop);
    return renumber(rest, day);
}

export function moveStop(stops, tripId, date, from, to) {
    const day = stopsOfDay(stops, tripId, date);
    if (from === to || !day[from] || to < 0 || to >= day.length) return stops;
    const [moved] = day.splice(from, 1);
    day.splice(to, 0, moved);
    return renumber(stops, day);
}

function renumber(stops, day) {
    const ids = new Set(day.map((s) => s.id));
    return [...stops.filter((s) => !ids.has(s.id)), ...day.map((s, i) => (s.sort === i ? s : { ...s, sort: i }))];
}

/** 旅程的所有日期；旅程被縮短時，落在範圍外但有內容的日子仍要列出，避免資料看似消失 */
export function tripDates(trip, data) {
    const used = usedDates(trip, data);
    return [...new Set([...eachDay(trip.startDate, trip.endDate), ...used])].sort();
}

/** 日期列要顯示的日子：超過一個月的旅程只列有內容的日子 */
export function visibleDates(trip, data, keep) {
    const all = tripDates(trip, data);
    if (all.length <= LONG_TRIP) return all;
    const used = new Set([...usedDates(trip, data), keep]);
    return all.filter((d) => used.has(d));
}

function usedDates(trip, data) {
    return [...data.stops, ...data.journals]
        .filter((r) => r.tripId === trip.id && (r.title || r.text))
        .map((r) => r.date);
}

export function tripStatus(trip, today = toISODate()) {
    if (today < trip.startDate) {
        return { kind: "upcoming", label: `還有 ${diffDays(today, trip.startDate)} 天` };
    }
    if (today > trip.endDate) return { kind: "past", label: "已結束" };
    return { kind: "ongoing", label: `旅行中・第 ${diffDays(trip.startDate, today) + 1} 天` };
}

/** 是不是這趟旅程的建立者。還沒同步過的旅程沒有成員資料，一定是自己建的 */
export function ownsTrip(data, tripId, userId) {
    const members = data.members.filter((m) => m.tripId === tripId);
    return !members.length || members.some((m) => m.userId === userId && m.role === "owner");
}

/** 今天的下一站：還沒結束的第一個有時間的行程；都沒有時間可比時，給第一個沒填時間的 */
export function nextStop(today, now = new Date()) {
    const time = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
    const notOver = (s) => {
        const overnight = s.endTime && s.startTime && s.endTime < s.startTime;
        return overnight || (s.endTime || s.startTime) >= time;
    };
    const timed = today.filter((s) => s.startTime || s.endTime);
    return timed.find(notOver) ?? today.find((s) => !s.startTime && !s.endTime) ?? null;
}

/** 合併行李：同名的不重複加入；shared 為 true 是大家共用的 */
export function mergeItems(existing, incoming, tripId, shared = false) {
    const seen = new Set(existing.map((i) => i.text));
    const added = [];
    for (const { text, category } of incoming) {
        if (seen.has(text)) continue;
        seen.add(text);
        added.push({
            id: newId(),
            tripId,
            text,
            category: CATEGORIES.includes(category) ? category : "其他",
            checked: false,
            shared,
        });
    }
    return added;
}

const list = (v) => (Array.isArray(v) ? v.filter((x) => x && typeof x === "object") : []);
const isDate = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v ?? "");

/** 舊版（三份獨立清單）→ 一趟旅程。沒有任何舊資料時回傳空資料 */
export function migrateLegacy({ markers, items, notes }, today = toISODate()) {
    const data = emptyData();
    const m = list(markers);
    const p = list(items).filter((i) => i.text);
    const n = list(notes).filter((x) => x.text);
    if (!m.length && !p.length && !n.length) return data;

    const markerDate = (x) => (isDate(x.date) ? x.date : dateOf(x.timestamp, today));
    const dates = [...m.map(markerDate), ...n.map((x) => dateOf(x.timestamp, today))].sort();
    const trip = {
        id: newId(),
        title: "之前的旅行紀錄",
        startDate: dates[0] ?? today,
        endDate: dates.at(-1) ?? today,
        cover: 0,
    };
    data.trips.push(trip);

    const ordered = [...m].sort((a, b) => (a.timestamp || 0) - (b.timestamp || 0));
    for (const x of ordered) {
        const [lat, lng] = Array.isArray(x.position) ? x.position : [];
        data.stops = placeStop(data.stops, {
            id: newId(),
            tripId: trip.id,
            date: markerDate(x),
            title: x.text || x.location || "未命名行程",
            location: x.location || "",
            lat: Number.isFinite(lat) && Number.isFinite(lng) ? lat : null,
            lng: Number.isFinite(lat) && Number.isFinite(lng) ? lng : null,
            startTime: x.startTime || x.time || "",
            endTime: x.endTime || "",
            note: "",
        });
    }
    data.items = p.map((i) => ({
        id: newId(),
        tripId: trip.id,
        text: i.text,
        category: CATEGORIES.includes(i.category) ? i.category : "其他",
        checked: Boolean(i.checked),
    }));
    // 同一天的多則筆記依時間先後合併成當天日記
    for (const x of [...n].sort((a, b) => (a.timestamp || 0) - (b.timestamp || 0))) {
        const date = dateOf(x.timestamp, today);
        const same = data.journals.find((j) => j.date === date);
        if (same) same.text += `\n\n${x.text}`;
        else data.journals.push({ id: journalId(trip.id, date), tripId: trip.id, date, text: x.text });
    }
    return data;
}

function dateOf(timestamp, fallback) {
    return Number.isFinite(timestamp) ? toISODate(new Date(timestamp)) : fallback;
}
