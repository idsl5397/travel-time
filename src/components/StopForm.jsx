import { useState } from "react";
import { MapPin, Trash2, X } from "lucide-react";
import PlaceInput from "./PlaceInput.jsx";
import Sheet from "./Sheet.jsx";
import DraftNote from "./DraftNote.jsx";
import { formatDay } from "../lib/date.js";
import { useDraft } from "../lib/drafts.js";
import { searchBias } from "../lib/maps.js";
import { removeStop, saveStop } from "../lib/store.js";
import { showToast } from "../lib/toast.js";

/** stop 有 id 是編輯，沒有是新增（至少要帶 tripId 和 date） */
export default function StopForm({ trip, stop, dates, onClose }) {
    // 從地圖點選的和一般新增各留一份草稿
    const { value: form, setValue: setForm, restored, finish, reset } = useDraft(
        stop.id ? `stop:${stop.id}` : `stop:${"lat" in stop ? "map" : "new"}:${stop.tripId}`,
        { title: "", location: "", lat: null, lng: null, placeId: null, startTime: "", endTime: "", note: "", ...stop },
        stop.id ? stop : null,
        (draft) => (stop.id ? draft : { ...draft, ...stop }), // 日期用現在看的這天，位置用這次在地圖上點的
    );
    const [error, setError] = useState("");
    const set = (patch) => setForm((f) => ({ ...f, ...patch }));

    const submit = (e) => {
        e.preventDefault();
        const title = form.title.trim();
        if (!title) return setError("請填寫要做什麼");
        finish();
        saveStop({ ...form, title, location: form.location.trim(), note: form.note.trim() });
        onClose();
    };

    const remove = () => {
        finish();
        const undo = removeStop(stop.id);
        onClose();
        showToast(`已刪除「${stop.title}」`, undo);
    };

    const overnight = form.startTime && form.endTime && form.endTime < form.startTime;

    return (
        <Sheet title={stop.id ? "編輯行程" : "新增行程"} onClose={onClose}>
            <form onSubmit={submit} className="form">
                {restored && <DraftNote editing={Boolean(stop.id)} onReset={reset} />}
                <label className="field">
                    <span>要做什麼</span>
                    <input value={form.title} maxLength={100} placeholder="例如：看展、吃燒肉飯"
                        onChange={(e) => set({ title: e.target.value })} />
                </label>
                <PlaceInput label="地點（選填）" hint="店名或景點" bias={searchBias(trip)} value={form.location}
                    onText={(location) => set({ location, lat: null, lng: null, placeId: null })}
                    onPlace={({ name, lat, lng, placeId }) => setForm((f) => ({ ...f, title: f.title || name, location: name, lat, lng, placeId }))} />
                {form.lat != null && (
                    <p className="located">
                        <MapPin size={16} />已標在地圖上
                        <button type="button" className="icon-btn small" aria-label="移除地圖位置"
                            onClick={() => set({ lat: null, lng: null, placeId: null })}><X size={16} /></button>
                    </p>
                )}
                <label className="field">
                    <span>哪一天</span>
                    <select value={form.date} onChange={(e) => set({ date: e.target.value })}>
                        {dates.map((d, i) => <option key={d} value={d}>第 {i + 1} 天・{formatDay(d)}</option>)}
                    </select>
                </label>
                <div className="field-row">
                    <label className="field">
                        <span>開始（選填）</span>
                        <input type="time" value={form.startTime} onChange={(e) => set({ startTime: e.target.value })} />
                    </label>
                    <label className="field">
                        <span>結束（選填）</span>
                        <input type="time" value={form.endTime} onChange={(e) => set({ endTime: e.target.value })} />
                    </label>
                </div>
                {overnight && <p className="hint">結束時間會算成隔天。</p>}
                <label className="field">
                    <span>備註或心得（選填）</span>
                    <textarea rows={3} value={form.note} placeholder="訂位代號、必點、當下的心情"
                        onChange={(e) => set({ note: e.target.value })} />
                </label>
                {error && <p className="error" role="alert">{error}</p>}
                <div className="form-actions">
                    {stop.id && (
                        <button type="button" className="btn danger" onClick={remove}><Trash2 size={18} />刪除</button>
                    )}
                    <button className="btn primary">{stop.id ? "儲存" : "加入行程"}</button>
                </div>
            </form>
        </Sheet>
    );
}
