import { useState } from "react";
import { ChevronLeft, Luggage, Map, Pencil, Route, Users, Wallet } from "lucide-react";
import CompanionsSheet from "../components/CompanionsSheet.jsx";
import TripForm from "../components/TripForm.jsx";
import DayStrip from "../components/DayStrip.jsx";
import PlanTab from "./PlanTab.jsx";
import MapTab from "./MapTab.jsx";
import PackTab from "./PackTab.jsx";
import MoneyTab from "./MoneyTab.jsx";
import { formatRange, toISODate } from "../lib/date.js";
import { tripDates, visibleDates } from "../lib/model.js";
import { tripHref } from "../lib/route.js";
import { useWide } from "../lib/useWide.js";
import { removeTrip, useAccount } from "../lib/store.js";
import { showToast } from "../lib/toast.js";

const TABS = [
    { id: "plan", label: "行程", icon: <Route size={22} /> },
    { id: "map", label: "地圖", icon: <Map size={22} /> },
    { id: "pack", label: "行李", icon: <Luggage size={22} /> },
    { id: "money", label: "記帳", icon: <Wallet size={22} /> },
];

export default function TripPage({ trip, tab, data }) {
    const wide = useWide();
    // 寬螢幕的行程頁已經包含地圖
    const view = wide && tab === "map" ? "plan" : tab;
    const { user } = useAccount();
    const [editing, setEditing] = useState(false);
    const [companions, setCompanions] = useState(false);
    const members = data.members.filter((m) => m.tripId === trip.id);
    // 還沒同步過的旅程沒有成員資料，一定是自己建的
    const isOwner = !members.length || members.some((m) => m.userId === user?.id && m.role === "owner");
    const [picked, setPicked] = useState(toISODate);
    const allDates = tripDates(trip, data);
    // 旅行中預設看今天；其餘時候（或日期被改掉）看第一天
    const date = allDates.includes(picked) ? picked : allDates[0];
    const dates = visibleDates(trip, data, date);

    const remove = () => {
        setEditing(false);
        const undo = removeTrip(trip.id);
        window.location.hash = "#/";
        showToast(`已刪除「${trip.title}」`, undo);
    };

    return (
        <>
            <header className={wide && view === "plan" ? "trip-head split-head" : "trip-head"}>
                <div className="trip-head-row">
                    <a className="icon-btn" href="#/" aria-label="回到我的旅程"><ChevronLeft size={26} /></a>
                    <div>
                        <h1>{trip.title}</h1>
                        <p>{formatRange(trip.startDate, trip.endDate)}</p>
                    </div>
                    <button type="button" className="people-btn" onClick={() => setCompanions(true)}
                        aria-label={members.length > 1 ? `旅伴，共 ${members.length} 人` : "邀請旅伴"}>
                        <Users size={20} />{members.length > 1 ? members.length : "邀請"}
                    </button>
                    <button type="button" className="icon-btn" onClick={() => setEditing(true)} aria-label="編輯旅程">
                        <Pencil size={20} />
                    </button>
                </div>
                {(view === "plan" || view === "map") && <DayStrip dates={dates} allDates={allDates} value={date} onChange={setPicked} />}
            </header>

            <main className={`page has-tabs ${view === "map" ? "map-page" : ""} ${wide && view === "plan" ? "split" : ""}`}>
                {view === "plan" && <div><PlanTab trip={trip} data={data} date={date} allDates={allDates} wide={wide} /></div>}
                {(view === "map" || (wide && view === "plan")) && (
                    <div className="map-pane"><MapTab trip={trip} data={data} date={date} allDates={allDates} /></div>
                )}
                {view === "pack" && <PackTab trip={trip} data={data} />}
                {view === "money" && <MoneyTab trip={trip} data={data} />}
            </main>

            <nav className="tabs" aria-label="旅程分頁">
                {TABS.filter((t) => !wide || t.id !== "map").map(({ id, label, icon }) => (
                    <a key={id} href={tripHref(trip.id, id)} aria-current={view === id ? "page" : undefined}
                        onClick={(e) => {
                            // 切分頁不留歷史紀錄，按一次返回就回到旅程列表
                            e.preventDefault();
                            window.location.replace(tripHref(trip.id, id));
                        }}>
                        {icon}<span>{label}</span>
                    </a>
                ))}
            </nav>

            {editing && <TripForm trip={trip} onClose={() => setEditing(false)} onDelete={isOwner ? remove : undefined} companions={members.length - 1} />}
            {companions && <CompanionsSheet trip={trip} members={members} isOwner={isOwner} onClose={() => setCompanions(false)} />}
        </>
    );
}
