import React, { useEffect, useMemo, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import { Bike, CheckCircle2, Clock, MapPin, ShieldCheck, Star, XCircle } from "lucide-react";
import { API_BASE, apiFetch, getToken } from "../api";

const STEPS = ["PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED"];

const CITY_FALLBACK_COORDS = {
  Bengaluru: { lat: 12.9716, lng: 77.5946 },
  Mumbai: { lat: 19.076, lng: 72.8777 },
  Delhi: { lat: 28.6139, lng: 77.209 },
  Hyderabad: { lat: 17.385, lng: 78.4867 },
  Chennai: { lat: 13.0827, lng: 80.2707 },
  Pune: { lat: 18.5204, lng: 73.8567 },
};

function loadGoogleMapsScript(apiKey) {
  if (!apiKey) return Promise.reject(new Error("Missing API key"));
  if (window.google?.maps) return Promise.resolve(window.google.maps);
  if (window.__twiggyMapsPromise) return window.__twiggyMapsPromise;
  window.__twiggyMapsPromise = new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(apiKey)}`;
    script.async = true;
    script.defer = true;
    script.onload = () => resolve(window.google.maps);
    script.onerror = () => reject(new Error("Failed to load Google Maps"));
    document.head.appendChild(script);
  });
  return window.__twiggyMapsPromise;
}

function getDriverProgress(order, nowMs = Date.now()) {
  if (!order) return 0;
  if (order.status === "DELIVERED") return 1;
  if (order.status === "PLACED") return 0;
  if (order.status === "ACCEPTED") return 0.06;
  if (order.status === "PREPARING") return 0.14;
  if (order.status === "OUT_FOR_DELIVERY") {
    if (order.placed_at) {
      // Smooth real-time bike movement between 150s and 450s (OUT_FOR_DELIVERY window)
      const elapsedSec = (nowMs - new Date(order.placed_at).getTime()) / 1000;
      const ratio = Math.min(1, Math.max(0, (elapsedSec - 150) / 300));
      return Math.min(0.97, Math.max(0.18, 0.18 + ratio * 0.79));
    }
    const total = Math.max(1, order.estimated_eta_minutes || 25);
    const rem = Math.max(0, order.remaining_eta_minutes ?? total * 0.35);
    const ratio = 1 - Math.min(1, rem / total);
    return Math.min(0.97, Math.max(0.18, 0.18 + ratio * 0.79));
  }
  return 0;
}

const BIKE_MARKER_SVG =
  "data:image/svg+xml;charset=UTF-8," +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="44" height="44" viewBox="0 0 44 44">
      <circle cx="22" cy="22" r="20" fill="#2563EB" stroke="#FFFFFF" stroke-width="3"/>
      <g transform="translate(10,11)" fill="none" stroke="#FFFFFF" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <circle cx="5.5" cy="16.5" r="3.5"/>
        <circle cx="18.5" cy="16.5" r="3.5"/>
        <path d="M15 6h3l2 5.5-2.5 2"/>
        <path d="M5.5 16.5L10 9h5l3.5 7.5"/>
        <path d="M8 6h4"/>
      </g>
    </svg>`
  );

