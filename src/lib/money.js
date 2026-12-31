// 記帳的計算（純邏輯）。一律換算成整數台幣再分攤，總和才會剛好
export const HOME = "TWD";
export const LEND = "借款";
export const REPAY = "還款";
/** 收公費：split 的人平均出這筆錢，payer 固定是 FUND */
export const COLLECT = "收公費";
/** 公費當付款人時用的代號（資料庫的付款人欄位只收這種格式） */
export const FUND = "00000000-0000-0000-0000-000000000001";
/** 這幾種只是錢在旅伴之間移動，不算花費；借款和還款的 payer 是拿出錢的人，split[0] 是收到的人 */
export const isTransfer = ({ category }) => category === LEND || category === REPAY || category === COLLECT;
/** 退款是反過來的花費：payer 是收到退款的人，split 是當初分攤、現在一起拿回來的人 */
export const REFUND = "退款";
export const isRefund = ({ category }) => category === REFUND;
export const EXPENSE_CATEGORIES = ["餐飲", "交通", "住宿", "門票", "購物", "其他"];
export const CURRENCIES = {
    TWD: "台幣", JPY: "日圓", KRW: "韓元", CNY: "人民幣", HKD: "港幣", MOP: "澳門幣", THB: "泰銖", VND: "越南盾",
    SGD: "新加坡幣", MYR: "馬來幣", PHP: "菲律賓披索", IDR: "印尼盾", USD: "美元", EUR: "歐元", GBP: "英鎊",
    CHF: "瑞士法郎", AUD: "澳幣", NZD: "紐幣", CAD: "加幣", KHR: "柬埔寨瑞爾", LAK: "寮國基普", INR: "印度盧比",
    AED: "阿聯迪拉姆", TRY: "土耳其里拉", CZK: "捷克克朗", HUF: "匈牙利福林", PLN: "波蘭茲羅提", DKK: "丹麥克朗", SEK: "瑞典克朗",
    NOK: "挪威克朗", ISK: "冰島克朗",
};
const MAX_EXACT = 14; // 超過這個人數改用近似算法

/** 使用者輸入的數字：接受逗號和全形字；不是大於 0 的數字時回傳 null */
export function parseAmount(text) {
    const clean = String(text).normalize("NFKC").replace(/[,\s]/g, "");
    if (!/^(\d+\.?\d*|\.\d+)$/.test(clean)) return null;
    const n = Number(clean);
    return n > 0 && n < 1e11 ? n : null;
}

export function formatMoney(amount, currency = HOME) {
    const n = Math.abs(amount).toLocaleString("en-US", { maximumFractionDigits: 2 });
    return `${amount < 0 ? "-" : ""}${currency === HOME ? "NT$" : `${currency} `}${n}`;
}

/** 換算成整數台幣；還沒填匯率時回傳 null */
export function toHome({ amount, currency }, rates) {
    if (currency === HOME) return Math.round(amount);
    const rate = Number(rates?.[currency]);
    return rate > 0 ? Math.round(amount * rate) : null;
}

/** 對總花費的影響（台幣）：退款是負的，借款和還款是 0；缺匯率時回傳 null */
export function spent(expense, rates) {
    const home = toHome(expense, rates);
    if (home === null) return null;
    if (isTransfer(expense)) return 0;
    return isRefund(expense) ? -home : home;
}

/** 平分整數金額。除不盡的零頭固定由墊款人吸收；墊款人沒有分攤時，由名單裡固定的同一個人吸收 */
export function shareOut(total, people, payer) {
    const ids = [...new Set(people)].sort();
    const base = Math.floor(total / ids.length);
    const extra = total - base * ids.length;
    const absorber = ids.includes(payer) ? payer : ids[0];
    return new Map(ids.map((id) => [id, base + (id === absorber ? extra : 0)]));
}

/** 每個人分攤多少台幣。有填各自金額時照比例換算，否則平分 */
export function partsOf({ split, shares, payer }, home, absorber = payer) {
    const ids = [...new Set(split)].sort();
    const sum = ids.reduce((n, id) => n + (shares?.[id] ?? 0), 0);
    // 舊版 App 改過分攤的人時，各自的金額會對不上，就當作平分
    const fits = shares && sum > 0 && Object.keys(shares).length === ids.length && ids.every((id) => shares[id] >= 0);
    if (!fits) return shareOut(home, ids, absorber);
    const parts = new Map(ids.map((id) => [id, Math.floor((home * shares[id]) / sum + 1e-6)]));
    const rest = home - [...parts.values()].reduce((a, b) => a + b, 0);
    const who = shares[absorber] > 0 ? absorber : ids.find((id) => shares[id] > 0);
    return parts.set(who, parts.get(who) + rest);
}

