import { useEffect, useState } from "react";
import Cover from "../components/Cover.jsx";
import Cat from "../components/Cat.jsx";
import PasskeyHint from "../components/PasskeyHint.jsx";
import { inAppBrowser, inviteInfo, joinTrip, rememberInvite } from "../lib/companions.js";
import { formatRange } from "../lib/date.js";
import { tripHref } from "../lib/route.js";
import { canSignIn, signIn, syncNow, useAccount } from "../lib/store.js";

export default function JoinPage({ token }) {
    const { user, status } = useAccount();
    const [info, setInfo] = useState(null);
    const [state, setState] = useState("loading"); // loading | ready | invalid | error | joining
    const [attempt, setAttempt] = useState(0);
    const ready = Boolean(user) && canSignIn;

    useEffect(() => {
        if (!ready) return;
        let live = true;
        inviteInfo(token).then((row) => {
            if (!live) return;
            setInfo(row);
            setState(row ? "ready" : "invalid");
        }, (err) => {
            console.error("讀取邀請失敗", err);
            if (live) setState("error");
        });
        return () => { live = false; };
    }, [token, ready, attempt]);

    const login = () => {
        rememberInvite(token);
        signIn();
    };
    const join = async () => {
        setState("joining");
        try {
            const tripId = await joinTrip(token);
            if (!tripId) return setState("invalid");
            await syncNow();
            window.location.replace(tripHref(tripId));
        } catch (err) {
            console.error("加入旅程失敗", err);
            setState("error");
        }
    };

    let body;
    if (!canSignIn) {
        body = <p>這個網站沒有開啟登入功能，無法加入旅程。</p>;
    } else if (!user || status === "auth") {
        body = (
            <>
                <h1>有人邀請你一起旅行</h1>
                <p>登入後就能看到行程，和大家一起編輯。</p>
                {inAppBrowser() && <p className="notice">Google 不允許在這個 App 裡登入。請從右上角選單選「用瀏覽器開啟」。</p>}
                <button type="button" className="btn primary" onClick={login}>用 Google 登入</button>
                <PasskeyHint />
            </>
        );
    } else if (state === "loading") {
        body = <p>正在讀取邀請…</p>;
    } else if (state === "invalid") {
        body = <><h1>這個邀請連結已經失效</h1><p>連結超過 7 天或已被停用，請對方再傳一次。</p><a className="btn" href="#/">回到我的旅程</a></>;
    } else if (state === "error") {
        body = (
            <>
                <h1>讀不到這個邀請</h1><p>請確認網路後再試一次。</p>
                <button type="button" className="btn primary" onClick={() => { setState("loading"); setAttempt((n) => n + 1); }}>再試一次</button>
            </>
        );
    } else {
        body = (
            <>
                <p>{info.inviter} 邀請你一起去</p>
                <h1>{info.title}</h1>
                <p>{info.destination && !info.title.includes(info.destination) && `${info.destination}・`}{formatRange(info.startDate, info.endDate)}</p>
                {info.joined ? (
                    <a className="btn primary" href={tripHref(info.tripId)}>你已經加入了，打開旅程</a>
                ) : (
                    <>
                        <button type="button" className="btn primary" onClick={join} disabled={state === "joining"}>
                            {state === "joining" ? "正在加入…" : "加入旅程"}
                        </button>
                        <p className="muted">旅伴會看到你的名字和頭像，加入後可以在設定裡改。</p>
                    </>
                )}
            </>
        );
    }

    return (
        <main className="page join">
            <div className="empty">
                <div className="empty-art"><Cover index={info?.cover ?? 0} /><Cat size={124} pose={info ? "wave" : "sit"} /></div>
                {body}
            </div>
        </main>
    );
}