export default function OrderTrackingPage() {
  const { id } = useParams();
  const [order, setOrder] = useState(null);
  const [error, setError] = useState("");
  const [nowMs, setNowMs] = useState(Date.now());
  const mapContainerRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const driverMarkerRef = useRef(null);
  const traveledLineRef = useRef(null);
  const remainingLineRef = useRef(null);
  const mapsApiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY || "";

  useEffect(() => {
    apiFetch(`/api/orders/${id}`)
      .then(setOrder)
      .catch((err) => setError(err.message));

    const token = getToken();
    const es = new EventSource(`${API_BASE}/api/orders/${id}/events?token=${encodeURIComponent(token)}`);
    es.addEventListener("order_update", (ev) => {
      try {
        setOrder(JSON.parse(ev.data));
      } catch {
        // ignore
      }
    });
    const interval = setInterval(() => {
      apiFetch(`/api/orders/${id}`).then(setOrder).catch(() => {});
    }, 5000);
    const animTimer = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);

    return () => {
      es.close();
      clearInterval(interval);
      clearInterval(animTimer);
    };
  }, [id]);

  const routeCoords = useMemo(() => {
    if (!order) return null;
    const fallback = CITY_FALLBACK_COORDS[order.city] || CITY_FALLBACK_COORDS.Hyderabad;
    const delLat = order.delivery_lat ?? fallback.lat;
    const delLng = order.delivery_lng ?? fallback.lng;
    let restLat = order.restaurant_lat ?? fallback.lat + 0.012;
    let restLng = order.restaurant_lng ?? fallback.lng - 0.012;
    if (Math.abs(restLat - delLat) < 0.0008 && Math.abs(restLng - delLng) < 0.0008) {
      restLat += 0.012;
      restLng -= 0.011;
    }
    const progress = getDriverProgress(order, nowMs);
    const driverLat = restLat + (delLat - restLat) * progress;
    const driverLng = restLng + (delLng - restLng) * progress;
    return {
      restaurant: { lat: restLat, lng: restLng },
      delivery: { lat: delLat, lng: delLng },
      driver: { lat: driverLat, lng: driverLng },
      progress,
    };
  }, [order, nowMs]);

  useEffect(() => {
    if (!order || order.status === "CANCELLED" || !routeCoords || !mapsApiKey || !mapContainerRef.current) {
      return;
    }
    let cancelled = false;
    loadGoogleMapsScript(mapsApiKey)
      .then((maps) => {
        if (cancelled || !mapContainerRef.current) return;
        if (!mapInstanceRef.current) {
          const map = new maps.Map(mapContainerRef.current, {
            center: routeCoords.driver,
            zoom: 14,
            disableDefaultUI: true,
            zoomControl: true,
          });
          mapInstanceRef.current = map;

          new maps.Marker({
            position: routeCoords.restaurant,
            map,
            title: order.restaurant_name,
            label: { text: "R", color: "#ffffff", fontWeight: "bold" },
          });

          new maps.Marker({
            position: routeCoords.delivery,
            map,
            title: "Your Delivery Location",
            label: { text: "H", color: "#ffffff", fontWeight: "bold" },
          });

          traveledLineRef.current = new maps.Polyline({
            path: [routeCoords.restaurant, routeCoords.driver],
            geodesic: true,
            strokeColor: "#2563EB",
            strokeOpacity: 0.95,
            strokeWeight: 5,
            map,
          });

          remainingLineRef.current = new maps.Polyline({
            path: [routeCoords.driver, routeCoords.delivery],
            geodesic: true,
            strokeColor: "#94A3B8",
            strokeOpacity: 0.85,
            strokeWeight: 4,
            icons: [
              {
                icon: { path: "M 0,-1 0,1", strokeOpacity: 1, scale: 3 },
                offset: "0",
                repeat: "14px",
              },
            ],
            map,
          });

          driverMarkerRef.current = new maps.Marker({
            position: routeCoords.driver,
            map,
            title: "Delivery Partner on Bike - Ramesh Kumar",
            icon: {
              url: BIKE_MARKER_SVG,
              scaledSize: new maps.Size(42, 42),
              anchor: new maps.Point(21, 21),
            },
            zIndex: 999,
          });

          const bounds = new maps.LatLngBounds();
          bounds.extend(routeCoords.restaurant);
          bounds.extend(routeCoords.delivery);
          map.fitBounds(bounds, 48);
        } else {
          if (driverMarkerRef.current) {
            driverMarkerRef.current.setPosition(routeCoords.driver);
          }
          if (traveledLineRef.current) {
            traveledLineRef.current.setPath([routeCoords.restaurant, routeCoords.driver]);
          }
          if (remainingLineRef.current) {
            remainingLineRef.current.setPath([routeCoords.driver, routeCoords.delivery]);
          }
        }
      })
      .catch(() => {
        // Fallback route bar remains visible below
      });

    return () => {
      cancelled = true;
    };
  }, [order, routeCoords, mapsApiKey]);

  const handleCancel = async () => {
    try {
      const updated = await apiFetch(`/api/orders/${id}/cancel`, {
        method: "POST",
        body: JSON.stringify({ reason: "Cancelled by user from tracking page" }),
      });
      setOrder(updated);
    } catch (err) {
      setError(err.message);
    }
  };

  if (error && !order) return <div className="p-4 rounded-xl bg-red-50 text-red-700 text-sm">{error}</div>;
  if (!order) return <div className="text-sm text-stone-500">Loading order tracking...</div>;

  const activeIndex = STEPS.indexOf(order.status);
  const remEta =
    order.remaining_eta_minutes !== undefined ? order.remaining_eta_minutes : order.estimated_eta_minutes;
  const remDist =
    order.remaining_distance_km !== undefined ? order.remaining_distance_km : order.distance_km;
  const progressPct = Math.round((routeCoords?.progress || 0) * 100);

  const driverStatusText =
    order.status === "DELIVERED"
      ? "Order delivered safely at your doorstep"
      : order.status === "OUT_FOR_DELIVERY"
      ? `On the way to your location (${progressPct}% of route completed)`
      : order.status === "PREPARING"
      ? "At the restaurant waiting to pick up your freshly prepared order"
      : order.status === "ACCEPTED"
      ? "Assigned and heading to the restaurant for pickup"
      : "Assigning nearest delivery partner...";

  return (
    <div className="max-w-2xl mx-auto space-y-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-twiggy-charcoal">Order {order.order_id}</h1>
          <p className="text-sm text-stone-600">
            {order.restaurant_name} · Total ₹{order.total_rupees} · Paid via{" "}
            <span className="font-semibold">{order.payment_method || "UPI"}</span>
          </p>
        </div>
        <span
          className={`px-3 py-1 rounded-full text-xs font-bold ${
            order.status === "CANCELLED"
              ? "bg-red-50 text-red-700"
              : "bg-blue-50 text-twiggy-orangeDark"
          }`}
        >
          {order.status}
        </span>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">
          {error}
        </div>
      )}

      {/* Progress Timeline */}
      {order.status !== "CANCELLED" ? (
        <div className="bg-white rounded-2xl border border-stone-200 p-5 space-y-5 shadow-sm">
          {/* Route Connector: Restaurant -> Delivery Address */}
          <div className="flex items-stretch gap-3.5 px-1">
            <div className="flex flex-col items-center py-1 shrink-0">
              <span className="w-3.5 h-3.5 rounded-full border-[3px] border-blue-500 bg-white" />
              <span className="w-0.5 flex-1 bg-gradient-to-b from-twiggy-orange to-blue-700 my-0.5" />
              <span className="w-3.5 h-3.5 rounded-full border-[3px] border-twiggy-orange bg-white" />
            </div>
            <div className="flex flex-col justify-between gap-3 min-w-0 text-xs">
              <div>
                <div className="font-bold text-twiggy-charcoal">{order.restaurant_name}</div>
                <div className="text-stone-500">Order Pickup · {order.city}</div>
              </div>
              <div>
                <div className="font-bold text-twiggy-charcoal">Delivery Location</div>
                <div className="text-stone-500 truncate">{order.delivery_address}</div>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 bg-blue-50 border border-blue-200 rounded-xl p-3.5">
            <div className="flex items-center gap-2.5">
              <Clock className="w-5 h-5 text-twiggy-orange shrink-0" />
              <div>
                <div className="text-sm font-bold text-twiggy-charcoal">
                  {order.status === "DELIVERED"
                    ? "Delivered! (0 mins · 0 km remaining)"
                    : `Arriving in ~${remEta} mins${
                        remDist !== null && remDist !== undefined ? ` · ${remDist} km away` : ""
                      }`}
                </div>
                {order.status !== "DELIVERED" && order.placed_at && (
                  <div className="text-xs text-stone-600">
                    Expected by{" "}
                    {new Date(
                      new Date(order.placed_at).getTime() + remEta * 60000
                    ).toLocaleTimeString("en-IN", {
                      hour: "2-digit",
                      minute: "2-digit",
                      timeZone: "Asia/Kolkata",
                    })}{" "}
                    IST · Time &amp; distance update live as status advances
                  </div>
                )}
              </div>
            </div>
            <span className="px-3 py-1 rounded-full bg-twiggy-orange text-white text-xs font-bold">
              {order.status.replace(/_/g, " ")}
            </span>
          </div>

          {/* Connected Ring-Line-Ring Stepper */}
          <div className="relative pt-1">
            <div className="grid grid-cols-5 items-start">
              {STEPS.map((st, idx) => {
                const done = idx <= activeIndex;
                const isCurrent = idx === activeIndex;
                return (
                  <div key={st} className="flex flex-col items-center text-center relative">
                    {idx > 0 && (
                      <div
                        className={`absolute top-2 right-1/2 w-full h-0.5 -z-0 ${
                          idx <= activeIndex
                            ? "bg-gradient-to-r from-twiggy-orange to-blue-700"
                            : "bg-stone-200"
                        }`}
                      />
                    )}
                    <span
                      className={`relative z-10 w-4 h-4 rounded-full border-[3px] bg-white transition ${
                        isCurrent
                          ? "border-twiggy-orange ring-4 ring-blue-100"
                          : done
                          ? "border-blue-500"
                          : "border-stone-300"
                      }`}
                    />
                    <span
                      className={`mt-2 text-[10px] font-bold leading-tight px-1 ${
                        done ? "text-twiggy-charcoal" : "text-stone-400"
                      }`}
                    >
                      {st.replace(/_/g, " ")}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      ) : (
        <div className="bg-red-50 border border-red-200 rounded-2xl p-4 flex items-center gap-2 text-red-700 text-sm">
          <XCircle className="w-5 h-5" /> This order was cancelled.
        </div>
      )}

      {/* Live Delivery Partner & Travel Map */}
      {order.status !== "CANCELLED" && (
        <div className="bg-white rounded-2xl border border-stone-200 p-5 space-y-4 shadow-sm">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3.5">
              <img
                src="/images/driver-avatar.jpg"
                alt="Ramesh Kumar - Delivery Partner"
                className="w-14 h-14 rounded-full object-cover border-2 border-twiggy-orange shadow-sm shrink-0"
              />
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="font-bold text-sm text-twiggy-charcoal">Ramesh Kumar</h2>
                  <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[11px] font-bold">
                    <Star className="w-3 h-3 fill-emerald-600 text-emerald-600" />
                    4.9
                  </span>
                </div>
                <p className="text-xs text-stone-500 flex items-center gap-1 mt-0.5">
                  <Bike className="w-3.5 h-3.5 text-twiggy-orange" />
                  <span>Twiggy Delivery Partner · {driverStatusText}</span>
                </p>
              </div>
            </div>
            <span className="hidden sm:inline-flex items-center gap-1 text-[11px] font-semibold text-blue-700 bg-blue-50 px-2.5 py-1 rounded-full">
              <ShieldCheck className="w-3.5 h-3.5" />
              Live GPS
            </span>
          </div>

          {/* Live Map showing Restaurant -> Driver -> Delivery Location */}
          {mapsApiKey ? (
            <div
              ref={mapContainerRef}
              className="w-full h-56 rounded-xl border border-stone-200 bg-stone-100 overflow-hidden"
            />
          ) : (
            <div className="w-full rounded-xl border border-stone-200 bg-blue-50/50 p-4 space-y-2">
              <div className="flex items-center justify-between text-xs font-semibold text-stone-600">
                <span className="inline-flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-twiggy-orange" />
                  {order.restaurant_name}
                </span>
                <span className="inline-flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-emerald-600" />
                  Your Location
                </span>
              </div>
              <div className="relative h-2.5 rounded-full bg-stone-200 overflow-hidden">
                <div
                  className="h-full bg-twiggy-orange transition-all duration-700"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
              <p className="text-[11px] text-stone-500 text-center">
                Driver travel progress: {progressPct}%
              </p>
            </div>
          )}
        </div>
      )}

      {/* Items & Events */}
      <div className="bg-white rounded-2xl border border-stone-200 p-5 space-y-3">
        <h2 className="font-bold text-sm text-twiggy-charcoal">Items</h2>
        {order.items.map((it) => (
          <div key={it.dish_id} className="flex justify-between text-sm">
            <span>
              {it.quantity} × {it.dish_name}
            </span>
            <span>₹{it.line_total_rupees}</span>
          </div>
        ))}
      </div>

      <div className="bg-white rounded-2xl border border-stone-200 p-5 space-y-2.5">
        <h2 className="font-bold text-sm text-twiggy-charcoal">Live Event Log</h2>
        {order.timeline.map((ev, i) => (
          <div key={i} className="flex items-start gap-2 text-xs text-stone-600">
            <CheckCircle2 className="w-3.5 h-3.5 text-twiggy-orange mt-0.5 shrink-0" />
            <div>
              <span className="font-semibold text-twiggy-charcoal">{ev.status}</span>: {ev.note}
            </div>
          </div>
        ))}
      </div>

      {order.can_cancel && (
        <button
          type="button"
          onClick={handleCancel}
          className="px-4 py-2 rounded-xl border border-red-300 text-red-600 hover:bg-red-50 text-sm font-semibold"
        >
          Cancel Order
        </button>
      )}
    </div>
  );
}
