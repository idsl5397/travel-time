import test from "node:test";
import assert from "node:assert/strict";
import { fetchRates, invert } from "../src/lib/rates.js";

const reply = (body, ok = true) => ({ ok, status: ok ? 200 : 500, json: async () => body });
const main = [{ date: "2026-12-30", base: "TWD", quote: "JPY", rate: 4.9213 }, { date: "2026-12-30", base: "TWD", quote: "USD", rate: 0.03025 }];
const spare = { date: "2026-12-31", twd: { jpy: 5, usd: 0.03, bad: 0 } };
const quiet = async (fn) => {
    const warn = console.warn;
    console.warn = () => {};
    try { return await fn(); } finally { console.warn = warn; }
};

test("換成 1 外幣等於多少台幣，忽略壞資料", () => {
    assert.deepEqual(invert([["JPY", 4.9213], ["VND", 787.9], ["X", 0], ["Y", "1"], ["Z", null]]), { JPY: 0.2032, VND: 0.001269 });
});

test("主要來源正常時只查一次", async () => {
    let calls = 0;
    const got = await fetchRates(async () => { calls++; return reply(main); });
    assert.deepEqual([calls, got], [1, { source: "Frankfurter", date: "2026-12-30", rates: { JPY: 0.2032, USD: 33.06 } }]);
});

test("主要來源斷線、出錯或格式不對時改用備援；都不行回傳 null", () => quiet(async () => {
    for (const broken of [() => { throw new TypeError("offline"); }, () => reply(null, false), () => reply({ message: "x" }), () => reply([])]) {
        const got = await fetchRates(async (url) => (url.includes("frankfurter") ? broken() : reply(spare)));
        assert.deepEqual([got.source, got.date, got.rates.JPY], ["currency-api", "2026-12-31", 0.2]);
    }
    assert.equal(await fetchRates(async () => { throw new TypeError("offline"); }), null);
}));
