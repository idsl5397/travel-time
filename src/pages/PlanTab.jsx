import { useState } from "react";
import { Plus } from "lucide-react";
import Cat from "../components/Cat.jsx";
import ModePicker from "../components/ModePicker.jsx";
import StopForm from "../components/StopForm.jsx";
import Timeline from "../components/Timeline.jsx";
import { formatDuration } from "../lib/legs.js";
import { quotaText } from "../lib/quota.js";
import { stopsOfDay } from "../lib/model.js";
import { reorderStop, saveJournal } from "../lib/store.js";
import { useDayRoute } from "../lib/useDayRoute.js";

export default function PlanTab({ trip, data, date, allDates, wide }) {
    const [editing, setEditing] = useState(null);
    const stops = stopsOfDay(data.stops, trip.id, date);
    const route = useDayRoute(stops, date);
    const { legs, mode } = route;
    const done = legs.length > 0 && legs.every((l) => l.status === "ok");
    const noQuota = route.maps === "quota" || legs.some((l) => l.status === "quota");
    const journal = data.journals.find((j) => j.tripId === trip.id && j.date === date)?.text ?? "";
    const add = () => setEditing({ tripId: trip.id, date });

    return (
        <>
            {/* 寬螢幕右邊的地圖已經有這些 */}
            {legs.length > 0 && !wide && <ModePicker mode={mode} onMode={route.pickMode} />}
            {legs.length > 0 && noQuota && !wide && (
                <p className="notice" role="status">{quotaText("路線查詢")}行程照常可用，點交通時間可以改用 Google 地圖查。</p>
            )}
            {stops.length > 0 ? (
                <Timeline key={date} stops={stops} onOpen={setEditing} route={route}
                    onMove={(from, to) => reorderStop(trip.id, date, from, to)} />
            ) : (
                <div className="empty slim">
                    <Cat size={130} pose="sleep" />
                    <h2>這天還沒有安排</h2>
                    <p>先加一個最想去的地方，其他再慢慢補。</p>
                    <button type="button" className="btn primary" onClick={add}><Plus size={18} />新增行程</button>
                </div>
            )}

            {legs.length > 0 && (
                <p className="route-note">
                    {done && `移動共約 ${formatDuration(legs.reduce((n, l) => n + l.ms, 0))}`}
                    {done && mode === "transit" && "，實際班次以當天為準"}
                    {done && "・"}路線資料：Google Maps
                </p>
            )}

            <label className="journal">
                <span>這天的日記</span>
                <textarea rows={4} value={journal} placeholder="今天最想記住的是什麼？"
                    onChange={(e) => saveJournal(trip.id, date, e.target.value)} />
            </label>

            {stops.length > 0 && (
                <button type="button" className="fab" onClick={add} aria-label="新增行程"><Plus size={28} /></button>
            )}
            {editing && <StopForm trip={trip} stop={editing} dates={allDates} onClose={() => setEditing(null)} />}
        </>
    );
}
