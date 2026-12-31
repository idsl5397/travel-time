import { Plus } from "lucide-react";
import Cat from "./Cat.jsx";
import Cover from "./Cover.jsx";
import PasskeyHint from "./PasskeyHint.jsx";
import { inAppBrowser } from "../lib/companions.js";
import { canSignIn, signIn } from "../lib/store.js";

const POINTS = [
    { pose: "plan", title: "一起編輯", text: "傳個連結給旅伴，行程大家一起排" },
    { pose: "split", title: "自動分帳", text: "誰先付都沒關係，誰該給誰直接算好" },
    { pose: "pack", title: "行李清單", text: "自己的和共用的分開列，收好就打勾" },
];

/** 還沒登入、也沒有旅程的人第一次看到的畫面 */
export default function Welcome({ onStart }) {
    return (
        <div className="empty welcome">
            <div className="empty-art"><Cover index={0} /><Cat size={124} pose="wave" /></div>
            <h1><span>和旅伴一起</span><span>排行程、記帳、收行李</span></h1>
            <ul>
                {POINTS.map(({ pose, title, text }) => (
                    <li key={title}>
                        <Cat size={104} pose={pose} />
                        <span><b>{title}</b><span className="muted">{text}</span></span>
                    </li>
                ))}
            </ul>
            <button type="button" className="btn primary" onClick={onStart}><Plus size={18} />建立第一趟旅程</button>
            {canSignIn && (
                <>
                    <p className="hint">不登入也能先用。登入後才能邀請旅伴，換手機也看得到。</p>
                    {inAppBrowser()
                        ? <p className="notice">Google 不允許在這個 App 裡登入。想登入的話，請先從選單選「用瀏覽器開啟」，再建立旅程。</p>
                        : <><button type="button" className="btn" onClick={signIn}>已經有帳號？用 Google 登入</button><PasskeyHint /></>}
                </>
            )}
        </div>
    );
}
