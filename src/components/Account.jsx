import { useState } from "react";
import { LogOut, RefreshCw } from "lucide-react";
import PasskeyHint from "./PasskeyHint.jsx";
import Version from "./Version.jsx";
import Sheet from "./Sheet.jsx";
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
    const [leaving, setLeaving] = useState(false);
    if (!canSignIn) return null;

    const alert = ["offline", "auth", "error"].includes(status);
    const leave = async () => {
        setLeaving(true);
        const done = await signOut();
        setLeaving(false);
        if (done) setOpen(false);
    };

    return (
        <>
            {user ? (
                <button type="button" className={alert ? "avatar alert" : "avatar"} onClick={() => setOpen(true)}
                    aria-label={alert ? "帳號，同步需要注意" : "帳號"}>
                    {[...user.name][0]?.toUpperCase()}
                </button>
            ) : (
                <button type="button" className="btn" onClick={() => setOpen(true)}>登入</button>
            )}
            {open && (
                <Sheet title={user ? "帳號" : "登入"} onClose={() => setOpen(false)}>
                    <div className="account">
                        {user ? (
                            <>
                                <div><b>{user.name}</b><span className="muted">{user.email}</span></div>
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
                                <button type="button" className="btn primary" onClick={signIn}>用 Google 登入</button>
                                <PasskeyHint />
                            </>
                        )}
                        <Version />
                    </div>
                </Sheet>
            )}
        </>
    );
}
