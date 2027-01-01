import { useState } from "react";
import { Navigation, Pencil } from "lucide-react";
import RouteBar from "../components/RouteBar.jsx";
import StopForm from "../components/StopForm.jsx";
import TripMap from "../components/TripMap.jsx";
import { directionsUrl } from "../lib/legs.js";
import { quotaText } from "../lib/quota.js";
import { stopsOfDay } from "../lib/model.js";
import { useTheme } from "../lib/theme.js";
import { useDayRoute } from "../lib/useDayRoute.js";

const MESSAGES = {
    nokey: "尚未設定 Google 地圖金鑰，所以無法顯示地圖。",
    error: "地圖載入失敗，可能是沒有網路或金鑰無法使用。",
};

export default function MapTab({ trip, data, date, allDates }) {
    const theme = useTheme();
    const [editing, setEditing] = useState(null);
    const [selectedId, setSelectedId] = useState(null);
    // 編號與行程頁一致
    const stops = stopsOfDay(data.stops, trip.id, date).map((s, i) => ({ ...s, number: i + 1 }));
    const { maps, located, mode, pickMode, legs, retry } = useDayRoute(stops, date, true);
    const message = maps === "quota" ? quotaText("地圖") : MESSAGES[maps];
    const missing = stops.length - located.length;
    const selected = stops.find((s) => s.id === selectedId);
    const edit = (s) => setEditing(data.stops.find((x) => x.id === s.id));

    return (
        <>
            {maps === "ready" && (
                <TripMap key={theme} dark={theme === "dark"} trip={trip} stops={located} legs={legs} onSelect={(s) => setSelectedId(s.id)}
                    onPick={(at) => setEditing({ tripId: trip.id, date, ...at })} />
            )}
            {(maps === "loading" || maps === "idle") && <div className="map placeholder">正在載入地圖…</div>}

            {message ? (
                <div className="map-fallback">
                    <p className="notice">{message}行程仍可用下方按鈕導航。</p>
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
