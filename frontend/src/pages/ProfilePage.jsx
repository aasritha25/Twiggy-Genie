import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { CheckCircle2, ClipboardList, Mail, MapPin, Phone, Store, User as UserIcon } from "lucide-react";
import { useAuth } from "../context/AuthContext";

const CITIES = ["Bengaluru", "Mumbai", "Delhi", "Hyderabad", "Chennai", "Pune"];

export default function ProfilePage() {
  const { user, updateProfile, fetchSavedAddresses } = useAuth();
  const [fullName, setFullName] = useState(user?.full_name || "");
  const [email, setEmail] = useState(user?.email || "");
  const [phone, setPhone] = useState(user?.phone || "");
  const [city, setCity] = useState(user?.city || "Bengaluru");
  const [address, setAddress] = useState(user?.address || "");
  const [savedAddresses, setSavedAddresses] = useState([]);
  const [saved, setSaved] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    fetchSavedAddresses()
      .then(setSavedAddresses)
      .catch(() => {});
  }, []);

  const handleSave = async (e) => {
    e.preventDefault();
    setSaved("");
    setError("");
    try {
      await updateProfile({
        full_name: fullName,
        email: email || null,
        phone: phone || null,
        city,
        address,
      });
      setSaved("Profile updated successfully!");
    } catch (err) {
      setError(err.message);
    }
  };

  const initial = (fullName || user?.email || "T").trim().charAt(0).toUpperCase();

  return (
    <div className="max-w-4xl mx-auto space-y-6 py-2 pb-10">
      {/* Top Blue Profile Banner */}
      <div className="rounded-3xl bg-gradient-to-r from-blue-600 via-twiggy-orange to-blue-800 text-white p-6 sm:p-7 shadow-md flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-16 h-16 rounded-full bg-white text-twiggy-orange font-black text-2xl flex items-center justify-center shadow-md shrink-0">
            {initial}
          </div>
          <div className="min-w-0">
            <h1 className="text-2xl font-extrabold truncate">{fullName || "Twiggy User"}</h1>
            <p className="text-xs sm:text-sm text-blue-100 truncate">
              {[email, phone].filter(Boolean).join(" · ") || "Manage your Twiggy Genie account"}
            </p>
          </div>
        </div>
        <div className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white/15 border border-white/20 text-xs font-semibold self-start sm:self-center">
          <MapPin className="w-3.5 h-3.5" />
          <span>{city}</span>
        </div>
      </div>

      <div className="grid md:grid-cols-3 gap-6 items-start">
        {/* Left Sidebar Summary */}
        <div className="space-y-4">
          <div className="bg-white rounded-2xl border border-stone-200 p-5 shadow-sm space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-twiggy-charcoal">Saved Addresses</h2>
              <Link
                to="/location"
                className="text-xs font-bold text-twiggy-orange hover:underline"
              >
                Manage
              </Link>
            </div>
            {savedAddresses.length > 0 ? (
              <div className="space-y-2.5">
                {savedAddresses.slice(0, 3).map((addr) => (
                  <div
                    key={addr.id}
                    className="p-3 rounded-xl bg-stone-50 border border-stone-200 text-xs space-y-0.5"
                  >
                    <div className="font-bold text-twiggy-charcoal uppercase tracking-wide">
                      {addr.label || "Home"}
                    </div>
                    <p className="text-stone-600 line-clamp-2">{addr.formatted_address}</p>
                    <p className="text-stone-400">{addr.city}</p>
                  </div>
                ))}
              </div>
            ) : (
              <div className="p-3 rounded-xl bg-blue-50/60 border border-blue-100 text-xs text-stone-600 space-y-2">
                <p>{address || `Central ${city}`}</p>
                <Link
                  to="/location"
                  className="inline-block font-bold text-twiggy-orange hover:underline"
                >
                  + Pin exact address on Map
                </Link>
              </div>
            )}
          </div>

          <div className="bg-white rounded-2xl border border-stone-200 p-4 shadow-sm space-y-2">
            <Link
              to="/orders"
              className="flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-blue-50 text-sm font-semibold text-twiggy-charcoal transition"
            >
              <ClipboardList className="w-4 h-4 text-twiggy-orange" />
              <span>View Past Orders</span>
            </Link>
            <Link
              to="/restaurants"
              className="flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-blue-50 text-sm font-semibold text-twiggy-charcoal transition"
            >
              <Store className="w-4 h-4 text-twiggy-orange" />
              <span>Browse Restaurants</span>
            </Link>
          </div>
        </div>

        {/* Right Edit Profile Form */}
        <form
          onSubmit={handleSave}
          className="md:col-span-2 bg-white p-6 rounded-3xl border border-stone-200 shadow-sm space-y-4"
        >
          <div className="flex items-center justify-between border-b border-stone-100 pb-3">
            <div>
              <h2 className="text-base font-extrabold text-twiggy-charcoal">Account Details</h2>
              <p className="text-xs text-stone-500">
                Keep your contact and delivery information up to date.
              </p>
            </div>
          </div>

          {saved && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{saved}</span>
            </div>
          )}
          {error && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">
              {error}
            </div>
          )}

          <div>
            <label className="flex items-center gap-1.5 text-xs font-semibold text-stone-600 mb-1">
              <UserIcon className="w-3.5 h-3.5 text-twiggy-orange" />
              Name
            </label>
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm focus:outline-none focus:border-twiggy-orange"
            />
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="flex items-center gap-1.5 text-xs font-semibold text-stone-600 mb-1">
                <Mail className="w-3.5 h-3.5 text-twiggy-orange" />
                Email
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm focus:outline-none focus:border-twiggy-orange"
              />
            </div>
            <div>
              <label className="flex items-center gap-1.5 text-xs font-semibold text-stone-600 mb-1">
                <Phone className="w-3.5 h-3.5 text-twiggy-orange" />
                Mobile Number
              </label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm focus:outline-none focus:border-twiggy-orange"
              />
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="flex items-center gap-1.5 text-xs font-semibold text-stone-600 mb-1">
                <MapPin className="w-3.5 h-3.5 text-twiggy-orange" />
                City
              </label>
              <select
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm bg-white"
              >
                {CITIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-600 mb-1">
                Delivery Address
              </label>
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm focus:outline-none focus:border-twiggy-orange"
              />
            </div>
          </div>

          <button
            type="submit"
            className="w-full py-3 rounded-xl bg-twiggy-orange hover:bg-twiggy-orangeDark text-white font-bold text-sm shadow-sm transition"
          >
            Save Profile
          </button>
        </form>
      </div>
    </div>
  );
}
