// 資料一律先存在本機（離線也能用），登入後再與 Supabase 同步
import { useSyncExternalStore } from "react";
import {
    TABLES, emptyData, journalId, mergeItems, migrateLegacy, moveStop, newId, placeStop,
} from "./model.js";
import { clearDrafts } from "./drafts.js";
import { disablePush, resumePush } from "./push.js";
import { createRemote } from "./remote.js";
import { supabase } from "./supabase.js";
import { countPending, emptyPending, syncOnce, trackChanges } from "./sync.js";
import { showToast } from "./toast.js";

const KEY = "travel_time_v1";
const USER_KEY = "travel_time_user";
const SYNCED_KEY = "travel_time_synced"; // 這個帳號在這台裝置上已經抓過資料
const SYNC_DELAY = 1000;
const RETRY_DELAY = 30000;

const remote = supabase && createRemote(supabase, () => user.id);
const listeners = new Set();
let user = readJSON(USER_KEY); // { id, email, name, picture }，名字和頭像是 Google 的；離線時登入憑證可能過期，仍要能看自己的資料
let { data, pending } = load(user);
let status = "idle"; // idle | syncing | offline | auth（要重新登入） | error
// 從 Google 登入回來，網址會帶 code，要等它換成登入狀態
let signingIn = Boolean(supabase) && new URLSearchParams(window.location.search).has("code");
let account = makeAccount();

// ---------- 本機儲存 ----------

function readJSON(key) {
    try {
        return JSON.parse(localStorage.getItem(key));
    } catch (err) {
        console.error(`讀取 ${key} 失敗`, err);
        return null;
    }
}

function write(key, value) {
    try {
        localStorage.setItem(key, JSON.stringify(value));
        return true;
    } catch (err) {
        console.error("儲存失敗", err);
        showToast("無法儲存，瀏覽器空間可能已滿或處於私密模式");
        return false;
    }
}

// 每個帳號各存一份，沒登入時用原本的 key
function storageKey(u) {
    return u ? `${KEY}:${u.id}` : KEY;
}

function load(u) {
    const saved = readJSON(storageKey(u));
    if (saved?.version === 1) {
        const { pending: p, ...rest } = saved;
        const d = { ...emptyData(), ...rest };
        d.journals = d.journals.map((j) => ({ ...j, id: journalId(j.tripId, j.date) }));
        return { data: d, pending: { ...emptyPending(), ...p } };
    }
    if (u) return { data: emptyData(), pending: emptyPending() };
    // 舊版的 key 只讀不刪，當作備份
    const migrated = migrateLegacy({
        markers: readJSON("travel_markers"),
        items: readJSON("packing_items"),
        notes: readJSON("travel_notes"),
    });
    if (migrated.trips.length) write(KEY, migrated);
    return { data: migrated, pending: emptyPending() };
}

function makeAccount() {
    return { user: withProfile(user), status, waiting: countPending(pending), loading: loadingReason() };
}

/** 自訂的名字和頭像優先，沒設定就用 Google 的 */
function withProfile(u) {
    if (!u) return null;
    const mine = data.profiles.find((p) => p.userId === u.id);
    return { ...u, googleName: u.name, name: mine?.name || u.name, avatar: mine?.avatar ?? "", picture: u.picture ?? "" };
}

/** 還不知道有沒有旅程時的原因：signin | first；其他情況為 null */
function loadingReason() {
    if (signingIn) return "signin";
    const waiting = status === "idle" || status === "syncing";
    return user && remote && waiting && localStorage.getItem(SYNCED_KEY) !== user.id ? "first" : null;
}

function emit() {
    account = makeAccount();
    listeners.forEach((fn) => fn());
}

function apply(next) {
    ({ data, pending } = next);
    const saved = write(storageKey(user), { ...data, pending });
    emit();
    return saved;
}

function commit(next) {
    apply({ data: next, pending: user ? trackChanges(data, next, pending) : pending });
    scheduleSync(SYNC_DELAY);
}

