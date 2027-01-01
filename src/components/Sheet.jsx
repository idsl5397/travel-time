import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { swipeDown } from "../lib/swipeDown.js";

/**
 * 從下方跳出的視窗。點外面、往下滑、叉叉和 Esc 都能關
 * guard：有輸入過內容時，點外面或往下滑會先問，免得不小心弄丟
 * 不用原生 <dialog>：它在最上層，會蓋住「復原」提示
 */
export default function Sheet({ title, onClose, guard = false, children }) {
    const panel = useRef(null);
    const edited = useRef(false);
    const pressed = useRef(false); // 這次點擊是不是從外面開始的；在欄位裡選字拖到外面放開不算
    const [asking, setAsking] = useState(false);

    /** 可以關就回傳 true；要先問就回傳 false */
    const mayClose = () => {
        if (!guard || !edited.current) return true;
        document.activeElement?.blur(); // 收起鍵盤，才看得到問題
        setAsking(true);
        return false;
    };
    const latest = useRef(null);
    useEffect(() => { latest.current = { onClose, mayClose }; });

    useEffect(() => {
        const root = document.getElementById("root");
        const before = document.activeElement;
        root.inert = true;
        document.body.classList.add("no-scroll");
        panel.current.focus();
        const onKey = (e) => { if (e.key === "Escape") latest.current.onClose(); };
        document.addEventListener("keydown", onKey);
        const stop = swipeDown(panel.current, () => latest.current.mayClose(), () => latest.current.onClose());
        return () => {
            stop();
            root.inert = false;
            document.body.classList.remove("no-scroll");
            document.removeEventListener("keydown", onKey);
            before?.focus?.();
        };
    }, []);

    return createPortal(
        <div className="sheet-backdrop" onPointerDown={(e) => { pressed.current = e.target === e.currentTarget; }}
            onClick={(e) => { if (pressed.current && e.target === e.currentTarget && mayClose()) onClose(); }}>
            <section className="sheet" role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={panel}
                onInput={() => { edited.current = true; setAsking(false); }}>
                <header className="sheet-head">
                    <h2>{title}</h2>
                    <button type="button" className="icon-btn" onClick={onClose} aria-label="關閉"><X size={22} /></button>
                    {asking && (
                        <div className="sheet-ask" role="alert">
                            <p>還沒儲存，要放棄剛剛輸入的內容嗎？</p>
                            <button type="button" className="btn" onClick={() => setAsking(false)}>繼續編輯</button>
                            <button type="button" className="btn danger" onClick={onClose}>放棄</button>
                        </div>
                    )}
                </header>
                {children}
            </section>
        </div>,
        document.body,
    );
}
