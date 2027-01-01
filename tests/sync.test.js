import test from "node:test";
import assert from "node:assert/strict";
import { emptyData } from "../src/lib/model.js";
import { createRemote, fromRow, toRow } from "../src/lib/remote.js";
import { countPending, emptyPending, syncOnce, trackChanges } from "../src/lib/sync.js";

const trip = (id, title = id) => ({ id, title, startDate: "2027-01-01", endDate: "2027-01-02", cover: 0 });
const item = (id, tripId = "t", text = id) => ({ id, tripId, text, category: "其他", checked: false });

function cloud() {
    const db = emptyData();
    const put = (t, rows) => { db[t] = [...db[t].filter((r) => !rows.some((x) => x.id === r.id)), ...structuredClone(rows)]; };
    const del = (t, rows) => { db[t] = db[t].filter((r) => !rows.some((x) => x.id === r.id)); };
    return {
        db,
        // 和真的資料庫一樣，每次都照 id 排序回傳
        fetchAll: async () => {
            const out = structuredClone(db);
            for (const t of ["trips", "stops", "items", "expenses"]) out[t].sort((x, y) => (x.id < y.id ? -1 : 1));
            return out;
        },
        push: async (p) => {
            put("trips", [...p.insertTrips, ...p.updateTrips]);
            for (const t in p.upserts) {
                for (const r of p.upserts[t]) assert.ok(db.trips.some((x) => x.id === r.tripId), "外鍵：旅程必須存在");
                put(t, p.upserts[t]);
            }
            for (const t in p.deletes) del(t, p.deletes[t]);
            del("trips", p.deleteTrips);
            for (const t of ["stops", "items", "journals", "expenses"]) db[t] = db[t].filter((r) => db.trips.some((x) => x.id === r.tripId));
        },
    };
}

function device(remote) {
    const d = {
        data: emptyData(), pending: emptyPending(),
        edit(patch) {
            const next = { ...d.data, ...patch(d.data) };
            d.pending = trackChanges(d.data, next, d.pending);
            d.data = next;
        },
        sync: (r = remote) => syncOnce(r, { get: () => ({ data: d.data, pending: d.pending }), set: (n) => Object.assign(d, n) }),
        items: () => d.data.items.map((i) => i.text).sort(),
    };
    return d;
}
const add = (...rows) => (x) => ({ items: [...x.items, ...rows] });
const rename = (id, text) => (x) => ({ items: x.items.map((i) => (i.id === id ? { ...i, text } : i)) });
const drop = (id) => (x) => ({ items: x.items.filter((i) => i.id !== id) });

async function pair() {
    const c = cloud();
    const [a, b] = [device(c), device(c)];
    a.edit(() => ({ trips: [trip("t")], items: [item("1"), item("2")] }));
    await a.sync();
    await b.sync();
    return { c, a, b };
}

test("新裝置拿到全部資料，待上傳清空", async () => {
    const { a, b } = await pair();
    assert.deepEqual(b.items(), ["1", "2"]);
    assert.equal(countPending(a.pending), 0);
});

test("兩台離線各改不同筆，兩邊都保留", async () => {
    const { a, b } = await pair();
    a.edit(rename("1", "A改"));
    b.edit(rename("2", "B改"));
    b.edit(add(item("3")));
    await a.sync(); await b.sync(); await a.sync();
    assert.deepEqual(a.items(), ["3", "A改", "B改"]);
    assert.deepEqual(b.items(), a.items());
});

test("別台刪掉的東西不會因為這台改過而復活", async () => {
    const { a, b } = await pair();
    a.edit(drop("1"));
    b.edit(rename("1", "改"));
    await a.sync(); await b.sync();
    assert.deepEqual(b.items(), ["2"]);
    assert.equal(countPending(b.pending), 0);
});

test("別台刪掉整趟旅程時，這台新增的東西不會卡住同步", async () => {
    const { a, b, c } = await pair();
    a.edit(() => ({ trips: [], items: [] }));
    b.edit(add(item("3")));
    await a.sync(); await b.sync();
    assert.deepEqual([b.data.trips.length, b.items().length, c.db.items.length, countPending(b.pending)], [0, 0, 0, 0]);
});

test("刪除同步後再復原，會重新建立", async () => {
    const { a, b } = await pair();
    const old = a.data;
    a.edit(() => ({ trips: [], items: [] }));
    await a.sync();
    a.edit(() => ({ trips: old.trips, items: old.items }));
    await a.sync(); await b.sync();
    assert.deepEqual(b.items(), ["1", "2"]);
});

test("上傳途中又修改，新的修改不會遺失", async () => {
    const { a, b, c } = await pair();
    a.edit(rename("1", "第一次"));
    await a.sync({ ...c, push: async (p) => { a.edit(rename("1", "第二次")); a.edit(add(item("9"))); a.edit(drop("2")); await c.push(p); } });
    assert.deepEqual(a.items(), ["9", "第二次"]);
    assert.equal(countPending(a.pending), 3);
    await a.sync(); await b.sync();
    assert.deepEqual(b.items(), ["9", "第二次"]);
});

