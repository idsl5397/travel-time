import test from "node:test";
import assert from "node:assert/strict";
import { departureTime, directionsUrl, distance, formatDistance, formatDuration, legKey, legUrl, legsOf, suggestMode, timeProblem } from "../src/lib/legs.js";
import { zonedTime } from "../src/lib/date.js";

const at = (lat, lng, more) => ({ lat, lng, ...more });
const [taipei, tower101] = [at(25.0478, 121.517), at(25.0339, 121.5645)];

test("距離和時間寫成好讀的文字", () => {
    assert.deepEqual([4, 847, 999, 1234, 15600].map(formatDistance), ["10 公尺", "850 公尺", "1.0 公里", "1.2 公里", "16 公里"]);
    assert.deepEqual([10e3, 720e3, 3600e3, 5114e3].map(formatDuration), ["1 分", "12 分", "1 小時", "1 小時 25 分"]);
});

test("依距離建議步行或開車", () => {
    assert.ok(Math.abs(distance(taipei, tower101) - 5030) < 60);
    assert.equal(suggestMode(legsOf([taipei, at(25.05, 121.52), at(25.053, 121.525)])), "walk");
    assert.equal(suggestMode(legsOf([taipei, at(25.05, 121.52), tower101])), "drive");
});

test("當地時間換算正確，日光節約時間也對", () => {
    const iso = (...a) => new Date(zonedTime(...a)).toISOString();
    assert.equal(iso("2027-01-01", "10:00", "Asia/Tokyo"), "2027-01-01T01:00:00.000Z");
    assert.equal(iso("2027-01-01", "00:30", "Asia/Taipei"), "2026-12-31T16:30:00.000Z");
    assert.equal(iso("2027-01-10", "10:00", "Europe/Paris"), "2027-01-10T09:00:00.000Z");
    assert.equal(iso("2027-07-10", "10:00", "Europe/Paris"), "2027-07-10T08:00:00.000Z");
});

test("大眾運輸的出發時間：過去或太遠的日期改用近期同一個星期幾", () => {
    const now = Date.parse("2026-12-31T04:00:00Z");
    const go = (date, stop = {}) => departureTime(date, stop, "Asia/Taipei", now);
    assert.equal(go("2027-01-05", { startTime: "09:00", endTime: "11:30" }).toISOString(), "2027-01-05T03:30:00.000Z");
    for (const date of ["2020-02-29", "2026-12-31", "2027-12-25", "2029-01-01"]) {
        const t = go(date).getTime();
        assert.ok(t >= now && t <= now + 67 * 86400000, date);
        assert.equal(Math.abs((t - zonedTime(date, "10:00", "Asia/Taipei")) % (7 * 86400000)), 0, date);
    }
});

test("連結帶起點、終點和方式；只有大眾運輸和時間有關", () => {
    const leg = { from: at(25, 121, { startTime: "09:00" }), to: tower101 };
    const url = new URL(legUrl(leg, "transit"));
    assert.deepEqual(["origin", "destination", "travelmode"].map((k) => url.searchParams.get(k)), ["25,121", "25.0339,121.5645", "transit"]);
    assert.equal(legKey(leg, "walk", "a"), legKey(leg, "walk", "b"));
    assert.notEqual(legKey(leg, "transit", "a"), legKey(leg, "transit", "b"));
});

test("有選到地點就帶地點 ID，Google 地圖才會顯示店名；否則用座標或名稱", () => {
    const params = (url) => Object.fromEntries(new URL(url).searchParams);
    const shop = { ...tower101, location: "台北 101 & 觀景台", placeId: "ChIJ_x" };
    assert.deepEqual(params(directionsUrl(shop)), { api: "1", destination: "台北 101 & 觀景台", destination_place_id: "ChIJ_x" });
    assert.deepEqual(params(directionsUrl({ ...shop, placeId: null })), { api: "1", destination: "25.0339,121.5645" });
    assert.deepEqual(params(directionsUrl({ lat: null, lng: null, location: "饒河夜市" })), { api: "1", destination: "饒河夜市" });
    assert.equal(directionsUrl({ lat: null, lng: null, location: "" }), null);
    assert.deepEqual(params(legUrl({ from: shop, to: taipei }, "walk")), {
        api: "1", origin: "台北 101 & 觀景台", origin_place_id: "ChIJ_x", destination: "25.0478,121.517", travelmode: "walking",
    });
});

test("兩站之間時間排不下會提醒，資料不足就不判斷", () => {
    const s = (startTime = "", endTime = "") => ({ startTime, endTime });
    const min = (n) => n * 60000;
    assert.equal(timeProblem(s("09:00", "10:00"), s("10:30"), min(30)), null);
    assert.equal(timeProblem(s("09:00", "10:00"), s("10:30"), min(31)), "中間只有 30 分，可能來不及");
    assert.equal(timeProblem(s("09:00"), s("10:30"), min(120)), "中間只有 1 小時 30 分，可能來不及");
    assert.equal(timeProblem(s("09:00", "10:00"), s("10:00"), min(5)), "中間沒有留移動時間");
    assert.equal(timeProblem(s("09:00", "10:00"), s("10:00")), null);
    assert.equal(timeProblem(s("09:00", "11:00"), s("10:30")), "和上一站的時間衝突");
    for (const [a, b] of [[s(), s("10:00")], [s("09:00"), s()], [s("22:00", "01:00"), s("23:00")]]) {
        assert.equal(timeProblem(a, b, min(500)), null);
    }
});
