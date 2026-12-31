import { Luggage, MapPin, Plane } from "lucide-react";

/** 進度條：飛機沿著航線飛向目的地 */
export default function FlightProgress({ value, max, label }) {
    const percent = max ? Math.round((value / max) * 100) : 0;
    return (
        <div className="flight" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={value}
            style={{ "--at": `${percent}%` }}>
            <span className="flight-line" />
            <span className="flight-done" />
            {percent === 100 ? <MapPin className="flight-end done" size={26} /> : <MapPin className="flight-end" size={26} />}
            <span className="flight-plane">{percent === 0 ? <Luggage size={18} /> : <Plane size={18} />}</span>
        </div>
    );
}
