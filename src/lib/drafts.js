// 填到一半的表單：只存在這台裝置，儲存或新增後就清掉
import { useEffect, useRef, useState } from "react";

const KEY = "travel_time_drafts";
const MOST = 20; // 太舊的自動丟掉，例如旅程已經刪除的

function readAll() {
    try {
        return JSON.parse(localStorage.getItem(KEY)) ?? {};
    } catch {
        return {};
    }
}

function writeAll(all) {
    const recent = Object.entries(all).sort(([, a], [, b]) => b.at - a.at).slice(0, MOST);
    try {
        if (recent.length) localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(recent)));
        else localStorage.removeItem(KEY);
    } catch (err) {
        console.error("草稿存不下", err); // 不影響填寫和儲存
    }
}

/** base 是開始填時的原始資料；和草稿當時的不同（例如旅伴改過了）就不用，免得蓋掉新的 */
export function readDraft(key, base = null) {
    const draft = readAll()[key];
    return draft && draft.base === JSON.stringify(base) ? draft.value : null;
}

export const saveDraft = (key, value, base = null) =>
    writeAll({ ...readAll(), [key]: { at: Date.now(), base: JSON.stringify(base), value } });

export function clearDraft(key) {
    const { [key]: old, ...rest } = readAll();
    if (old) writeAll(rest);
}

export const clearDrafts = () => localStorage.removeItem(KEY);

/**
 * 像 useState 一樣用，但會記住填到一半的內容。fresh 是沒有草稿時的內容；adjust 可以修正帶回來的草稿
 * finish：儲存或刪除後呼叫，不再留草稿。reset：丟掉草稿，從頭填
 */
export function useDraft(key, fresh, base = null, adjust = (v) => v) {
    const [first] = useState(() => {
        const saved = readDraft(key, base);
        return { key, fresh, base, saved: saved && adjust({ ...fresh, ...saved }) };
    });
    const [value, setValue] = useState(first.saved ?? first.fresh);
    const [restored, setRestored] = useState(Boolean(first.saved));
    const finished = useRef(false);

    useEffect(() => {
        if (finished.current) return;
        if (JSON.stringify(value) === JSON.stringify(first.fresh)) clearDraft(first.key);
        else saveDraft(first.key, value, first.base);
    }, [value, first]);

    const finish = () => {
        finished.current = true;
        clearDraft(first.key);
    };
    const reset = () => {
        setValue(first.fresh);
        setRestored(false);
    };
    return { value, setValue, restored, finish, reset };
}
