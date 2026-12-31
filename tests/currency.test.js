import test from "node:test";
import assert from "node:assert/strict";
import { currencyOfText, localCurrency } from "../src/lib/currency.js";
import { CURRENCIES } from "../src/lib/money.js";

const at = (destLat, destLng, more) => localCurrency({ title: "", destination: "", destLat, destLng, ...more });

test("用座標判斷當地幣別，緊鄰的地方也分得開", async () => {
    const places = {
        TWD: [[25.03, 121.56], [24.43, 118.32]], JPY: [[35.68, 139.69], [26.21, 127.68], [34.2, 129.29]], KRW: [[37.57, 126.98], [33.5, 126.53]],
        HKD: [[22.3, 114.17]], CNY: [[22.54, 114.06], [43.8, 87.6]], MOP: [[22.19, 113.54]], SGD: [[1.35, 103.82]], MYR: [[1.49, 103.74], [5.98, 116.07]],
        THB: [[13.75, 100.5], [18.79, 98.98], [17.4, 104.78], [18.36, 103.65]], VND: [[21.03, 105.85], [20.95, 107.08], [22.34, 103.84], [18.68, 105.68], [16.05, 108.2], [10.82, 106.63]],
        IDR: [[-8.41, 115.19]], EUR: [[48.85, 2.35], [41.9, 12.5]], CHF: [[47.37, 8.54]], GBP: [[51.5, -0.12]], CAD: [[43.09, -79.08]],
        USD: [[40.71, -74], [21.3, -157.86], [13.44, 144.79], [39.77, -86.16]], AUD: [[-33.87, 151.2], [-28, 153.4]], NZD: [[-36.85, 174.76]],
    };
    for (const [code, list] of Object.entries(places)) {
        for (const p of list) assert.equal(await at(...p), code, `${p}`);
    }
});

test("沒有座標時看目的地文字，再看旅程名稱", async () => {
    assert.equal(await at(null, null, { title: "日本東京" }), "JPY");
    assert.equal(await at(undefined, undefined, { destination: "首爾", title: "日本代購" }), "KRW");
    assert.equal(currencyOfText("台中國家歌劇院"), "TWD");
    assert.equal(await at(null, null, { title: "畢業旅行" }), null);
});

test("座標優先於文字；海上或沒收錄的國家退回文字", async () => {
    assert.equal(await at(35.68, 139.69, { title: "泰國" }), "JPY");
    assert.equal(await at(0, -150, { destination: "夏威夷" }), "USD");
    assert.equal(await at(-1.29, 36.82), null);
});

test("會判斷出來的幣別都選得到", () => {
    for (const code of ["KHR", "LAK", "INR", "AED", "TRY", "CZK", "HUF", "PLN", "DKK", "SEK", "NOK", "ISK"]) assert.ok(CURRENCIES[code], code);
});
