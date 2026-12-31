// 發送推播通知。貼到 Supabase 的 Edge Functions，名稱要叫 notify，並關閉 JWT 驗證
// GET：回傳通知公鑰（App 開啟通知時要用）；POST：把排隊中的通知和時間到了的提醒送出去。兩個都不收任何參數，所以不用登入
// 只用一個套件（座標查時區），不用設定金鑰：第一次執行時自己產生，存在資料庫的 private.push_keys

const SITE = "https://travel.piau.uk";
const FUND = "00000000-0000-0000-0000-000000000001"; // 公費，和 src/lib/money.js 一致
const env = (name) => Deno.env.get(name) ?? "";

// ---------- 資料庫 ----------

function adminKey() {
    try {
        const keys = JSON.parse(env("SUPABASE_SECRET_KEYS"));
        const key = keys.default ?? Object.values(keys)[0];
        if (key) return key;
    } catch { /* 舊專案沒有這個變數 */ }
    return env("SUPABASE_SERVICE_ROLE_KEY");
}

async function rpc(name, args = {}) {
    const key = adminKey();
    const res = await fetch(`${env("SUPABASE_URL")}/rest/v1/rpc/${name}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", apikey: key, ...(key.startsWith("ey") && { Authorization: `Bearer ${key}` }) },
        body: JSON.stringify(args),
    });
    if (!res.ok) throw new Error(`${name} ${res.status} ${await res.text()}`);
    const text = await res.text();
    return text ? JSON.parse(text) : null;
}

// ---------- 加密（RFC 8291、8292） ----------

const utf8 = (s) => new TextEncoder().encode(s);
const b64 = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64 = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const join = (...parts) => {
    const out = new Uint8Array(parts.reduce((n, p) => n + p.byteLength, 0));
    let at = 0;
    for (const p of parts) {
        out.set(new Uint8Array(p), at);
        at += p.byteLength;
    }
    return out;
};
const EC = { name: "ECDH", namedCurve: "P-256" };
const SIGN = { name: "ECDSA", namedCurve: "P-256" };

async function getKeys() {
    const saved = await rpc("push_keys", { p_new: null });
    if (saved) return saved;
    const pair = await crypto.subtle.generateKey(SIGN, true, ["sign", "verify"]);
    return rpc("push_keys", {
        p_new: { public: b64(await crypto.subtle.exportKey("raw", pair.publicKey)), private: await crypto.subtle.exportKey("jwk", pair.privateKey) },
    });
}

async function vapid(endpoint, keys) {
    const key = await crypto.subtle.importKey("jwk", keys.private, SIGN, false, ["sign"]);
    const claims = { aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: SITE };
    const body = `${b64(utf8(JSON.stringify({ typ: "JWT", alg: "ES256" })))}.${b64(utf8(JSON.stringify(claims)))}`;
    const sig = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, utf8(body));
    return `vapid t=${body}.${b64(sig)}, k=${keys.public}`;
}

async function hkdf(secret, salt, info, length) {
    const key = await crypto.subtle.importKey("raw", secret, "HKDF", false, ["deriveBits"]);
    return new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt, info }, key, length * 8));
}

async function encrypt(text, device) {
    const theirs = unb64(device.p256dh);
    const pair = await crypto.subtle.generateKey(EC, true, ["deriveBits"]);
    const ours = new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey));
    const shared = await crypto.subtle.deriveBits({ name: "ECDH", public: await crypto.subtle.importKey("raw", theirs, EC, false, []) }, pair.privateKey, 256);
    const secret = await hkdf(shared, unb64(device.auth), join(utf8("WebPush: info\0"), theirs, ours), 32);
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const cek = await crypto.subtle.importKey("raw", await hkdf(secret, salt, utf8("Content-Encoding: aes128gcm\0"), 16), "AES-GCM", false, ["encrypt"]);
    const iv = await hkdf(secret, salt, utf8("Content-Encoding: nonce\0"), 12);
    const sealed = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, cek, join(utf8(text), new Uint8Array([2])));
    return join(salt, new Uint8Array([0, 0, 16, 0, 65]), ours, sealed); // 每段 4096 位元組、公鑰 65 位元組
}

/** 回傳這個地址是不是已經失效 */
async function send(device, message, keys, ttl = 86400) {
    const res = await fetch(device.endpoint, {
        method: "POST",
        headers: { Authorization: await vapid(device.endpoint, keys), "Content-Encoding": "aes128gcm", "Content-Type": "application/octet-stream", TTL: String(ttl), Urgency: "high" },
        body: await encrypt(JSON.stringify(message), device),
        redirect: "manual",
    });
    const gone = res.status === 404 || res.status === 410;
    if (!res.ok && !gone) console.error("推播失敗", res.status, (await res.text()).slice(0, 200));
    else await res.body?.cancel();
    return gone;
}

// ---------- 內容 ----------

const money = (n, currency) => `${currency === "TWD" ? "NT$" : `${currency} `}${n.toLocaleString("en-US", { maximumFractionDigits: 2 })}`;

/** 這個人分攤多少（原幣別）。除不盡的規則和 App 一樣：台幣的零頭由墊款人吸收 */
function shareText({ amount, currency, payer, split, shares }, user, holder) {
    if (!split.includes(user)) return "";
    if (shares && Object.keys(shares).length === split.length && shares[user] !== undefined) return money(shares[user], currency);
    if (currency !== "TWD") {
        const each = amount / split.length;
        return Number.isInteger(each) ? money(each, currency) : `約 ${money(Math.round(each), currency)}`;
    }
    const total = Math.round(amount);
    const base = Math.floor(total / split.length);
    const wanted = payer === FUND ? holder : payer;
    const absorber = split.includes(wanted) ? wanted : [...split].sort()[0];
    return money(base + (user === absorber ? total - base * split.length : 0), currency);
}

export function describe(job, user) {
    const who = job.names?.[job.actor] || "旅伴";
    if (!job.expense) return `${who}加入了旅程`;
    const e = { ...job.expense, amount: Number(job.expense.amount), split: job.expense.split.length ? job.expense.split : [job.expense.payer] };
    const name = (id) => (id === user ? "你" : id === FUND ? "公費" : job.names?.[id] || "旅伴");
    const what = e.title === e.category ? "" : `「${e.title}」`;
    const total = money(e.amount, e.currency);
    if (e.category === "收公費") return `${who}記了收公費，你出 ${money(e.amount / e.split.length, e.currency)}`;
    if (e.category === "借款" || e.category === "還款") {
        return `${who}記了${e.category}：${name(e.payer)}${e.category === "借款" ? "借給" : "還給"}${name(e.split[0])} ${total}`;
    }
    const share = shareText(e, user, job.trip.holder);
    if (e.category === "退款") return `${who}記了退款${what} ${total}${share && `，你的份${share.startsWith("約") ? "" : " "}${share}`}`;
    const from = e.payer === user ? "，由你付" : e.payer === FUND ? "，從公費付" : "";
    return `${who}記了${what || e.category} ${total}${from}${share && `，你的份${share.startsWith("約") ? "" : " "}${share}`}`;
}

/** 整理成每台裝置要收到的通知。離線時記的帳會一次傳上來，同一趟超過 3 筆就合成一則 */
export function plan(jobs) {
    const groups = new Map();
    for (const job of jobs) {
        for (const device of job.devices) {
            const id = `${device.endpoint} ${job.trip.id} ${Boolean(job.expense)}`;
            if (!groups.has(id)) groups.set(id, { device, trip: job.trip, jobs: [] });
            groups.get(id).jobs.push(job);
        }
    }
    return [...groups.values()].flatMap(({ device, trip, jobs: list }) => {
        const message = (body) => ({ device, message: { title: trip.title, body, url: `/#/trip/${trip.id}/${list[0].expense ? "money" : "plan"}` } });
        if (list.length <= 3) return list.map((job) => message(describe(job, device.user)));
        return [message(`旅伴記了 ${list.length} 筆和你有關的帳`)];
    });
}

