// 與 Supabase 資料表的對應和讀寫
import { TABLES, journalId } from "./model.js";

const COLUMNS = {
    trips: {
        id: "id", title: "title", startDate: "start_date", endDate: "end_date", cover: "cover",
        destination: "destination", destLat: "dest_lat", destLng: "dest_lng", destZoom: "dest_zoom",
        rates: "rates", former: "former", fund: "fund",
    },
    stops: {
        id: "id", tripId: "trip_id", date: "date", title: "title", location: "location", lat: "lat", lng: "lng", placeId: "place_id",
        startTime: "start_time", endTime: "end_time", note: "note", sort: "sort",
    },
    items: { id: "id", tripId: "trip_id", text: "text", category: "category", checked: "checked" },
    members: { tripId: "trip_id", userId: "user_id", role: "role", name: "name" },
    profiles: { userId: "user_id", name: "name", avatar: "avatar", picture: "picture" },
    expenses: {
        id: "id", tripId: "trip_id", title: "title", category: "category", amount: "amount", currency: "currency",
        payer: "payer", split: "split", shares: "shares", date: "date", createdAt: "created_at",
    },
    journals: { tripId: "trip_id", date: "date", text: "text" },
};
const DEFAULTS = {
    trips: { cover: 0, destination: "", destLat: null, destLng: null, destZoom: null, rates: {}, fund: null },
    stops: { location: "", lat: null, lng: null, placeId: null, startTime: "", endTime: "", note: "", sort: 0 },
    items: { category: "其他", checked: false, shared: false },
    expenses: { category: "其他", currency: "TWD", payer: null, split: [], shares: null },
    journals: { text: "" },
};
// 資料表名稱與排序欄位（分頁需要固定順序）
const SOURCE = { members: "trip_members" };
const ORDER = { journals: ["trip_id", "date"], members: ["trip_id", "user_id"], profiles: ["user_id"] };
const PAGE = 1000; // Supabase 一次最多回 1000 筆
const CHUNK = 100;

export function toRow(table, obj, userId) {
    const row = Object.fromEntries(
        Object.entries(COLUMNS[table]).map(([k, col]) => [col, obj[k] ?? DEFAULTS[table][k]]),
    );
    if (table === "trips") delete row.former; // 只由資料庫寫入
    // 行李的 user_id 為空代表共用
    if (table === "items") row.user_id = obj.shared ? null : userId;
    return row;
}

export function fromRow(table, row) {
    const obj = Object.fromEntries(Object.entries(COLUMNS[table]).map(([k, col]) => [k, row[col]]));
    if (table === "items") obj.shared = row.user_id === null;
    if (table === "journals") obj.id = journalId(obj.tripId, obj.date);
    return obj;
}

async function ok(query) {
    const { data, error } = await query;
    if (error) throw Object.assign(new Error(error.message), { code: error.code });
    return data;
}

const chunks = (rows) => Array.from({ length: Math.ceil(rows.length / CHUNK) }, (_, i) => rows.slice(i * CHUNK, (i + 1) * CHUNK));

export function createRemote(client, getUserId) {
    const fetchTable = async (table) => {
        const rows = [];
        for (;;) {
            const columns = Object.values(COLUMNS[table]);
            if (table === "items") columns.push("user_id");
            let q = client.from(SOURCE[table] ?? table).select(columns.join(","));
            for (const col of ORDER[table] ?? ["id"]) q = q.order(col);
            const page = await ok(q.range(rows.length, rows.length + PAGE - 1));
            rows.push(...page);
            if (page.length < PAGE) return rows.map((r) => fromRow(table, r));
        }
    };

    return {
        /** null 代表不變；兩個都不給時只更新 Google 頭像 */
        async saveProfile(name = null, avatar = null) {
            return fromRow("profiles", await ok(client.rpc("save_profile", { p_name: name, p_avatar: avatar })));
        },
        async fetchAll() {
            const names = [...TABLES, "members", "profiles"];
            const tables = await Promise.all(names.map(fetchTable));
            return Object.fromEntries(names.map((t, i) => [t, tables[i]]));
        },
        async push({ insertTrips, updateTrips, upserts, deletes, deleteTrips }) {
            if (insertTrips.length) await ok(client.from("trips").insert(insertTrips.map((r) => toRow("trips", r))));
            for (const trip of updateTrips) {
                const { id, ...rest } = toRow("trips", trip);
                await ok(client.from("trips").update(rest).eq("id", id));
            }
            for (const [table, rows] of Object.entries(upserts)) {
                const onConflict = table === "journals" ? "trip_id,date" : "id";
                for (const part of chunks(rows)) {
                    await ok(client.from(table).upsert(part.map((r) => toRow(table, r, getUserId())), { onConflict }));
                }
            }
            for (const table of ["stops", "items", "expenses"]) {
                for (const part of chunks(deletes[table])) {
                    await ok(client.from(table).delete().in("id", part.map((r) => r.id)));
                }
            }
            for (const j of deletes.journals) {
                await ok(client.from("journals").delete().eq("trip_id", j.tripId).eq("date", j.date));
            }
            for (const part of chunks(deleteTrips)) {
                await ok(client.from("trips").delete().in("id", part.map((r) => r.id)));
            }
        },
    };
}
