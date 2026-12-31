import { useState } from "react";
import { Copy, Link, LogOut, Share2, UserMinus } from "lucide-react";
import Avatar from "./Avatar.jsx";
import PasskeyHint from "./PasskeyHint.jsx";
import Sheet from "./Sheet.jsx";
import { createInvite, inviteUrl, removeMember, revokeInvite } from "../lib/companions.js";
import { canSignIn, flushChanges, signIn, syncNow, useAccount, useData } from "../lib/store.js";
import { showToast } from "../lib/toast.js";

export default function CompanionsSheet({ trip, members, isOwner, onClose }) {
    const { user } = useAccount();
    const { profiles } = useData();
    const [url, setUrl] = useState("");
    const [busy, setBusy] = useState(false);
    const [asking, setAsking] = useState(null); // 等待確認要移除的 userId

    const act = async (fn, failed) => {
        setBusy(true);
        try {
            await fn();
        } catch (err) {
            console.error(failed, err);
            showToast(`${failed}，請確認網路後再試`);
        }
        setBusy(false);
    };
    const invite = () => act(async () => {
        if (!await flushChanges()) throw new Error("旅程還沒上傳");
        setUrl(inviteUrl(await createInvite(trip.id)));
    }, "無法產生邀請連結");
    const revoke = () => act(async () => {
        await revokeInvite(trip.id);
        setUrl("");
        showToast("連結已停用，已加入的旅伴不受影響");
    }, "無法停用連結");
    const copy = async () => {
        try {
            await navigator.clipboard.writeText(url);
            showToast("已複製連結");
        } catch {
            showToast("無法自動複製，請長按連結選取");
        }
    };
    const share = () => navigator.share({ title: trip.title, text: `一起規劃「${trip.title}」`, url }).catch(() => {});
    const remove = (member) => act(async () => {
        await removeMember(trip.id, member.userId);
        setAsking(null);
        if (member.userId === user.id) {
            onClose();
            window.location.hash = "#/";
            showToast(`已退出「${trip.title}」`);
        }
        await syncNow();
    }, "操作失敗");

    if (!user) {
        return (
            <Sheet title="旅伴" onClose={onClose}>
                <div className="account">
                    <p>登入後就能邀請旅伴，一起編輯行程和共用行李。</p>
                    {canSignIn && <button type="button" className="btn primary" onClick={signIn}>用 Google 登入</button>}
                    <PasskeyHint />
                </div>
            </Sheet>
        );
    }

    return (
        <Sheet title="旅伴" onClose={onClose}>
            <div className="account">
                <ul className="members">
                    {members.map((m) => {
                        const me = m.userId === user.id;
                        const removable = m.role !== "owner" && (isOwner || me);
                        return (
                            <li key={m.userId}>
                                <Avatar person={{ ...profiles.find((p) => p.userId === m.userId), name: m.name }} />
                                <b>{m.name || "旅伴"}{me && "（你）"}</b>
                                {m.role === "owner" && <span className="muted">建立者</span>}
                                {removable && asking !== m.userId && (
                                    <button type="button" className="icon-btn" onClick={() => setAsking(m.userId)}
                                        aria-label={me ? "退出旅程" : `移除 ${m.name}`}>{me ? <LogOut size={20} /> : <UserMinus size={20} />}</button>
                                )}
                                {asking === m.userId && (
                                    <div className="confirm">
                                        <p>{me ? "退出後就看不到這趟旅程，你的個人行李清單也會刪除，記過的帳會留下。" : `移除後，${m.name} 會看不到這趟旅程，對方的個人行李清單也會刪除，記過的帳會留下。`}</p>
                                        <button type="button" className="btn" onClick={() => setAsking(null)}>取消</button>
                                        <button type="button" className="btn danger" disabled={busy} onClick={() => remove(m)}>{me ? "退出" : "移除"}</button>
                                    </div>
                                )}
                            </li>
                        );
                    })}
                </ul>
                {isOwner && (url ? (
                    <div className="invite">
                        <p>把連結傳給旅伴，7 天內有效。拿到連結的人都能加入。</p>
                        <p className="invite-url">{url}</p>
                        <div className="form-actions">
                            {navigator.share && <button type="button" className="btn primary" onClick={share}><Share2 size={18} />分享</button>}
                            <button type="button" className={navigator.share ? "btn" : "btn primary"} onClick={copy}><Copy size={18} />複製連結</button>
                        </div>
                        <button type="button" className="btn danger" onClick={revoke} disabled={busy}>停用連結</button>
                    </div>
                ) : (
                    <button type="button" className="btn primary" onClick={invite} disabled={busy}>
                        <Link size={18} />{busy ? "請稍候…" : "邀請旅伴"}
                    </button>
                ))}
                {!isOwner && <p className="muted">想邀請更多人，請建立者傳連結。</p>}
            </div>
        </Sheet>
    );
}
