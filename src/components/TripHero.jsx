import { useEffect, useState } from "react";
import { ChevronRight, Navigation } from "lucide-react";
import Cover from "./Cover.jsx";
import FlightProgress from "./FlightProgress.jsx";
import Cat from "./Cat.jsx";
import { KindIcon } from "./Icons.jsx";
import { formatRange, toISODate } from "../lib/date.js";
import { directionsUrl } from "../lib/legs.js";
import { nextStop, stopsOfDay } from "../lib/model.js";
import { tripHref } from "../lib/route.js";
import { useLongPress } from "../lib/useLongPress.js";

/** 首頁最上面：旅行中直接告訴你下一站，出發前提醒行李 */
export default function TripHero({ trip, data, onLongPress }) {
    const [now, setNow] = useState(() => new Date());
    useEffect(() => {
        const timer = setInterval(() => setNow(new Date()), 60000);
        return () => clearInterval(timer);
    }, []);

    const press = useLongPress(onLongPress);
    const ongoing = trip.status.kind === "ongoing";
    const today = stopsOfDay(data.stops, trip.id, toISODate(now));
    const next = nextStop(today, now);
    const items = data.items.filter((i) => i.tripId === trip.id);
    const packed = items.filter((i) => i.checked).length;
    const url = next && directionsUrl(next);

    return (
        <section className="hero pressable" {...press}>
            <a className="hero-top" href={tripHref(trip.id)}>
                <Cover index={trip.cover} />
                <Cat size={100} pose={ongoing ? "wave" : "suitcase"} />
                <span className={`pill ${trip.status.kind}`}>{trip.status.label}</span>
            </a>
            <div className="hero-body">
                <a className="hero-title" href={tripHref(trip.id)}>
                    <div>
                        <h2>{trip.title}</h2>
                        <p className="muted">{trip.destination && !trip.title.includes(trip.destination) && `${trip.destination}・`}{formatRange(trip.startDate, trip.endDate)}</p>
                    </div>
                    <ChevronRight size={24} aria-hidden="true" />
                </a>
                {ongoing && (next ? (
                    <div className="next">
                        <KindIcon stop={next} />
                        <div>
                            <span className="muted">接下來{next.startTime && `・${next.startTime}`}</span>
                            <b>{next.title}</b>
                        </div>
                        {url && <a className="btn primary" href={url} target="_blank" rel="noreferrer"><Navigation size={18} />導航</a>}
                    </div>
                ) : (
                    <a className="next" href={tripHref(trip.id)}>
                        <p>{today.length ? "今天的行程都跑完了，寫點日記吧。" : "今天還沒有安排，看看想去哪裡。"}</p>
                    </a>
                ))}
                {!ongoing && (
                    <a className="hero-pack" href={tripHref(trip.id, "pack")}>
                        {items.length > 0 ? (
                            <>
                                <b>{packed === items.length ? "行李都收好了" : `行李還有 ${items.length - packed} 樣沒收`}</b>
                                <FlightProgress value={packed} max={items.length} label="打包進度" />
                            </>
                        ) : <b>還沒準備行李清單，從模板開始</b>}
                    </a>
                )}
            </div>
        </section>
    );
}
