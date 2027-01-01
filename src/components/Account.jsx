import { useState } from "react";
import { LogOut, Pencil, RefreshCw } from "lucide-react";
import Avatar from "./Avatar.jsx";
import PasskeyHint from "./PasskeyHint.jsx";
import ProfileForm from "./ProfileForm.jsx";
import PushSwitch from "./PushSwitch.jsx";
import ThemeSwitch from "./ThemeSwitch.jsx";
import Version from "./Version.jsx";
import Sheet from "./Sheet.jsx";
import { inAppBrowser } from "../lib/companions.js";
import { canSignIn, signIn, signOut, syncNow, useAccount } from "../lib/store.js";

const STATUS = {
    idle: "已同步",
    syncing: "同步中…",
    offline: "目前連不上網路，變更先存在這台裝置，連上後會自動上傳。",
    auth: "登入已過期，請重新登入才能繼續同步。",
    error: "同步失敗，變更仍存在這台裝置，稍後會自動再試。",
};

export default function Account() {
    const { user, status, waiting } = useAccount();
    const [open, setOpen] = useState(false);
    const [editing, setEditing] = useState(false);
    const [leaving, setLeaving] = useState(false);
    if (!canSignIn) return null;

    const close = () => {
        setOpen(false);
        setEditing(false);
    };
    const alert = ["offline", "auth", "error"].includes(status);
    const leave = async () => {
        setLeaving(true);
        const done = await signOut();
        setLeaving(false);
        if (done) close();
    };

    return (
        <>
            {user ? (
                <button type="button" className="avatar-btn" onClick={() => setOpen(true)}
                    aria-label={alert ? "設定，同步需要注意" : "設定"}>
                    <Avatar person={user} className={alert ? "alert" : ""} />
                </button>
            ) : (
                <button type="button" className="btn" onClick={() => setOpen(true)}>登入</button>
            )}
            {open && user && editing && (
                <Sheet key="profile" guard title="個人檔案" onClose={close}>
                    <ProfileForm user={user} onDone={() => setEditing(false)} />
                </Sheet>
            )}
            {open && !(user && editing) && (
                <Sheet key="settings" title={user ? "設定" : "登入與設定"} onClose={close}>
                    <div className="account">
                        {user ? (
                            <>
                                <button type="button" className="profile-card" onClick={() => setEditing(true)}>
                                    <Avatar person={user} />
                                    <span><b>{user.name}</b><span className="muted">{user.email}</span></span>
                                    <span className="edit"><Pencil size={16} />編輯</span>
                                </button>
                                <p role="status">
                                    {STATUS[status]}{waiting > 0 && status !== "syncing" && `（${waiting} 筆待上傳）`}
                                </p>
                                {status === "auth"
                                    ? <><button type="button" className="btn primary" onClick={signIn}>用 Google 重新登入</button><PasskeyHint /></>
                                    : <button type="button" className="btn" onClick={syncNow} disabled={status === "syncing"}><RefreshCw size={18} />立即同步</button>}
                                <button type="button" className="btn danger" onClick={leave} disabled={leaving}><LogOut size={18} />登出</button>
                            </>
                        ) : (
                            <>
                                <p>登入後，旅程會存到雲端，換手機或用電腦打開都看得到。這台裝置上現有的旅程會一起加入帳號。</p>
                                {inAppBrowser()
                                    ? <p className="notice">Google 不允許在這個 App 裡登入。請從選單選「用瀏覽器開啟」。</p>
                                    : <><button type="button" className="btn primary" onClick={signIn}>用 Google 登入</button><PasskeyHint /></>}
                            </>
                        )}
                        {user && <PushSwitch userId={user.id} />}
                        <ThemeSwitch />
                        <Version />
                    </div>
                </Sheet>
            )}
        </>
    );
}
