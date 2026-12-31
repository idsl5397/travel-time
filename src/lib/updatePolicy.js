// 什麼時候可以不問就換新版（純邏輯，方便測試）
const LAUNCH = 6000; // 剛打開的這段時間內還沒操作，直接換最省事
const RETRY = 60000; // 換過卻沒成功時，避免一直重新整理

/** moment：found（剛發現新版）| hidden（切到別的 App）。busy：正在填表單或打字 */
export function canApplyNow({ moment, sinceOpen, touched, busy, sinceLastTry }) {
    if (busy || sinceLastTry < RETRY) return false;
    return moment === "hidden" || (sinceOpen < LAUNCH && !touched);
}
