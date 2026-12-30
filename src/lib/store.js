// 目前存在 localStorage；第 2 階段接 Supabase 時只需要換掉這個檔案
import { useSyncExternalStore } from "react";
import {
    TABLES, emptyData, mergeItems, migrateLegacy, moveStop, newId, placeStop,
} from "./model.js";
import { showToast } from "./toast.js";

const KEY = "travel_time_v1";
const listeners = new Set();
let data = load();

function readJSON(key) {
    try {
        return JSON.parse(localStorage.getItem(key));
    } catch (err) {
        console.error(`讀取 ${key} 失敗`, err);
        return null;
    }
}

function load() {
    const saved = readJSON(KEY);
    if (saved?.version === 1) return { ...emptyData(), ...saved };
    // 舊的 key 只讀不刪，當作備份
    const migrated = migrateLegacy({
        markers: readJSON("travel_markers"),
        items: readJSON("packing_items"),
        notes: readJSON("travel_notes"),
    });
    if (migrated.trips.length) persist(migrated);
    return migrated;
}

function persist(next) {
    try {
        localStorage.setItem(KEY, JSON.stringify(next));
    } catch (err) {
        console.error("儲存失敗", err);
        showToast("無法儲存，瀏覽器空間可能已滿或處於私密模式");
    }
}

function commit(next) {
    data = next;
    persist(next);
    listeners.forEach((fn) => fn());
}

// 同一瀏覽器開兩個分頁時保持一致，避免互相覆蓋
window.addEventListener("storage", (e) => {
    if (e.key !== KEY) return;
    data = load();
    listeners.forEach((fn) => fn());
});

function subscribe(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
}

export const useData = () => useSyncExternalStore(subscribe, () => data);

/** 刪除符合條件的資料，回傳復原函式（只補回被刪的，不影響之後的修改） */
function removeWhere(match) {
    const removed = {};
    const next = { ...data };
    for (const t of TABLES) {
        removed[t] = data[t].filter((r) => match(t, r));
        next[t] = data[t].filter((r) => !match(t, r));
    }
    commit(next);
    return () => {
        const back = { ...data };
        for (const t of TABLES) back[t] = [...data[t], ...removed[t]];
        commit(back);
    };
}

export function saveTrip(trip) {
    const row = { ...trip, id: trip.id ?? newId() };
    const exists = data.trips.some((t) => t.id === row.id);
    commit({
        ...data,
        trips: exists ? data.trips.map((t) => (t.id === row.id ? row : t)) : [...data.trips, row],
    });
    return row.id;
}

export const removeTrip = (id) =>
    removeWhere((t, r) => (t === "trips" ? r.id === id : r.tripId === id));

export function saveStop(stop) {
    const old = data.stops.find((s) => s.id === stop.id);
    const row = { ...stop, id: stop.id ?? newId() };
    // 只改文字時保留手動拖曳的順序；日期或時間變了才重新排位置
    const keep = old && old.date === row.date && old.startTime === row.startTime;
    commit({
        ...data,
        stops: keep ? data.stops.map((s) => (s.id === row.id ? row : s)) : placeStop(data.stops, row),
    });
}

export const removeStop = (id) => removeWhere((t, r) => t === "stops" && r.id === id);

export function reorderStop(tripId, date, from, to) {
    commit({ ...data, stops: moveStop(data.stops, tripId, date, from, to) });
}

export function saveJournal(tripId, date, text) {
    const old = data.journals.find((j) => j.tripId === tripId && j.date === date);
    commit({
        ...data,
        journals: old
            ? data.journals.map((j) => (j === old ? { ...j, text } : j))
            : [...data.journals, { id: newId(), tripId, date, text }],
    });
}

/** 回傳實際加入的數量 */
export function addItems(tripId, incoming) {
    const added = mergeItems(data.items.filter((i) => i.tripId === tripId), incoming, tripId);
    if (added.length) commit({ ...data, items: [...data.items, ...added] });
    return added.length;
}

export function setChecked(ids, checked) {
    const set = new Set(ids);
    commit({ ...data, items: data.items.map((i) => (set.has(i.id) ? { ...i, checked } : i)) });
}

export const removeItems = (ids) => {
    const set = new Set(ids);
    return removeWhere((t, r) => t === "items" && set.has(r.id));
};
