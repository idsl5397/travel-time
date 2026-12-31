import test from "node:test";
import assert from "node:assert/strict";
import { LEND, REFUND, REPAY, formatMoney, parseAmount, settle, shareOut, spent, summarize, toHome } from "../src/lib/money.js";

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

test("零頭固定由墊款人吸收，總和不變，重新輸入結果也一樣", () => {
    for (const payer of ["a", "b", "c"]) {
        const parts = shareOut(100, ["c", "a", "b"], payer);
        assert.deepEqual([...parts].filter(([, v]) => v !== 33), [[payer, 34]]);
    }
    assert.deepEqual([...shareOut(200, ["a", "b", "c"], "b").values()], [66, 68, 66]);
    // 墊款人沒有分攤：和名單順序、帳目編號都無關
    assert.deepEqual([...shareOut(100, ["c", "b"], "a")], [...shareOut(100, ["b", "c"], "a")]);
    assert.equal([...shareOut(101, ["c", "b"], "a").values()].reduce((x, y) => x + y), 101);
    const twice = ["x1", "zz9"].map((id) => settle(summarize([exp(id, 100, "b", ["a", "b", "c"])], {}, "a").people));
    assert.deepEqual(twice[0], twice[1]);
    assert.deepEqual(twice[0].map((t) => t.amount), [33, 33]);
});

test("退款：全退等於沒買，部分退款只扣掉退的部分", () => {
    const buy = exp("1", 100, "a", ["a", "b", "c"]);
    const back = (n, more) => exp("2", n, "a", ["a", "b", "c"], { category: REFUND, ...more });
    const full = summarize([buy, back(100)], {}, "a");
    assert.deepEqual([full.total, settle(full.people), full.people.get("a")], [0, [], { paid: 0, share: 0, balance: 0 }]);
    const part = summarize([buy, back(40)], {}, "a");
    assert.deepEqual([part.total, part.people.get("a").paid], [60, 60]);
    assert.equal([...part.people.values()].reduce((n, p) => n + p.balance, 0), 0);
    // 錢退到別人手上，那個人就要還給墊款人
    const other = summarize([exp("1", 300, "a", ["a", "b", "c"]), back(300, { payer: "b" })], {}, "a");
    assert.deepEqual([other.total, settle(other.people)], [0, [{ from: "b", to: "a", amount: 300 }]]);
    assert.deepEqual([spent(back(40), {}), spent(buy, {}), spent({ ...buy, category: LEND }, {}), spent({ ...buy, currency: "JPY" }, {})], [-40, 100, 0, null]);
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

test("借款不算花費，但會影響結算；分次還款後歸零", () => {
    const lend = exp("1", 1000, "a", ["b"], { category: LEND });
    const meal = exp("2", 300, "b", ["a", "b"]);
    const first = summarize([lend, meal], {}, "a");
    assert.deepEqual([first.total, first.people.get("a").paid, first.people.get("b").share], [300, 0, 150]);
    assert.deepEqual(settle(first.people), [{ from: "b", to: "a", amount: 850 }]);
    const back = (id, n) => exp(id, n, "b", ["a"], { category: REPAY });
    const partly = summarize([lend, meal, back("3", 500)], {}, "a");
    assert.deepEqual([partly.total, settle(partly.people)[0].amount], [300, 350]);
    assert.deepEqual(settle(summarize([lend, meal, back("3", 500), back("4", 350)], {}, "a").people), []);
});

test("外幣借款依同一個匯率換算", () => {
    const { total, people } = summarize([exp("1", 10000, "a", ["b"], { category: LEND, currency: "JPY" })], { JPY: 0.2032 }, "a");
    assert.deepEqual([total, people.get("b").balance], [0, -2032]);
});

test("餘數分配和結算不受輸入順序影響", () => {
    const list = Array.from({ length: 9 }, (_, i) => exp(`e${i}`, 100 + i * 7, "cab"[i % 3], ["b", "c", "a"].slice(0, 2 + (i % 2)), i === 4 ? { category: LEND, split: ["c"] } : {}));
    const result = (rows) => {
        const s = summarize(rows, {}, "a");
        return [s.total, [...s.people].sort(), settle(s.people)];
    };
    const want = result(list);
    for (let k = 1; k < 9; k++) {
        const moved = [...list.slice(k), ...list.slice(0, k)].reverse().map((e) => ({ ...e, split: [...e.split].reverse() }));
        assert.deepEqual(result(moved), want);
    }
});
