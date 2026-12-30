import { useEffect, useRef, useState } from "react";
import { MapPin, Trash2, X } from "lucide-react";
import Sheet from "./Sheet.jsx";
import { formatDay } from "../lib/date.js";
import { useMaps } from "../lib/maps.js";
import { removeStop, saveStop } from "../lib/store.js";
import { showToast } from "../lib/toast.js";

/** stop 有 id 是編輯，沒有是新增（至少要帶 tripId 和 date） */
export default function StopForm({ stop, dates, onClose }) {
    const [form, setForm] = useState({
        title: "", location: "", lat: null, lng: null, startTime: "", endTime: "", note: "", ...stop,
    });
    const [error, setError] = useState("");
    const maps = useMaps();
    const placeInput = useRef(null);
    const set = (patch) => setForm((f) => ({ ...f, ...patch }));

    useEffect(() => {
        if (maps !== "ready" || !window.google?.maps?.places?.Autocomplete) return;
        const ac = new window.google.maps.places.Autocomplete(placeInput.current, {
            fields: ["name", "formatted_address", "geometry"],
        });
        const listener = ac.addListener("place_changed", () => {
            const place = ac.getPlace();
            const at = place.geometry?.location;
            if (!at) return;
            const name = place.name || place.formatted_address || "";
            setForm((f) => ({ ...f, title: f.title || name, location: name, lat: at.lat(), lng: at.lng() }));
        });
        return () => {
            listener.remove();
            window.google.maps.event.clearInstanceListeners(ac);
        };
    }, [maps]);

    const submit = (e) => {
        e.preventDefault();
        const title = form.title.trim();
        if (!title) return setError("請填寫要做什麼");
        saveStop({ ...form, title, location: form.location.trim(), note: form.note.trim() });
        onClose();
    };

    const remove = () => {
        const undo = removeStop(stop.id);
        onClose();
        showToast(`已刪除「${stop.title}」`, undo);
    };

    const overnight = form.startTime && form.endTime && form.endTime < form.startTime;

    return (
        <Sheet title={stop.id ? "編輯行程" : "新增行程"} onClose={onClose}>
            <form onSubmit={submit} className="form">
                <label className="field">
                    <span>要做什麼</span>
                    <input value={form.title} maxLength={100} placeholder="例如：看展、吃燒肉飯"
                        onChange={(e) => set({ title: e.target.value })} />
                </label>
                <label className="field">
                    <span>地點（選填）</span>
                    <input ref={placeInput} value={form.location} autoComplete="off"
                        placeholder={maps === "ready" ? "搜尋店名或景點" : "輸入店名或景點"}
                        onChange={(e) => set({ location: e.target.value, lat: null, lng: null })}
                        onKeyDown={(e) => { if (e.key === "Enter") e.preventDefault(); }} />
                </label>
                {form.lat != null && (
                    <p className="located">
                        <MapPin size={16} />已標在地圖上
                        <button type="button" className="icon-btn small" aria-label="移除地圖位置"
                            onClick={() => set({ lat: null, lng: null })}><X size={16} /></button>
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
