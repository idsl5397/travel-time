// 記帳的計算（純邏輯）。一律換算成整數台幣再分攤，總和才會剛好
export const HOME = "TWD";
export const LEND = "借款";
export const REPAY = "還款";
/** 借款和還款只是錢在旅伴之間移動，不算花費；payer 是拿出錢的人，split[0] 是收到的人 */
export const isTransfer = ({ category }) => category === LEND || category === REPAY;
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

/** 沒登入時記的帳沒有付款人，一律算旅程建立者（owner）自己的 */
export function withPeople(expense, owner) {
    const payer = expense.payer ?? owner;
    return { ...expense, payer, split: expense.split?.length ? expense.split : [payer] };
}

/** 回傳總花費、每個人的先付／分攤／餘額（正的代表別人該還），以及缺匯率的帳目 */
export function summarize(expenses, rates, owner) {
    const people = new Map();
    const of = (id) => {
        if (!people.has(id)) people.set(id, { paid: 0, share: 0, balance: 0 });
        return people.get(id);
    };
    let total = 0;
    const missing = [];
    for (const raw of expenses) {
        const e = withPeople(raw, owner);
        const home = toHome(e, rates);
        if (home === null) {
            missing.push(raw);
            continue;
        }
        const spending = !isTransfer(e);
        const sign = isRefund(e) ? -1 : 1;
        of(e.payer).balance += sign * home;
        if (spending) {
            total += sign * home;
            of(e.payer).paid += sign * home;
        }
        for (const [id, part] of shareOut(home, e.split, e.payer)) {
            of(id).balance -= sign * part;
            if (spending) of(id).share += sign * part;
        }
    }
    return { total, people, missing };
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
