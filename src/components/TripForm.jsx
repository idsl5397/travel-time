import { useState } from "react";
import { Trash2 } from "lucide-react";
import Sheet from "./Sheet.jsx";
import DraftNote from "./DraftNote.jsx";
import PlaceInput from "./PlaceInput.jsx";
import Cover from "./Cover.jsx";
import { COVERS } from "../lib/covers.js";
import { MAX_DAYS, addDays, diffDays, toISODate } from "../lib/date.js";
import { useDraft } from "../lib/drafts.js";
import { saveTrip } from "../lib/store.js";

export default function TripForm({ trip, onClose, onSaved, onDelete, companions = 0 }) {
    const { value: form, setValue: setForm, restored, finish, reset } = useDraft(`trip:${trip?.id ?? "new"}`, {
        title: "", destination: "", destLat: null, destLng: null, destZoom: null,
        startDate: toISODate(), endDate: addDays(toISODate(), 2), cover: 0, ...trip,
    }, trip);
    const [confirming, setConfirming] = useState(false);
    const [error, setError] = useState("");
    const set = (patch) => setForm((f) => ({ ...f, ...patch }));

    // 改出發日時，回程日跟著平移，維持原本天數
    const setStart = (startDate) => {
        if (!startDate || !form.startDate || !form.endDate) return set({ startDate });
        set({ startDate, endDate: addDays(startDate, Math.max(0, diffDays(form.startDate, form.endDate))) });
    };

    const submit = (e) => {
        e.preventDefault();
        const title = form.title.trim();
        if (!title) return setError("請幫這趟旅程取個名字");
        if (form.endDate < form.startDate) return setError("回程日不能早於出發日");
        if (diffDays(form.startDate, form.endDate) >= MAX_DAYS) return setError("日期範圍太長，請檢查年份");
        finish();
        const id = saveTrip({ ...form, title, destination: form.destination.trim() });
        onClose();
        onSaved?.(id);
    };

    return (
        <Sheet title={trip ? "編輯旅程" : "新旅程"} onClose={onClose}>
            <form onSubmit={submit} className="form">
                {restored && <DraftNote editing={Boolean(trip)} onReset={reset} />}
                <label className="field">
                    <span>旅程名稱</span>
                    <input value={form.title} maxLength={60} placeholder="例如：京都賞楓"
                        onChange={(e) => set({ title: e.target.value })} />
                </label>
                <PlaceInput label="目的地（選填）" hint="國家、城市或地區" regions value={form.destination}
                    onText={(destination) => set({ destination, destLat: null, destLng: null, destZoom: null })}
                    onPlace={({ name, lat, lng, zoom }) => setForm((f) => ({
                        ...f, title: f.title || name, destination: name, destLat: lat, destLng: lng, destZoom: zoom,
                    }))} />
                <div className="field-row">
                    <label className="field">
                        <span>出發</span>
                        <input type="date" required value={form.startDate} onChange={(e) => setStart(e.target.value)} />
                    </label>
                    <label className="field">
                        <span>回程</span>
                        <input type="date" required value={form.endDate} onChange={(e) => set({ endDate: e.target.value })} />
                    </label>
                </div>
                <fieldset className="field">
                    <legend>封面</legend>
                    <div className="cover-picker">
                        {COVERS.map((c, i) => (
                            <label key={c.name}>
                                <input type="radio" name="cover" checked={form.cover === i} onChange={() => set({ cover: i })} />
                                <Cover index={i} />
                                <span>{c.name}</span>
                            </label>
                        ))}
                    </div>
                </fieldset>
                {error && <p className="error" role="alert">{error}</p>}
                {confirming && <p className="error" role="alert">{companions} 位旅伴也會看不到這趟旅程，記帳和他們的個人行李會一起刪除，無法復原。</p>}
                <div className="form-actions">
                    {onDelete && (
                        <button type="button" className="btn danger" 
                            onClick={() => {
                                if (companions > 0 && !confirming) return setConfirming(true);
                                finish();
                                onDelete();
                            }}>
                            <Trash2 size={18} />{confirming ? "確定刪除" : "刪除"}
                        </button>
                    )}
                    <button className="btn primary">{trip ? "儲存" : "建立旅程"}</button>
                </div>
            </form>
        </Sheet>
    );
}