test("上傳失敗時本機和待上傳都不變；已寫入但沒收到回應，重試也安全", async () => {
    const { a, c } = await pair();
    a.edit((x) => ({ trips: [...x.trips, trip("t2")], items: [...x.items, item("3", "t2")] }));
    await assert.rejects(a.sync({ ...c, push: async () => { throw new Error("斷線"); } }));
    assert.equal(countPending(a.pending), 2);
    await assert.rejects(a.sync({ ...c, push: async (p) => { await c.push(p); throw new Error("斷線"); } }));
    await a.sync();
    assert.equal(c.db.trips.length, 2);
    assert.deepEqual(a.items(), ["1", "2", "3"]);
    assert.equal(countPending(a.pending), 0);
});

test("欄位對應來回一致，舊資料缺欄位時補預設值", () => {
    const stop = { id: "s", tripId: "t", date: "2027-01-01", title: "x", location: "", lat: 1, lng: 2, placeId: "ChIJ_x", startTime: "09:00", endTime: "", note: "", sort: 3 };
    assert.deepEqual(fromRow("stops", toRow("stops", stop)), stop);
    assert.equal(toRow("stops", { id: "s" }).start_time, "");
    assert.equal(toRow("stops", { id: "s" }).place_id, null);
    assert.equal(fromRow("journals", { trip_id: "t", date: "2027-01-01", text: "a" }).id, "t_2027-01-01");
});

test("旅程目的地能存能讀，舊旅程沒有目的地也能上傳", () => {
    const t = { ...trip("t"), destination: "東京", destLat: 35.6, destLng: 139.7, destZoom: 9, rates: { JPY: 0.21 }, fund: { holder: "u", closed: false } };
    assert.deepEqual(fromRow("trips", { ...toRow("trips", t), former: {} }), { ...t, former: {} });
    assert.equal(toRow("trips", trip("t")).destination, "");
});

test("花費跟著同步；離開旅伴的名字只讀不寫", async () => {
    const { a, b } = await pair();
    const row = { id: "e", tripId: "t", title: "拉麵", amount: 10, currency: "JPY", payer: "u", split: ["u"], shares: { u: 10 }, date: "2027-01-01" };
    b.edit(() => ({ expenses: [row] }));
    await b.sync(); await a.sync();
    assert.deepEqual(a.data.expenses, [row]);
    assert.deepEqual(fromRow("expenses", toRow("expenses", { ...row, category: "餐飲", createdAt: "x" })), { ...row, category: "餐飲", createdAt: "x" });
    assert.equal("former" in toRow("trips", { ...trip("t"), former: { u: "n" } }), false);
    assert.deepEqual(toRow("trips", trip("t")).rates, {});
});

test("行李區分個人與共用", () => {
    assert.equal(toRow("items", item("1"), "me").user_id, "me");
    assert.equal(toRow("items", { ...item("1"), shared: true }, "me").user_id, null);
    assert.equal(fromRow("items", { user_id: null }).shared, true);
    assert.equal(fromRow("items", { user_id: "me" }).shared, false);
});

test("被移出旅程後，本機的旅程和未上傳修改都清掉，不會卡住", async () => {
    const { a, b, c } = await pair();
    b.edit((x) => ({ trips: x.trips.map((t) => ({ ...t, title: "改" })), items: [...x.items, item("3")] }));
    const outside = { ...c, fetchAll: async () => emptyData() };
    await b.sync(outside);
    assert.deepEqual([b.data.trips.length, b.items().length, countPending(b.pending)], [0, 0, 0]);
    assert.equal(a.data.trips[0].title, "t");
});

test("超過 1000 筆會分頁抓完", async () => {
    const rows = Array.from({ length: 2300 }, (_, i) => ({ id: String(i), trip_id: "t", text: "x" }));
    const client = {
        from: (t) => {
            const q = { select: () => q, order: () => q, range: async (a, b) => ({ data: t === "items" ? rows.slice(a, b + 1) : [], error: null }) };
            return q;
        },
    };
    assert.equal((await createRemote(client).fetchAll()).items.length, 2300);
});

test("打勾或新增後同步，清單順序不會跳動", async () => {
    const { a } = await pair();
    a.edit(add(item("0")));
    const order = () => a.data.items.map((i) => i.id).join();
    assert.equal(order(), "1,2,0");
    await a.sync();
    assert.equal(order(), "1,2,0", "新增的留在最後");
    a.edit((x) => ({ items: x.items.map((i) => (i.id === "1" ? { ...i, checked: true } : i)) }));
    await a.sync();
    assert.equal(order(), "1,2,0", "打勾後上傳");
    await a.sync();
    assert.equal(order(), "1,2,0", "再同步一次");
    assert.equal(a.data.items[0].checked, true);
});

test("旅伴新增的東西接在後面，不會打亂原本的順序", async () => {
    const { a, b } = await pair();
    b.edit(add(item("0")));
    await b.sync();
    await a.sync();
    assert.deepEqual(a.data.items.map((i) => i.id), ["1", "2", "0"]);
});