// ---------- 提醒：出發前一晚的行李、旅行中每天早上的第一站 ----------

const HOME = "Asia/Taipei"; // 舊版 App 沒有回報時區時用這個
const EVENING = ["20:00", "23:00"];
const MORNING = ["08:00", "11:00"]; // 超過結束時間就不補發
const EARLIEST = "05:00";
const REMINDER_TTL = 3 * 3600; // 手機關機太久就不用再收到

/** 某個時區現在的日期和時間 */
function clock(zone, now) {
    const read = (timeZone) => new Intl.DateTimeFormat("en-CA", { timeZone, dateStyle: "short", timeStyle: "medium", hourCycle: "h23" }).format(now);
    let text;
    try { text = read(zone || HOME); } catch { text = read(HOME); }
    const [date, time] = text.split(", ");
    return { date, time: time.slice(0, 5) };
}

const nextDay = (date) => new Date(Date.parse(`${date}T00:00:00Z`) + 86400000).toISOString().slice(0, 10);
const within = (time, [from, to]) => time >= from && time < to;

/** 第一站比較早時，提前到一小時前提醒 */
function morningStart(time) {
    if (!/^\d\d:\d\d$/.test(time)) return MORNING[0];
    const minutes = Math.max(0, Number(time.slice(0, 2)) * 60 + Number(time.slice(3)) - 60);
    const before = `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
    return before < EARLIEST ? EARLIEST : before < MORNING[0] ? before : MORNING[0];
}

/** 現在該發的提醒。前一晚看手機的時區；早上看第一站當地的時區，飛到國外還沒打開 App 也不會錯 */
export function reminders(rows, zoneAt, now = Date.now()) {
    return rows.flatMap(({ trip, device, mine, shared, stops }) => {
        const list = [];
        const add = (kind, date, tab, body) => list.push({
            device, ttl: REMINDER_TTL, claim: { endpoint: device.endpoint, trip: trip.id, kind, date },
            message: { title: trip.title, body, url: `/#/trip/${trip.id}/${tab}` },
        });
        const home = clock(device.zone, now);
        if (mine + shared > 0 && nextDay(home.date) === trip.start && within(home.time, EVENING)) {
            const own = mine ? `還有 ${mine} 樣行李沒收` : "";
            const both = shared ? `${mine ? "，" : ""}共用的還有 ${shared} 樣沒收` : "";
            add("pack", trip.start, "pack", `明天出發！${own}${both}`);
        }
        for (const stop of stops) {
            const at = stop.lat != null && stop.lng != null ? stop : trip;
            let zone = device.zone;
            try { if (at.lat != null && at.lng != null) zone = zoneAt(at.lat, at.lng); } catch { /* 座標有問題就用手機的時區 */ }
            const local = clock(zone, now);
            if (local.date === stop.date && within(local.time, [morningStart(stop.time), MORNING[1]])) {
                add("first", stop.date, "plan", `今天第一站：${stop.time ? `${stop.time} ` : ""}${stop.title}`);
            }
        }
        return list;
    });
}

