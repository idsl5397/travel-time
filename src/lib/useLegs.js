import { useEffect, useState } from "react";
import { legKey, legsOf, loadLeg } from "./legs.js";

/** 查一整天每一段的路線；還沒查到的 status 是 loading */
export function useLegs(stops, mode, date, enabled) {
    const [results, setResults] = useState({});
    const [attempt, setAttempt] = useState(0);
    const legs = legsOf(stops).map((leg) => ({ ...leg, key: legKey(leg, mode, date) }));
    const signature = legs.map((l) => l.key).join("\n");

    useEffect(() => {
        if (!enabled) return;
        let live = true;
        for (const leg of legs) {
            loadLeg(leg, mode, date).then((result) => {
                if (live) setResults((r) => (r[leg.key] === result ? r : { ...r, [leg.key]: result }));
            });
        }
        return () => { live = false; };
        // legs 每次 render 都是新陣列，內容有沒有變看 signature
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [signature, enabled, attempt]);

    const retry = () => {
        setResults((r) => Object.fromEntries(Object.entries(r).filter(([, x]) => x.status !== "error" && x.status !== "quota")));
        setAttempt((n) => n + 1);
    };
    useEffect(() => {
        window.addEventListener("online", retry);
        return () => window.removeEventListener("online", retry);
    }, []);

    return { legs: legs.map((l) => ({ ...l, ...(results[l.key] ?? { status: "loading" }) })), retry };
}
