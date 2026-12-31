import { useRef, useState } from "react";

/** 滑動開關：點一下或拖著滑都可以。icons 是關、開兩個圖示 */
export default function Toggle({ label, on, onChange, icons, className = "", disabled = false }) {
    const [at, setAt] = useState(null); // 拖曳中圓鈕的位置 0～1；沒在拖是 null
    const drag = useRef(null);
    const moved = useRef(false);

    const start = (e) => {
        if (e.button || disabled) return;
        moved.current = false;
        const { width, height } = e.currentTarget.getBoundingClientRect();
        drag.current = { x: e.clientX, from: on ? 1 : 0, range: width - height };
        e.currentTarget.setPointerCapture(e.pointerId);
    };
    const move = (e) => {
        if (!drag.current) return;
        const dx = e.clientX - drag.current.x;
        if (!moved.current && Math.abs(dx) < 4) return;
        moved.current = true;
        setAt(Math.min(1, Math.max(0, drag.current.from + dx / drag.current.range)));
    };
    const end = () => {
        if (drag.current && moved.current && at !== null && at > 0.5 !== on) onChange(at > 0.5);
        drag.current = null;
        setAt(null);
        // 拖曳後不一定有 click（觸控就沒有），等這次事件結束再清掉
        setTimeout(() => { moved.current = false; });
    };
    const click = () => {
        // 剛剛是拖曳的話，放開時已經處理
        if (!moved.current) onChange(!on);
    };

    return (
        <div className="setting">
            <span>{label}</span>
            <button type="button" role="switch" aria-checked={on} aria-label={label} disabled={disabled}
                className={`toggle ${className} ${at === null ? "" : "sliding"}`} style={{ "--at": at ?? (on ? 1 : 0) }}
                onPointerDown={start} onPointerMove={move} onPointerUp={end}
                onPointerCancel={() => { drag.current = null; setAt(null); }} onClick={click}>
                <span className="thumb" />
                {icons}
            </button>
        </div>
    );
}
