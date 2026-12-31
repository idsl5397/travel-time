import { useEffect, useRef } from "react";

const HOLD = 500;
const MOVED = 10; // 手指移動超過這個距離就是在捲動

/** 長按。回傳要放在元素上的事件；長按後放開不會觸發裡面的連結 */
export function useLongPress(onLongPress) {
    const timer = useRef(null);
    const start = useRef(null);
    const fired = useRef(false);
    const cancel = () => clearTimeout(timer.current);
    useEffect(() => () => clearTimeout(timer.current), []);

    const fire = () => {
        cancel();
        if (fired.current) return;
        fired.current = true;
        navigator.vibrate?.(20);
        onLongPress();
    };
    return {
        onPointerDown: (e) => {
            cancel();
            fired.current = false;
            if (e.button || !e.isPrimary) return;
            start.current = { x: e.clientX, y: e.clientY };
            timer.current = setTimeout(fire, HOLD);
        },
        onPointerMove: (e) => {
            if (start.current && Math.hypot(e.clientX - start.current.x, e.clientY - start.current.y) > MOVED) cancel();
        },
        onPointerUp: cancel,
        onPointerCancel: cancel,
        // Android 長按連結會跳出選單，改成我們的；滑鼠右鍵維持原樣
        onContextMenu: (e) => {
            if (e.nativeEvent.pointerType !== "touch" && !fired.current) return cancel();
            e.preventDefault();
            fire();
        },
        // iPhone 放開手指時會補一次點擊，可能按到剛跳出來的視窗
        onTouchEnd: (e) => { if (fired.current && e.cancelable) e.preventDefault(); },
        // detail 是 0 代表用鍵盤按的
        onClickCapture: (e) => {
            if (!fired.current || !e.detail) return;
            e.preventDefault();
            e.stopPropagation();
        },
    };
}
