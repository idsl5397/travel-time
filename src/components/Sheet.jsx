import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";

// 不用原生 <dialog>：它在最上層，會蓋住 Google 地點搜尋的下拉選單
export default function Sheet({ title, onClose, children }) {
    const panel = useRef(null);
    const close = useRef(onClose);
    useEffect(() => { close.current = onClose; });

    useEffect(() => {
        const root = document.getElementById("root");
        const before = document.activeElement;
        root.inert = true;
        document.body.classList.add("no-scroll");
        panel.current.focus();
        const onKey = (e) => { if (e.key === "Escape") close.current(); };
        document.addEventListener("keydown", onKey);
        return () => {
            root.inert = false;
            document.body.classList.remove("no-scroll");
            document.removeEventListener("keydown", onKey);
            before?.focus?.();
        };
    }, []);

    return createPortal(
        <div className="sheet-backdrop">
            <section className="sheet" role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={panel}>
                <header className="sheet-head">
                    <h2>{title}</h2>
                    <button type="button" className="icon-btn" onClick={onClose} aria-label="關閉"><X size={22} /></button>
                </header>
                {children}
            </section>
        </div>,
        document.body,
    );
}
