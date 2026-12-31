import { useState } from "react";
import { Trash2 } from "lucide-react";
import Sheet from "./Sheet.jsx";
import { formatRange } from "../lib/date.js";
import { ownsTrip } from "../lib/model.js";
import { removeTrip, useAccount } from "../lib/store.js";
import { showToast } from "../lib/toast.js";

/** 首頁長按旅程後的確認：要先勾選才能刪除 */
export default function DeleteTripSheet({ trip, data, onClose }) {
    const { user } = useAccount();
    const [sure, setSure] = useState(false);
    const count = (table) => data[table].filter((r) => r.tripId === trip.id).length;
    const companions = Math.max(0, count("members") - 1);
    const contents = [
        [count("stops"), "個行程"], [count("items"), "樣行李"], [count("expenses"), "筆帳"], [count("journals"), "篇日記"],
    ].filter(([n]) => n).map(([n, unit]) => `${n} ${unit}`).join("、");

    const remove = () => {
        onClose();
        showToast(`已刪除「${trip.title}」`, removeTrip(trip.id));
    };

    if (!ownsTrip(data, trip.id, user?.id)) {
        return (
            <Sheet title="不能刪除這趟旅程" onClose={onClose}>
                <div className="form">
                    <p>「{trip.title}」是旅伴建立的，只有建立者能刪除。不想再看到它的話，可以打開旅程，從右上角的旅伴名單退出。</p>
                    <button type="button" className="btn" onClick={onClose}>知道了</button>
                </div>
            </Sheet>
        );
    }
    return (
        <Sheet title="刪除旅程" onClose={onClose}>
            <div className="form">
                <p><b className="delete-name">{trip.title}</b><br /><span className="muted">{formatRange(trip.startDate, trip.endDate)}</span></p>
                <p>{contents ? `裡面的 ${contents}會一起刪除。` : "這趟旅程裡還沒有內容。"}</p>
                {companions > 0 && <p className="error">{companions} 位旅伴也會看不到這趟旅程，他們的個人行李會一起刪除，無法復原。</p>}
                <label className="switch">
                    <input type="checkbox" checked={sure} onChange={(e) => setSure(e.target.checked)} />
                    <span>我知道，要刪除整趟旅程</span>
                </label>
                <div className="form-actions">
                    <button type="button" className="btn" onClick={onClose}>取消</button>
                    <button type="button" className="btn danger" disabled={!sure} onClick={remove}><Trash2 size={18} />刪除旅程</button>
                </div>
            </div>
        </Sheet>
    );
}
