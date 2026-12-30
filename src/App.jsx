import TripsPage from "./pages/TripsPage.jsx";
import TripPage from "./pages/TripPage.jsx";
import Toast from "./components/Toast.jsx";
import { useData } from "./lib/store.js";
import { useRoute } from "./lib/route.js";

export default function App() {
    const data = useData();
    const { tripId, tab } = useRoute();
    const trip = data.trips.find((t) => t.id === tripId);

    return (
        <>
            {trip ? <TripPage key={trip.id} trip={trip} tab={tab} data={data} /> : <TripsPage data={data} />}
            <Toast />
        </>
    );
}
