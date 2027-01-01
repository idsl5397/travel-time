const CLOSE_AT = 110; // 滑超過這個距離放開就收起
const FLICK = 0.5; // 像素／毫秒；滑得夠快時，距離短也收起
const FLICK_AT = 30;
const RECENT = 100; // 毫秒；用放開前這段時間的平均算速度
const LEAVE = 200;

/**
 * 往下滑收起視窗。從標題列開始，或內容已經在最上面時才算，其他時候是一般捲動
 * onClosed 在滑出畫面後呼叫。回傳 leave（直接滑下去收起）和 stop（取消監聽）
 */
export function swipeDown(panel, onClosed) {
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let touch = null; // { x, y, trail: 最近的 [位置, 時間], dragging }
    let timer;

    const move = (y, animate) => {
        panel.style.transition = animate && !calm ? `transform ${LEAVE}ms ease-out` : "none";
        panel.style.transform = y ? `translateY(${y}px)` : "";
    };
    const leave = () => {
        if (timer) return;
        if (panel.contains(document.activeElement)) document.activeElement.blur(); // 收起鍵盤
        move(window.innerHeight - panel.getBoundingClientRect().top + (new DOMMatrix(getComputedStyle(panel).transform).f || 0), true);
        panel.parentElement.classList.add("leaving");
        timer = setTimeout(onClosed, calm ? 0 : LEAVE);
    };
    const start = (e) => {
        if (touch?.dragging) move(0, true);
        touch = null;
        if (e.touches.length > 1 || timer) return;
        const field = e.target.closest("input, textarea, select");
        // 正在打字的欄位要留給移動游標；備註很長時要能捲動
        if (field && (field === document.activeElement || field.scrollTop > 0)) return;
        if (panel.scrollTop > 0 && !e.target.closest(".sheet-head")) return;
        const { clientX: x, clientY: y } = e.touches[0];
        touch = { x, y, trail: [[y, e.timeStamp]], dragging: false };
    };
    const drag = (e) => {
        if (!touch) return;
        const { clientX, clientY } = e.touches[0];
        const dy = clientY - touch.y;
        if (!touch.dragging) {
            if (!dy && clientX === touch.x) return;
            // 第一下的方向就決定：往下才是收起，其他交給瀏覽器
            if (dy <= Math.abs(clientX - touch.x) || !e.cancelable) {
                touch = null;
                return;
            }
            touch.dragging = true;
        }
        if (e.cancelable) e.preventDefault(); // 不要同時捲動
        touch.trail = [...touch.trail.filter(([, time]) => e.timeStamp - time < RECENT), [clientY, e.timeStamp]];
        move(Math.max(0, dy), false);
    };
    const end = (e) => {
        const done = touch;
        touch = null;
        if (!done?.dragging) return;
        const last = done.trail.at(-1)[0];
        const dy = last - done.y;
        // 停住一下才放開的話，這段時間內沒有移動，就不算快滑
        const [from, since] = done.trail.find(([, time]) => e.timeStamp - time < RECENT) ?? [last, 0];
        const flick = dy > FLICK_AT && (last - from) / Math.max(1, e.timeStamp - since) > FLICK;
        if (e.type === "touchcancel" || (dy < CLOSE_AT && !flick)) move(0, true);
        else leave();
    };

    panel.addEventListener("touchstart", start, { passive: true });
    panel.addEventListener("touchmove", drag, { passive: false });
    panel.addEventListener("touchend", end);
    panel.addEventListener("touchcancel", end);
    const stop = () => {
        clearTimeout(timer);
        panel.removeEventListener("touchstart", start);
        panel.removeEventListener("touchmove", drag);
        panel.removeEventListener("touchend", end);
        panel.removeEventListener("touchcancel", end);
    };
    return { leave, stop };
}
