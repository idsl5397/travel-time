// 開場畫面（寫在 index.html）至少顯示一小段時間，避免一閃而過
const SEEN = "travel_time_opened"; // sessionStorage：App 關掉重開就會清掉，又算第一次
const FIRST = 1800;
const AGAIN = 500;
const FADE = 300; // 和 index.html 的 #intro 一致

export function endIntro() {
    const intro = document.getElementById("intro");
    if (!intro) return;
    const least = sessionStorage.getItem(SEEN) ? AGAIN : FIRST;
    sessionStorage.setItem(SEEN, "1");
    // 從開始載入算起；載入本來就慢時不會再多等
    setTimeout(() => {
        intro.classList.add("leaving");
        setTimeout(() => intro.remove(), FADE);
    }, Math.max(0, least - performance.now()));
}
