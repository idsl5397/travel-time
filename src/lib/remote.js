// 與 Supabase 資料表的對應和讀寫
import { journalId } from "./model.js";

const COLUMNS = {
    trips: {
        id: "id", title: "title", startDate: "start_date", endDate: "end_date", cover: "cover",
        destination: "destination", destLat: "dest_lat", destLng: "dest_lng", destZoom: "dest_zoom",
    },
    stops: {
        id: "id", tripId: "trip_id", date: "date", title: "title", location: "location", lat: "lat", lng: "lng",
        startTime: "start_time", endTime: "end_time", note: "note", sort: "sort",
    },
    items: { id: "id", tripId: "trip_id", text: "text", category: "category", checked: "checked" },
    journals: { tripId: "trip_id", date: "date", text: "text" },
};
const DEFAULTS = {
    trips: { cover: 0, destination: "", destLat: null, destLng: null, destZoom: null },
    stops: { location: "", lat: null, lng: null, startTime: "", endTime: "", note: "", sort: 0 },
    items: { category: "其他", checked: false },
    journals: { text: "" },
};
const PAGE = 1000; // Supabase 一次最多回 1000 筆
const CHUNK = 100;

export const toRow = (table, obj) => Object.fromEntries(
    Object.entries(COLUMNS[table]).map(([k, col]) => [col, obj[k] ?? DEFAULTS[table][k]]),
);

export function fromRow(table, row) {
    const obj = Object.fromEntries(Object.entries(COLUMNS[table]).map(([k, col]) => [k, row[col]]));
    if (table === "journals") obj.id = journalId(obj.tripId, obj.date);
    return obj;
}

async function ok(query) {
    const { data, error } = await query;
    if (error) throw Object.assign(new Error(error.message), { code: error.code });
    return data;
}

const chunks = (rows) => Array.from({ length: Math.ceil(rows.length / CHUNK) }, (_, i) => rows.slice(i * CHUNK, (i + 1) * CHUNK));

export function createRemote(client) {
    const fetchTable = async (table) => {
        const rows = [];
        for (;;) {
            let q = client.from(table).select(Object.values(COLUMNS[table]).join(","));
            q = table === "journals" ? q.order("trip_id").order("date") : q.order("id");
            const page = await ok(q.range(rows.length, rows.length + PAGE - 1));
            rows.push(...page);
            if (page.length < PAGE) return rows.map((r) => fromRow(table, r));
        }
    };

    return {
        async fetchAll() {
            const [trips, stops, items, journals] = await Promise.all(
                ["trips", "stops", "items", "journals"].map(fetchTable),
            );
            return { trips, stops, items, journals };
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
                    await ok(client.from(table).upsert(part.map((r) => toRow(table, r)), { onConflict }));
                }
            }
            for (const table of ["stops", "items"]) {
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