// 同一瀏覽器開兩個分頁時保持一致，避免互相覆蓋
window.addEventListener("storage", (e) => {
    if (e.key === USER_KEY) window.location.reload();
    if (e.key !== storageKey(user)) return;
    ({ data, pending } = load(user));
    emit();
});

function subscribe(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
}

export const useData = () => useSyncExternalStore(subscribe, () => data);
export const useAccount = () => useSyncExternalStore(subscribe, () => account);
export const canSignIn = Boolean(supabase);

// ---------- 同步 ----------

let timer;
let running = null;
let again = false;
let channel = null;

function scheduleSync(delay) {
    if (!user || !remote) return;
    clearTimeout(timer);
    timer = setTimeout(syncNow, delay);
}

/** 立即同步；已經在同步時，等那一次結束後會自動再跑一次 */
export function syncNow() {
    if (!user || !remote) return Promise.resolve();
    if (running) again = true;
    else running = runSync();
    return running;
}

/** 確保目前的修改都已上傳，回傳是否成功 */
export async function flushChanges() {
    if (countPending(pending)) await syncNow();
    if (countPending(pending)) await syncNow();
    return countPending(pending) === 0;
}

/** 旅伴一改就通知這裡更新 */
function listenForChanges() {
    if (channel) return;
    channel = supabase.channel("travel-time")
        .on("postgres_changes", { event: "*", schema: "public" }, () => scheduleSync(400))
        .subscribe();
}

async function runSync() {
    clearTimeout(timer);
    const uid = user.id;
    status = "syncing";
    emit();
    let result = "idle";
    try {
        const { data: auth } = await supabase.auth.getSession();
        if (auth.session?.user.id !== uid) {
            result = navigator.onLine ? "auth" : "offline";
        } else {
            await syncOnce(remote, {
                get: () => {
                    if (user?.id !== uid) throw new Error("帳號已切換");
                    return { data, pending };
                },
                set: (next) => { if (user?.id === uid) apply(next); },
            });
            if (user?.id === uid) localStorage.setItem(SYNCED_KEY, uid);
        }
    } catch (err) {
        console.error("同步失敗", err);
        // 資料庫回報的錯誤會有代碼，沒有代碼的是連不上
        result = err.code ? "error" : "offline";
    }
    running = null;
    status = result;
    emit();
    if (again) {
        again = false;
        scheduleSync(0);
    } else if (result === "offline" || result === "error") {
        scheduleSync(RETRY_DELAY);
    }
}

window.addEventListener("online", () => scheduleSync(0));
document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") scheduleSync(0);
});

// ---------- 登入 ----------

let refreshed = null; // 這次打開已經更新過頭像的帳號

function enter(authUser) {
    const next = {
        id: authUser.id,
        email: authUser.email ?? "",
        name: authUser.user_metadata?.full_name || authUser.email?.split("@")[0] || "",
        picture: authUser.user_metadata?.avatar_url ?? authUser.user_metadata?.picture ?? "",
    };
    if (user?.id !== next.id) {
        const local = user ? null : data;
        if (!write(USER_KEY, next)) return;
        user = next;
        ({ data, pending } = load(user));
        if (local?.trips.length) adopt(local);
    } else if (user.name !== next.name || user.picture !== next.picture) {
        write(USER_KEY, next);
        user = next;
    }
    emit();
    scheduleSync(0);
    listenForChanges();
    if (refreshed !== next.id) {
        refreshed = next.id;
        resumePush(next.id);
        // 讓旅伴看到最新的 Google 頭像；失敗不影響使用，下次打開再試
        remote.saveProfile().catch((err) => console.error("更新 Google 頭像失敗", err));
    }
}

