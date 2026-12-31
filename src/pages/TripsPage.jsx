import { useState } from "react";
import { Plus } from "lucide-react";
import Account from "../components/Account.jsx";
import Cover from "../components/Cover.jsx";
import Cat from "../components/Cat.jsx";
import TripForm from "../components/TripForm.jsx";
import TripHero from "../components/TripHero.jsx";
import { formatRange } from "../lib/date.js";
import { tripStatus } from "../lib/model.js";
import { tripHref } from "../lib/route.js";

export default function TripsPage({ data }) {
    const [adding, setAdding] = useState(false);
    const trips = data.trips.map((t) => ({ ...t, status: tripStatus(t) }));
    const [current, ...later] = trips.filter((t) => t.status.kind !== "past").sort((a, b) => a.startDate.localeCompare(b.startDate));
    const past = trips.filter((t) => t.status.kind === "past").sort((a, b) => b.startDate.localeCompare(a.startDate));

    return (
        <main className="page home">
            <header className="home-head">
                <h1><img src="/cats/logo.webp" alt="" width="44" height="44" />我的旅程</h1>
                <div className="home-actions">
                    <Account />
                    {trips.length > 0 && (
                        <button type="button" className="btn primary" onClick={() => setAdding(true)}><Plus size={18} />新旅程</button>
                    )}
                </div>
            </header>

            {trips.length === 0 && (
                <div className="empty">
                    <div className="empty-art"><Cover index={0} /><Cat size={124} pose="wave" /></div>
                    <h2>下一趟想去哪裡？</h2>
                    <p>建立旅程後，就能排每天的行程、看地圖、準備行李。</p>
                    <button type="button" className="btn primary" onClick={() => setAdding(true)}><Plus size={18} />建立第一趟旅程</button>
                </div>
            )}

            {current && <TripHero trip={current} data={data} />}
            <TripList title="接下來的旅程" trips={later} data={data} />
            <TripList title="去過的" trips={past} data={data} />

            {adding && (
                <TripForm onClose={() => setAdding(false)} onSaved={(id) => { window.location.hash = tripHref(id); }} />
            )}
        </main>
    );
}

function TripList({ title, trips, data }) {
    if (!trips.length) return null;
    return (
        <>
            <h2 className="section-title">{title}</h2>
            <ul className="trip-list">
                {trips.map((t) => {
                    const stops = data.stops.filter((s) => s.tripId === t.id).length;
                    return (
                        <li key={t.id}>
                            <a className="trip-card" href={tripHref(t.id)}>
                                <Cover index={t.cover} />
                                {t.status.kind !== "past" && <span className={`pill ${t.status.kind}`}>{t.status.label}</span>}
                                <div className="trip-card-body">
                                    <h3>{t.title}</h3>
                                    <p className="muted">{t.destination && !t.title.includes(t.destination) && `${t.destination}・`}{formatRange(t.startDate, t.endDate)}</p>
                                    <p className="muted">{stops ? `${stops} 個行程` : "還沒排行程"}</p>
                                </div>
                            </a>
                        </li>
                    );
                })}
            </ul>
        </>
    );
}
