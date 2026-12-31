import { Bell, BellOff } from "lucide-react";
import Toggle from "./Toggle.jsx";
import { disablePush, enablePush, usePush } from "../lib/push.js";

const PROBLEMS = {
    install: "iPhone 要先加到主畫面：按瀏覽器的分享按鈕，選「加入主畫面」，再從主畫面打開就能開通知。",
    old: "通知需要 iOS 16.4 以上，請先更新 iPhone 的系統。",
    blocked: "這個網站的通知被擋住了。請到手機或瀏覽器的設定裡允許通知，再回來打開。",
    none: "這個瀏覽器不支援通知。",
};

export default function PushSwitch({ userId }) {
    const { on, busy, problem } = usePush();
    return (
        <div className="setting-group">
            <Toggle label="通知" on={on} disabled={busy || Boolean(problem)} onChange={(next) => (next ? enablePush(userId) : disablePush())}
                icons={[<BellOff key="off" size={20} />, <Bell key="on" size={20} />]} />
            <p className="hint">{PROBLEMS[problem] ?? "有人記了和你有關的帳、有人加入旅程時通知你；出發前一晚提醒沒收的行李，旅行中每天早上告訴你第一站。只影響這台裝置。"}</p>
        </div>
    );
}
