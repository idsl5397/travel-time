import { useState } from "react";
import { Plus } from "lucide-react";
import Account from "../components/Account.jsx";
import Cover from "../components/Cover.jsx";
import Cat from "../components/Cat.jsx";
import DeleteTripSheet from "../components/DeleteTripSheet.jsx";
import TripForm from "../components/TripForm.jsx";
import TripHero from "../components/TripHero.jsx";
import Welcome from "../components/Welcome.jsx";
import { formatRange } from "../lib/date.js";
import { tripStatus } from "../lib/model.js";
import { tripHref } from "../lib/route.js";
import { useAccount } from "../lib/store.js";
import { useLongPress } from "../lib/useLongPress.js";

export default function TripsPage({ data }) {
    const { user } = useAccount();
    const [adding, setAdding] = useState(false);
    const [deletingId, setDeletingId] = useState(null); // 長按的旅程，等待確認刪除
    const deleting = data.trips.find((t) => t.id === deletingId);
    const trips = data.trips.map((t) => ({ ...t, status: tripStatus(t) }));
    const [current, ...later] = trips.filter((t) => t.status.kind !== "past").sort((a, b) => a.startDate.localeCompare(b.startDate));
    const past = trips.filter((t) => t.status.kind === "past").sort((a, b) => b.startDate.localeCompare(a.startDate));

    const newcomer = !user && trips.length === 0;
    const Title = newcomer ? "p" : "h1"; // 歡迎畫面有自己的大標題

    return (
        <main className="page home">
            <header className="home-head">
                <Title className="home-title"><img src="/cats/logo.webp" alt="" width="44" height="44" />{newcomer ? "旅遊小工具" : "我的旅程"}</Title>
                <div className="home-actions">
                    <Account />
                    {trips.length > 0 && (
                        <button type="button" className="btn primary" onClick={() => setAdding(true)}><Plus size={18} />新旅程</button>
                    )}
                </div>
            </header>

            {newcomer && <Welcome onStart={() => setAdding(true)} />}
            {user && trips.length === 0 && (
                <div className="empty">
                    <div className="empty-art"><Cover index={0} /><Cat size={124} pose="wave" /></div>
                    <h2>下一趟想去哪裡？</h2>
                    <p>建立旅程後，就能排每天的行程、看地圖、準備行李。</p>
                    <button type="button" className="btn primary" onClick={() => setAdding(true)}><Plus size={18} />建立第一趟旅程</button>
                </div>
            )}

            {current && <TripHero key={current.id} trip={current} data={data} onLongPress={() => setDeletingId(current.id)} />}
            <TripList title="接下來的旅程" trips={later} data={data} onLongPress={setDeletingId} />
            <TripList title="去過的" trips={past} data={data} onLongPress={setDeletingId} />

            {deleting && <DeleteTripSheet key={deleting.id} trip={deleting} data={data} onClose={() => setDeletingId(null)} />}
            {adding && (
                <TripForm onClose={() => setAdding(false)} onSaved={(id) => { window.location.hash = tripHref(id); }} />
            )}
        </main>
    );
}

function TripList({ title, trips, data, onLongPress }) {
    if (!trips.length) return null;
    return (
        <>
            <h2 className="section-title">{title}</h2>
            <ul className="trip-list">
                {trips.map((t) => (
                    <TripCard key={t.id} trip={t} stops={data.stops.filter((s) => s.tripId === t.id).length} onLongPress={() => onLongPress(t.id)} />
                ))}
            </ul>
        </>
    );
}

function TripCard({ trip, stops, onLongPress }) {
    const press = useLongPress(onLongPress);
    return (
        <li>
            <a className="trip-card pressable" href={tripHref(trip.id)} {...press}>
                <Cover index={trip.cover} />
                {trip.status.kind !== "past" && <span className={`pill ${trip.status.kind}`}>{trip.status.label}</span>}
                <div className="trip-card-body">
                    <h3>{trip.title}</h3>
                    <p className="muted">{trip.destination && !trip.title.includes(trip.destination) && `${trip.destination}・`}{formatRange(trip.startDate, trip.endDate)}</p>
                    <p className="muted">{stops ? `${stops} 個行程` : "還沒排行程"}</p>
                </div>
            </a>
        </li>
    );
}
