import { useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { applyUpdate, useUpdate } from "../lib/update.js";

export default function UpdateBanner() {
    const { ready, applying } = useUpdate();
    const [later, setLater] = useState(false);
    return createPortal(
        <div className="update-area" role="status">
            {ready && (!later || applying) && (
                <div className="update">
                    <img src="/cats/wave.webp" alt="" width="40" height="40" />
                    <span>{applying ? "正在換上新版…" : "有新版本了"}</span>
                    {!applying && (
                        <>
                            <button type="button" className="btn primary" onClick={applyUpdate}>更新</button>
                            <button type="button" className="icon-btn" onClick={() => setLater(true)} aria-label="稍後再更新"><X size={20} /></button>
                        </>
                    )}
                </div>
            )}
        </div>,
        document.body,
    );
}
