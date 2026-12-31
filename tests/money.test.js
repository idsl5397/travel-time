import test from "node:test";
import assert from "node:assert/strict";
import { REPAY, formatMoney, parseAmount, settle, shareOut, summarize, toHome } from "../src/lib/money.js";

const exp = (id, amount, payer, split, more) => ({ id, amount, currency: "TWD", payer, split, category: "餐飲", ...more });
const balances = (o) => new Map(Object.entries(o).map(([id, balance]) => [id, { balance }]));

test("看得懂各種輸入，擋掉不合理的金額", () => {
    assert.deepEqual(["1,200", "１２０", " 3.5 ", ".5"].map(parseAmount), [1200, 120, 3.5, 0.5]);
    assert.deepEqual(["", "0", "-5", "abc", "1e5", "1.2.3", "999999999999"].map(parseAmount), Array(7).fill(null));
    assert.equal(formatMoney(1234.5, "JPY"), "JPY 1,234.5");
});

test("外幣依匯率換算；沒匯率時不亂算", () => {
    assert.equal(toHome({ amount: 1000, currency: "JPY" }, { JPY: 0.21 }), 210);
    assert.equal(toHome({ amount: 1000, currency: "JPY" }, undefined), null);
    const s = summarize([exp("1", 100, "a", ["a", "b"]), exp("2", 999, "a", ["a", "b"], { currency: "KRW" })], {}, "a");
    assert.deepEqual([s.total, s.missing.length, s.people.get("b").balance], [100, 1, -50]);
});

test("除不盡也不會多一塊或少一塊，零頭輪流", () => {
    const luckiest = new Set();
    for (let i = 0; i < 30; i++) {
        const parts = shareOut(100, ["c", "a", "b"], `id${i}`);
        assert.equal([...parts.values()].reduce((x, y) => x + y), 100);
        assert.deepEqual([...parts], [...shareOut(100, ["b", "c", "a"], `id${i}`)]);
        luckiest.add([...parts].find(([, v]) => v === 34)[0]);
    }
    assert.equal(luckiest.size, 3);
});

test("付款人可以不分攤；沒登入時記的帳算建立者自己的", () => {
    const s = summarize([exp("1", 300, "a", ["b"]), exp("2", 80, null, [])], {}, "a");
    assert.deepEqual(s.people.get("a"), { paid: 380, share: 80, balance: 300 });
    assert.deepEqual(settle(s.people), [{ from: "b", to: "a", amount: 300 }]);
});

test("還款後結清，而且不算進花費", () => {
    const s = summarize([exp("1", 300, "a", ["a", "b"]), exp("2", 150, "b", ["a"], { category: REPAY })], {}, "a");
    assert.deepEqual([s.total, settle(s.people)], [300, []]);
    assert.equal(s.people.get("b").paid, 0);
});

test("轉帳次數最少：能各自結清的分開算", () => {
    // 單純由大到小配對需要 4 次以上，最少是 3 次
    const people = balances({ a: 60, b: 50, c: -40, d: -20, e: -50 });
    assert.equal(settle(people).length, 3);
});

test("隨機帳目：轉完每個人都歸零，次數不超過人數減一", () => {
    let seed = 7;
    const rand = (n) => (seed = (seed * 48271) % 2147483647) % n;
    for (const size of [2, 5, 9, 16]) {
        for (let round = 0; round < 15; round++) {
            const ids = Array.from({ length: size }, (_, i) => `p${i}`);
            const list = Array.from({ length: 12 }, (_, i) => exp(`e${round}${i}`, 1 + rand(9000), ids[rand(size)], ids.filter((_, k) => k === i % size || rand(2))));
            const { people } = summarize(list, {}, "p0");
            const left = new Map([...people].map(([id, p]) => [id, p.balance]));
            const moves = settle(people);
            for (const m of moves) {
                assert.ok(m.amount > 0);
                left.set(m.from, left.get(m.from) + m.amount);
                left.set(m.to, left.get(m.to) - m.amount);
            }
            assert.ok([...left.values()].every((v) => v === 0));
            assert.ok(moves.length < size);
        }
    }
});
