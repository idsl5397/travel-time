import { useState } from "react";
import { Plus } from "lucide-react";
import Cat from "../components/Cat.jsx";
import StopForm from "../components/StopForm.jsx";
import Timeline from "../components/Timeline.jsx";
import { stopsOfDay } from "../lib/model.js";
import { reorderStop, saveJournal } from "../lib/store.js";

export default function PlanTab({ trip, data, date, allDates }) {
    const [editing, setEditing] = useState(null);
    const stops = stopsOfDay(data.stops, trip.id, date);
    const journal = data.journals.find((j) => j.tripId === trip.id && j.date === date)?.text ?? "";
    const add = () => setEditing({ tripId: trip.id, date });

    return (
        <>
            {stops.length > 0 ? (
                <Timeline key={date} stops={stops} onOpen={setEditing}
                    onMove={(from, to) => reorderStop(trip.id, date, from, to)} />
            ) : (
                <div className="empty slim">
                    <Cat size={130} pose="sleep" />
                    <h2>這天還沒有安排</h2>
                    <p>先加一個最想去的地方，其他再慢慢補。</p>
                    <button type="button" className="btn primary" onClick={add}><Plus size={18} />新增行程</button>
                </div>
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
