// 淺色／深色，用 Zustand 存並記在 localStorage。沒選過就跟著裝置設定
// index.html 有一小段同樣的判斷，讓第一個畫面就是對的顏色；改 KEY 或格式時兩邊要一起改
import { flushSync } from "react-dom";
import { create } from "zustand";
import { persist } from "zustand/middleware";

const KEY = "travel_time_theme";
const BAR = { light: "#dff1f6", dark: "#0f1c2b" }; // 手機狀態列，和 --bg 一致
const system = window.matchMedia("(prefers-color-scheme: dark)");
const systemTheme = () => (system.matches ? "dark" : "light");

const useThemeStore = create(persist(
    () => ({
        choice: null, // light | dark；null 代表跟著裝置
        system: systemTheme(),
    }),
    { name: KEY, partialize: ({ choice }) => ({ choice }) },
));
const themeOf = ({ choice, system: fallback }) => (choice in BAR ? choice : fallback);

function paint(state) {
    const theme = themeOf(state);
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", BAR[theme]);
}
paint(useThemeStore.getState());
useThemeStore.subscribe(paint);

system.addEventListener("change", () => useThemeStore.setState({ system: systemTheme() }));
// 另一個分頁換了主題，這邊也跟著換
window.addEventListener("storage", (e) => { if (e.key === KEY) useThemeStore.persist.rehydrate(); });

export function setTheme(choice) {
    const same = choice === themeOf(useThemeStore.getState());
    const apply = () => flushSync(() => useThemeStore.setState({ choice }));
    // 整頁一起淡入，不會一塊一塊變色；不支援的瀏覽器直接換
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!same && document.startViewTransition && !calm) document.startViewTransition(apply);
    else apply();
}

export const useTheme = () => useThemeStore(themeOf);
