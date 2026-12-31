const INK = "#17324a";

/** 小貓咪：陪你旅行的吉祥物；happy 時瞇眼笑 */
export default function Cat({ size = 72, happy = false }) {
    return (
        <svg className="cat" width={size * 0.86} height={size} viewBox="0 0 172 200" aria-hidden="true"
            fill="none" stroke={INK} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round">
            <g className="cat-tail">
                <path d="M118 178c44 6 50-30 34-52" strokeWidth="21" />
                <path d="M118 178c44 6 50-30 34-52" stroke="#ffb35c" strokeWidth="11" />
            </g>
            <path d="M46 190c-10-44 6-80 40-80s50 36 40 80q-40 8-80 0z" fill="#fff" />
            <path d="M75 192v-15M97 192v-15" strokeWidth="4" />
            <path d="M28 78l2-56q2-8 10-3l24 17q22-6 44 0l24-17q8-5 10 3l2 56c0 30-24 46-58 46s-58-16-58-46z" fill="#fff" stroke="none" />
            <path d="M108 36l24-17q8-5 10 3l2 56q-34-4-36-42z" fill="#ffb35c" stroke="none" />
            <path d="M38 48l1-15 14 9zM134 48l-1-15-14 9z" fill="#ff9d8f" stroke="none" />
            <path d="M28 78l2-56q2-8 10-3l24 17q22-6 44 0l24-17q8-5 10 3l2 56c0 30-24 46-58 46s-58-16-58-46z" />
            {happy ? (
                <path d="M53 81q9-12 18 0M101 81q9-12 18 0" />
            ) : (
                <g fill={INK} stroke="none"><ellipse cx="62" cy="77" rx="6" ry="8" /><ellipse cx="110" cy="77" rx="6" ry="8" /></g>
            )}
            <path d="M82 88h8l-4 5z" fill="#ff9d8f" stroke="#ff9d8f" strokeWidth="3" />
            <path d="M76 97q5 7 10 0q5 7 10 0" strokeWidth="4" />
            <g fill="#ffb3a6" stroke="none"><circle cx="47" cy="95" r="8" /><circle cx="125" cy="95" r="8" /></g>
            <path d="M14 82l13 3M14 98l14-2M158 82l-13 3M158 98l-14-2" strokeWidth="3" />
        </svg>
    );
}
