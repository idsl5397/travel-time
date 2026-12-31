// 頭像：空白＝Google 頭像、cat:名稱＝內建貓咪、data:＝自己上傳的小圖
export const CATS = ["wave", "sit", "sleep", "suitcase", "coin", "cheer"];
const SIZE = 192;

/** 回傳圖片網址；沒有圖可用時是空字串，畫面改顯示名字第一個字 */
export function avatarUrl({ avatar = "", picture = "" } = {}) {
    if (avatar.startsWith("data:image/")) return avatar;
    const cat = avatar.startsWith("cat:") && avatar.slice(4);
    return CATS.includes(cat) ? `/cats/${cat}.webp` : picture;
}

export const initial = (name = "") => [...name.trim()][0]?.toUpperCase() ?? "?";

/** 取正中間的正方形縮小，直接存進個人檔案，不需要另外的圖片空間 */
export async function photoToAvatar(file) {
    const url = URL.createObjectURL(file);
    try {
        const img = new Image();
        img.src = url;
        await img.decode();
        const side = Math.min(img.naturalWidth, img.naturalHeight);
        const canvas = Object.assign(document.createElement("canvas"), { width: SIZE, height: SIZE });
        const ctx = canvas.getContext("2d");
        ctx.fillStyle = "#fff";
        ctx.fillRect(0, 0, SIZE, SIZE);
        ctx.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, SIZE, SIZE);
        return canvas.toDataURL("image/jpeg", 0.85);
    } finally {
        URL.revokeObjectURL(url);
    }
}
