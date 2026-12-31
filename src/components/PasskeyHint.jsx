// iPhone 主畫面 App 裡的 Google 登入頁，掃臉後的結果可能傳不回來。navigator.standalone 只有 iOS 有
const homeScreenApp = navigator.standalone === true;

export default function PasskeyHint() {
    return homeScreenApp && <p className="hint">如果掃臉後沒反應，請選「試試其他方法」改用密碼。</p>;
}
