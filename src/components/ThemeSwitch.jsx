import { useRef, useState } from "react";
import { Moon, Sun } from "lucide-react";
import { setTheme, useTheme } from "../lib/theme.js";

/** 太陽／月亮開關：點一下或拖著滑都可以 */
export default function ThemeSwitch() {
    const dark = useTheme() === "dark";
    const [at, setAt] = useState(null); // 拖曳中圓鈕的位置 0～1；沒在拖是 null
    const drag = useRef(null);
    const moved = useRef(false);

    const start = (e) => {
        if (e.button) return;
        moved.current = false;
        const { width, height } = e.currentTarget.getBoundingClientRect();
        drag.current = { x: e.clientX, from: dark ? 1 : 0, range: width - height };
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
        if (drag.current && moved.current && at !== null) setTheme(at > 0.5 ? "dark" : "light");
        drag.current = null;
        setAt(null);
        // 拖曳後不一定有 click（觸控就沒有），等這次事件結束再清掉
        setTimeout(() => { moved.current = false; });
    };
    const click = () => {
        // 剛剛是拖曳的話，放開時已經處理
        if (!moved.current) setTheme(dark ? "light" : "dark");
    };

    return (
        <div className="setting">
            <span>深色模式</span>
            <button type="button" role="switch" aria-checked={dark} aria-label="深色模式"
                className={at === null ? "theme-switch" : "theme-switch sliding"} style={{ "--at": at ?? (dark ? 1 : 0) }}
                onPointerDown={start} onPointerMove={move} onPointerUp={end}
                onPointerCancel={() => { drag.current = null; setAt(null); }} onClick={click}>
                <span className="thumb" />
                <Sun size={20} aria-hidden="true" />
                <Moon size={20} aria-hidden="true" />
            </button>
        </div>
    );
}
