import { Car, Footprints, TramFront } from "lucide-react";
import SlideBar from "./SlideBar.jsx";
import { MODES } from "../lib/legs.js";

const ICONS = { walk: Footprints, drive: Car, transit: TramFront };

export function ModeIcon({ mode, size = 18 }) {
    const Icon = ICONS[mode];
    return <Icon size={size} aria-hidden="true" />;
}

const TABS = Object.entries(MODES).map(([id, { label }]) => ({ id, label, icon: <ModeIcon mode={id} /> }));

export default function ModePicker({ mode, onMode }) {
    return <SlideBar label="交通方式" tabs={TABS} value={mode} onChange={onMode} />;
}
