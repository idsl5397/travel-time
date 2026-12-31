import { useRef, useState } from "react";
import { GripVertical, MapPin, Navigation } from "lucide-react";
import { KindIcon } from "./Icons.jsx";
import LegRow from "./LegRow.jsx";
import { directionsUrl } from "../lib/maps.js";

export default function Timeline({ stops, onOpen, onMove, route }) {
    const listRef = useRef(null);
    const [drag, setDrag] = useState(null); // { from, to, dy, startY, boxes }

    // 用 pointer events 而不是 HTML5 拖放，手機觸控才能用
    const start = (e, from) => {
        if (e.button) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        const boxes = [...listRef.current.children].map((el) => {
            const r = el.getBoundingClientRect();
            return { mid: r.top + r.height / 2, height: r.height };
        });
        setDrag({ from, to: from, dy: 0, startY: e.clientY, boxes });
    };
    const move = (e) => {
        if (!drag) return;
        const dy = e.clientY - drag.startY;
        const center = drag.boxes[drag.from].mid + dy;
        const to = drag.boxes.filter((b, i) => i !== drag.from && b.mid < center).length;
        setDrag({ ...drag, dy, to });
    };
    const end = () => {
        if (drag && drag.to !== drag.from) onMove(drag.from, drag.to);
        setDrag(null);
    };
    const onKey = (e, i) => {
        const step = { ArrowUp: -1, ArrowDown: 1 }[e.key];
        if (!step) return;
        e.preventDefault();
        onMove(i, i + step);
    };

    const offset = (i) => {
        if (!drag) return undefined;
        const { from, to, dy, boxes } = drag;
        if (i === from) return `translateY(${dy}px)`;
        const h = boxes[from].height;
        if (i > from && i <= to) return `translateY(${-h}px)`;
        if (i < from && i >= to) return `translateY(${h}px)`;
        return undefined;
    };

    const legTo = (i) => route.legs.find((l) => l.to.id === stops[i].id);
    const offline = route.maps === "error" || route.maps === "quota" || route.maps === "nokey";

    return (
        <ol className={drag ? "timeline dragging" : "timeline"} ref={listRef}>
            {stops.map((s, i) => {
                const url = directionsUrl(s);
                return (
                    <li key={s.id} className={drag?.from === i ? "stop lifted" : "stop"} style={{ transform: offset(i) }}>
                        {i > 0 && <LegRow from={stops[i - 1]} to={s} leg={legTo(i)} mode={route.mode} offline={offline} />}
                        <div className="stop-time">
                            {s.startTime && <b>{s.startTime}</b>}
                            {s.endTime && <span>{s.startTime ? "" : "至 "}{s.endTime}</span>}
                        </div>
                        <span className="stop-dot">{i + 1}</span>
                        <div className="stop-card">
                            <KindIcon stop={s} />
                            <button type="button" className="stop-main" onClick={() => onOpen(s)}>
                                <b>{s.title}</b>
                                {s.location && s.location !== s.title && (
                                    <span className="stop-place"><MapPin size={14} />{s.location}</span>
                                )}
                                {s.note && <span className="stop-note">{s.note}</span>}
                            </button>
                            {url && (
                                <a className="icon-btn" href={url} target="_blank" rel="noreferrer" aria-label={`導航到 ${s.title}`}>
                                    <Navigation size={20} />
                                </a>
                            )}
                            {stops.length > 1 && (
                                <button type="button" className="icon-btn grip" aria-label={`調整 ${s.title} 的順序，可拖曳或按上下鍵`}
                                    onPointerDown={(e) => start(e, i)} onPointerMove={move} onPointerUp={end}
                                    onPointerCancel={() => setDrag(null)} onKeyDown={(e) => onKey(e, i)}>
                                    <GripVertical size={20} />
                                </button>
                            )}
                        </div>
                    </li>
                );
            })}
        </ol>
    );
}
