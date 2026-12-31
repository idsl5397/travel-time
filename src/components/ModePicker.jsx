import { Car, Footprints, TramFront } from "lucide-react";
import { MODES } from "../lib/legs.js";

const ICONS = { walk: Footprints, drive: Car, transit: TramFront };

export function ModeIcon({ mode, size = 18 }) {
    const Icon = ICONS[mode];
    return <Icon size={size} aria-hidden="true" />;
}

export default function ModePicker({ mode, onMode }) {
    return (
        <div className="segments modes" role="group" aria-label="交通方式">
            {Object.entries(MODES).map(([id, { label }]) => (
                <button key={id} type="button" aria-pressed={mode === id} onClick={() => onMode(id)}><ModeIcon mode={id} />{label}</button>
            ))}
        </div>
    );
}
