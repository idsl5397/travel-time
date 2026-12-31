import test from "node:test";
import assert from "node:assert/strict";
import { COLLECT, FUND, LEND, REFUND, REPAY, fillShares, formatMoney, parseAmount, partsOf, settle, shareOut, spent, summarize, toHome } from "../src/lib/money.js";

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

test("各自金額：沒填的人平分剩下的，對不上會說差多少", () => {
    const abc = ["a", "b", "c"];
    assert.deepEqual(fillShares(1000, abc, { a: 400 }, "a"), { shares: { a: 400, b: 300, c: 300 }, left: 0 });
    assert.deepEqual(fillShares(1000, abc, { a: 399 }, "c").shares, { a: 399, b: 300, c: 301 });
    assert.deepEqual(fillShares(10.5, ["a", "b"], {}, "b").shares, { a: 5.25, b: 5.25 });
    assert.equal(fillShares(1000, abc, { a: 400, b: 400, c: 100 }, "a").left, 100);
    assert.equal(fillShares(1000, abc, { a: 1200 }, "a").left, -200);
    assert.deepEqual(fillShares(500, ["a", "b"], { a: 500 }, "a").shares, { a: 500, b: 0 });
});

test("各自金額換算台幣後總和不變；分攤的人對不上時平分", () => {
    const e = { split: ["a", "b", "c"], shares: { a: 1000, b: 2500, c: 1700 }, payer: "a" };
    assert.deepEqual([...partsOf(e, 5200).values()], [1000, 2500, 1700]);
    const jpy = [...partsOf(e, 1057).values()];
    assert.equal(jpy.reduce((x, y) => x + y), 1057);
    assert.deepEqual(jpy.slice(1), [508, 345]);
    assert.deepEqual([...partsOf({ ...e, split: ["a", "b"] }, 100).values()], [50, 50]);
    // 墊款人自己是 0 元時，零頭不算他的
    assert.equal(partsOf({ split: ["a", "b", "c"], shares: { a: 0, b: 1, c: 2 }, payer: "a" }, 100).get("a"), 0);
    const s = summarize([exp("1", 5200, "a", e.split, { shares: e.shares })], {}, "a");
    assert.deepEqual(settle(s.people), [{ from: "b", to: "a", amount: 2500 }, { from: "c", to: "a", amount: 1700 }]);
});

const collect = (id, amount, split) => exp(id, amount, FUND, split, { category: COLLECT });

test("公費：還沒結算時和一般的帳分開，結算後由保管人退回", () => {
    const list = [
        collect("1", 9000, ["a", "b", "c"]),
        exp("2", 1200, FUND, ["a", "b", "c"]),
        exp("3", 500, FUND, ["b"]),
        exp("4", 300, "b", ["a", "b", "c"]),
        exp("5", 200, FUND, ["b"], { category: REFUND }),
    ];
    const open = summarize(list, {}, "a", { holder: "a", closed: false });
    assert.deepEqual([open.total, open.fund.in, open.fund.out, open.fund.left], [1800, 9000, 1500, 7500]);
    assert.deepEqual(open.fund.people.get("b"), { put: 3000, used: 700 });
    assert.equal(open.people.get("a").paid, 0);
    assert.deepEqual(settle(open.people).map((t) => [t.from, t.to, t.amount]), [["a", "b", 100], ["c", "b", 100]]);
    const closed = summarize(list, {}, "a", { holder: "a", closed: true });
    // b 可退 2300 加上別人欠的 200；c 可退 2600 減掉欠的 100
    assert.deepEqual(settle(closed.people), [{ from: "a", to: "b", amount: 2500 }, { from: "a", to: "c", amount: 2500 }]);
});

test("公費不夠時由保管人先墊，結算後大家補給保管人", () => {
    const list = [collect("1", 300, ["a", "b", "c"]), exp("2", 900, FUND, ["a", "b", "c"])];
    const { fund, people } = summarize(list, {}, "b", { holder: "a", closed: true });
    assert.equal(fund.left, -600);
    assert.deepEqual(settle(people).map((t) => [t.from, t.to, t.amount]), [["b", "a", 200], ["c", "a", 200]]);
});

test("隨機公費帳：結算後每個人的餘額加起來是 0", () => {
    let seed = 11;
    const rand = (n) => (seed = (seed * 48271) % 2147483647) % n;
    const ids = ["a", "b", "c", "d", "e"];
    for (let round = 0; round < 60; round++) {
        const list = Array.from({ length: 15 }, (_, i) => exp(`${i}`, 1 + rand(5000), [FUND, ...ids][rand(6)], ids.filter((_, k) => k === i % 5 || rand(2)),
            { category: ["餐飲", REFUND, COLLECT][rand(3)], currency: rand(2) ? "JPY" : "TWD" })).map((e) => (e.category === COLLECT ? { ...e, payer: FUND } : e));
        for (const closed of [false, true]) {
            const s = summarize(list, { JPY: 0.2033 }, "a", { holder: "c", closed });
            assert.equal([...s.people.values()].reduce((n, p) => n + p.balance, 0), 0);
            assert.equal([...s.people.values()].reduce((n, p) => n + p.share, 0), s.total);
            assert.equal([...s.fund.people.values()].reduce((n, p) => n + p.put - p.used, 0), s.fund.left);
        }
    }
});
