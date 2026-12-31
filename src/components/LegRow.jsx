import { ExternalLink, TriangleAlert } from "lucide-react";
import { ModeIcon } from "./ModePicker.jsx";
import { MODES, formatDistance, formatDuration, legUrl, timeProblem } from "../lib/legs.js";

function describe({ status, meters, ms }, mode, offline) {
    if (status === "ok") return meters ? `${formatDuration(ms)}・${formatDistance(meters)}` : "就在旁邊";
    if (status === "none") return `查不到${MODES[mode].label}路線，用 Google 地圖看`;
    if (status === "error" || status === "quota" || offline) return "用 Google 地圖查路線";
    return "查詢中…";
}

/** 時間軸上，從上一站到這一站的交通時間；時間排不下時提醒 */
export default function LegRow({ from, to, leg, mode, offline }) {
    // 上一站沒有位置時，路線是從更前面那站算起，不能拿來判斷中間的空檔
    const direct = leg?.from.id === from.id;
    const problem = timeProblem(from, to, direct && leg.status === "ok" ? leg.ms : undefined);
    if (!leg && !problem) return null;
    const text = leg && describe(leg, mode, offline);
    return (
        <div className="leg-row">
            {leg && (
                <a href={legUrl(leg, mode)} target="_blank" rel="noreferrer"
                    aria-label={`${leg.from.title}到${to.title}，${MODES[mode].label}，${text}，在 Google 地圖打開`}>
                    <ModeIcon mode={mode} size={16} /><span>{!direct && `從${leg.from.title}・`}{text}</span><ExternalLink size={13} />
                </a>
            )}
            {problem && <p><TriangleAlert size={15} />{problem}</p>}
        </div>
    );
}
