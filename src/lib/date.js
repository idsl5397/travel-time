// 日期一律用本地時區的 "YYYY-MM-DD" 字串；不要用 toISOString()，那是 UTC，台灣早上 8 點前會變成昨天
const WEEK = ["日", "一", "二", "三", "四", "五", "六"];
export const MAX_DAYS = 1000;

export function toISODate(d = new Date()) {
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${d.getFullYear()}-${m}-${day}`;
}

export function parseDate(iso) {
    const [y, m, d] = iso.split("-").map(Number);
    return new Date(y, m - 1, d);
}

export function addDays(iso, n) {
    const d = parseDate(iso);
    d.setDate(d.getDate() + n);
    return toISODate(d);
}

export function diffDays(from, to) {
    return Math.round((parseDate(to) - parseDate(from)) / 86400000);
}

export function eachDay(start, end) {
    const n = Math.min(diffDays(start, end) + 1, MAX_DAYS);
    return Array.from({ length: Math.max(n, 1) }, (_, i) => addDays(start, i));
}

export function formatDay(iso) {
    const d = parseDate(iso);
    return `${d.getMonth() + 1}/${d.getDate()}（${WEEK[d.getDay()]}）`;
}

export function formatRange(start, end) {
    const a = parseDate(start);
    const b = parseDate(end);
    const left = `${a.getFullYear()}/${a.getMonth() + 1}/${a.getDate()}`;
    if (start === end) return left;
    const year = a.getFullYear() === b.getFullYear() ? "" : `${b.getFullYear()}/`;
    return `${left} – ${year}${b.getMonth() + 1}/${b.getDate()}`;
}

/** 當地時間 → 實際時刻 */
export function zonedTime(date, time, zone) {
    const wanted = Date.parse(`${date}T${time}:00Z`);
    const format = new Intl.DateTimeFormat("en-CA", { timeZone: zone, dateStyle: "short", timeStyle: "medium", hourCycle: "h23" });
    const offset = (at) => Date.parse(`${format.format(at).replace(", ", "T")}Z`) - at;
    return wanted - offset(wanted - offset(wanted));
}
