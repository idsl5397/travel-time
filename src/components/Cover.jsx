import { COVERS } from "../lib/covers.js";

export default function Cover({ index = 0 }) {
    const [sky, sun, far, mid, near] = (COVERS[index] ?? COVERS[0]).colors;
    return (
        <svg className="cover" viewBox="0 0 400 140" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
            <rect width="400" height="140" fill={sky} />
            <circle cx="292" cy="52" r="22" fill={sun} />
            <path fill={far} d="M0 92 58 58l40 26 62-46 54 44 48-26 62 40 76-34v78H0z" />
            <path fill={mid} d="M0 112c50-26 92-24 138-6s96 12 142-8 84-14 120 2v40H0z" />
            <path fill={near} d="M0 128c70-16 130-8 196 0s136 2 204-14v26H0z" />
        </svg>
    );
}
