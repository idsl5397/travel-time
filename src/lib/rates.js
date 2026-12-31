// 每日參考匯率。只向外部要「台幣對各國貨幣」的整張表，不會送出旅程或花費的內容
import { toISODate } from "./date.js";

const KEY = "travel_time_rates";
const TIMEOUT = 6000;
const SOURCES = [
    {
        name: "Frankfurter",
        url: "https://api.frankfurter.dev/v2/rates?base=TWD",
        read: (json) => ({ date: json[0].date, perTwd: json.map((r) => [r.quote, r.rate]) }),
    },
    {
        name: "currency-api",
        url: "https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/twd.min.json",
        read: (json) => ({ date: json.date, perTwd: Object.entries(json.twd).map(([code, rate]) => [code.toUpperCase(), rate]) }),
    },
];

/** 1 台幣換多少外幣 → 1 外幣等於多少台幣，取 4 位有效數字 */
export function invert(perTwd) {
    return Object.fromEntries(perTwd
        .filter(([, rate]) => Number.isFinite(rate) && rate > 0)
        .map(([code, rate]) => [code, Number((1 / rate).toPrecision(4))]));
}

/** 依序嘗試各來源；都失敗時回傳 null */
export async function fetchRates(get = fetch) {
    for (const { name, url, read } of SOURCES) {
        try {
            const res = await get(url, { signal: AbortSignal.timeout(TIMEOUT), credentials: "omit", referrerPolicy: "no-referrer" });
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            const { date, perTwd } = read(await res.json());
            const rates = invert(perTwd);
            if (!rates.JPY || !rates.USD) throw new Error("匯率資料不完整");
            return { source: name, date, rates };
        } catch (err) {
            console.warn(`${name} 匯率讀取失敗`, err);
        }
    }
    return null;
}

let loading = null;

/** 一天只查一次；查不到時用上次存的（畫面會標日期），都沒有則回傳 null */
export function referenceRates() {
    const saved = readSaved();
    if (saved?.fetched === toISODate()) return Promise.resolve(saved);
    loading ??= fetchRates().then((fresh) => {
        loading = null;
        if (!fresh) return saved;
        const next = { ...fresh, fetched: toISODate() };
        try {
            localStorage.setItem(KEY, JSON.stringify(next));
        } catch (err) {
            console.warn("匯率無法存在本機", err);
        }
        return next;
    });
    return loading;
}

function readSaved() {
    try {
        const saved = JSON.parse(localStorage.getItem(KEY));
        return saved?.rates && saved.date ? saved : null;
    } catch {
        return null;
    }
}
