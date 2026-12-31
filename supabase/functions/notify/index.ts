// 發送推播通知。貼到 Supabase 的 Edge Functions，名稱要叫 notify，並關閉 JWT 驗證
// GET：回傳通知公鑰（App 開啟通知時要用）；POST：把排隊中的通知送出去。兩個都不收任何參數，所以不用登入
// 沒有用套件，也不用設定金鑰：第一次執行時自己產生，存在資料庫的 private.push_keys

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
async function send(device, message, keys) {
    const res = await fetch(device.endpoint, {
        method: "POST",
        headers: { Authorization: await vapid(device.endpoint, keys), "Content-Encoding": "aes128gcm", "Content-Type": "application/octet-stream", TTL: "86400", Urgency: "high" },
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

Deno.serve(async (req) => {
    const headers = { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" };
    try {
        const keys = await getKeys();
        if (req.method === "GET") return new Response(JSON.stringify({ key: keys.public }), { headers });
        if (req.method !== "POST") return new Response("{}", { status: 405, headers });
        const list = plan(await rpc("take_push_jobs"));
        const results = await Promise.allSettled(list.map(({ device, message }) => send(device, message, keys)));
        results.forEach((r) => { if (r.status === "rejected") console.error("推播失敗", r.reason); });
        const gone = list.filter((_, i) => results[i].value).map((x) => x.device.endpoint);
        if (gone.length) await rpc("drop_push", { p_endpoints: [...new Set(gone)] });
        return new Response("{}", { headers });
    } catch (err) {
        console.error(err);
        return new Response("{}", { status: 500, headers });
    }
});