/** 各自的金額：沒填的人平分剩下的錢。left 不是 0 代表加起來和總額對不上（正的是還差，負的是超過） */
export function fillShares(amount, split, typed, absorber) {
    const cents = (n) => Math.round(n * 100);
    const ids = [...new Set(split)].sort();
    const known = new Map(ids.filter((id) => typed[id] !== undefined).map((id) => [id, cents(typed[id])]));
    const blank = ids.filter((id) => !known.has(id));
    const rest = cents(amount) - [...known.values()].reduce((a, b) => a + b, 0);
    const shares = Object.fromEntries([...known].map(([id, n]) => [id, n / 100]));
    if (rest < 0 || !blank.length) return { shares, left: rest / 100 };
    const unit = rest % 100 ? 1 : 100; // 整數金額就不要分出小數
    for (const [id, n] of shareOut(rest / unit, blank, absorber)) shares[id] = (n * unit) / 100;
    return { shares, left: 0 };
}

/** 沒登入時記的帳沒有付款人，一律算旅程建立者（owner）自己的 */
export function withPeople(expense, owner) {
    const payer = expense.payer ?? owner;
    return { ...expense, payer, split: expense.split?.length ? expense.split : [payer] };
}

/**
 * 回傳總花費、每個人的先付／分攤／餘額（正的代表別人該還），以及缺匯率的帳目。
 * fund 是公費的帳：in 收了多少、out 用了多少、left 還剩多少、people 每個人出了和用了多少。
 * 公費還沒結算時和一般的帳分開；結算後剩下的錢由保管人退給大家，併進餘額
 */
export function summarize(expenses, rates, owner, fund = null) {
    const people = new Map();
    const of = (id) => {
        if (!people.has(id)) people.set(id, { paid: 0, share: 0, balance: 0 });
        return people.get(id);
    };
    const pot = { in: 0, out: 0, left: 0, people: new Map() };
    const inPot = (id) => {
        if (!pot.people.has(id)) pot.people.set(id, { put: 0, used: 0 });
        return pot.people.get(id);
    };
    const holder = fund?.holder ?? owner;
    let total = 0;
    const missing = [];
    for (const raw of expenses) {
        const e = withPeople(raw, owner);
        const home = toHome(e, rates);
        if (home === null) {
            missing.push(raw);
            continue;
        }
        const byFund = e.payer === FUND;
        const parts = partsOf(e, home, byFund ? holder : e.payer);
        if (e.category === COLLECT) {
            pot.in += home;
            for (const [id, part] of parts) inPot(id).put += part;
            continue;
        }
        const spending = !isTransfer(e);
        const sign = isRefund(e) ? -1 : 1;
        if (spending) total += sign * home;
        if (byFund) pot.out += sign * home;
        else {
            of(e.payer).balance += sign * home;
            if (spending) of(e.payer).paid += sign * home;
        }
        for (const [id, part] of parts) {
            if (byFund) inPot(id).used += sign * part;
            else of(id).balance -= sign * part;
            if (spending) of(id).share += sign * part;
        }
    }
    pot.left = pot.in - pot.out;
    if (!fund || fund.closed) {
        for (const [id, p] of pot.people) of(id).balance += p.put - p.used;
        if (pot.left) of(holder).balance -= pot.left;
    }
    return { total, people, missing, fund: pot };
}

/** 誰該給誰多少，轉帳次數最少 */
export function settle(people) {
    const left = [...people].filter(([, p]) => p.balance !== 0).map(([id, p]) => ({ id, amount: p.balance }))
        .sort((a, b) => (a.id < b.id ? -1 : 1));
    // 拆成越多「自己人就能結清」的小組，轉帳越少：n 人的小組只需要 n-1 次
    const groups = left.length <= MAX_EXACT ? zeroSumGroups(left) : [left];
    return groups.flatMap(settleGroup);
}

function zeroSumGroups(rows) {
    const full = (1 << rows.length) - 1;
    const sum = new Array(full + 1).fill(0);
    const best = new Array(full + 1).fill(0);
    const last = new Array(full + 1).fill(0);
    for (let mask = 1; mask <= full; mask++) {
        const low = 31 - Math.clz32(mask & -mask);
        sum[mask] = sum[mask & (mask - 1)] + rows[low].amount;
        best[mask] = -1;
        for (let i = 0; i < rows.length; i++) {
            if (mask & (1 << i) && best[mask ^ (1 << i)] > best[mask]) {
                best[mask] = best[mask ^ (1 << i)];
                last[mask] = i;
            }
        }
        if (sum[mask] === 0) best[mask]++;
    }
    const groups = [];
    for (let mask = full; mask; mask ^= 1 << last[mask]) {
        if (sum[mask] === 0) groups.push([]);
        groups.at(-1).push(rows[last[mask]]);
    }
    return groups;
}

function settleGroup(rows) {
    const bySize = (a, b) => b.amount - a.amount;
    const owed = rows.filter((r) => r.amount > 0).map((r) => ({ ...r })).sort(bySize);
    const owing = rows.filter((r) => r.amount < 0).map((r) => ({ id: r.id, amount: -r.amount })).sort(bySize);
    const out = [];
    while (owed.length && owing.length) {
        const amount = Math.min(owed[0].amount, owing[0].amount);
        out.push({ from: owing[0].id, to: owed[0].id, amount });
        for (const side of [owed, owing]) {
            side[0].amount -= amount;
            if (!side[0].amount) side.shift();
        }
    }
    return out;
}