const claimKey = (c) => [c.endpoint, c.trip, c.kind, c.date].join(" ");

/** 先在資料庫登記再發，同時被叫很多次也不會重複。出錯時不能影響記帳通知 */
async function dueReminders() {
    try {
        const rows = await rpc("push_reminders");
        if (!rows.length) return [];
        const { default: zoneAt } = await import("npm:@photostructure/tz-lookup@11.8.0");
        const due = reminders(rows, zoneAt);
        if (!due.length) return [];
        const claimed = new Set((await rpc("claim_reminders", { p_rows: due.map((x) => x.claim) })).map(claimKey));
        return due.filter((x) => claimed.has(claimKey(x.claim)));
    } catch (err) {
        console.error("提醒失敗", err);
        return [];
    }
}

Deno.serve(async (req) => {
    const headers = { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" };
    try {
        const keys = await getKeys();
        if (req.method === "GET") return new Response(JSON.stringify({ key: keys.public }), { headers });
        if (req.method !== "POST") return new Response("{}", { status: 405, headers });
        const list = [...plan(await rpc("take_push_jobs")), ...await dueReminders()];
        const results = await Promise.allSettled(list.map(({ device, message, ttl }) => send(device, message, keys, ttl)));
        results.forEach((r) => { if (r.status === "rejected") console.error("推播失敗", r.reason); });
        const gone = list.filter((_, i) => results[i].value).map((x) => x.device.endpoint);
        if (gone.length) await rpc("drop_push", { p_endpoints: [...new Set(gone)] });
        return new Response("{}", { headers });
    } catch (err) {
        console.error(err);
        return new Response("{}", { status: 500, headers });
    }
});
