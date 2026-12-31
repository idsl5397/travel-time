import test from "node:test";
import assert from "node:assert/strict";
import { createGate, isDailyQuota, quotaReset } from "../src/lib/quota.js";

test("分得出當天額度用完、每分鐘限制和一般錯誤", () => {
    const err = (code, message) => Object.assign(new Error(message), { code });
    assert.equal(isDailyQuota(err("RESOURCE_EXHAUSTED", "Quota exceeded for quota metric 'Compute Routes' and limit 'ComputeRoutes per day'")), true);
    assert.equal(isDailyQuota(err("RESOURCE_EXHAUSTED", "limit 'ComputeRoutes requests per minute'")), false);
    assert.equal(isDailyQuota("Google Maps JavaScript API error: OverQuotaMapError"), true);
    for (const e of [err("PERMISSION_DENIED", "blocked"), new Error("逾時"), new TypeError("Failed to fetch"), undefined]) assert.equal(isDailyQuota(e), false);
});

test("額度在太平洋時間午夜恢復，夏令時間也對", () => {
    const at = (now) => quotaReset(Date.parse(now)).toISOString();
    assert.equal(at("2026-12-31T07:59:00Z"), "2026-12-31T08:00:00.000Z");
    assert.equal(at("2026-12-31T08:00:00Z"), "2027-01-01T08:00:00.000Z");
    assert.equal(at("2027-07-01T12:00:00Z"), "2027-07-02T07:00:00.000Z");
    assert.equal(at("2027-03-14T09:00:00Z"), "2027-03-15T07:00:00.000Z");
});

test("用完後暫停十分鐘再試", () => {
    const gate = createGate();
    assert.equal(gate.closed(0), false);
    gate.close(1000);
    assert.deepEqual([gate.closed(600999), gate.closed(601000)], [true, false]);
});
