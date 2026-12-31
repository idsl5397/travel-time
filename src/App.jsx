import { useEffect } from "react";
import JoinPage from "./pages/JoinPage.jsx";
import TripsPage from "./pages/TripsPage.jsx";
import TripPage from "./pages/TripPage.jsx";
import Splash from "./components/Splash.jsx";
import UpdateBanner from "./components/UpdateBanner.jsx";
import Toast from "./components/Toast.jsx";
import { takeInvite } from "./lib/companions.js";
import { useAccount, useData } from "./lib/store.js";
import { useRoute } from "./lib/route.js";

export default function App() {
    const data = useData();
    const { user, loading } = useAccount();
    const { tripId, tab, token } = useRoute();
    const trip = data.trips.find((t) => t.id === tripId);

    // 從邀請連結登入回來後，接著完成加入
    const signedIn = Boolean(user);
    useEffect(() => {
        const invite = signedIn && takeInvite();
        if (invite) window.location.replace(`#/join/${invite}`);
    }, [signedIn]);

    if (token) return <><JoinPage key={token} token={token} /><UpdateBanner /><Toast /></>;

    // 沒有東西可看時才擋住畫面，否則先給看本機資料
    if (loading && !data.trips.length) {
        return <><Splash>{loading === "signin" ? "正在登入…" : "正在拿你的旅程…"}</Splash><Toast /></>;
    }

    return (
        <>
            {trip ? <TripPage key={trip.id} trip={trip} tab={tab} data={data} /> : <TripsPage data={data} />}
            <UpdateBanner />
            <Toast />
        </>
    );
}
