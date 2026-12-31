// 從旅程目的地判斷當地幣別：先看座標（查時區再對應國家），沒有座標才看文字
import { CURRENCIES } from "./money.js";

const ZONES = {
    TWD: "Asia/Taipei", JPY: "Asia/Tokyo", KRW: "Asia/Seoul", CNY: "Asia/Shanghai Asia/Urumqi", HKD: "Asia/Hong_Kong",
    MOP: "Asia/Macau", THB: "Asia/Bangkok", VND: "Asia/Ho_Chi_Minh", SGD: "Asia/Singapore", MYR: "Asia/Kuala_Lumpur Asia/Kuching",
    PHP: "Asia/Manila", IDR: "Asia/Jakarta Asia/Pontianak Asia/Makassar Asia/Jayapura", KHR: "Asia/Phnom_Penh", LAK: "Asia/Vientiane",
    INR: "Asia/Kolkata", AED: "Asia/Dubai", TRY: "Europe/Istanbul",
    EUR: `Europe/Paris Europe/Berlin Europe/Busingen Europe/Rome Europe/Madrid Africa/Ceuta Atlantic/Canary Europe/Lisbon Atlantic/Madeira
        Atlantic/Azores Europe/Amsterdam Europe/Brussels Europe/Luxembourg Europe/Vienna Europe/Dublin Europe/Helsinki Europe/Mariehamn
        Europe/Athens Asia/Nicosia Europe/Malta Europe/Ljubljana Europe/Bratislava Europe/Zagreb Europe/Tallinn Europe/Riga Europe/Vilnius
        Europe/Sofia Europe/Monaco Europe/San_Marino Europe/Vatican Europe/Andorra Europe/Podgorica`,
    GBP: "Europe/London", CHF: "Europe/Zurich Europe/Vaduz", CZK: "Europe/Prague", HUF: "Europe/Budapest", PLN: "Europe/Warsaw",
    DKK: "Europe/Copenhagen", SEK: "Europe/Stockholm", NOK: "Europe/Oslo", ISK: "Atlantic/Reykjavik",
    USD: `America/New_York America/Detroit America/Chicago America/Menominee America/Denver America/Boise America/Phoenix America/Los_Angeles
        America/Anchorage America/Juneau America/Sitka America/Nome America/Yakutat America/Metlakatla America/Adak America/Puerto_Rico
        Pacific/Honolulu Pacific/Guam Pacific/Saipan Pacific/Palau`,
    CAD: `America/Toronto America/Vancouver America/Edmonton America/Winnipeg America/Regina America/Halifax America/Moncton America/Glace_Bay
        America/St_Johns America/Whitehorse America/Dawson America/Yellowknife America/Iqaluit`,
    AUD: "", NZD: "Pacific/Auckland",
};
const BY_ZONE = new Map(Object.entries(ZONES).flatMap(([code, zones]) => zones.split(/\s+/).filter(Boolean).map((z) => [z, code])));

