import { createPortal } from "react-dom";
import { hideToast, useToast } from "../lib/toast.js";

export default function Toast() {
    const toast = useToast();
    return createPortal(
        <div className="toast-area" role="status">
            {toast && (
                <div className="toast">
                    <span>{toast.message}</span>
                    {toast.undo && (
                        <button type="button" onClick={() => { toast.undo(); hideToast(); }}>復原</button>
                    )}
                </div>
            )}
        </div>,
        document.body,
    );
}
