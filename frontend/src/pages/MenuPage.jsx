import React, { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { AlertTriangle, Clock, Flame, Minus, Plus, Search, Star, X } from "lucide-react";
import { apiFetch } from "../api";
import { useCart } from "../context/CartContext";
import { getDishImage, getRestaurantBanner } from "../data/foodImages";

function VegIndicator() {
  return (
    <span
      title="Veg"
      className="w-4 h-4 rounded-[3px] border-[1.5px] border-twiggy-orange inline-flex items-center justify-center shrink-0 bg-white"
    >
      <span className="w-2 h-2 rounded-full bg-emerald-600" />
    </span>
  );
}

function NonVegIndicator() {
  return (
    <span
      title="Non-Veg"
      className="w-4 h-4 rounded-[3px] border-[1.5px] border-red-600 inline-flex items-center justify-center shrink-0 bg-white"
    >
      <span
        className="w-0 h-0 border-l-[4px] border-l-transparent border-r-[4px] border-r-transparent border-b-[7px] border-b-red-600"
      />
    </span>
  );
}

export default function MenuPage() {
  const { id } = useParams();
  const { cart, modifyCart, updateQty } = useCart();
  const [menu, setMenu] = useState(null);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");

  const [vegOnly, setVegOnly] = useState(false);
  const [nonVegOnly, setNonVegOnly] = useState(false);
  const [bestsellerOnly, setBestsellerOnly] = useState(false);
  const [dishSearch, setDishSearch] = useState("");
  const [customizingDish, setCustomizingDish] = useState(null);
  const [customChoice, setCustomChoice] = useState("Standard Preparation");

  useEffect(() => {
    apiFetch(`/api/restaurants/${id}/menu?include_incompatible=true`)
      .then(setMenu)
      .catch((err) => setError(err.message));
  }, [id]);

  const getQtyInCart = (dishId) => {
    const found = (cart?.items || []).find((it) => it.dish_id === dishId);
    return found ? found.quantity : 0;
  };

  const handleAdd = async (dish) => {
    try {
      await modifyCart({ dish_id: dish.dish_id, quantity: 1, operation: "add" });
      setToast(`Added ${dish.name} to cart`);
      setTimeout(() => setToast(""), 2500);
    } catch (err) {
      if (err.message.toLowerCase().includes("currently has items from restaurant")) {
        await modifyCart({ dish_id: dish.dish_id, quantity: 1, operation: "replace" });
        setToast(`Started new cart with ${dish.name}`);
        setTimeout(() => setToast(""), 3000);
      } else {
        setToast(err.message);
        setTimeout(() => setToast(""), 4000);
      }
    }
  };

  if (error) return <div className="p-4 rounded-xl bg-red-50 text-red-700 text-sm">{error}</div>;
  if (!menu) return <div className="text-sm text-stone-500">Loading menu...</div>;

  const banner = getRestaurantBanner(menu.cuisine, menu.restaurant_id);
  const filteredDishes = menu.dishes.filter((d) => {
    if (vegOnly && d.veg_type !== "veg") return false;
    if (nonVegOnly && d.veg_type !== "nonveg") return false;
    if (bestsellerOnly && d.rating < 4.4) return false;
    if (dishSearch.trim() && !d.name.toLowerCase().includes(dishSearch.trim().toLowerCase())) {
      return false;
    }
    return true;
  });

  return (
    <div className="max-w-4xl mx-auto space-y-6 pb-8">
      {/* Breadcrumb */}
      <nav className="text-xs text-stone-500 flex items-center gap-1.5">
        <Link to="/home" className="hover:text-twiggy-orange">
          Home
        </Link>
        <span>/</span>
        <Link to="/restaurants" className="hover:text-twiggy-orange">
          {menu.city}
        </Link>
        <span>/</span>
        <span className="text-twiggy-charcoal font-medium">{menu.name}</span>
      </nav>

      {/* Title & Hero Banner */}
      <div className="space-y-4">
        <h1 className="text-2xl sm:text-3xl font-extrabold text-twiggy-charcoal">{menu.name}</h1>

        <div className="rounded-2xl overflow-hidden h-52 sm:h-64 shadow-sm border border-stone-200">
          <img src={banner} alt={menu.name} className="w-full h-full object-cover" />
        </div>

        {/* Restaurant Details Card */}
        <div className="bg-white rounded-2xl border border-stone-200 p-5 shadow-sm space-y-2">
          <div className="flex items-center gap-2 text-sm font-bold text-twiggy-charcoal">
            <span className="w-5 h-5 rounded-full bg-emerald-600 text-white inline-flex items-center justify-center">
              <Star className="w-3 h-3 fill-white" />
            </span>
            <span>{menu.rating}</span>
            <span className="text-stone-400">·</span>
            <span>₹{(menu.price_band || 2) * 150} for two</span>
          </div>
          <div className="text-xs font-semibold text-twiggy-orange">{menu.cuisine}</div>
          <div className="text-xs text-stone-600 flex flex-wrap items-center gap-3 pt-1">
            <span
              className={`font-semibold ${
                menu.is_open ? "text-twiggy-orange" : "text-red-600"
              }`}
            >
              {menu.is_open ? "Open now" : "Closed"}
            </span>
            <span className="text-stone-400">•</span>
            <span>{menu.open_hours} IST</span>
            <span className="text-stone-400">•</span>
            <span>Outlet: {menu.city}</span>
          </div>
        </div>
      </div>

      {/* Filter Pills: Veg Circle, Non-Veg Triangle, Bestseller, Dish Search */}
      <div className="flex flex-wrap items-center justify-between gap-3 py-2 border-y border-stone-200">
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              setVegOnly((v) => !v);
              setNonVegOnly(false);
            }}
            className={`px-3.5 py-1.5 rounded-full border text-xs font-semibold flex items-center gap-2 transition ${
              vegOnly
                ? "border-twiggy-orange bg-blue-50 text-blue-900"
                : "border-stone-300 bg-white text-stone-700 hover:border-stone-400"
            }`}
          >
            <VegIndicator />
            <span>Veg</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setNonVegOnly((v) => !v);
              setVegOnly(false);
            }}
            className={`px-3.5 py-1.5 rounded-full border text-xs font-semibold flex items-center gap-2 transition ${
              nonVegOnly
                ? "border-red-600 bg-red-50 text-red-800"
                : "border-stone-300 bg-white text-stone-700 hover:border-stone-400"
            }`}
          >
            <NonVegIndicator />
            <span>Non-Veg</span>
          </button>

          <button
            type="button"
            onClick={() => setBestsellerOnly((v) => !v)}
            className={`px-3.5 py-1.5 rounded-full border text-xs font-semibold transition ${
              bestsellerOnly
                ? "border-twiggy-orange bg-blue-50 text-blue-900"
                : "border-stone-300 bg-white text-stone-700 hover:border-stone-400"
            }`}
          >
            Bestseller
          </button>
        </div>

        <div className="relative w-full sm:w-60">
          <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={dishSearch}
            onChange={(e) => setDishSearch(e.target.value)}
            placeholder="Search for dishes..."
            className="w-full pl-8 pr-3 py-1.5 rounded-full border border-stone-300 text-xs bg-white focus:outline-none focus:border-twiggy-orange"
          />
        </div>
      </div>

      {toast && (
        <div className="fixed top-20 right-6 z-50 px-4 py-2.5 rounded-xl bg-twiggy-charcoal text-white text-xs font-semibold shadow-lg">
          {toast}
        </div>
      )}

      {/* Recommended / Menu Section */}
      <div className="space-y-4">
        <h2 className="text-base font-extrabold text-twiggy-charcoal">
          Menu ({filteredDishes.length})
        </h2>

        <div className="bg-white rounded-2xl border border-stone-200 divide-y divide-stone-200">
          {filteredDishes.map((d) => {
            const safe = d.is_diet_compatible && d.is_allergen_safe && menu.is_open;
            const qty = getQtyInCart(d.dish_id);
            const isBestseller = d.rating >= 4.4;
            const dishThumb = getDishImage(d.name, menu.cuisine, d.dish_id);

            return (
              <div
                key={d.dish_id}
                className={`p-5 flex items-center justify-between gap-6 ${
                  safe ? "" : "opacity-60 bg-stone-50"
                }`}
              >
                <div className="space-y-1.5 flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    {d.veg_type === "veg" ? <VegIndicator /> : <NonVegIndicator />}
                    {isBestseller && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-500">
                        <Star className="w-3 h-3 fill-rose-500" /> Bestseller
                      </span>
                    )}
                    {d.jain_friendly && (
                      <span className="px-1.5 py-0.5 rounded bg-blue-50 text-twiggy-orangeDark text-[10px] font-semibold">
                        Jain
                      </span>
                    )}
                  </div>

                  <h3 className="font-bold text-base text-twiggy-charcoal">{d.name}</h3>
                  <div className="font-bold text-sm text-twiggy-charcoal">₹{d.price_rupees}</div>

                  <div className="text-xs text-stone-600 flex flex-wrap items-center gap-3">
                    <span className="inline-flex items-center gap-1 text-twiggy-orangeDark font-semibold">
                      <Star className="w-3 h-3 fill-emerald-600 text-twiggy-orange" /> {d.rating}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3 h-3" /> {d.eta_minutes} mins
                    </span>
                    <span className="inline-flex items-center gap-0.5">
                      <Flame className="w-3 h-3 text-twiggy-orange" /> Spice {d.spice_level}/5
                    </span>
                  </div>

                  {d.allergens.length > 0 && (
                    <p className="text-[11px] text-stone-500">
                      Allergens: {d.allergens.join(", ")}
                    </p>
                  )}

                  {!safe && (
                    <div className="text-[11px] text-red-600 flex items-center gap-1">
                      <AlertTriangle className="w-3 h-3" />
                      {!menu.is_open
                        ? "Restaurant closed"
                        : !d.is_diet_compatible
                        ? "Incompatible with your diet"
                        : `Contains restricted allergen (${d.allergen_conflicts.join(", ")})`}
                    </div>
                  )}
                </div>

                {/* Dish Thumbnail + Overlapping ADD / Qty Button */}
                <div className="relative w-28 sm:w-32 shrink-0 flex flex-col items-center">
                  <div className="w-28 h-24 sm:w-32 sm:h-28 rounded-2xl overflow-hidden border border-stone-200 shadow-sm">
                    <img src={dishThumb} alt={d.name} className="w-full h-full object-cover" />
                  </div>

                  <div className="-mt-4 z-10">
                    {qty > 0 ? (
                      <div className="flex items-center border border-twiggy-orange rounded-xl bg-white shadow-md">
                        <button
                          type="button"
                          onClick={() => updateQty(d.dish_id, qty - 1)}
                          className="p-2 text-twiggy-orange hover:bg-blue-50 rounded-l-xl"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span className="px-2.5 text-xs font-extrabold text-twiggy-orangeDark">
                          {qty}
                        </span>
                        <button
                          type="button"
                          onClick={() => updateQty(d.dish_id, qty + 1)}
                          className="p-2 text-twiggy-orange hover:bg-blue-50 rounded-r-xl"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={!safe}
                        onClick={() => {
                          setCustomChoice("Standard Preparation");
                          setCustomizingDish(d);
                        }}
                        className="px-6 py-1.5 rounded-xl bg-white hover:bg-blue-50 border border-stone-300 disabled:opacity-50 text-twiggy-orange text-xs font-extrabold uppercase tracking-wide shadow-md transition"
                      >
                        ADD
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Customise as per your taste Modal */}
      {customizingDish && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="w-full max-w-lg bg-white rounded-3xl shadow-2xl overflow-hidden">
            <div className="p-6 border-b border-stone-200 flex items-start justify-between gap-4">
              <div>
                <p className="text-xs text-stone-500 font-medium">
                  {customizingDish.name} · ₹{customizingDish.price_rupees}
                </p>
                <h3 className="text-xl font-extrabold text-twiggy-charcoal mt-0.5">
                  Customise as per your taste
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setCustomizingDish(null)}
                className="w-8 h-8 rounded-full bg-stone-100 hover:bg-stone-200 flex items-center justify-center text-stone-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <div className="text-sm font-bold text-twiggy-charcoal">Choice of Preparation</div>
              <div className="rounded-2xl border border-stone-200 divide-y divide-stone-100">
                {[
                  "Standard Preparation",
                  "Mild Spice",
                  "Extra Spicy",
                  ...(customizingDish.jain_friendly ? ["Jain Style (No Onion / Garlic)"] : ["Chef's Special Garnish"]),
                ].map((opt) => (
                  <label
                    key={opt}
                    className="flex items-center justify-between px-4 py-3.5 cursor-pointer hover:bg-blue-50/50 transition"
                  >
                    <div className="flex items-center gap-3">
                      {customizingDish.veg_type === "veg" ? <VegIndicator /> : <NonVegIndicator />}
                      <span className="text-sm font-medium text-twiggy-charcoal">{opt}</span>
                    </div>
                    <input
                      type="radio"
                      name="customChoice"
                      checked={customChoice === opt}
                      onChange={() => setCustomChoice(opt)}
                      className="w-4 h-4 accent-blue-500"
                    />
                  </label>
                ))}
              </div>
            </div>

            <div className="px-6 py-4 bg-stone-50 border-t border-stone-200 flex items-center justify-between gap-4">
              <div>
                <div className="text-lg font-extrabold text-twiggy-charcoal">
                  ₹{Number(customizingDish.price_rupees).toFixed(2)}
                </div>
                <div className="text-[11px] font-semibold text-blue-500">{customChoice}</div>
              </div>
              <button
                type="button"
                onClick={async () => {
                  const target = customizingDish;
                  setCustomizingDish(null);
                  await handleAdd(target);
                }}
                className="px-8 py-3 rounded-xl bg-twiggy-orange hover:bg-twiggy-orangeDark text-white font-bold text-sm shadow-md transition"
              >
                Add Item to cart
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
