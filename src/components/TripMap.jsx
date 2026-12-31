import { useEffect, useMemo, useState } from "react";
import { GoogleMap, MarkerF } from "@react-google-maps/api";

const TAIWAN = { lat: 23.7, lng: 121 };
const OPTIONS = {
    fullscreenControl: false, streetViewControl: false, mapTypeControl: false,
    clickableIcons: false, gestureHandling: "greedy",
};
// 白邊墊在藍線下面，在道路和綠地上都看得清楚
const EDGE = { strokeColor: "#fff", strokeOpacity: 0.95, strokeWeight: 9, zIndex: 1, clickable: false };
const LINE = { strokeColor: "#0060b0", strokeOpacity: 1, strokeWeight: 5, zIndex: 2, clickable: false };
// 還沒查到或查不到路線：虛線直線，只表示順序
const DASHED = {
    strokeOpacity: 0, zIndex: 1, clickable: false,
    icons: [{ icon: { path: "M 0,-1 0,1", strokeColor: "#0060b0", strokeOpacity: 0.85, scale: 4 }, offset: "0", repeat: "16px" }],
};

/** 自己管理線條：套件的 Polyline 移除時會漏掉，切換交通方式後舊路線會一直疊著 */
function RouteLine({ map, leg }) {
    const { status, path } = leg;
    const { lat: fromLat, lng: fromLng } = leg.from;
    const { lat: toLat, lng: toLng } = leg.to;
    useEffect(() => {
        const straight = [{ lat: fromLat, lng: fromLng }, { lat: toLat, lng: toLng }];
        const lines = (status === "ok" ? [EDGE, LINE] : [DASHED])
            .map((style) => new window.google.maps.Polyline({ ...style, path: status === "ok" ? path : straight, map }));
        return () => lines.forEach((line) => line.setMap(null));
    }, [map, status, path, fromLat, fromLng, toLat, toLng]);
    return null;
}

/** 需在 Google Maps 載入完成後才 render */
export default function TripMap({ trip, stops, legs, onPick, onSelect }) {
    const [map, setMap] = useState(null);
    const { destLat, destLng, destZoom } = trip;
    const home = useMemo(
        () => (destLat == null ? { center: TAIWAN, zoom: 7 } : { center: { lat: destLat, lng: destLng }, zoom: destZoom ?? 11 }),
        [destLat, destLng, destZoom],
    );
    const signature = stops.map((s) => `${s.lat},${s.lng}`).join("|");

    // 只有點位變動時才重新調整視野，使用者自己縮放後不會被拉回去
    useEffect(() => {
        if (!map) return;
        if (!signature) {
            map.setCenter(home.center);
            map.setZoom(home.zoom);
            return;
        }
        const points = signature.split("|").map((p) => {
            const [lat, lng] = p.split(",").map(Number);
            return { lat, lng };
        });
        if (points.length === 1) {
            map.setCenter(points[0]);
            map.setZoom(14);
            return;
        }
        const bounds = new window.google.maps.LatLngBounds();
        points.forEach((p) => bounds.extend(p));
        map.fitBounds(bounds, 48);
    }, [map, signature, home]);

    return (
        <GoogleMap mapContainerClassName="map" center={home.center} zoom={home.zoom} options={OPTIONS} onLoad={setMap}
            onClick={(e) => onPick({ lat: e.latLng.lat(), lng: e.latLng.lng() })}>
            {map && legs.map((l) => <RouteLine key={l.key + l.to.id} map={map} leg={l} />)}
            {stops.map((s) => (
                <MarkerF key={s.id} position={{ lat: s.lat, lng: s.lng }} title={s.title}
                    label={{ text: String(s.number), color: "#fff", fontWeight: "700" }} onClick={() => onSelect(s)} />
            ))}
        </GoogleMap>
    );
}