// 台灣放最前面，「台中國家歌劇院」才不會被當成中國
const NAMES = [
    ["TWD", /台灣|臺灣|[台臺][北中南東]|新北|桃園|高雄|基隆|新竹|苗栗|彰化|南投|雲林|嘉義|屏東|墾丁|宜蘭|花蓮|澎湖|金門|馬祖|綠島|蘭嶼|小琉球|taiwan|taipei/i],
    ["JPY", /日本|東京|大阪|京都|北海道|沖[繩縄]|福岡|名古屋|札幌|九州|四國|關西|關東|奈良|神戶|廣島|熊本|鹿兒島|仙台|函館|小樽|富士山|箱根|輕井澤|金澤|石垣|宮古島|japan|tokyo|osaka|kyoto|okinawa/i],
    ["KRW", /韓國|首爾|釜山|濟州|大邱|仁川|korea|seoul|busan|jeju/i],
    ["HKD", /香港|hong ?kong/i],
    ["MOP", /澳門|maca[uo]/i],
    ["THB", /泰國|曼谷|清邁|清萊|普吉|芭達雅|蘇美|華欣|thailand|bangkok|phuket|chiang ?mai/i],
    ["VND", /越南|河內|胡志明|峴港|會安|芽莊|富國島|下龍灣|vietnam|hanoi|da ?nang/i],
    ["SGD", /新加坡|singapore/i],
    ["MYR", /馬來西亞|吉隆坡|檳城|沙巴|蘭卡威|馬六甲|malaysia|penang/i],
    ["PHP", /菲律賓|宿霧|長灘島|馬尼拉|薄荷島|巴拉望|philippines|cebu|boracay|manila/i],
    ["IDR", /印尼|峇里島|巴里島|雅加達|indonesia|bali\b/i],
    ["KHR", /柬埔寨|吳哥|暹粒|金邊|cambodia/i],
    ["GBP", /英國|倫敦|愛丁堡|曼徹斯特|london|england|scotland/i],
    ["CHF", /瑞士|蘇黎世|日內瓦|琉森|switzerland|zurich/i],
    ["TRY", /土耳其|伊斯坦堡|turkey|istanbul/i],
    ["CZK", /捷克|布拉格|prague/i],
    ["HUF", /匈牙利|布達佩斯|budapest/i],
    ["ISK", /冰島|iceland/i],
    ["AED", /杜拜|阿布達比|dubai/i],
    ["EUR", /法國|巴黎|德國|柏林|慕尼黑|義大利|羅馬|米蘭|威尼斯|佛羅倫斯|西班牙|巴塞隆納|馬德里|葡萄牙|里斯本|荷蘭|阿姆斯特丹|比利時|奧地利|維也納|希臘|雅典|芬蘭|愛爾蘭|克羅埃西亞|france|paris|germany|italy|rome\b|spain|barcelona/i],
    ["CAD", /加拿大|溫哥華|多倫多|班夫|canada|vancouver|toronto/i],
    ["AUD", /澳洲|澳大利亞|雪梨|墨爾本|布里斯本|黃金海岸|伯斯|australia|sydney|melbourne/i],
    ["NZD", /紐西蘭|奧克蘭|皇后鎮|基督城|new zealand/i],
    ["USD", /美國|紐約|洛杉磯|舊金山|西雅圖|拉斯維加斯|夏威夷|關島|塞班|帛琉|波士頓|芝加哥|\busa\b|new york|hawaii|guam/i],
    ["CNY", /中國|上海|北京|廣州|深圳|成都|重慶|杭州|蘇州|南京|西安|廈門|青島|哈爾濱|昆明|麗江|桂林|張家界|china|shanghai|beijing/i],
];

export function currencyOfZone(zone, lat, lng) {
    // 越南北部和泰國共用時區資料，用位置分開
    if (zone === "Asia/Bangkok" && (lat > 20.5 || lng > 105.7 || (lat > 18.45 && lng > 102))) return "VND";
    if (zone.startsWith("Australia/")) return "AUD";
    if (/^America\/(Indiana|Kentucky|North_Dakota)\//.test(zone)) return "USD";
    return BY_ZONE.get(zone) ?? null;
}

export const currencyOfText = (text) => NAMES.find(([, re]) => re.test(text ?? ""))?.[0] ?? null;

/** 旅程當地的幣別；判斷不出來時回傳 null */
export async function localCurrency(trip) {
    if (trip.destLat != null && trip.destLng != null) {
        try {
            const { default: zoneAt } = await import("@photostructure/tz-lookup"); // 約 70KB，用到才載入
            const code = currencyOfZone(zoneAt(trip.destLat, trip.destLng), trip.destLat, trip.destLng);
            if (code in CURRENCIES) return code;
        } catch (err) {
            console.error("無法用座標判斷幣別", err);
        }
    }
    return currencyOfText(trip.destination) ?? currencyOfText(trip.title);
}
