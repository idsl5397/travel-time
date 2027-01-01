import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { swipeDown } from "../lib/swipeDown.js";

/**
 * 從下方跳出的視窗。點外面、往下滑、叉叉和 Esc 都會滑下去收起
 * 不會問要不要放棄：有輸入內容的表單要用 useDraft 留草稿
 * 不用原生 <dialog>：它在最上層，會蓋住「復原」提示
 */
export default function Sheet({ title, onClose, children }) {
    const panel = useRef(null);
    const swipe = useRef(null);
    const pressed = useRef(false); // 這次點擊是不是從外面開始的；在欄位裡選字拖到外面放開不算
    const close = useRef(onClose);
    useEffect(() => { close.current = onClose; });

    useEffect(() => {
        const root = document.getElementById("root");
        const before = document.activeElement;
        root.inert = true;
        document.body.classList.add("no-scroll");
        panel.current.focus();
        swipe.current = swipeDown(panel.current, () => close.current());
        const onKey = (e) => { if (e.key === "Escape") swipe.current.leave(); };
        document.addEventListener("keydown", onKey);
        return () => {
            swipe.current.stop();
            root.inert = false;
            document.body.classList.remove("no-scroll");
            document.removeEventListener("keydown", onKey);
            before?.focus?.();
        };
    }, []);

    return createPortal(
        <div className="sheet-backdrop" onPointerDown={(e) => { pressed.current = e.target === e.currentTarget; }}
            onClick={(e) => { if (pressed.current && e.target === e.currentTarget) swipe.current.leave(); }}>
            <section className="sheet" role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={panel}>
                <header className="sheet-head">
                    <h2>{title}</h2>
                    <button type="button" className="icon-btn" onClick={() => swipe.current.leave()} aria-label="關閉"><X size={22} /></button>
                </header>
                {children}
            </section>
        </div>,
        document.body,
    );
}
