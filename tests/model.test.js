import test from "node:test";
import assert from "node:assert/strict";
import { eachDay, toISODate } from "../src/lib/date.js";
import {
    emptyData, mergeItems, migrateLegacy, moveStop, nextStop, ownsTrip, placeStop, stopsOfDay, tripDates, tripStatus, visibleDates,
} from "../src/lib/model.js";

const D = "2026-03-14";
const stop = (id, startTime = "") => ({ id, tripId: "t", date: D, title: id, startTime });
const order = (stops) => stopsOfDay(stops, "t", D).map((s) => s.id).join("");

test("日期用本地時區，清晨不會變成前一天", () => {
    assert.equal(toISODate(new Date(2026, 2, 14, 0, 30)), D);
    assert.deepEqual(eachDay("2026-02-27", "2026-03-01"), ["2026-02-27", "2026-02-28", "2026-03-01"]);
});

test("有時間的依時間插入，沒時間的維持加入時的位置", () => {
    let s = [];
    for (const x of [stop("b", "12:00"), stop("d"), stop("a", "09:00"), stop("c", "15:00")]) s = placeStop(s, x);
    assert.equal(order(s), "abdc");
});

test("手動移動順序，超出範圍不動作", () => {
    let s = [];
    for (const x of ["a", "b", "c"]) s = placeStop(s, stop(x));
    assert.equal(order(moveStop(s, "t", D, 0, 2)), "bca");
    assert.equal(order(moveStop(s, "t", D, 2, 0)), "cab");
    assert.equal(moveStop(s, "t", D, 0, 3), s);
});

test("縮短旅程後，範圍外有內容的日子仍會列出", () => {
    const trip = { id: "t", startDate: "2026-03-10", endDate: "2026-03-11" };
    const data = { ...emptyData(), stops: [stop("a")] };
    assert.deepEqual(tripDates(trip, data), ["2026-03-10", "2026-03-11", D]);
});

test("很長的旅程只列有內容的日子", () => {
    const trip = { id: "t", startDate: "2026-01-01", endDate: "2026-12-31" };
    const data = { ...emptyData(), stops: [stop("a")] };
    assert.deepEqual(visibleDates(trip, data, "2026-01-01"), ["2026-01-01", D]);
});

test("旅程狀態", () => {
    const trip = { startDate: "2026-03-10", endDate: "2026-03-12" };
    assert.equal(tripStatus(trip, "2026-03-07").label, "還有 3 天");
    assert.equal(tripStatus(trip, "2026-03-12").label, "旅行中・第 3 天");
    assert.equal(tripStatus(trip, "2026-03-13").kind, "past");
});

test("下一站：看結束時間，跨日不算結束，沒時間的墊後", () => {
    const at = (h, m = 0) => new Date(2026, 2, 14, h, m);
    const list = [{ ...stop("a", "09:00"), endTime: "11:00" }, stop("b"), stop("c", "14:00"), { ...stop("d", "22:00"), endTime: "01:00" }];
    assert.equal(nextStop(list, at(10)).id, "a");
    assert.equal(nextStop(list, at(12)).id, "c");
    assert.equal(nextStop(list, at(23)).id, "d");
    assert.equal(nextStop(list.slice(0, 3), at(20)).id, "b");
    assert.equal(nextStop(list.slice(0, 1), at(20)), null);
});

test("行李合併不重複、一律未勾選", () => {
    const added = mergeItems([{ text: "護照" }], [
        { text: "護照", category: "證件" },
        { text: "傘", category: "不存在", checked: true },
        { text: "傘", category: "其他" },
    ], "t");
    assert.equal(added.length, 1);
    assert.equal(added[0].category, "其他");
    assert.equal(added[0].checked, false);
});

test("舊資料匯入：一筆都不能少", () => {
    const ts = new Date(2026, 2, 15, 9).getTime();
    const d = migrateLegacy({
        markers: [
            { id: 1, position: [24.1, 120.6], text: "晚餐", date: D, startTime: "18:00", endTime: "19:00", location: "夜市", timestamp: 1 },
            { id: 2, position: [24.2, 120.7], text: "早餐", date: D, time: "08:00", timestamp: 2 },
        ],
        items: [{ id: 1, text: "護照", checked: true, category: "證件" }],
        notes: [{ id: 2, text: "第二則", timestamp: ts + 1 }, { id: 1, text: "第一則", timestamp: ts }],
    }, "2026-12-30");
    assert.equal(d.trips.length, 1);
    assert.equal(d.trips[0].startDate, D);
    assert.equal(d.trips[0].endDate, "2026-03-15");
    const day = stopsOfDay(d.stops, d.trips[0].id, D);
    assert.deepEqual(day.map((s) => [s.title, s.startTime, s.lat]), [["早餐", "08:00", 24.2], ["晚餐", "18:00", 24.1]]);
    assert.equal(d.items[0].checked, true);
    assert.equal(d.journals[0].text, "第一則\n\n第二則");
});

test("沒有舊資料或資料損壞時不建立旅程", () => {
    assert.equal(migrateLegacy({}).trips.length, 0);
    assert.equal(migrateLegacy({ markers: "x", items: [null], notes: null }).trips.length, 0);
});

test("只有建立者能刪除旅程；還沒同步過的一定是自己的", () => {
    const data = { ...emptyData(), members: [{ tripId: "t", userId: "a", role: "owner" }, { tripId: "t", userId: "b", role: "editor" }] };
    assert.equal(ownsTrip(data, "t", "a"), true);
    assert.equal(ownsTrip(data, "t", "b"), false);
    assert.equal(ownsTrip(data, "t", undefined), false);
    assert.equal(ownsTrip(data, "new", undefined), true);
});
