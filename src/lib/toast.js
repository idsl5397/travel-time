import { useSyncExternalStore } from "react";

const listeners = new Set();
let toast = null;
let timer;

function set(next) {
    toast = next;
    listeners.forEach((fn) => fn());
}

export function showToast(message, undo) {
    clearTimeout(timer);
    set({ message, undo });
    timer = setTimeout(() => set(null), undo ? 7000 : 4000);
}

export function hideToast() {
    clearTimeout(timer);
    set(null);
}

export const useToast = () =>
    useSyncExternalStore((fn) => {
        listeners.add(fn);
        return () => listeners.delete(fn);
    }, () => toast);
