import { useRef, useState } from "react";

const clamp = (n, max) => Math.min(max, Math.max(0, n));

/** 底部分頁列：色塊會滑到選到的分頁，也可以按住拖過去。tabs: [{ id, label, icon, href }] */
export default function TabBar({ tabs, value, onChange, label }) {
    const current = Math.max(0, tabs.findIndex((t) => t.id === value));
    const [at, setAt] = useState(null); // 拖曳中色塊的位置（第幾格，可以是小數）；沒在拖是 null
    const drag = useRef(null);
    const moved = useRef(false);
    const shown = at === null ? current : Math.round(at);

    const start = (e) => {
        if (e.button) return;
        moved.current = false;
        drag.current = { x: e.clientX, step: e.currentTarget.clientWidth / tabs.length };
    };
    const move = (e) => {
        if (!drag.current) return;
        const dx = e.clientX - drag.current.x;
        if (!moved.current) {
            if (Math.abs(dx) < 8) return;
            moved.current = true;
            // 確定是拖曳才接管，否則連結會收不到點擊
            e.currentTarget.setPointerCapture(e.pointerId);
        }
        setAt(clamp(current + dx / drag.current.step, tabs.length - 1));
    };
    const stop = () => {
        drag.current = null;
        setAt(null);
        setTimeout(() => { moved.current = false; }); // 拖曳後不一定有 click，等這次事件結束再清掉
    };
    const end = () => {
        if (moved.current && shown !== current) onChange(tabs[shown].id);
        stop();
    };

    return (
        <nav className={at === null ? "tabs" : "tabs sliding"} aria-label={label} style={{ "--at": at ?? current, "--n": tabs.length }}
            onPointerDown={start} onPointerMove={move} onPointerUp={end} onPointerCancel={stop}
            onPointerLeave={() => { if (!moved.current) drag.current = null; }}>
            {tabs.map(({ id, label: text, icon, href }) => (
                <a key={id} href={href} draggable={false} aria-current={id === value ? "page" : undefined}
                    onClick={(e) => {
                        e.preventDefault();
                        if (!moved.current) onChange(id);
                    }}>
                    {icon}<span>{text}</span>
                </a>
            ))}
            {/* 色塊像一個窗口，裡面是同樣位置的深色字，所以蓋到哪裡字就在哪裡變色 */}
            <span className="thumb" aria-hidden="true">
                <span>{tabs.map(({ id, label: text, icon }) => <span key={id}>{icon}<span>{text}</span></span>)}</span>
            </span>
        </nav>
    );
}
