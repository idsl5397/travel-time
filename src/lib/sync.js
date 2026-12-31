// 同步規則（純邏輯，不碰網路和瀏覽器，方便測試）
// 本機永遠先存好，再把「待上傳」的變更送到雲端；同一筆資料兩邊都改時，後上傳的為準
import { TABLES } from "./model.js";

const CHILDREN = TABLES.filter((t) => t !== "trips");
export const emptyPending = () => Object.fromEntries(TABLES.map((t) => [t, {}]));
export const countPending = (p) => TABLES.reduce((n, t) => n + Object.keys(p[t]).length, 0);

const byId = (rows) => new Map(rows.map((r) => [r.id, r]));

/** 比較前後兩版資料，記下哪些列要上傳。每次變更都是新物件，用來判斷上傳期間有沒有再被改過 */
export function trackChanges(prev, next, pending) {
    const out = {};
    for (const t of TABLES) {
        out[t] = { ...pending[t] };
        if (prev[t] === next[t]) continue;
        const before = byId(prev[t]);
        for (const row of next[t]) {
            const old = before.get(row.id);
            before.delete(row.id);
            if (old === row) continue;
            const isNew = !old || pending[t][row.id]?.op === "insert";
            out[t][row.id] = { op: isNew ? "insert" : "update" };
        }
        for (const id of before.keys()) out[t][id] = { op: "delete" };
    }
    return out;
}

/** 以雲端為底，疊上本機還沒上傳的變更。沿用本機目前的順序，別處新增的接在後面，畫面才不會跳動 */
export function merge(remote, local, pending) {
    const out = {};
    for (const t of TABLES) {
        const there = byId(remote[t]);
        const here = byId(local[t]);
        out[t] = [
            ...local[t].map((r) => (pending[t][r.id] ? r : there.get(r.id))).filter(Boolean),
            ...remote[t].filter((r) => !here.has(r.id) && !pending[t][r.id]),
        ];
    }
    const trips = byId(out.trips);
    for (const t of CHILDREN) out[t] = out[t].filter((r) => trips.has(r.tripId));
    return out;
}

/** 別的裝置已經刪掉的東西，不要因為這裡改過就把它復活 */
function dropDeletedElsewhere(remote, local, pending) {
    const out = {};
    const trips = byId(remote.trips);
    out.trips = Object.fromEntries(Object.entries(pending.trips)
        .filter(([id, p]) => p.op !== "update" || trips.has(id)));
    for (const t of CHILDREN) {
        const there = byId(remote[t]);
        const here = byId(local[t]);
        out[t] = Object.fromEntries(Object.entries(pending[t]).filter(([id, p]) => {
            if (p.op === "delete") return there.has(id);
            if (p.op === "update" && !there.has(id)) return false;
            const tripId = here.get(id)?.tripId;
            return trips.has(tripId) || out.trips[tripId]?.op === "insert";
        }));
    }
    return out;
}

function planPush(remote, local, pending) {
    const onServer = byId(remote.trips);
    const pick = (t, op) => local[t].filter((r) => op(pending[t][r.id]?.op));
    const removed = (t) => remote[t].filter((r) => pending[t][r.id]?.op === "delete");
    const saved = pick("trips", (op) => op && op !== "delete");
    return {
        insertTrips: saved.filter((r) => !onServer.has(r.id)),
        updateTrips: saved.filter((r) => onServer.has(r.id)),
        upserts: Object.fromEntries(CHILDREN.map((t) => [t, pick(t, (op) => op && op !== "delete")])),
        // 整趟旅程被刪時，底下的資料由資料庫一起刪
        deletes: Object.fromEntries(CHILDREN.map((t) => [
            t, removed(t).filter((r) => pending.trips[r.tripId]?.op !== "delete"),
        ])),
        deleteTrips: removed("trips"),
    };
}

/** 抓雲端 → 上傳待處理的變更 → 合併。中途失敗時待上傳清單不變，下次重來是安全的 */
export async function syncOnce(remote, store) {
    const server = await remote.fetchAll();
    const start = store.get();
    const pushing = dropDeletedElsewhere(server, start.data, start.pending);
    await remote.push(planPush(server, start.data, pushing));

    const now = store.get();
    const left = {};
    for (const t of TABLES) {
        left[t] = Object.fromEntries(Object.entries(now.pending[t])
            .filter(([id, p]) => start.pending[t][id] !== p));
    }
    const pushed = merge(server, start.data, pushing);
    store.set({ data: { ...now.data, ...merge(pushed, now.data, left), members: server.members ?? [], profiles: server.profiles ?? [] }, pending: left });
}
