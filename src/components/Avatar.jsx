import { useState } from "react";
import { avatarUrl, initial } from "../lib/avatar.js";

/** 頭像；圖片載入失敗（例如沒網路）時顯示名字第一個字。旁邊一定要有文字說明是誰 */
export default function Avatar({ person, className = "" }) {
    const url = avatarUrl(person);
    const [broken, setBroken] = useState("");
    const cat = url.startsWith("/cats/");
    return (
        <span className={`avatar ${cat ? "cat" : ""} ${className}`} aria-hidden="true">
            {url && url !== broken
                ? <img src={url} alt="" referrerPolicy="no-referrer" onError={() => setBroken(url)} />
                : initial(person.name)}
        </span>
    );
}
