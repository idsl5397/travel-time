import { useEffect, useId, useRef, useState } from "react";
import { useMaps, zoomForSpan } from "../lib/maps.js";
import { createGate, isDailyQuota, quotaText } from "../lib/quota.js";

const gate = createGate();

const DELAY = 300; // 停止打字後才查，避免每個字都計費

/**
 * 地點輸入框：可自由輸入；Google 可用時會列出建議（Places API New）
 * regions：只找國家、城市、地區；bias：優先找這個圓形範圍附近
 */
export default function PlaceInput({ label, hint, value, onText, onPlace, regions = false, bias }) {
    const id = useId();
    const maps = useMaps();
    const [options, setOptions] = useState([]);
    const [active, setActive] = useState(-1);
    const [failed, setFailed] = useState(null); // error | quota
    const timer = useRef(null);
    const latest = useRef(0); // 只採用最後一次查詢的結果
    const token = useRef(null); // 同一次搜尋共用，Google 以此合併計費

    const close = () => {
        clearTimeout(timer.current);
        latest.current += 1;
        setOptions([]);
        setActive(-1);
    };

    useEffect(() => () => {
        clearTimeout(timer.current);
        latest.current += 1;
    }, []);

    const fail = (err) => {
        const quota = isDailyQuota(err);
        if (quota) gate.close();
        setFailed(quota ? "quota" : "error");
    };

    const search = async (input) => {
        const run = ++latest.current;
        try {
            const { AutocompleteSessionToken, AutocompleteSuggestion } = window.google.maps.places;
            token.current ??= new AutocompleteSessionToken();
            const query = {
                input, language: "zh-TW", sessionToken: token.current,
                ...(bias && { locationBias: bias }),
            };
            const find = async (q) => (await AutocompleteSuggestion.fetchAutocompleteSuggestions(q)).suggestions;
            let suggestions = await find(regions ? { ...query, includedPrimaryTypes: ["(regions)"] } : query);
            // 墾丁這類地名不算行政區，查不到時改找所有地點
            if (regions && !suggestions.length && run === latest.current) suggestions = await find(query);
            if (run !== latest.current) return;
            setFailed(null);
            setActive(-1);
            setOptions(suggestions.map((s) => s.placePrediction).filter(Boolean));
        } catch (err) {
            if (run !== latest.current) return;
            console.error("地點搜尋失敗", err);
            setOptions([]);
            fail(err);
        }
    };

    const type = (text) => {
        onText(text);
        close();
        if (maps === "ready" && text.trim().length >= 2 && !gate.closed()) {
            timer.current = setTimeout(() => search(text.trim()), DELAY);
        }
    };

    const pick = async (option) => {
        const name = (option.mainText ?? option.text).text;
        close();
        onText(name);
        const run = latest.current;
        try {
            const place = option.toPlace();
            await place.fetchFields({ fields: regions ? ["location", "viewport"] : ["location"] });
            token.current = null;
            if (run === latest.current) {
                const span = place.viewport?.toSpan();
                onPlace({
                    name,
                    placeId: option.placeId,
                    lat: place.location.lat(),
                    lng: place.location.lng(),
                    zoom: span ? zoomForSpan(Math.max(span.lat(), span.lng())) : null,
                });
            }
        } catch (err) {
            console.error("取得地點位置失敗", err);
            if (run === latest.current) fail(err);
        }
    };

    const onKeyDown = (e) => {
        if (e.nativeEvent.isComposing) return; // 注音、拼音選字中
        if (e.key === "Enter") {
            e.preventDefault();
            if (options[active]) pick(options[active]);
        } else if (e.key === "Escape" && options.length) {
            e.stopPropagation();
            close();
        } else if ((e.key === "ArrowDown" || e.key === "ArrowUp") && options.length) {
            e.preventDefault();
            const step = e.key === "ArrowDown" ? 1 : -1;
            setActive((active + step + options.length) % options.length);
        }
    };

    return (
        <div className="field">
            <label htmlFor={id}><span>{label}</span></label>
            <input id={id} value={value} autoComplete="off" role="combobox" aria-expanded={options.length > 0}
                aria-controls={`${id}-list`} aria-activedescendant={active >= 0 ? `${id}-${active}` : undefined}
                placeholder={`${maps === "ready" ? "搜尋" : "輸入"}${hint}`}
                onChange={(e) => type(e.target.value)} onKeyDown={onKeyDown} />
            {options.length > 0 && (
                <div className="place-options">
                    <ul id={`${id}-list`} role="listbox" aria-label="地點建議">
                        {options.map((o, i) => (
                            <li key={o.placeId} id={`${id}-${i}`} role="option" aria-selected={i === active} onClick={() => pick(o)}>
                                <b>{(o.mainText ?? o.text).text}</b>
                                {o.secondaryText && <span className="muted">{o.secondaryText.text}</span>}
                            </li>
                        ))}
                    </ul>
                    <p translate="no">Google Maps</p>
                </div>
            )}
            {failed === "quota" || maps === "quota"
                ? <p className="hint" role="status">{quotaText("地點搜尋")}可以先直接輸入名稱。</p>
                : failed && <p className="hint">目前查不到地點，可以直接輸入名稱。</p>}
        </div>
    );
}
