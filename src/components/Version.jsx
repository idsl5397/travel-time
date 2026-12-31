import { useState } from "react";
import { applyUpdate, build, checkForUpdate, useUpdate } from "../lib/update.js";

const RESULT = { found: "找到新版本，正在下載…", latest: "已經是最新版", failed: "現在無法檢查，請確認網路" };

export default function Version() {
    const { ready, applying } = useUpdate();
    const [note, setNote] = useState("");
    const at = new Date(build.at);
    const check = async () => {
        setNote("檢查中…");
        setNote(RESULT[await checkForUpdate()]);
    };
    return (
        <div className="version">
            <p className="muted" role="status">
                版本 {at.getMonth() + 1}/{at.getDate()}・{build.id}{ready ? "，有新版本" : note && `，${note}`}
            </p>
            {ready
                ? <button type="button" className="btn primary" onClick={applyUpdate} disabled={applying}>{applying ? "更新中…" : "更新"}</button>
                : <button type="button" className="btn" onClick={check}>檢查更新</button>}
        </div>
    );
}
