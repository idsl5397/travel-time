/** 小貓咪吉祥物。pose：sit | wave | sleep | suitcase | coin | cheer，圖在 public/cats */
export default function Cat({ size = 72, pose = "sit" }) {
    return <img className={`cat cat-${pose}`} src={`/cats/${pose}.webp`} alt="" width={size} height={size} draggable="false" />;
}
