import test, { beforeEach } from "node:test";
import assert from "node:assert/strict";
import { clearDraft, clearDrafts, readDraft, saveDraft } from "../src/lib/drafts.js";

const store = new Map();
Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
        getItem: (k) => store.get(k) ?? null,
        setItem: (k, v) => store.set(k, v),
        removeItem: (k) => store.delete(k),
    },
});
beforeEach(() => store.clear());

test("草稿各自分開，清掉一份不影響別份", () => {
    saveDraft("a", { title: "清水寺" });
    saveDraft("b", { title: "拉麵" });
    clearDraft("a");
    assert.equal(readDraft("a"), null);
    assert.deepEqual(readDraft("b"), { title: "拉麵" });
    clearDrafts();
    assert.equal(readDraft("b"), null);
});

test("原始資料被旅伴改過時，不用舊草稿", () => {
    saveDraft("a", { title: "我改的" }, { title: "原本" });
    assert.deepEqual(readDraft("a", { title: "原本" }), { title: "我改的" });
    assert.equal(readDraft("a", { title: "旅伴改的" }), null);
});

test("只留最近 20 份；內容壞掉時當作沒有", (t) => {
    t.mock.timers.enable({ apis: ["Date"] });
    for (let i = 0; i < 25; i++) {
        saveDraft(`k${i}`, { i });
        t.mock.timers.tick(1);
    }
    assert.equal(readDraft("k4"), null);
    assert.deepEqual(readDraft("k5"), { i: 5 });
    store.set("travel_time_drafts", "{壞掉");
    assert.equal(readDraft("k5"), null);
});
