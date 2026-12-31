import { Plane } from "lucide-react";
import { COVERS } from "../lib/covers.js";

const CLOUD = "M0 18a10 10 0 0 1 9-10 14 14 0 0 1 26-2 11 11 0 0 1 17 12z";

export default function Cover({ index = 0 }) {
    const [sky, sun, far, mid, near] = (COVERS[index] ?? COVERS[0]).colors;
    return (
        <svg className="cover" viewBox="0 0 400 140" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
            <rect width="400" height="140" fill={sky} />
            <circle cx="300" cy="50" r="22" fill={sun} />
            <g fill="#fff" opacity="0.75">
                <path d={CLOUD} transform="translate(318 56)" />
                <path d={CLOUD} transform="translate(196 22) scale(.7)" />
            </g>
            <path d="M118 74Q170 14 238 52" fill="none" stroke="#fff" strokeWidth="3" strokeDasharray="1 8" strokeLinecap="round" />
            <g transform="translate(248 58) rotate(73)"><Plane x={-16} y={-16} width={32} height={32} fill="#fff" color="#fff" /></g>
            <path fill={far} d="M0 100Q55 52 112 92 160 48 222 90 286 54 334 88 370 66 400 82v58H0z" />
            <path fill={mid} d="M0 116Q70 84 142 112T290 108T400 106v34H0z" />
            <path fill={near} d="M0 130Q90 108 190 126T400 122v18H0z" />
        </svg>
    );
}
