import React, { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  AlertTriangle,
  CheckCircle2,
  Crosshair,
  Home,
  Briefcase,
  MapPin,
  Navigation,
  Search,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";

const SUPPORTED_CITIES = [
  "Bengaluru",
  "Mumbai",
  "Delhi",
  "Hyderabad",
  "Chennai",
  "Pune",
];

function parseAddressComponents(components = []) {
  const get = (types) => {
    const found = components.find((c) => types.some((t) => c.types.includes(t)));
    return found ? found.long_name : "";
  };
  const streetNumber = get(["street_number"]);
  const route = get(["route"]);
  const street = [streetNumber, route].filter(Boolean).join(" ");
  const locality =
    get(["sublocality_level_1", "sublocality", "neighborhood"]) || "";
  const city =
    get(["locality", "administrative_area_level_2"]) || "";
  const state = get(["administrative_area_level_1"]) || "";
  const postal_code = get(["postal_code"]) || "";
  const country = get(["country"]) || "India";
  return { street, locality, city, state, postal_code, country };
}

function loadGoogleMapsScript(apiKey) {
  return new Promise((resolve, reject) => {
    if (window.google && window.google.maps) {
      resolve(window.google.maps);
      return;
    }
    const existing = document.getElementById("google-maps-js");
    if (existing) {
      existing.addEventListener("load", () => resolve(window.google.maps));
      existing.addEventListener("error", reject);
      return;
    }
    const script = document.createElement("script");
    script.id = "google-maps-js";
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(
      apiKey
    )}&libraries=places`;
    script.async = true;
    script.defer = true;
    script.onload = () => resolve(window.google.maps);
    script.onerror = () => reject(new Error("Failed to load Google Maps JavaScript API."));
    document.head.appendChild(script);
  });
}

export default function LocationPage() {
  const { user, confirmDeliveryLocation, fetchSavedAddresses, selectSavedAddress } =
    useAuth();
  const navigate = useNavigate();

  const mapsApiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY || "";
  const [mode, setMode] = useState("prompt"); // "prompt" | "map"
  const [detecting, setDetecting] = useState(false);
  const [geoError, setGeoError] = useState("");
  const [mapsError, setMapsError] = useState("");
  const [saving, setSaving] = useState(false);
  const [unsupportedMsg, setUnsupportedMsg] = useState("");
  const [savedAddresses, setSavedAddresses] = useState([]);

  const [coords, setCoords] = useState(
    user?.lat != null && user?.lng != null
      ? { lat: user.lat, lng: user.lng }
      : null
  );
  const [accuracy, setAccuracy] = useState(user?.location_accuracy_m || null);
  const [geoTimestamp, setGeoTimestamp] = useState(null);

  const [form, setForm] = useState({
    formatted_address: user?.address || "",
    street: user?.street || "",
    locality: user?.locality || "",
    city: user?.city || "",
    state: user?.state || "",
    postal_code: user?.postal_code || "",
    country: user?.country || "India",
    house_flat_no: user?.house_flat_no || "",
    building_name: user?.building_name || "",
    floor: user?.floor || "",
    landmark: user?.landmark || "",
    label: user?.address_label || "Home",
  });

  const mapContainerRef = useRef(null);
  const searchInputRef = useRef(null);
  const mapRef = useRef(null);
  const pinMarkerRef = useRef(null);
  const currentMarkerRef = useRef(null);
  const geocoderRef = useRef(null);
  const watchIdRef = useRef(null);

  useEffect(() => {
    fetchSavedAddresses()
      .then(setSavedAddresses)
      .catch(() => {});
  }, []);

  const stopWatching = useCallback(() => {
    if (watchIdRef.current !== null && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => stopWatching();
  }, [stopWatching]);

  const reverseGeocode = useCallback((lat, lng) => {
    if (!geocoderRef.current) return;
    geocoderRef.current.geocode({ location: { lat, lng } }, (results, status) => {
      if (status === "OK" && results && results[0]) {
        const res = results[0];
        const parsed = parseAddressComponents(res.address_components);
        setForm((prev) => ({
          ...prev,
          formatted_address: res.formatted_address || prev.formatted_address,
          street: parsed.street || prev.street,
          locality: parsed.locality || prev.locality,
          city: parsed.city || prev.city,
          state: parsed.state || prev.state,
          postal_code: parsed.postal_code || prev.postal_code,
          country: parsed.country || "India",
        }));
      }
    });
  }, []);

  // Initialize Google Map when entering map mode
  useEffect(() => {
    if (mode !== "map" || !mapsApiKey || !mapContainerRef.current) return;
    let cancelled = false;

    loadGoogleMapsScript(mapsApiKey)
      .then((gmaps) => {
        if (cancelled || !mapContainerRef.current) return;
        const center = coords || { lat: 20.5937, lng: 78.9629 };
        const zoom = coords ? 16 : 5;

        if (!mapRef.current) {
          const map = new gmaps.Map(mapContainerRef.current, {
            center,
            zoom,
            zoomControl: true,
            streetViewControl: false,
            mapTypeControl: false,
            fullscreenControl: false,
          });
          mapRef.current = map;
          geocoderRef.current = new gmaps.Geocoder();

          const pin = new gmaps.Marker({
            position: center,
            map,
            draggable: true,
            title: "Drag to adjust delivery pin",
          });
          pinMarkerRef.current = pin;

          pin.addListener("dragend", (ev) => {
            const lat = ev.latLng.lat();
            const lng = ev.latLng.lng();
            setCoords({ lat, lng });
            reverseGeocode(lat, lng);
          });

          if (searchInputRef.current && gmaps.places) {
            const autocomplete = new gmaps.places.Autocomplete(searchInputRef.current, {
              componentRestrictions: { country: "in" },
              fields: ["geometry", "formatted_address", "address_components"],
            });
            autocomplete.addListener("place_changed", () => {
              const place = autocomplete.getPlace();
              if (!place.geometry || !place.geometry.location) return;
              const lat = place.geometry.location.lat();
              const lng = place.geometry.location.lng();
              const parsed = parseAddressComponents(place.address_components || []);
              setCoords({ lat, lng });
              map.panTo({ lat, lng });
              map.setZoom(16);
              pin.setPosition({ lat, lng });
              setForm((prev) => ({
                ...prev,
                formatted_address: place.formatted_address || prev.formatted_address,
                street: parsed.street,
                locality: parsed.locality,
                city: parsed.city,
                state: parsed.state,
                postal_code: parsed.postal_code,
                country: parsed.country || "India",
              }));
            });
          }

          if (coords) {
            reverseGeocode(coords.lat, coords.lng);
          }
        } else if (coords) {
          mapRef.current.panTo(coords);
          mapRef.current.setZoom(16);
          pinMarkerRef.current?.setPosition(coords);
        }
      })
      .catch((err) => {
        setMapsError(err.message || "Unable to load Google Maps.");
      });

    return () => {
      cancelled = true;
    };
  }, [mode, mapsApiKey, coords, reverseGeocode]);

  const handleUseCurrentLocation = () => {
    setGeoError("");
    setUnsupportedMsg("");
    if (!navigator.geolocation) {
      setGeoError("Your browser does not support Geolocation.");
      return;
    }

    setDetecting(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const nextCoords = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        };
        setCoords(nextCoords);
        setAccuracy(pos.coords.accuracy);
        setGeoTimestamp(new Date(pos.timestamp).toISOString());
        setDetecting(false);
        setMode("map");

        // Start watching position while live location screen is active
        stopWatching();
        watchIdRef.current = navigator.geolocation.watchPosition(
          (watchPos) => {
            const live = {
              lat: watchPos.coords.latitude,
              lng: watchPos.coords.longitude,
            };
            setAccuracy(watchPos.coords.accuracy);
            setGeoTimestamp(new Date(watchPos.timestamp).toISOString());
            if (currentMarkerRef.current) {
              currentMarkerRef.current.setPosition(live);
            } else if (mapRef.current && window.google?.maps) {
              currentMarkerRef.current = new window.google.maps.Marker({
                position: live,
                map: mapRef.current,
                title: "Your current GPS location",
                icon: {
                  path: window.google.maps.SymbolPath.CIRCLE,
                  scale: 7,
                  fillColor: "#2563EB",
                  fillOpacity: 1,
                  strokeColor: "#FFFFFF",
                  strokeWeight: 2,
                },
              });
            }
          },
          (watchErr) => {
            if (watchErr.code === watchErr.PERMISSION_DENIED) {
              stopWatching();
              setGeoError("Location permission was withdrawn.");
            }
          },
          { enableHighAccuracy: true, maximumAge: 10000, timeout: 15000 }
        );
      },
      (err) => {
        setDetecting(false);
        switch (err.code) {
          case err.PERMISSION_DENIED:
            setGeoError(
              "Location permission denied. Please allow location access in your browser or enter your location manually."
            );
            break;
          case err.POSITION_UNAVAILABLE:
            setGeoError(
              "Current location is unavailable. Please try again or enter your address manually."
            );
            break;
          case err.TIMEOUT:
            setGeoError(
              "Location request timed out. Please retry or enter your location manually."
            );
            break;
          default:
            setGeoError("Unable to detect your current location.");
        }
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
  };

  const handleRecenter = () => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const next = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setCoords(next);
        setAccuracy(pos.coords.accuracy);
        setGeoTimestamp(new Date(pos.timestamp).toISOString());
        mapRef.current?.panTo(next);
        mapRef.current?.setZoom(16);
        pinMarkerRef.current?.setPosition(next);
        reverseGeocode(next.lat, next.lng);
      },
      () => {},
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleConfirm = async (e) => {
    e.preventDefault();
    if (!coords) {
      setGeoError("Please select or detect a location on the map first.");
      return;
    }
    if (!form.city.trim() || !form.formatted_address.trim()) {
      setGeoError("Please provide a valid city and street address.");
      return;
    }

    setSaving(true);
    setGeoError("");
    setUnsupportedMsg("");
    try {
      const res = await confirmDeliveryLocation({
        ...form,
        lat: coords.lat,
        lng: coords.lng,
        location_accuracy_m: accuracy,
        location_timestamp: geoTimestamp,
        save_address: true,
        set_as_default: true,
      });
      if (!res.is_supported_city) {
        setUnsupportedMsg(
          res.message ||
            "Twiggy is not currently available at this location. Please select a supported delivery city."
        );
        return;
      }
      stopWatching();
      navigate("/restaurants");
    } catch (err) {
      setGeoError(err.message || "Failed to confirm delivery location.");
    } finally {
      setSaving(false);
    }
  };

  const handleSelectSaved = async (addrId) => {
    setSaving(true);
    try {
      const res = await selectSavedAddress(addrId);
      if (res.is_supported_city) {
        stopWatching();
        navigate("/restaurants");
      } else {
        setUnsupportedMsg(
          "Twiggy is not currently available at this location. Please select a supported delivery city."
        );
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto py-6 px-4 space-y-6">
      {/* Initial Prompt Card */}
      <div className="bg-white rounded-3xl shadow-sm border border-stone-200 p-6">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-twiggy-orange uppercase tracking-wider">
              <MapPin className="w-4 h-4" />
              Delivery Location
            </div>
            <h1 className="text-xl font-bold text-stone-900 mt-1">
              Enable location to find restaurants delivering near you.
            </h1>
            <p className="text-sm text-stone-500 mt-0.5">
              We use your confirmed delivery location to calculate accurate distance and delivery ETAs.
            </p>
          </div>

          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={handleUseCurrentLocation}
              disabled={detecting}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-twiggy-orange hover:bg-twiggy-orangeDark text-white text-sm font-semibold shadow-sm transition disabled:opacity-50"
            >
              <Navigation className="w-4 h-4" />
              {detecting ? "Detecting GPS..." : "Use my current location"}
            </button>
            <button
              type="button"
              onClick={() => setMode("map")}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-stone-300 bg-white hover:bg-stone-50 text-stone-800 text-sm font-semibold transition"
            >
              <Search className="w-4 h-4" />
              Enter location manually
            </button>
          </div>
        </div>

        {geoError && (
          <div className="mt-4 p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
            <span>{geoError}</span>
          </div>
        )}

        {unsupportedMsg && (
          <div className="mt-4 p-4 rounded-xl bg-blue-50 border border-blue-300 text-amber-900 text-sm space-y-2">
            <div className="font-semibold flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-blue-800" />
              {unsupportedMsg}
            </div>
            <p className="text-xs text-blue-900">
              Supported delivery cities: {SUPPORTED_CITIES.join(", ")}. Search or enter an address in one of these cities below.
            </p>
          </div>
        )}
      </div>

      {/* Saved Addresses */}
      {savedAddresses.length > 0 && (
        <div className="bg-white rounded-3xl shadow-sm border border-stone-200 p-5">
          <h2 className="text-sm font-bold text-stone-800 mb-3">Saved Delivery Addresses</h2>
          <div className="grid sm:grid-cols-2 gap-3">
            {savedAddresses.map((addr) => (
              <button
                key={addr.id}
                type="button"
                onClick={() => handleSelectSaved(addr.id)}
                className="text-left p-3.5 rounded-2xl border border-stone-200 hover:border-twiggy-orange hover:bg-blue-50/40 transition"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase text-twiggy-orange">
                    {addr.label}
                  </span>
                  {addr.is_default && (
                    <span className="text-[11px] px-2 py-0.5 rounded-full bg-blue-100 text-twiggy-orangeDark font-semibold">
                      Active
                    </span>
                  )}
                </div>
                <p className="text-sm font-medium text-stone-800 mt-1 line-clamp-2">
                  {[addr.house_flat_no, addr.building_name, addr.formatted_address]
                    .filter(Boolean)
                    .join(", ")}
                </p>
                <p className="text-xs text-stone-500 mt-0.5">{addr.city}</p>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Interactive Map + Address Details */}
      {mode === "map" && (
        <div className="grid lg:grid-cols-5 gap-6">
          <div className="lg:col-span-3 bg-white rounded-3xl shadow-sm border border-stone-200 p-4 space-y-3">
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-stone-400 absolute left-3 top-3" />
                <input
                  ref={searchInputRef}
                  type="text"
                  placeholder="Search area, street, or landmark..."
                  className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-stone-300 text-sm outline-none focus:ring-2 focus:ring-twiggy-orange"
                />
              </div>
              <button
                type="button"
                onClick={handleRecenter}
                title="Recenter to current location"
                className="px-3 py-2.5 rounded-xl border border-stone-300 hover:bg-stone-100 text-stone-700"
              >
                <Crosshair className="w-4 h-4" />
              </button>
            </div>

            {mapsApiKey ? (
              <div
                ref={mapContainerRef}
                className="w-full h-80 rounded-2xl border border-stone-200 bg-stone-100"
              />
            ) : (
              <div className="w-full h-64 rounded-2xl border border-dashed border-blue-300 bg-blue-50 flex flex-col items-center justify-center p-6 text-center text-xs text-amber-900">
                <MapPin className="w-6 h-6 text-blue-700 mb-2" />
                <p className="font-semibold">
                  Google Maps JavaScript API key (<code>VITE_GOOGLE_MAPS_API_KEY</code>) is not configured.
                </p>
                <p className="mt-1">
                  You can still confirm your GPS coordinates or enter your delivery address manually on the right.
                </p>
              </div>
            )}

            {mapsError && (
              <p className="text-xs text-red-600">{mapsError}</p>
            )}

            {coords && (
              <div className="text-xs text-stone-500 flex flex-wrap gap-3">
                <span>
                  Lat: <strong>{coords.lat.toFixed(6)}</strong>, Lng:{" "}
                  <strong>{coords.lng.toFixed(6)}</strong>
                </span>
                {accuracy && <span>Accuracy: ±{Math.round(accuracy)}m</span>}
              </div>
            )}
          </div>

          <form
            onSubmit={handleConfirm}
            className="lg:col-span-2 bg-white rounded-3xl shadow-sm border border-stone-200 p-5 space-y-3"
          >
            <h2 className="text-base font-bold text-stone-900">Confirm Address Details</h2>

            <div>
              <label className="block text-xs font-semibold text-stone-600 mb-1">
                Formatted Address *
              </label>
              <textarea
                rows={2}
                required
                value={form.formatted_address}
                onChange={(e) => setForm({ ...form, formatted_address: e.target.value })}
                placeholder="Street, area, locality"
                className="w-full px-3 py-2 rounded-xl border border-stone-300 text-xs outline-none focus:ring-2 focus:ring-twiggy-orange"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-semibold text-stone-600 mb-1">
                  House / Flat No.
                </label>
                <input
                  type="text"
                  value={form.house_flat_no}
                  onChange={(e) => setForm({ ...form, house_flat_no: e.target.value })}
                  placeholder="e.g. 402-B"
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 text-xs outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-600 mb-1">
                  Building / Floor
                </label>
                <input
                  type="text"
                  value={form.building_name}
                  onChange={(e) => setForm({ ...form, building_name: e.target.value })}
                  placeholder="e.g. Prestige Residency"
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 text-xs outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-semibold text-stone-600 mb-1">
                  Floor
                </label>
                <input
                  type="text"
                  value={form.floor}
                  onChange={(e) => setForm({ ...form, floor: e.target.value })}
                  placeholder="e.g. 4th Floor"
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 text-xs outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-600 mb-1">
                  Landmark
                </label>
                <input
                  type="text"
                  value={form.landmark}
                  onChange={(e) => setForm({ ...form, landmark: e.target.value })}
                  placeholder="Near Metro Station"
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 text-xs outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-semibold text-stone-600 mb-1">
                  City *
                </label>
                <input
                  type="text"
                  required
                  value={form.city}
                  onChange={(e) => setForm({ ...form, city: e.target.value })}
                  placeholder="Bengaluru"
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 text-xs outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-600 mb-1">
                  Postal Code
                </label>
                <input
                  type="text"
                  value={form.postal_code}
                  onChange={(e) => setForm({ ...form, postal_code: e.target.value })}
                  placeholder="560001"
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 text-xs outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-stone-600 mb-1.5">
                Address Label
              </label>
              <div className="flex gap-2">
                {[
                  { id: "Home", icon: Home },
                  { id: "Work", icon: Briefcase },
                  { id: "Other", icon: MapPin },
                ].map(({ id, icon: Icon }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setForm({ ...form, label: id })}
                    className={`flex-1 py-2 rounded-xl text-xs font-semibold border flex items-center justify-center gap-1 transition ${
                      form.label === id
                        ? "bg-twiggy-orange text-white border-twiggy-orange"
                        : "bg-stone-50 text-stone-700 border-stone-300"
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    {id}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="submit"
              disabled={saving}
              className="w-full py-3 rounded-xl bg-twiggy-orange hover:bg-twiggy-orangeDark text-white font-semibold text-sm shadow-sm transition disabled:opacity-50 flex items-center justify-center gap-2"
            >
              <CheckCircle2 className="w-4 h-4" />
              {saving ? "Confirming..." : "Confirm Delivery Location"}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
