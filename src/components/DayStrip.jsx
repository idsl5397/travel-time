import { useEffect, useRef } from "react";
import { formatDay } from "../lib/date.js";

export default function DayStrip({ dates, allDates, value, onChange }) {
    const active = useRef(null);
    useEffect(() => {
        active.current?.scrollIntoView({ inline: "center", block: "nearest" });
    }, [value]);

    return (
        <div className="day-strip" role="group" aria-label="選擇日期">
            {dates.map((d) => (
                <button key={d} type="button" aria-pressed={d === value}
                    ref={d === value ? active : null} onClick={() => onChange(d)}>
                    <b>第 {allDates.indexOf(d) + 1} 天</b>
                    <span>{formatDay(d)}</span>
                </button>
            ))}
        </div>
    );
}
