import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { CheckCircle2, MapPin, ShieldCheck, UserCheck } from "lucide-react";
import { useAuth } from "../context/AuthContext";

const DIET_OPTIONS = [
  { value: "veg", label: "Vegetarian" },
  { value: "nonveg", label: "Non-Vegetarian" },
  { value: "jain", label: "Jain (No Onion/Garlic/Root)" },
  { value: "eggetarian", label: "Eggetarian" },
];

const COMMON_ALLERGENS = [
  "peanut",
  "tree_nut",
  "dairy",
  "gluten",
  "soy",
  "shellfish",
  "egg",
  "sesame",
];

export default function ProfileSetupPage() {
  const { user, updateProfile } = useAuth();
  const navigate = useNavigate();

  const [fullName, setFullName] = useState(
    user?.full_name && user.full_name !== "Twiggy User" ? user.full_name : ""
  );
  const [email, setEmail] = useState(user?.email || "");
  const [diet, setDiet] = useState(user?.diet || "veg");
  const [allergens, setAllergens] = useState(user?.allergens || []);
  const [customAllergen, setCustomAllergen] = useState("");
  const [defaultBudget, setDefaultBudget] = useState(user?.default_budget || "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const toggleAllergen = (item) => {
    setAllergens((prev) =>
      prev.includes(item) ? prev.filter((a) => a !== item) : [...prev, item]
    );
  };

  const addCustomAllergen = () => {
    const cleaned = customAllergen.trim().toLowerCase();
    if (!cleaned) return;
    if (!allergens.includes(cleaned)) {
      setAllergens((prev) => [...prev, cleaned]);
    }
    setCustomAllergen("");
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!fullName.trim()) {
      setError("Please enter your full name.");
      return;
    }
    setError("");
    setSaving(true);
    try {
      const updated = await updateProfile({
        full_name: fullName.trim(),
        email: email.trim() ? email.trim() : null,
        diet,
        allergens,
        default_budget: defaultBudget ? Number(defaultBudget) : null,
        profile_completed: true,
      });
      if (!updated.location_confirmed) {
        navigate("/location");
      } else {
        navigate("/restaurants");
      }
    } catch (err) {
      setError(err.message || "Failed to save profile.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto py-8 px-4">
      <div className="bg-white rounded-3xl shadow-sm border border-stone-200 overflow-hidden">
        <div className="bg-twiggy-charcoal text-white px-6 py-5">
          <div className="flex items-center gap-2 text-twiggy-orange text-xs font-semibold uppercase tracking-wider">
            <UserCheck className="w-4 h-4" />
            Step 1 of 2 · Profile Setup
          </div>
          <h1 className="text-2xl font-bold mt-1">Complete Your Twiggy Profile</h1>
          <p className="text-sm text-stone-300 mt-1">
            Your dietary and allergen preferences are enforced server-side on every search and order.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          {error && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">
              {error}
            </div>
          )}

          {user?.phone && (
            <div className="flex items-center justify-between p-3 rounded-xl bg-blue-50 border border-emerald-200 text-blue-900 text-sm">
              <span className="flex items-center gap-2 font-medium">
                <CheckCircle2 className="w-4 h-4 text-twiggy-orange" />
                Verified Mobile: <strong>{user.phone}</strong>
              </span>
              <span className="text-xs px-2 py-0.5 rounded-full bg-blue-100 font-semibold">
                OTP Verified
              </span>
            </div>
          )}

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-semibold text-stone-700 mb-1">
                Full Name *
              </label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="e.g. Aarav Sharma"
                className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm focus:ring-2 focus:ring-twiggy-orange outline-none"
              />
            </div>

            <div>
              <label className="block text-sm font-semibold text-stone-700 mb-1">
                Email Address (Optional)
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="aarav@example.com"
                className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm focus:ring-2 focus:ring-twiggy-orange outline-none"
              />
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-semibold text-stone-700 mb-1">
                Dietary Preference *
              </label>
              <select
                value={diet}
                onChange={(e) => setDiet(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm bg-white focus:ring-2 focus:ring-twiggy-orange outline-none"
              >
                {DIET_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-semibold text-stone-700 mb-1">
                Default Food Budget (₹)
              </label>
              <input
                type="number"
                min="50"
                step="10"
                value={defaultBudget}
                onChange={(e) => setDefaultBudget(e.target.value)}
                placeholder="e.g. 500"
                className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm focus:ring-2 focus:ring-twiggy-orange outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-semibold text-stone-700 mb-2">
              Food Allergies (Strictly Blocked)
            </label>
            <div className="flex flex-wrap gap-2">
              {COMMON_ALLERGENS.map((item) => {
                const active = allergens.includes(item);
                return (
                  <button
                    key={item}
                    type="button"
                    onClick={() => toggleAllergen(item)}
                    className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition ${
                      active
                        ? "bg-red-600 text-white border-red-600"
                        : "bg-stone-50 text-stone-700 border-stone-300 hover:bg-stone-100"
                    }`}
                  >
                    {item.replace("_", " ")}
                  </button>
                );
              })}
            </div>
            <div className="mt-2 flex gap-2">
              <input
                type="text"
                value={customAllergen}
                onChange={(e) => setCustomAllergen(e.target.value)}
                placeholder="Add another allergy (e.g. mustard)"
                className="flex-1 px-3 py-2 rounded-xl border border-stone-300 text-xs outline-none"
              />
              <button
                type="button"
                onClick={addCustomAllergen}
                className="px-3 py-2 rounded-xl bg-stone-200 hover:bg-stone-300 text-xs font-semibold text-stone-800"
              >
                Add
              </button>
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-blue-50 border border-blue-200 text-xs text-stone-700 flex items-center gap-2">
            <MapPin className="w-4 h-4 text-twiggy-orange shrink-0" />
            <span>
              Next step: detect or confirm your delivery address using real-time GPS and Google Maps.
            </span>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full py-3 rounded-xl bg-twiggy-orange hover:bg-twiggy-orangeDark text-white font-semibold text-sm shadow-sm transition disabled:opacity-50 flex items-center justify-center gap-2"
          >
            <ShieldCheck className="w-4 h-4" />
            {saving ? "Saving Profile..." : "Save & Continue to Location"}
          </button>
        </form>
      </div>
    </div>
  );
}
