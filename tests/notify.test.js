import test from "node:test";
import assert from "node:assert/strict";
import zoneAt from "@photostructure/tz-lookup";

// 這個檔案是給 Supabase（Deno）跑的，測試時只需要它不要真的啟動伺服器
globalThis.Deno = { serve() {}, env: { get() {} } };
const { reminders } = await import("../supabase/functions/notify/index.ts");

const TOKYO = { lat: 35.68, lng: 139.76 };
const NEW_YORK = { lat: 40.71, lng: -74 };
const row = (over = {}) => ({
    trip: { id: "t", title: "東京", start: "2027-01-10", lat: null, lng: null },
    device: { endpoint: "e", zone: "Asia/Taipei" }, mine: 0, shared: 0, stops: [], ...over,
});
const stop = (over = {}) => ({ date: "2027-01-10", title: "淺草寺", time: "10:00", lat: null, lng: null, ...over });
const at = (r, time) => reminders([r], zoneAt, Date.parse(time)).map((x) => x.message.body);

test("出發前一晚八點到十一點，依手機時區提醒行李", () => {
    const r = row({ mine: 3, shared: 2 });
    assert.deepEqual(at(r, "2027-01-09T19:59:00+08:00"), []);
    assert.deepEqual(at(r, "2027-01-09T20:00:00+08:00"), ["明天出發！還有 3 樣行李沒收，共用的還有 2 樣沒收"]);
    assert.deepEqual(at(r, "2027-01-09T23:00:00+08:00"), []);
    assert.deepEqual(at(r, "2027-01-08T20:00:00+08:00"), []);
    const abroad = row({ mine: 1, device: { endpoint: "e", zone: "America/New_York" } });
    assert.deepEqual(at(abroad, "2027-01-09T20:00:00+08:00"), []);
    assert.deepEqual(at(abroad, "2027-01-09T20:00:00-05:00"), ["明天出發！還有 1 樣行李沒收"]);
});

test("只剩共用的沒收也提醒；都收好了就不吵", () => {
    assert.deepEqual(at(row({ shared: 1 }), "2027-01-09T20:00:00+08:00"), ["明天出發！共用的還有 1 樣沒收"]);
    assert.deepEqual(at(row(), "2027-01-09T20:00:00+08:00"), []);
});

test("早上看第一站當地的時區，不看手機最後回報的", () => {
    const r = row({ stops: [stop({ ...NEW_YORK, title: "中央公園" })] });
    assert.deepEqual(at(r, "2027-01-10T08:00:00+08:00"), []);
    assert.deepEqual(at(r, "2027-01-10T08:00:00-05:00"), ["今天第一站：10:00 中央公園"]);
    assert.deepEqual(at(r, "2027-01-10T11:00:00-05:00"), []);
});

test("第一站沒有座標時用目的地，都沒有才用手機時區", () => {
    const trip = { ...row().trip, ...TOKYO };
    assert.equal(at(row({ trip, stops: [stop()] }), "2027-01-10T08:00:00+09:00").length, 1);
    assert.equal(at(row({ stops: [stop()] }), "2027-01-10T08:00:00+09:00").length, 0);
    assert.equal(at(row({ stops: [stop()] }), "2027-01-10T08:00:00+08:00").length, 1);
});

test("第一站很早時提前一小時，最早五點；沒填時間就八點", () => {
    const early = row({ stops: [stop({ time: "07:30" })] });
    assert.equal(at(early, "2027-01-10T06:29:00+08:00").length, 0);
    assert.equal(at(early, "2027-01-10T06:30:00+08:00").length, 1);
    const night = row({ stops: [stop({ time: "00:30" })] });
    assert.equal(at(night, "2027-01-10T04:59:00+08:00").length, 0);
    assert.equal(at(night, "2027-01-10T05:00:00+08:00").length, 1);
    assert.deepEqual(at(row({ stops: [stop({ time: "" })] }), "2027-01-10T08:00:00+08:00"), ["今天第一站：淺草寺"]);
});

test("時區沒有回報或看不懂時當作台灣", () => {
    for (const zone of [null, "Mars/Base"]) {
        assert.equal(at(row({ mine: 1, device: { endpoint: "e", zone } }), "2027-01-09T20:00:00+08:00").length, 1);
    }
});
