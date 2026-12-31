import { useRef, useState } from "react";

const clamp = (n, max) => Math.min(max, Math.max(0, n));

/**
 * 切換列：色塊會滑到選到的那格，也可以按住拖過去。每格一樣寬
 * tabs: [{ id, label, icon, href }]；nav 為 true 是底部分頁列（連結），否則是一般切換按鈕
 */
export default function SlideBar({ tabs, value, onChange, label, nav = false }) {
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
    const end = (e) => {
        if (moved.current) {
            if (shown !== current) onChange(tabs[shown].id);
        } else if (drag.current) {
            // 快甩之後馬上點，瀏覽器不會送出 click，所以放開手指時就切換
            const i = [...e.currentTarget.children].indexOf(e.target.closest("a, button"));
            if (i >= 0 && i !== current) onChange(tabs[i].id);
        }
        stop();
    };

    const Bar = nav ? "nav" : "div";
    const pick = (id) => { if (!moved.current && id !== value) onChange(id); };

    return (
        <Bar className={`${nav ? "tabs" : "segments"} slide ${at === null ? "" : "sliding"}`} role={nav ? undefined : "group"} aria-label={label}
            style={{ "--at": at ?? current, "--n": tabs.length }}
            onPointerDown={start} onPointerMove={move} onPointerUp={end} onPointerCancel={stop}
            onPointerLeave={() => { if (!moved.current) drag.current = null; }}>
            {tabs.map(({ id, label: text, icon, href }) => (nav ? (
                <a key={id} href={href} draggable={false} aria-current={id === value ? "page" : undefined}
                    onClick={(e) => { e.preventDefault(); pick(id); }}>{icon}<span>{text}</span></a>
            ) : (
                <button key={id} type="button" aria-pressed={id === value} onClick={() => pick(id)}>{icon}<span>{text}</span></button>
            )))}
            {/* 色塊像一個窗口，裡面是同樣位置的深色字，所以蓋到哪裡字就在哪裡變色 */}
            <span className="thumb" aria-hidden="true">
                <span>{tabs.map(({ id, label: text, icon }) => <span key={id}>{icon}<span>{text}</span></span>)}</span>
            </span>
        </Bar>
    );
}
