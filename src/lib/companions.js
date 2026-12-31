// 邀請與成員管理：這些動作一定要連網，不走離線同步
import { supabase } from "./supabase.js";

const PENDING_INVITE = "travel_time_invite";

async function run(query) {
    const { data, error } = await query;
    if (error) throw Object.assign(new Error(error.message), { code: error.code });
    return data;
}

export const createInvite = (tripId) => run(supabase.rpc("create_invite", { p_trip: tripId }));
export const revokeInvite = (tripId) => run(supabase.rpc("revoke_invite", { p_trip: tripId }));
export const joinTrip = (token) => run(supabase.rpc("join_trip", { p_token: token }));

export async function inviteInfo(token) {
    const [row] = await run(supabase.rpc("invite_info", { p_token: token }));
    if (!row) return null;
    return {
        tripId: row.trip_id, title: row.title, destination: row.destination, cover: row.cover,
        startDate: row.start_date, endDate: row.end_date, inviter: row.inviter, joined: row.joined,
    };
}

export async function removeMember(tripId, userId) {
    const rows = await run(supabase.from("trip_members").delete().eq("trip_id", tripId).eq("user_id", userId).select("user_id"));
    if (!rows.length) throw new Error("沒有移除任何人");
}

/** openExternalBrowser 是 LINE 的參數：用手機瀏覽器開啟，否則 Google 會拒絕登入 */
export const inviteUrl = (token) => `${window.location.origin}/?openExternalBrowser=1#/join/${token}`;

/** 這些 App 的內建瀏覽器不能用 Google 登入 */
export const inAppBrowser = () => /\bLine\/|FBAN|FBAV|Instagram|MicroMessenger/i.test(navigator.userAgent);

// 登入會離開網站再回來，先記住要加入哪一趟
export const rememberInvite = (token) => localStorage.setItem(PENDING_INVITE, token);
export function takeInvite() {
    const token = localStorage.getItem(PENDING_INVITE);
    localStorage.removeItem(PENDING_INVITE);
    return token;
}