/** 存自己的名字和頭像（要連網）。空字串代表改回 Google 的 */
export async function saveProfile(name, avatar) {
    const uid = user.id;
    const saved = await remote.saveProfile(name, avatar);
    if (user?.id !== uid) return;
    const shown = saved.name || user.name;
    apply({
        data: {
            ...data,
            profiles: [...data.profiles.filter((p) => p.userId !== uid), saved],
            members: data.members.map((m) => (m.userId === uid ? { ...m, name: shown } : m)),
        },
        pending,
    });
}

/** 把登入前在這台裝置建立的旅程併進帳號，並留一份備份 */
function adopt(local) {
    const next = { ...data };
    for (const t of TABLES) {
        const ids = new Set(data[t].map((r) => r.id));
        next[t] = [...data[t], ...local[t].filter((r) => !ids.has(r.id))];
    }
    if (!apply({ data: next, pending: trackChanges(data, next, pending) })) return;
    if (write(`travel_time_backup_${Date.now()}`, local)) write(KEY, emptyData());
    showToast(`已把這台裝置的 ${local.trips.length} 趟旅程加入你的帳號`);
}

export async function signIn() {
    const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo: `${window.location.origin}/` },
    });
    if (error) showToast("無法開啟 Google 登入，請稍後再試");
}

export async function signOut() {
    await syncNow();
    if (countPending(pending)) {
        showToast("還有變更沒上傳，連上網路同步後再登出");
        return false;
    }
    await disablePush();
    await supabase.removeAllChannels();
    channel = null;
    const { error } = await supabase.auth.signOut({ scope: "local" });
    if (error) {
        showToast("登出失敗，請確認網路後再試");
        return false;
    }
    localStorage.removeItem(storageKey(user));
    localStorage.removeItem(USER_KEY);
    localStorage.removeItem(SYNCED_KEY);
    clearDrafts();
    user = null;
    status = "idle";
    ({ data, pending } = load(null));
    emit();
    return true;
}

if (supabase) {
    const failed = new URLSearchParams(window.location.search).get("error_description");
    if (failed) {
        console.error("登入失敗", failed);
        showToast("登入沒有完成，請再試一次");
        window.history.replaceState(null, "", window.location.pathname);
    }
    // 萬一登入一直沒有回應，不要卡在載入畫面
    if (signingIn) {
        setTimeout(() => {
            signingIn = false;
            emit();
        }, 15000);
    }
    supabase.auth.onAuthStateChange((event, session) => {
        // 在這個 callback 裡直接呼叫 supabase 會卡死，所以延後執行
        if (session && event !== "TOKEN_REFRESHED") {
            setTimeout(() => {
                signingIn = false;
                enter(session.user);
            }, 0);
            return;
        }
        if (signingIn) {
            signingIn = false;
            emit();
        }
        if (user) scheduleSync(0);
    });
}

// ---------- 修改資料 ----------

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
            : [...data.journals, { id: journalId(tripId, date), tripId, date, text }],
    });
}

/** 存一筆花費；rates 有值時一起更新旅程的匯率 */
export function saveExpense(expense, rates = null) {
    const row = { ...expense, id: expense.id ?? newId(), createdAt: expense.createdAt ?? new Date().toISOString() };
    // 沒登入時沒有使用者 id，留空代表旅程建立者自己
    if (row.payer === "me") Object.assign(row, { payer: null, split: [] });
    const exists = data.expenses.some((e) => e.id === row.id);
    commit({
        ...data,
        expenses: exists ? data.expenses.map((e) => (e.id === row.id ? row : e)) : [...data.expenses, row],
        trips: rates ? data.trips.map((t) => (t.id === row.tripId ? { ...t, rates: { ...t.rates, ...rates } } : t)) : data.trips,
    });
    return row.id;
}

export const removeExpense = (id) => removeWhere((t, r) => t === "expenses" && r.id === id);

/** 回傳實際加入的數量 */
export function addItems(tripId, incoming, shared = false) {
    const existing = data.items.filter((i) => i.tripId === tripId && Boolean(i.shared) === shared);
    const added = mergeItems(existing, incoming, tripId, shared);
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
