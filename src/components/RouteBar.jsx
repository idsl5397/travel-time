import { Car, ExternalLink, Footprints, RotateCw, TramFront } from "lucide-react";
import { MODES, formatDistance, formatDuration, legUrl } from "../lib/legs.js";

const ICONS = { walk: <Footprints size={18} />, drive: <Car size={18} />, transit: <TramFront size={18} /> };

function detail({ status, meters, ms }) {
    if (status === "loading") return "查詢中…";
    if (status === "none") return "查不到路線";
    if (status === "error") return "暫時連不上";
    return meters ? `${formatDuration(ms)}・${formatDistance(meters)}` : "就在旁邊";
}

/** 地圖下方：交通方式和每一段的時間、距離 */
export default function RouteBar({ legs, mode, onMode, onRetry }) {
    const ok = legs.filter((l) => l.status === "ok");
    const missing = legs.some((l) => l.status === "none");
    const failed = legs.some((l) => l.status === "error");
    return (
        <div className="route-bar">
            <div className="segments" role="group" aria-label="交通方式">
                {Object.entries(MODES).map(([id, { label }]) => (
                    <button key={id} type="button" aria-pressed={mode === id} onClick={() => onMode(id)}>{ICONS[id]}{label}</button>
                ))}
            </div>
            <ul className="leg-strip">
                {legs.map((leg) => (
                    <li key={leg.key + leg.to.id}>
                        <a href={legUrl(leg, mode)} target="_blank" rel="noreferrer" className={leg.status}
                            aria-label={`${leg.from.title}到${leg.to.title}，${detail(leg)}，在 Google 地圖打開`}>
                            <span><i>{leg.from.number}</i>→<i>{leg.to.number}</i><ExternalLink size={14} /></span>
                            <b>{detail(leg)}</b>
                        </a>
                    </li>
                ))}
            </ul>
            <p className="muted" role="status">
                {failed ? (
                    <button type="button" className="btn" onClick={onRetry}><RotateCw size={16} />重新查路線</button>
                ) : missing ? (
                    `Google 沒有提供這裡的${MODES[mode].label}路線，虛線只表示順序。點上面的區段，可用 Google 地圖查。`
                ) : ok.length === legs.length && (
                    <>
                        移動時間共約 {formatDuration(ok.reduce((n, l) => n + l.ms, 0))}
                        {mode === "walk" && "。步行路線可能沒有人行道，請留意安全"}
                        {mode === "transit" && "，實際班次以當天為準"}
                    </>
                )}
            </p>
        </div>
    );
}
