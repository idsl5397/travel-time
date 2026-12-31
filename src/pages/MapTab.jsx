import { useState } from "react";
import { Navigation, Pencil } from "lucide-react";
import RouteBar from "../components/RouteBar.jsx";
import StopForm from "../components/StopForm.jsx";
import TripMap from "../components/TripMap.jsx";
import { MODES, legsOf, suggestMode } from "../lib/legs.js";
import { directionsUrl, useMaps } from "../lib/maps.js";
import { stopsOfDay } from "../lib/model.js";
import { useLegs } from "../lib/useLegs.js";

const MODE_KEY = "travel_time_mode";

const MESSAGES = {
    nokey: "尚未設定 Google 地圖金鑰，所以無法顯示地圖。",
    error: "地圖載入失敗，可能是沒有網路或金鑰無法使用。",
};

export default function MapTab({ trip, data, date, allDates }) {
    const maps = useMaps();
    const [editing, setEditing] = useState(null);
    const [selectedId, setSelectedId] = useState(null);
    // 編號與行程頁一致
    const stops = stopsOfDay(data.stops, trip.id, date).map((s, i) => ({ ...s, number: i + 1 }));
    const located = stops.filter((s) => s.lat != null);
    // 選過的交通方式會記住；沒選過就依距離建議
    const [picked, setPicked] = useState(() => localStorage.getItem(MODE_KEY));
    const mode = picked in MODES ? picked : suggestMode(legsOf(located));
    const { legs, retry } = useLegs(located, mode, date, maps === "ready");
    const pickMode = (next) => {
        setPicked(next);
        try { localStorage.setItem(MODE_KEY, next); } catch { /* 記不住也不影響使用 */ }
    };
    const missing = stops.length - located.length;
    const selected = stops.find((s) => s.id === selectedId);
    const edit = (s) => setEditing(data.stops.find((x) => x.id === s.id));

    return (
        <>
            {maps === "ready" && (
                <TripMap trip={trip} stops={located} legs={legs} onSelect={(s) => setSelectedId(s.id)}
                    onPick={(at) => setEditing({ tripId: trip.id, date, ...at })} />
            )}
            {(maps === "loading" || maps === "idle") && <div className="map placeholder">正在載入地圖…</div>}

            {MESSAGES[maps] ? (
                <div className="map-fallback">
                    <p className="notice">{MESSAGES[maps]}行程仍可用下方按鈕導航。</p>
                    <ul className="place-list">
                        {stops.map((s) => <li key={s.id}><PlaceRow stop={s} onEdit={edit} /></li>)}
                    </ul>
                    {stops.length === 0 && <p className="muted">這天還沒有行程。</p>}
                </div>
            ) : (
                <div className="map-foot">
                    {legs.length > 0 && <RouteBar legs={legs} mode={mode} onMode={pickMode} onRetry={retry} />}
                    {selected ? <PlaceRow stop={selected} onEdit={edit} /> : (legs.length === 0 || missing > 0) && (
                        <p className="muted">
                            {legs.length === 0 && "點地圖上的任一處可以新增行程。"}
                            {missing > 0 && `有 ${missing} 個行程還沒有位置，編輯時選地點就會出現。`}
                        </p>
                    )}
                </div>
            )}
            {editing && <StopForm trip={trip} stop={editing} dates={allDates} onClose={() => setEditing(null)} />}
        </>
    );
}

function PlaceRow({ stop, onEdit }) {
    const url = directionsUrl(stop);
    return (
        <div className="place-row">
            <span className="stop-dot">{stop.number}</span>
            <div>
                <b>{stop.title}</b>
                <span className="muted">{[stop.startTime, stop.location].filter(Boolean).join("・")}</span>
            </div>
            <button type="button" className="icon-btn" onClick={() => onEdit(stop)} aria-label={`編輯 ${stop.title}`}><Pencil size={18} /></button>
            {url && <a className="icon-btn" href={url} target="_blank" rel="noreferrer" aria-label={`導航到 ${stop.title}`}><Navigation size={20} /></a>}
        </div>
    );
}
