/** 載入畫面。外觀和 index.html 裡的開場一致，接續時才不會跳動 */
export default function Splash({ children }) {
    return (
        <main className="splash" role="status">
            <img src="/cats/suitcase.webp" alt="" width="160" height="160" />
            <p>{children}</p>
        </main>
    );
}
