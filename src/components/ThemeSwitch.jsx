import { Moon, Sun } from "lucide-react";
import Toggle from "./Toggle.jsx";
import { setTheme, useTheme } from "../lib/theme.js";

export default function ThemeSwitch() {
    return (
        <Toggle label="深色模式" className="theme-switch" on={useTheme() === "dark"} onChange={(dark) => setTheme(dark ? "dark" : "light")}
            icons={[<Sun key="off" size={20} />, <Moon key="on" size={20} />]} />
    );
}
