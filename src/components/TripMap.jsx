import { useEffect, useMemo, useState } from "react";
import { GoogleMap, Marker, Polyline } from "@react-google-maps/api";

const TAIWAN = { lat: 23.7, lng: 121 };
const OPTIONS = {
    fullscreenControl: false, streetViewControl: false, mapTypeControl: false,
    clickableIcons: false, gestureHandling: "greedy",
};
const LINE = { strokeColor: "#0060b0", strokeOpacity: 0.7, strokeWeight: 3 };

/** 需在 Google Maps 載入完成後才 render */
export default function TripMap({ trip, stops, onPick, onSelect }) {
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
            {stops.length > 1 && <Polyline path={stops.map((s) => ({ lat: s.lat, lng: s.lng }))} options={LINE} />}
            {stops.map((s) => (
                <Marker key={s.id} position={{ lat: s.lat, lng: s.lng }} title={s.title}
                    label={{ text: String(s.number), color: "#fff", fontWeight: "700" }} onClick={() => onSelect(s)} />
            ))}
        </GoogleMap>
    );
}
