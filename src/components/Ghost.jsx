/** 小幽靈，造型取自網站 logo */
export default function Ghost({ size = 72, happy = false }) {
    return (
        <svg className="ghost" width={size * 0.7} height={size} viewBox="268 170 132 204" aria-hidden="true">
            <path d="M277 367c24-17 34-44 26-74-6-21-19-37-19-61a51 53 0 0 1 102-8c9 66-25 128-109 143z"
                fill="#fff" stroke="#17324a" strokeWidth="4" strokeLinejoin="round" />
            {happy ? (
                <path d="M327 228q6-12 14-4M354 217q6-11 13-3" fill="none" stroke="#17324a" strokeWidth="5" strokeLinecap="round" />
            ) : (
                <g fill="#17324a">
                    <ellipse cx="335" cy="225" rx="5" ry="9" transform="rotate(-22 335 225)" />
                    <ellipse cx="361" cy="214" rx="5" ry="9" transform="rotate(-22 361 214)" />
                </g>
            )}
            <ellipse cx="352" cy="238" rx="5" ry="7" fill="#17324a" transform="rotate(-22 352 238)" />
            <g fill="#ffb3a6"><circle cx="327" cy="243" r="7" /><circle cx="374" cy="224" r="7" /></g>
        </svg>
    );
}
