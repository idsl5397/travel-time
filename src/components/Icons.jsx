import { ArrowLeftRight, Bath, Backpack, BedDouble, HandCoins, IdCard, Landmark, MapPin, PiggyBank, Pill, Plug, Shirt, ShoppingBag, Ticket, TramFront, Undo2, Utensils } from "lucide-react";

// 從文字猜行程類型，只用來配圖示；猜不到就用一般地點。順序有意義，例如「飯店」要先於「飯」
const KINDS = [
    ["stay", /飯店|旅館|旅店|民宿|住宿|酒店|入住|退房|hotel|hostel|check.?(in|out)/i, BedDouble],
    ["move", /機場|車站|搭|飛機|航班|高鐵|台鐵|火車|新幹線|捷運|地鐵|巴士|公車|客運|租車|還車|碼頭|渡輪|airport|station/i, TramFront],
    ["food", /早餐|早午餐|午餐|晚餐|宵夜|點心|餐|吃|喝|麵|飯|鍋|咖啡|茶|夜市|燒肉|壽司|甜點|冰店|酒吧|居酒屋|小吃|cafe|coffee/i, Utensils],
    ["shop", /買|購物|商場|百貨|市場|商店街|藥妝|超市|伴手禮|outlet|mall/i, ShoppingBag],
    ["sight", /寺|廟|神社|神宮|教堂|公園|樂園|博物館|美術館|水族館|動物園|歌劇院|展|塔|古蹟|老街|museum|park|tower/i, Landmark],
];

export function KindIcon({ stop }) {
    const text = `${stop.title} ${stop.location}`;
    const [kind, , Icon] = KINDS.find(([, re]) => re.test(stop.title)) ?? KINDS.find(([, re]) => re.test(text)) ?? ["place", null, MapPin];
    return <span className={`kind ${kind}`} aria-hidden="true"><Icon size={20} /></span>;
}

const CATEGORY_ICONS = { 證件: IdCard, 電子產品: Plug, 衣物: Shirt, 盥洗用品: Bath, 藥品: Pill, 其他: Backpack };

export function CategoryIcon({ name, size = 20 }) {
    const Icon = CATEGORY_ICONS[name] ?? Backpack;
    return <Icon size={size} aria-hidden="true" />;
}

const EXPENSE_ICONS = {
    餐飲: ["food", Utensils], 交通: ["move", TramFront], 住宿: ["stay", BedDouble], 門票: ["sight", Ticket], 購物: ["shop", ShoppingBag],
    借款: ["loan", HandCoins], 還款: ["loan", ArrowLeftRight], 退款: ["loan", Undo2], 收公費: ["loan", PiggyBank],
};

export function ExpenseIcon({ name, badge = false }) {
    const [kind, Icon] = EXPENSE_ICONS[name] ?? ["place", Backpack];
    return badge ? <span className={`kind ${kind}`} aria-hidden="true"><Icon size={20} /></span> : <Icon size={18} aria-hidden="true" />;
}
